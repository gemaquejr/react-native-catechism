begin;

create extension if not exists btree_gist with schema extensions;

alter table public.encontros
  add constraint encontros_dados_para_presenca_unicos
  unique (id, turma_id, data, inicio_em_minutos, fim_em_minutos);

create table public.presencas (
  encontro_id uuid not null,
  aluno_id uuid not null,
  turma_id uuid not null,
  data date not null,
  inicio_em_minutos integer not null,
  fim_em_minutos integer not null,

  primary key (encontro_id, aluno_id),

  foreign key (turma_id, aluno_id)
    references public.matriculas (turma_id, aluno_id) on delete cascade,

  foreign key (encontro_id, turma_id, data, inicio_em_minutos, fim_em_minutos)
    references public.encontros (id, turma_id, data, inicio_em_minutos, fim_em_minutos)
    on delete cascade,

  constraint presencas_sem_sobreposicao_entre_turmas
    exclude using gist (
      aluno_id with =,
      data with =,
      turma_id with <>,
      int4range(inicio_em_minutos, fim_em_minutos, '[)') with &&
    )
);

create index presencas_matricula_idx on public.presencas (turma_id, aluno_id);

alter table public.presencas enable row level security;

revoke all on table public.presencas from public, anon, authenticated;
grant select on table public.presencas to authenticated;

create policy "Contas consultam presencas dos encontros autorizados"
  on public.presencas
  for select to authenticated
  using (
    exists (
      select 1
      from public.encontros as encontro
      where encontro.id = presencas.encontro_id
    )
  );

create function public.definir_presenca(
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
    );

  if not found then
    raise exception 'Não foi possível acessar a chamada ou a matrícula.'
      using errcode = '42501';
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

revoke all on function public.definir_presenca(uuid, uuid, boolean)
  from public, anon, authenticated;

grant execute on function public.definir_presenca(uuid, uuid, boolean)
  to authenticated;

commit;