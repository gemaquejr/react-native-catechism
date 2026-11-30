begin;

alter table public.chamadas_finalizadas
  add column lista_alunos jsonb;

create or replace function public.finalizar_chamada(p_encontro_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_encontro public.encontros%rowtype;
begin
  select encontro.*
  into v_encontro
  from public.encontros as encontro
  join public.turmas as turma on turma.id = encontro.turma_id
  join public.perfis_acesso as perfil on perfil.usuario_id = v_usuario_id
  where encontro.id = p_encontro_id
    and perfil.status = 'aprovado'
    and (
      perfil.papel = 'administrador'
      or turma.dono_id = v_usuario_id
      or exists (
        select 1
        from public.turma_catequistas as vinculo
        where vinculo.turma_id = turma.id
          and vinculo.usuario_id = v_usuario_id
      )
    )
  for update of encontro;

  if not found then
    raise exception 'Não foi possível acessar a chamada.'
      using errcode = '42501';
  end if;


  insert into public.chamadas_finalizadas (encontro_id, total_matriculados, total_presentes, lista_alunos)
  select v_encontro.id, count(*)::integer, count(presenca.aluno_id)::integer,
    coalesce(jsonb_agg(jsonb_build_object(
      'id', aluno.id, 'nome', aluno.nome, 'presente', presenca.aluno_id is not null
    ) order by aluno.nome, aluno.id), '[]'::jsonb)
  from public.matriculas as matricula
  join public.alunos as aluno on aluno.id = matricula.aluno_id
  left join public.presencas as presenca
    on presenca.encontro_id = v_encontro.id and presenca.aluno_id = matricula.aluno_id
  where matricula.turma_id = v_encontro.turma_id
  on conflict (encontro_id) do nothing;
end;
$$;

commit;