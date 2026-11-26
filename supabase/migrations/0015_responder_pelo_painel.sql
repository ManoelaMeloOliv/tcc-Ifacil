

create table if not exists public.mensagens_saida (
  id            uuid primary key default gen_random_uuid(),
  conversa_id   uuid not null references public.conversas (id) on delete cascade,
  telefone      text not null,
  texto         text not null,
  status        text not null default 'pendente'
                check (status in ('pendente', 'enviando', 'enviada', 'erro')),
  tentativas    smallint not null default 0,
  erro          text,
  criada_por    uuid,
  criada_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  enviada_em    timestamptz
);

-- Índice do consumidor: o n8n só procura o que ainda não saiu.
create index if not exists mensagens_saida_fila_idx
  on public.mensagens_saida (status, criada_em)
  where status in ('pendente', 'enviando');

create index if not exists mensagens_saida_conversa_idx
  on public.mensagens_saida (conversa_id, criada_em);

-- ---------------------------------------------------------------------------
-- 1. Painel enfileira a mensagem
-- ---------------------------------------------------------------------------
create or replace function public.painel_enviar_mensagem(
  p_conversa uuid,
  p_texto    text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_telefone text;
  v_texto    text := trim(coalesce(p_texto, ''));
  v_id       uuid;
begin
  if length(v_texto) = 0 then
    raise exception 'A mensagem está vazia.';
  end if;

  if length(v_texto) > 4000 then
    raise exception 'A mensagem tem % caracteres; o limite é 4000.', length(v_texto);
  end if;

  select ct.whatsapp into v_telefone
    from conversas c
    join contatos ct on ct.id = c.contato_id
   where c.id = p_conversa;

  if v_telefone is null then
    raise exception 'Conversa % não encontrada.', p_conversa;
  end if;

  -- Responder assume o atendimento: o bot cala a boca para não falar em cima
  -- da secretaria. Volta a atender quando ela finalizar, o aluno digitar
  -- "menu" ou passarem 24 horas sem conversa.
  insert into atendimento_estado (telefone, ultima_mensagem_em, opcao, humano)
  values (v_telefone, now(), 4, true)
  on conflict (telefone) do update
    set humano             = true,
        opcao              = 4,
        ultima_mensagem_em = now(),
        atualizado_em      = now();

  update conversas
     set status = 'encaminhada', encerrada_em = null
   where id = p_conversa
     and status <> 'encaminhada';

  insert into mensagens_saida (conversa_id, telefone, texto, criada_por)
  values (p_conversa, v_telefone, v_texto, auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. n8n reserva o próximo lote
--
-- FOR UPDATE SKIP LOCKED deixa duas execuções simultâneas do n8n pegarem
-- lotes diferentes em vez de enviarem a mesma mensagem duas vezes. Linhas
-- presas em 'enviando' há mais de 5 minutos voltam para a fila: significa que
-- o n8n caiu no meio do envio.
-- ---------------------------------------------------------------------------
create or replace function public.painel_proximas_saidas(p_limite int default 10)
returns table (
  id         uuid,
  telefone   text,
  texto      text,
  tentativas smallint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with proximas as (
    select s.id
      from mensagens_saida s
     where s.tentativas < 5
       and (
         s.status = 'pendente'
         or (s.status = 'enviando' and s.atualizado_em < now() - interval '5 minutes')
       )
     order by s.criada_em
     limit greatest(coalesce(p_limite, 10), 1)
     for update skip locked
  )
  update mensagens_saida s
     set status        = 'enviando',
         tentativas    = (s.tentativas + 1)::smallint,
         atualizado_em = now()
    from proximas p
   where s.id = p.id
  returning s.id, s.telefone, s.texto, s.tentativas;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. n8n confirma a entrega
--
-- Grava no histórico usando a conversa que originou o pedido, em vez de
-- adivinhar a mais recente como faz registrar_mensagem_humana.
-- É idempotente: confirmar duas vezes não duplica a mensagem.
-- ---------------------------------------------------------------------------
create or replace function public.painel_confirmar_envio(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_linha public.mensagens_saida;
begin
  update mensagens_saida
     set status        = 'enviada',
         enviada_em    = now(),
         erro          = null,
         atualizado_em = now()
   where id = p_id
     and status <> 'enviada'
  returning * into v_linha;

  if v_linha.id is null then
    return;
  end if;

  insert into mensagens (conversa_id, tipo, mensagem, enviada_em)
  values (v_linha.conversa_id, 'atendente', v_linha.texto, now());

  update atendimento_estado
     set ultima_mensagem_em = now(),
         atualizado_em      = now()
   where telefone = v_linha.telefone
     and humano;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. n8n relata falha de envio
-- ---------------------------------------------------------------------------
create or replace function public.painel_falhar_envio(p_id uuid, p_erro text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update mensagens_saida
     set status        = case when tentativas >= 5 then 'erro' else 'pendente' end,
         erro          = nullif(left(coalesce(p_erro, ''), 500), ''),
         atualizado_em = now()
   where id = p_id
     and status = 'enviando';
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Evitar a mensagem gravada duas vezes
--
-- Quando a Evolution envia o que o painel pediu, ela devolve um evento
-- messages.upsert com fromMe=true. O fluxo do n8n trata isso como "mensagem da
-- secretaria" e chamaria registrar_mensagem_humana, gravando de novo a mensagem
-- que painel_confirmar_envio já gravou. O trecho abaixo ignora esse eco.
--
-- Efeito colateral aceito: se a secretaria mandar pelo celular um texto
-- idêntico ao que acabou de enviar pelo painel, dentro de 10 minutos, essa
-- segunda mensagem não entra no histórico.
-- ---------------------------------------------------------------------------
create or replace function public.registrar_mensagem_humana(
  p_telefone   text,
  p_tipo       text,
  p_mensagem   text,
  p_enviada_em timestamptz default now()
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_contato  uuid;
  v_conversa uuid;
begin
  if p_tipo not in ('usuario', 'atendente') then
    raise exception 'Tipo de mensagem inválido: %', p_tipo;
  end if;

  select id into v_contato from contatos where whatsapp = p_telefone;
  if v_contato is null or length(trim(coalesce(p_mensagem, ''))) = 0 then
    return null;
  end if;

  -- Eco de uma mensagem que saiu do painel: já está no histórico.
  if p_tipo = 'atendente' and exists (
    select 1
    from mensagens_saida s
    where s.telefone = p_telefone
      and trim(s.texto) = trim(p_mensagem)
      and s.criada_em > now() - interval '10 minutes'
  ) then
    return null;
  end if;

  if p_tipo = 'atendente' and exists (
    select 1
    from mensagens m
    join conversas c on c.id = m.conversa_id
    where c.contato_id = v_contato
      and m.tipo = 'bot'
      and trim(m.mensagem) = trim(p_mensagem)
      and m.enviada_em > now() - interval '2 minutes'
  ) then
    return null;
  end if;

  select c.id into v_conversa
  from conversas c
  where c.contato_id = v_contato
  order by c.iniciada_em desc
  limit 1;

  if v_conversa is null then
    return null;
  end if;

  insert into mensagens (conversa_id, tipo, mensagem, enviada_em)
  values (v_conversa, p_tipo, p_mensagem, least(coalesce(p_enviada_em, now()), now()));

  if p_tipo = 'usuario' then
    update contatos
       set ultima_interacao = now(),
           total_mensagens  = coalesce(total_mensagens, 0) + 1
     where id = v_contato;
  else
    update atendimento_estado
       set ultima_mensagem_em = now(), atualizado_em = now()
     where telefone = p_telefone and humano;
  end if;

  return v_conversa;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Permissões
--
-- O painel lê a fila (para mostrar "enviando..." e os erros) e enfileira pela
-- RPC. Escrever direto na tabela, não: assim o estado da fila só muda pelas
-- funções, que são as que mantêm atendimento_estado e conversas coerentes.
-- ---------------------------------------------------------------------------
alter table public.mensagens_saida enable row level security;

drop policy if exists admin_le_saida on public.mensagens_saida;
create policy admin_le_saida on public.mensagens_saida
  for select to authenticated using (true);

revoke all on public.mensagens_saida from anon, authenticated;
grant select on public.mensagens_saida to authenticated;

revoke execute on function public.painel_enviar_mensagem(uuid, text) from public, anon;
grant  execute on function public.painel_enviar_mensagem(uuid, text) to authenticated;

revoke execute on function public.painel_proximas_saidas(int)        from public, anon, authenticated;
revoke execute on function public.painel_confirmar_envio(uuid)       from public, anon, authenticated;
revoke execute on function public.painel_falhar_envio(uuid, text)    from public, anon, authenticated;
grant  execute on function public.painel_proximas_saidas(int)        to service_role;
grant  execute on function public.painel_confirmar_envio(uuid)       to service_role;
grant  execute on function public.painel_falhar_envio(uuid, text)    to service_role;

revoke execute on function public.registrar_mensagem_humana(text, text, text, timestamptz) from public, anon, authenticated;
grant  execute on function public.registrar_mensagem_humana(text, text, text, timestamptz) to service_role;
