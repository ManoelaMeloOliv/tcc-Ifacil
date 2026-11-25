-- Corrige a exclusão de conversas pelo painel. A 0012 usava a coluna
-- perguntas_nao_respondidas.criada_em, que não existe em bancos onde a tabela
-- foi criada antes da 0004 ("column p.criada_em does not exist").
-- Agora a pergunta sem resposta é ligada à conversa pelo texto da mensagem do aluno.
-- Idempotente: pode rodar mais de uma vez.

create or replace function public.painel_excluir_conversas(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contatos uuid[];
  v_total    integer;
begin
  if auth.uid() is null then
    raise exception 'Acesso negado';
  end if;

  select array_agg(distinct c.contato_id) into v_contatos
  from conversas c where c.id = any(p_ids);

  if v_contatos is null then
    return 0;
  end if;

  -- Perguntas sem resposta que nasceram nessas conversas
  delete from perguntas_nao_respondidas p
   using conversas c
    join mensagens m on m.conversa_id = c.id and m.tipo = 'usuario'
   where c.id = any(p_ids)
     and p.contato_id = c.contato_id
     and trim(p.pergunta) = trim(m.mensagem);

  delete from conversas c where c.id = any(p_ids);
  get diagnostics v_total = row_count;

  -- Quem ainda tem conversa aguardando atendente continua como está
  update atendimento_estado e
     set humano = false, opcao = null, submenu = null, viu_resposta = false,
         ultima_mensagem_em = null, atualizado_em = now()
    from contatos ct
   where ct.id = any(v_contatos)
     and e.telefone = ct.whatsapp
     and not exists (select 1 from conversas c where c.contato_id = ct.id and c.status = 'encaminhada');

  delete from n8n_chat_histories h
   using contatos ct
   where ct.id = any(v_contatos)
     and split_part(h.session_id, '@', 1) = ct.whatsapp
     and not exists (select 1 from conversas c where c.contato_id = ct.id);

  delete from atendimento_estado e
   using contatos ct
   where ct.id = any(v_contatos)
     and e.telefone = ct.whatsapp
     and not exists (select 1 from conversas c where c.contato_id = ct.id);

  delete from perguntas_nao_respondidas p
   where p.contato_id = any(v_contatos)
     and not exists (select 1 from conversas c where c.contato_id = p.contato_id);

  delete from contatos ct
   where ct.id = any(v_contatos)
     and not exists (select 1 from conversas c where c.contato_id = ct.id);

  return v_total;
end;
$$;

revoke execute on function public.painel_excluir_conversas(uuid[]) from public, anon;
grant  execute on function public.painel_excluir_conversas(uuid[]) to authenticated;

notify pgrst, 'reload schema';
