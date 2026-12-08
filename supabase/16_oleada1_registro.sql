-- =====================================================================
-- Party Games App · Oleada 1 (T3): registro solo con las preguntas de los
-- juegos activos de la fiesta.
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere fases 1 a 11
--    (hasta 13_fase11_temas.sql).
--
-- Qué cambia:
--   · players.costume_answered: ¿el invitado ya dijo si viene disfrazado?
--     Los invitados que ya existen quedan como "ya respondieron".
--   · register_player: si "Mejor disfraz" no está activo, guarda sin disfraz
--     y marca la pregunta como pendiente; si "¿Quién es el personaje?" no
--     está activo, no guarda el dato curioso. Misma firma que antes.
--   · set_my_costume (nueva): el invitado responde la pregunta del disfraz
--     desde su menú cuando el anfitrión activa el juego.
--   · my_status: devuelve player.costume_answered.
-- =====================================================================

alter table public.players add column if not exists costume_answered boolean not null default true;

-- ¿Está activo este juego en la fiesta actual? (null = base vieja = todos activos,
-- igual que gameEnabled() de src/lib/games.js)
create or replace function public.party_game_on(p_game text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p_game = any(e.enabled_games) from events e where e.id = active_event_id()), true)
$$;

-- =====================================================================
-- ESTADO DEL INVITADO (parte de la versión de 11_fase10_multifiesta.sql)
-- =====================================================================
create or replace function public.my_status()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(
    (select json_build_object(
        'status',    d.status,
        'kind',      d.kind,
        'device_id', d.id,
        'is_owner',  is_owner(),
        'party',     party_json(),
        'player', json_build_object(
          'id', p.id, 'name', p.name, 'nickname', p.nickname,
          'has_costume', p.has_costume, 'costume', p.costume,
          'costume_answered', p.costume_answered,
          'is_admin', p.is_admin and d.status = 'approved'))
     from player_devices d
     join players p on p.id = d.player_id
     where d.auth_user_id = auth.uid()
       and p.event_id = active_event_id()
     limit 1),
    json_build_object('status', 'none', 'is_owner', is_owner(), 'party', party_json()))
$$;

-- =====================================================================
-- REGISTRO (parte de la versión de 11_fase10_multifiesta.sql)
-- =====================================================================
create or replace function public.register_player(
  p_name text,
  p_nickname text,
  p_has_costume boolean,
  p_costume text,
  p_fun_fact text,
  p_fun_fact_opt_in boolean
) returns json language plpgsql security definer set search_path = public as $$
declare
  v_event      uuid := active_event_id();
  v_player     uuid;
  v_costume_on boolean := party_game_on('costume');
  v_persona_on boolean := party_game_on('persona');
  v_has        boolean;
  v_fact       text;
  v_opt_in     boolean;
begin
  if auth.uid() is null then raise exception 'No hay sesión en este dispositivo'; end if;
  if v_event is null then raise exception 'Esta fiesta no existe. Revisa el enlace con tu anfitrión.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'El nombre es obligatorio'; end if;

  -- Sin "Mejor disfraz" activo no se pregunta: queda pendiente para cuando se active
  v_has := v_costume_on and coalesce(p_has_costume, false);
  if v_has and coalesce(trim(p_costume), '') = '' then
    raise exception 'Cuéntanos de qué vienes disfrazado';
  end if;
  if v_has and char_length(trim(p_costume)) > 80 then raise exception 'El disfraz admite máximo 80 caracteres'; end if;

  -- Sin "¿Quién es el personaje?" activo no se guarda el dato curioso
  v_fact   := case when v_persona_on then nullif(trim(p_fun_fact), '') end;
  v_opt_in := v_persona_on and coalesce(p_fun_fact_opt_in, false);
  if char_length(coalesce(v_fact, '')) > 200 then raise exception 'El dato curioso admite máximo 200 caracteres'; end if;

  if device_in_party() then raise exception 'Este dispositivo ya está registrado en esta fiesta'; end if;
  if exists (select 1 from players
             where event_id = v_event and lower(trim(name)) = lower(trim(p_name))) then
    raise exception 'Ya hay alguien con ese nombre. Si eres tú, usa "Ya tengo perfil"; si no, agrega tu apellido.';
  end if;

  insert into players (event_id, name, nickname, has_costume, costume, costume_answered)
  values (v_event, trim(p_name), nullif(trim(p_nickname), ''), v_has,
          case when v_has then nullif(trim(p_costume), '') end,
          v_costume_on)
  returning id into v_player;

  insert into player_secrets (player_id, fun_fact, fun_fact_opt_in)
  values (v_player, v_fact, v_opt_in);

  if v_opt_in and v_fact is not null then
    insert into persona_facts (event_id, player_id, text) values (v_event, v_player, v_fact);
  end if;

  insert into player_devices (player_id, auth_user_id, kind)
  values (v_player, auth.uid(), 'register');

  return my_status();
end $$;

-- =====================================================================
-- NUEVA: el invitado responde "¿Vienes disfrazado?" desde su menú
-- =====================================================================
create or replace function public.set_my_costume(p_has_costume boolean, p_costume text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_has    boolean := coalesce(p_has_costume, false);
begin
  if auth.uid() is null then raise exception 'No hay sesión en este dispositivo'; end if;
  if v_player is null then raise exception 'Tu celular no está aprobado'; end if;
  if not party_game_on('costume') then raise exception 'El juego Mejor disfraz no está activo en esta fiesta'; end if;
  if (select status from costume_contest where event_id = v_event) = 'closed' then
    raise exception 'La votación del disfraz ya cerró';
  end if;
  if v_has and coalesce(trim(p_costume), '') = '' then
    raise exception 'Cuéntanos de qué vienes disfrazado';
  end if;
  if v_has and char_length(trim(p_costume)) > 80 then raise exception 'El disfraz admite máximo 80 caracteres'; end if;

  update players
  set has_costume = v_has,
      costume = case when v_has then nullif(trim(p_costume), '') end,
      costume_answered = true
  where id = v_player and event_id = v_event;

  return my_status();
end $$;

revoke execute on function public.party_game_on(text) from public;
grant execute on function
  public.party_game_on(text), public.my_status(),
  public.register_player(text, text, boolean, text, text, boolean),
  public.set_my_costume(boolean, text)
to anon, authenticated;
