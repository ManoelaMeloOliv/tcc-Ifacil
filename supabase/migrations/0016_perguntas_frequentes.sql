-- ============================================================================
-- Corrige o "Perguntas mais frequentes" do painel.
--
-- Dois problemas que apareciam na tela:
--
-- 1. Saudação contava como dúvida. O único filtro era length >= 12, então
--    "Bom dia, tudo bem?" entrava no ranking.
--
-- 2. O tema vinha da conversa, não da mensagem. Como a conversa inteira recebe
--    uma categoria só, "Quais cursos tem no câmpus?" aparecia como "Editais"
--    porque outra mensagem da mesma conversa tinha classificado assim.
--
-- Idempotente.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Classificador de texto, extraído de registrar_atendimento
--
-- A mesma regra já existia lá dentro, escrita à mão. Virou função para o
-- ranking poder classificar a mensagem pelo que ela mesma diz.
-- ---------------------------------------------------------------------------
create or replace function public.ifacil_categoria_do_texto(p_texto text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when lower(coalesce(p_texto, '')) ~ '(edital|inscri|vaga|sele[cç]|processo seletivo|resultado|classifica)' then 'Editais'
    when lower(coalesce(p_texto, '')) ~ '(matr[ií]cula|rematr|documenta|trancar|trancamento)'                 then 'Matrícula'
    when lower(coalesce(p_texto, '')) ~ '(hor[aá]rio|calend[aá]rio|aula|turno|semestre|f[eé]rias)'             then 'Horários'
    when lower(coalesce(p_texto, '')) ~ '(curso|t[eé]cnico|gradua|licencia|engenharia|fic|integrado)'          then 'Cursos'
    else 'Outros'
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2. "Isto é uma dúvida?"
--
-- Fica de fora: saudação e agradecimento (ifacil_eh_saudacao já sabia
-- reconhecer), comando do menu, número solto e mensagem sem texto.
-- ---------------------------------------------------------------------------
create or replace function public.ifacil_eh_pergunta(p_texto text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    length(trim(p_texto)) >= 12
    and trim(p_texto) <> '(mensagem sem texto)'
    and ifacil_normalizar(p_texto) not in (
      'menu', 'encerrar', 'atendente', 'humano', 'sair', 'voltar', 'inicio', 'início',
      '0', '1', '2', '3', '4', '5', '6'
    )
    and ifacil_normalizar(p_texto) !~ '^[0-9 ]+$'
    -- Precisa sobrar ao menos uma palavra de conteúdo. Lista própria, mais larga
    -- que a de ifacil_eh_saudacao, que não é alterada aqui porque o roteamento
    -- do bot depende dela.
    and exists (
      select 1
      from regexp_split_to_table(ifacil_normalizar(p_texto), ' ') as palavra
      where palavra <> ''
        and palavra not in (
          'oi', 'oii', 'oie', 'ola', 'olá', 'opa', 'eai', 'eae', 'e', 'ai', 'aí', 'hey', 'hi', 'hello',
          'bom', 'boa', 'dia', 'tarde', 'noite', 'tudo', 'td', 'bem',
          'obrigado', 'obrigada', 'obrigadao', 'obrigadão', 'obg', 'brigado', 'brigada',
          'agradeco', 'agradeço', 'valeu', 'vlw', 'muito', 'muita', 'demais', 'mesmo',
          'ok', 'okay', 'blz', 'beleza', 'tchau', 'ate', 'até', 'logo',
          'por', 'pela', 'pelo', 'pelas', 'pelos', 'favor', 'pf', 'pfv',
          'gostaria', 'quero', 'queria', 'preciso', 'tenho', 'uma', 'um', 'de', 'da', 'do', 'a', 'o',
          'ajuda', 'duvida', 'dúvida', 'duvidas', 'dúvidas',
          'informacao', 'informação', 'informacoes', 'informações', 'atendimento'
        )
    ),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Chave de agrupamento
--
-- Sem tirar acento, "Quais cursos tem no câmpus?" e "quais cursos tem no
-- campus" viravam duas perguntas diferentes, cada uma com 1 ocorrência, e
-- nenhuma subia no ranking. translate() resolve sem depender da extensão
-- unaccent, que o Supabase não traz habilitada por padrão.
-- ---------------------------------------------------------------------------
create or replace function public.ifacil_chave_pergunta(p_texto text)
returns text
language sql
immutable
set search_path = public
as $$
  select translate(
    trim(regexp_replace(lower(coalesce(p_texto, '')), '[[:space:][:punct:]]+', ' ', 'g')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. Ranking mensal
--
-- O tema sai da própria mensagem. Herdar a categoria da conversa, como antes,
-- fazia qualquer mensagem fora do padrão receber o rótulo de outra pergunta
-- da mesma conversa. "Outros" é menos informativo, mas é verdade.
-- ---------------------------------------------------------------------------
drop view if exists public.vw_perguntas_frequentes;

create view public.vw_perguntas_frequentes with (security_invoker = true) as
select date_trunc('month', m.enviada_em at time zone 'America/Sao_Paulo')::date as mes,
       mode() within group (order by m.mensagem)             as pergunta,
       mode() within group (order by ifacil_categoria_do_texto(m.mensagem)) as tema,
       count(*)                                              as vezes_utilizada
from public.mensagens m
where m.tipo = 'usuario'
  and public.ifacil_eh_pergunta(m.mensagem)
group by 1, public.ifacil_chave_pergunta(m.mensagem)
order by 1 desc, vezes_utilizada desc;

revoke all on public.vw_perguntas_frequentes from anon, authenticated;
grant select on public.vw_perguntas_frequentes to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Ranking do filtro por dia e hora
--
-- Mesma correção dentro de painel_resumo_periodo. O resto da função continua
-- igual à 0013; só o CTE "frequentes" mudou.
-- ---------------------------------------------------------------------------
create or replace function public.painel_resumo_periodo(p_inicio timestamptz, p_fim timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  -- Conversa conta no período se começou nele ou teve alguma mensagem nele
  with conv as (
    select c.*
    from conversas c
    where (c.iniciada_em >= p_inicio and c.iniciada_em < p_fim)
       or exists (select 1 from mensagens m
                   where m.conversa_id = c.id and m.enviada_em >= p_inicio and m.enviada_em < p_fim)
  ),
  perg as (
    select m.*
    from mensagens m
    where m.tipo = 'usuario' and m.enviada_em >= p_inicio and m.enviada_em < p_fim
  ),
  frequentes as (
    select mode() within group (order by m.mensagem)                     as pergunta,
           mode() within group (order by ifacil_categoria_do_texto(m.mensagem)) as tema,
           count(*)                                                      as vezes
    from perg m
    where ifacil_eh_pergunta(m.mensagem)
    group by ifacil_chave_pergunta(m.mensagem)
    order by vezes desc, pergunta
    limit 3
  ),
  temas as (
    select coalesce(cat.nome, 'Outros') as tema,
           coalesce(cat.cor, '#cbd5e1') as cor,
           count(*)                     as total
    from conv c
    left join categorias cat on cat.id = c.categoria_id
    group by 1, 2
  )
  select jsonb_build_object(
    'atendimentos',   (select count(*) from conv),
    'contatos',       (select count(distinct contato_id) from conv),
    'resolvidos',     (select count(*) from conv where status = 'resolvida'),
    'perguntas',      (select count(*) from perg),
    'tempo_resposta', (select coalesce(round(avg(t.segundos), 1), 0)
                         from vw_tempos_resposta t
                        where t.enviada_em >= p_inicio and t.enviada_em < p_fim),
    'temas',          coalesce((select jsonb_agg(to_jsonb(temas)) from temas), '[]'::jsonb),
    'frequentes',     coalesce((select jsonb_agg(to_jsonb(frequentes)) from frequentes), '[]'::jsonb)
  );
$$;

revoke execute on function public.painel_resumo_periodo(timestamptz, timestamptz) from public, anon;
grant  execute on function public.painel_resumo_periodo(timestamptz, timestamptz) to authenticated;

-- Faz a API do Supabase enxergar as mudanças na hora
notify pgrst, 'reload schema';
