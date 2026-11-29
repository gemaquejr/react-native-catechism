begin;

create table public.chamadas_finalizadas (
  encontro_id uuid primary key references public.encontros(id) on delete cascade,
  total_matriculados integer not null check (total_matriculados >= 0),
  total_presentes integer not null check (total_presentes between 0 and total_matriculados),
  finalizada_em timestamptz not null default now()
);

alter table public.chamadas_finalizadas enable row level security;
revoke all on public.chamadas_finalizadas from public, anon, authenticated;
grant select on public.chamadas_finalizadas to authenticated;

create policy "Contas consultam chamadas finalizadas autorizadas"
  on public.chamadas_finalizadas for select to authenticated
  using (
    exists (
      select 1 from public.encontros as encontro
      where encontro.id = chamadas_finalizadas.encontro_id
    )
  );

create or replace function public.definir_presenca(
  p_encontro_id uuid,
  p_aluno_id uuid,
  p_presente boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_encontro public.encontros%rowtype;
begin
  if p_presente is null then
    raise exception 'Informe se o aluno está presente.'
      using errcode = '22023';
  end if;

  select encontro.*
  into v_encontro
  from public.encontros as encontro
  join public.turmas as turma on turma.id = encontro.turma_id
  join public.perfis_acesso as perfil on perfil.usuario_id = v_usuario_id
  join public.matriculas as matricula
    on matricula.turma_id = turma.id and matricula.aluno_id = p_aluno_id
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
    raise exception 'Não foi possível acessar a chamada ou a matrícula.'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.chamadas_finalizadas where encontro_id = p_encontro_id
  ) then
    raise exception 'Esta chamada já foi finalizada.' using errcode = '55000';
  end if;

  if p_presente then
    begin
      insert into public.presencas (
        encontro_id, aluno_id, turma_id, data,
        inicio_em_minutos, fim_em_minutos
      )
      values (
        v_encontro.id, p_aluno_id, v_encontro.turma_id, v_encontro.data,
        v_encontro.inicio_em_minutos, v_encontro.fim_em_minutos
      )
      on conflict (encontro_id, aluno_id) do nothing;
    exception
      when exclusion_violation then
        raise exception 'O aluno já tem presença em outra turma em um horário sobreposto.'
          using errcode = '23P01';
    end;
  else
    delete from public.presencas
    where encontro_id = p_encontro_id and aluno_id = p_aluno_id;
  end if;

  return p_presente;
end;
$$;


create function public.finalizar_chamada(p_encontro_id uuid)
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


  insert into public.chamadas_finalizadas (encontro_id, total_matriculados, total_presentes)
  select v_encontro.id, count(*)::integer, count(presenca.aluno_id)::integer
  from public.matriculas as matricula
  left join public.presencas as presenca
    on presenca.encontro_id = v_encontro.id and presenca.aluno_id = matricula.aluno_id
  where matricula.turma_id = v_encontro.turma_id
  on conflict (encontro_id) do nothing;
end;
$$;

revoke all on function public.finalizar_chamada(uuid) from public, anon, authenticated;
grant execute on function public.finalizar_chamada(uuid) to authenticated;

commit;