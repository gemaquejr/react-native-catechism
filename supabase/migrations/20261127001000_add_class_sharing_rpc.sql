begin;

create function public.compartilhar_turma(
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
  v_dono_id uuid;
  v_catequista_id uuid;
begin
  select turma.dono_id
  into v_dono_id
  from public.turmas as turma
  join public.perfis_acesso as perfil
    on perfil.usuario_id = v_usuario_id
  where turma.id = p_turma_id
    and perfil.status = 'aprovado'
    and (
      perfil.papel = 'administrador'
      or turma.dono_id = v_usuario_id
    );

  if not found then
    raise exception 'Você não tem permissão para compartilhar esta turma.'
      using errcode = '42501';
  end if;

  select perfil.usuario_id
  into v_catequista_id
  from public.perfis_acesso as perfil
  join auth.users as conta on conta.id = perfil.usuario_id
  where perfil.papel = 'catequista'
    and perfil.status = 'aprovado'
    and conta.email_confirmed_at is not null
    and lower(conta.email) = lower(btrim(p_email));

  if not found then
    raise exception 'Informe o e-mail de um catequista aprovado.'
      using errcode = '22023';
  end if;

  if v_catequista_id = v_dono_id then
    raise exception 'O dono já tem acesso à turma.'
      using errcode = '22023';
  end if;

  insert into public.turma_catequistas (usuario_id, turma_id)
  values (v_catequista_id, p_turma_id)
  on conflict (usuario_id, turma_id) do nothing;

  return found;
end;
$$;

revoke all on function public.compartilhar_turma(uuid, text)
  from public, anon, authenticated;

grant execute on function public.compartilhar_turma(uuid, text)
  to authenticated;

commit;