begin;

create function public.listar_frequencia_aluno(
  p_turma_id uuid,
  p_aluno_id uuid,
  p_inicio date,
  p_fim_exclusivo date
)
returns table (
  encontro_id uuid,
  data date,
  inicio_em_minutos integer,
  fim_em_minutos integer,
  presente boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.data, e.inicio_em_minutos, e.fim_em_minutos, registro.presente
  from public.encontros as e
  join public.chamadas_finalizadas as c on c.encontro_id = e.id
  cross join lateral jsonb_to_recordset(c.lista_alunos)
    as registro(id uuid, presente boolean)
  where e.turma_id = p_turma_id
    and e.data >= p_inicio
    and e.data < p_fim_exclusivo
    and registro.id = p_aluno_id
  order by e.data, e.inicio_em_minutos, e.id;
$$;

revoke all on function public.listar_frequencia_aluno(uuid, uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.listar_frequencia_aluno(uuid, uuid, date, date)
  to authenticated;

commit;