begin;

create table public.encontros (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas(id) on delete cascade,
  data date not null,
  inicio_em_minutos integer not null,
  fim_em_minutos integer not null,
  criado_em timestamptz not null default now(),

  constraint encontros_horario_valido check (
    inicio_em_minutos >= 0
    and fim_em_minutos <= 1440
    and inicio_em_minutos < fim_em_minutos
  ),

  constraint encontros_horario_unico
    unique (turma_id, data, inicio_em_minutos, fim_em_minutos)
);

alter table public.encontros enable row level security;

revoke all on table public.encontros from public, anon, authenticated;

grant select on table public.encontros to authenticated;

grant insert (turma_id, data, inicio_em_minutos, fim_em_minutos)
  on public.encontros to authenticated;

create policy "Contas aprovadas consultam encontros das turmas autorizadas"
  on public.encontros
  for select to authenticated
  using (
    exists (
      select 1
      from public.turmas as turma
      where turma.id = encontros.turma_id
    )
  );

create policy "Donos e administradores criam encontros"
  on public.encontros
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.turmas as turma
      join public.perfis_acesso as perfil
        on perfil.usuario_id = (select auth.uid())
      where turma.id = encontros.turma_id
        and perfil.status = 'aprovado'
        and (
          perfil.papel = 'administrador'
          or turma.dono_id = perfil.usuario_id
        )
    )
  );

commit;