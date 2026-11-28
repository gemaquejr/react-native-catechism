begin;

create function public.retirar_acesso_turma(
  p_turma_id uuid,
  p_email text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
begin
  if not exists (
    select 1
    from public.turmas as turma
    join public.perfis_acesso as perfil
      on perfil.usuario_id = v_usuario_id
    where turma.id = p_turma_id
      and perfil.status = 'aprovado'
      and (
        perfil.papel = 'administrador'
        or turma.dono_id = v_usuario_id
      )
  ) then
    raise exception 'Você não tem permissão para retirar acesso a esta turma.'
      using errcode = '42501';
  end if;

  delete from public.turma_catequistas as vinculo
  using auth.users as conta
  where vinculo.turma_id = p_turma_id
    and vinculo.usuario_id = conta.id
    and lower(conta.email) = lower(btrim(p_email));

  return found;
end;
$$;

revoke all on function public.retirar_acesso_turma(uuid, text)
  from public, anon, authenticated;

grant execute on function public.retirar_acesso_turma(uuid, text)
  to authenticated;

commit;