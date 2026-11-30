begin;

alter table public.encontros
  add column ultimo_do_ano boolean not null default false;

create unique index encontros_um_ultimo_por_turma_e_ano
  on public.encontros (turma_id, (extract(year from data)))
  where ultimo_do_ano;

create function public.definir_ultimo_encontro_do_ano(
  p_encontro_id uuid,
  p_marcar boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_turma uuid;
  v_data date;
begin
  if p_marcar is null then
    raise exception 'Informe se deseja marcar o encontro.' using errcode = '22023';
  end if;

  select e.turma_id, e.data into v_turma, v_data
  from public.encontros as e
  join public.turmas as t on t.id = e.turma_id
  join public.perfis_acesso as p on p.usuario_id = v_usuario
  where e.id = p_encontro_id
    and p.status = 'aprovado'
    and (p.papel = 'administrador' or t.dono_id = v_usuario)
  for update of t;

  if not found then
    raise exception 'Sua conta não pode alterar esta turma.' using errcode = '42501';
  end if;

  if p_marcar then
    if not exists (
      select 1 from public.chamadas_finalizadas as c where c.encontro_id = p_encontro_id
    ) then
      raise exception 'Finalize a chamada antes de marcar o último encontro.' using errcode = '55000';
    end if;

    update public.encontros
    set ultimo_do_ano = false
    where turma_id = v_turma
      and extract(year from data) = extract(year from v_data)
      and id <> p_encontro_id
      and ultimo_do_ano;
  end if;

  update public.encontros
  set ultimo_do_ano = p_marcar
  where id = p_encontro_id;
end;
$$;

revoke all on function public.definir_ultimo_encontro_do_ano(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.definir_ultimo_encontro_do_ano(uuid, boolean)
  to authenticated;

commit;