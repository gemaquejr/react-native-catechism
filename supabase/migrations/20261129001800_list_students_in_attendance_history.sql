begin;

create function public.listar_alunos_frequencia(
  p_turma_id uuid,
  p_inicio date,
  p_fim_exclusivo date
)
returns table (id uuid, nome text)
language sql
stable
security invoker
set search_path = ''
as $$
  select aluno.id, aluno.nome
  from (
    select distinct on (registro.id) registro.id, registro.nome
    from public.encontros as e
    join public.chamadas_finalizadas as c on c.encontro_id = e.id
    cross join lateral jsonb_to_recordset(c.lista_alunos) as registro(id uuid, nome text)
    where e.turma_id = p_turma_id
      and e.data >= p_inicio
      and e.data < p_fim_exclusivo
    order by registro.id, e.data desc, e.inicio_em_minutos desc, e.id
  ) as aluno
  order by aluno.nome, aluno.id;
$$;

revoke all on function public.listar_alunos_frequencia(uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.listar_alunos_frequencia(uuid, date, date)
  to authenticated;

commit;