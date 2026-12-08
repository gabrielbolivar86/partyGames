-- =====================================================================
-- Party Games App · Oleada 1 · T4: Hombre Lobo
--   T4.1 "No linchar a nadie" en la votación
--   T4.2 La manada ve a quién elige cada lobo y quién moriría
--   T4.3 Bruja / Yatiri: nombre configurable y ciclo de 3 noches
--   T4.4 Arreglo: el cazador que también era alcalde elige sucesor
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere fases 1 a 11
--    (hasta 13_fase11_temas.sql). Si vuelves a correr 08 o 09, corre este después.
--
-- Funciones que reemplaza (misma firma y mismo tipo de retorno):
--   wolf_role_name (pasa de immutable a stable), wolf_set_config, wolf_act, wolf_my_view,
--   wolf_narrator_view, wolf_resolve_night, wolf_advance.
-- Función nueva: wolf_witch_name() (nombre visible del rol bruja en la fiesta actual).
-- No cambian: wolf_victim (regla de la manada), wolf_players_public (el "voted" de la TV ya
-- cuenta el voto "No linchar", porque es una fila kind = 'vote'), wolf_after_deaths y get_my_games
-- (wolf_my_view sigue devolviendo en 'action' el deber que falta, así "¡Te toca!" sigue bien).
-- Las columnas wolf_seats.heal_left / kill_left quedan sin uso (no se borran).
-- =====================================================================


-- =====================================================================
-- T4.3 · NOMBRE DEL ROL BRUJA (Bruja | Yatiri)
-- =====================================================================

-- Nombre elegido para la bruja en la partida de esta fiesta (wolf_state.config.witch_name)
create or replace function public.wolf_witch_name()
returns text language sql stable security definer set search_path = public as $$
  select case when (select config->>'witch_name' from wolf_state where event_id = active_event_id()) = 'Yatiri'
              then 'Yatiri' else 'Bruja' end
$$;

-- Antes era immutable; ahora lee el nombre de la bruja de la partida (no se usa en índices ni columnas)
create or replace function public.wolf_role_name(p_role text)
returns text language sql stable security definer set search_path = public as $$
  select case p_role when 'lobo' then 'Lobo' when 'aldeano' then 'Aldeano' when 'vidente' then 'Vidente'
                     when 'bruja' then wolf_witch_name() when 'cazador' then 'Cazador' else coalesce(p_role, '?') end
$$;

-- Configuración (tiempos, alcalde, baraja pública, nombre de la bruja).
-- El narrador puede cambiar todo; el admin solo el nombre de la bruja (desde 🐺 Lobo).
create or replace function public.wolf_set_config(p_config jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cfg    jsonb := coalesce(p_config, '{}'::jsonb) - 'deck';
  v_status text;
  v_old    text;
begin
  if not wolf_is_narrator() then
    if not is_admin() then raise exception 'Solo el narrador'; end if;
    v_cfg := case when v_cfg ? 'witch_name' then jsonb_build_object('witch_name', v_cfg->'witch_name') else '{}'::jsonb end;
  end if;
  if not exists (select 1 from wolf_state where event_id = active_event_id()) then perform ensure_event_rows(); end if;
  select status, config->>'witch_name' into v_status, v_old from wolf_state where event_id = active_event_id();
  if v_cfg ? 'witch_name' then
    if coalesce(v_cfg->>'witch_name', '') not in ('Bruja', 'Yatiri') then
      raise exception 'Nombre inválido: elige Bruja o Yatiri';
    end if;
    if v_status = 'playing' and (v_cfg->>'witch_name') is distinct from coalesce(v_old, 'Bruja') then
      raise exception 'No se puede cambiar el nombre con la partida en curso';
    end if;
  end if;
  update wolf_state set config = config || v_cfg where event_id = active_event_id();
  perform wolf_bump();
end $$;


-- =====================================================================
-- ACCIONES DEL JUGADOR
--   T4.1 p_kind = 'vote_skip' → fila kind = 'vote' con target_id null ("No linchar")
--   T4.3 bruja sin límite de pociones; en noches de "solo una" guardar una borra la otra
--   T4.4 deberes: el sucesor no puede ser a quien disparas
-- =====================================================================
create or replace function public.wolf_act(p_kind text, p_target uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_player  uuid := current_player_id();
  v_s       wolf_state%rowtype;
  v_me      wolf_seats%rowtype;
  v_t       wolf_seats%rowtype;
  v_ok      boolean := false;
  v_target  uuid := case when p_kind = 'vote_skip' then null else p_target end;
  v_both    boolean;
  v_victim  uuid;
  v_other   text;
  v_switched text;
  v_dropped boolean := false;
begin
  if v_player is null then raise exception 'Tu celular no está aprobado'; end if;
  select * into v_s from wolf_state where event_id = active_event_id();
  select * into v_me from wolf_seats where game_id = v_s.game_id and player_id = v_player;
  if v_s.status <> 'playing' or v_me.player_id is null then return json_build_object('ok', false, 'error', 'No estás en la partida'); end if;
  if is_away(v_player) then
    return json_build_object('ok', false, 'error', 'Estás ausente ⏸. Toca "Ya volví" para seguir jugando.');
  end if;
  if v_target is not null then
    select * into v_t from wolf_seats where game_id = v_s.game_id and player_id = v_target;
    if v_t.player_id is null then return json_build_object('ok', false, 'error', 'Jugador inválido'); end if;
    if is_away(v_target) then return json_build_object('ok', false, 'error', 'Esa persona está ausente ⏸'); end if;
  end if;

  -- Deberes de muertos (cazador / alcalde; pueden ser los dos a la vez)
  if v_s.phase = 'duty' then
    v_ok := (p_kind = 'shoot' and v_me.duty_hunter) or (p_kind = 'successor' and v_me.duty_mayor);
    if not v_ok then return json_build_object('ok', false, 'error', 'No tienes nada que hacer ahora'); end if;
    if v_target is not null and (not v_t.alive or v_target = v_player) then
      return json_build_object('ok', false, 'error', 'Elige a alguien vivo');
    end if;
    if p_kind = 'successor' and v_target is not null and exists (
         select 1 from wolf_actions where game_id = v_s.game_id and seq = v_s.seq and kind = 'shoot'
         and actor_id = v_player and target_id = v_target) then
      return json_build_object('ok', false, 'error', 'Esa persona recibirá tu disparo: elige a otro sucesor');
    end if;
  else
    if not v_me.alive then return json_build_object('ok', false, 'error', 'Estás muerto 💀'); end if;
    if v_target is not null and not v_t.alive then return json_build_object('ok', false, 'error', 'Esa persona está muerta'); end if;

    if v_s.phase = 'night' then
      if p_kind = 'wolf' and v_me.role = 'lobo' then
        v_ok := v_target is null or v_t.role <> 'lobo';
        if not v_ok then return json_build_object('ok', false, 'error', 'No puedes atacar a otro lobo'); end if;
      elsif p_kind = 'seer' and v_me.role = 'vidente' then
        if exists (select 1 from wolf_actions where game_id = v_s.game_id and seq = v_s.seq and kind = 'seer' and actor_id = v_player) then
          return json_build_object('ok', false, 'error', 'Ya usaste tu visión esta noche');
        end if;
        v_ok := v_target is not null and v_target <> v_player;
      elsif p_kind = 'suspect' and v_me.role not in ('lobo', 'vidente') then
        v_ok := v_target is null or v_target <> v_player;
      end if;
    elsif v_s.phase = 'night_witch' and v_me.role = 'bruja' then
      if p_kind = 'heal' then
        v_victim := wolf_victim(v_s.game_id, v_s.night_seq);
        v_ok := v_target is null or (v_victim is not null and v_target = v_victim);
        if not v_ok then return json_build_object('ok', false, 'error', 'Solo puedes salvar a la víctima de los lobos'); end if;
      elsif p_kind = 'poison' then
        v_ok := v_target is null or v_target <> v_player;
        if not v_ok then return json_build_object('ok', false, 'error', 'No puedes envenenarte a ti misma'); end if;
      end if;
    elsif v_s.phase = 'mayor' and p_kind = 'mayor' then
      v_ok := true;
    elsif v_s.phase = 'vote' and p_kind = 'vote_skip' then
      v_ok := true;                                       -- 🙅 No linchar a nadie
    elsif v_s.phase = 'vote' and p_kind = 'vote' then
      v_ok := v_target is null or v_target <> v_player;   -- autovoto: igual que antes
    end if;
  end if;

  if not v_ok then return json_build_object('ok', false, 'error', 'No puedes hacer eso ahora'); end if;

  if p_kind = 'vote_skip' then
    insert into wolf_actions (event_id, game_id, seq, kind, actor_id, target_id)
    values (v_s.event_id, v_s.game_id, v_s.seq, 'vote', v_player, null)
    on conflict (game_id, seq, kind, actor_id) do update set target_id = null, created_at = now();
  elsif v_target is null then
    delete from wolf_actions where game_id = v_s.game_id and seq = v_s.seq and kind = p_kind and actor_id = v_player;
  else
    insert into wolf_actions (event_id, game_id, seq, kind, actor_id, target_id)
    values (v_s.event_id, v_s.game_id, v_s.seq, p_kind, v_player, v_target)
    on conflict (game_id, seq, kind, actor_id) do update set target_id = excluded.target_id, created_at = now();

    -- Bruja en noche de "solo una": elegir una acción borra la otra
    if v_s.phase = 'night_witch' and p_kind in ('heal', 'poison') then
      v_both := ((v_s.night_no - 1) % 3 = 0);
      if not v_both then
        v_other := case when p_kind = 'heal' then 'poison' else 'heal' end;
        delete from wolf_actions where game_id = v_s.game_id and seq = v_s.seq and kind = v_other and actor_id = v_player;
        if found then v_switched := p_kind; end if;
      end if;
    end if;

    -- Cazador: si dispara a quien había elegido como sucesor, se borra esa elección
    if v_s.phase = 'duty' and p_kind = 'shoot' then
      delete from wolf_actions where game_id = v_s.game_id and seq = v_s.seq and kind = 'successor'
        and actor_id = v_player and target_id = v_target;
      v_dropped := found;
    end if;
  end if;
  perform wolf_bump();
  return json_build_object('ok', true,
    'seen_role', case when p_kind = 'seer' then wolf_role_name(v_t.role) end,
    'switched', v_switched,
    'successor_cleared', v_dropped);
end $$;


-- =====================================================================
-- VISTA DEL JUGADOR
--   T4.1 my_choice.vote = 'skip' si votó "No linchar"
--   T4.2 extra.pack_* (conteo de la manada, quién moriría, estado del acuerdo)
--   T4.3 extra.witch con el ciclo; extra.cycle (resumen) reemplaza a extra.potions; witch_name
--   T4.4 duties = deberes del muerto (['shoot', 'successor']); action = el primero que falta
-- =====================================================================
create or replace function public.wolf_my_view()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_player  uuid := current_player_id();
  v_s       wolf_state%rowtype;
  v_me      wolf_seats%rowtype;
  v_n       integer;
  v_left    uuid;
  v_right   uuid;
  v_kind    text;
  v_duties  text[] := '{}';
  v_extra   json;
  -- manada
  v_wolves  integer;
  v_voted   integer;
  v_targets integer;
  v_topn    integer;
  v_ties    integer;
  v_tally   json;
  v_tied    json;
  v_waiting json;
  v_leader  uuid;
  v_pstatus text;
  -- bruja
  v_cn      integer;
  v_cyc     integer;
  v_cycle   json;
  v_heal    uuid;
  v_poison  uuid;
begin
  select * into v_s from wolf_state where event_id = active_event_id();
  if v_s.status is null or v_s.status = 'none' then return json_build_object('status', 'none'); end if;
  select * into v_me from wolf_seats where game_id = v_s.game_id and player_id = v_player;

  if v_me.seat is not null then
    select count(*) into v_n from wolf_seats where game_id = v_s.game_id;
    select player_id into v_left from wolf_seats where game_id = v_s.game_id and seat = case when v_me.seat = 1 then v_n else v_me.seat - 1 end;
    select player_id into v_right from wolf_seats where game_id = v_s.game_id and seat = case when v_me.seat = v_n then 1 else v_me.seat + 1 end;
  end if;

  if v_s.status = 'playing' and v_me.player_id is not null then
    if is_away(v_player) then
      v_kind := null;
    elsif v_s.phase = 'duty' then
      if v_me.duty_hunter then v_duties := array_append(v_duties, 'shoot'); end if;
      if v_me.duty_mayor then v_duties := array_append(v_duties, 'successor'); end if;
      -- 'action' = el primer deber sin elegir (get_my_games marca "¡Te toca!" mientras falte alguno)
      select u.d into v_kind from unnest(v_duties) with ordinality as u(d, i)
      where not exists (select 1 from wolf_actions a where a.game_id = v_s.game_id and a.seq = v_s.seq
                        and a.kind = u.d and a.actor_id = v_player)
      order by u.i limit 1;
      if v_kind is null then v_kind := v_duties[1]; end if;
    elsif v_me.alive then
      v_kind := case
        when v_s.phase = 'night' and v_me.role = 'lobo' then 'wolf'
        when v_s.phase = 'night' and v_me.role = 'vidente' then 'seer'
        when v_s.phase = 'night' then 'suspect'
        when v_s.phase = 'night_witch' and v_me.role = 'bruja' then 'witch'
        when v_s.phase = 'mayor' then 'mayor'
        when v_s.phase = 'vote' then 'vote'
      end;
    end if;

    -- 🐺 Manada: quién eligió a quién y quién moriría ahora mismo (misma regla que wolf_victim)
    if v_me.role = 'lobo' and v_s.phase = 'night' then
      select count(*) into v_wolves
      from wolf_seats s join players p on p.id = s.player_id
      where s.game_id = v_s.game_id and s.role = 'lobo' and s.alive and not p.away;

      with votes as (
        select a.actor_id, a.target_id from wolf_actions a
        join wolf_seats s on s.game_id = a.game_id and s.player_id = a.actor_id and s.alive and s.role = 'lobo'
        join wolf_seats t on t.game_id = a.game_id and t.player_id = a.target_id and t.alive
        where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'wolf'),
      tally as (
        select target_id, count(*)::int as n, json_agg(pname(actor_id) order by pname(actor_id)) as wolves
        from votes group by target_id)
      select coalesce(json_agg(json_build_object('id', target_id, 'name', pname(target_id), 'votes', n, 'wolves', wolves)
                               order by n desc, pname(target_id)), '[]'::json),
             coalesce(max(n), 0), count(*), (select count(*) from votes),
             count(*) filter (where n = (select max(n) from tally)),
             coalesce(json_agg(pname(target_id) order by pname(target_id)) filter (where n = (select max(n) from tally)), '[]'::json)
      into v_tally, v_topn, v_targets, v_voted, v_ties, v_tied
      from tally;

      select coalesce(json_agg(pname(s.player_id) order by pname(s.player_id)), '[]'::json) into v_waiting
      from wolf_seats s join players p on p.id = s.player_id
      where s.game_id = v_s.game_id and s.role = 'lobo' and s.alive and not p.away
        and not exists (select 1 from wolf_actions a
                        join wolf_seats t on t.game_id = a.game_id and t.player_id = a.target_id and t.alive
                        where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'wolf' and a.actor_id = s.player_id);

      v_leader := wolf_victim(v_s.game_id, v_s.seq);
      v_pstatus := case
        when v_targets = 0 or v_voted < v_wolves then 'waiting'
        when v_targets = 1 then 'agreed'
        when v_ties > 1 then 'tie'
        else 'split' end;
    end if;

    -- 🧪 Bruja: ciclo de 3 noches (noche 1 del ciclo: salvar y envenenar; noches 2 y 3: solo una)
    if v_me.role = 'bruja' then
      v_cn := case when v_s.phase in ('night', 'night_witch') then greatest(v_s.night_no, 1) else v_s.night_no + 1 end;
      v_cyc := ((v_cn - 1) % 3) + 1;
      v_cycle := json_build_object('night', v_cn, 'both_allowed', v_cyc = 1, 'cycle_night', v_cyc,
                                   'next_both_night', v_cn + 4 - v_cyc);
      if v_s.phase = 'night_witch' then
        select target_id into v_heal from wolf_actions
        where game_id = v_s.game_id and seq = v_s.seq and kind = 'heal' and actor_id = v_player;
        select target_id into v_poison from wolf_actions
        where game_id = v_s.game_id and seq = v_s.seq and kind = 'poison' and actor_id = v_player;
      end if;
    end if;

    v_extra := json_build_object(
      'pack', case when v_me.role = 'lobo' then
                (select json_agg(json_build_object('name', pname(s.player_id), 'alive', s.alive,
                   'choice_id', c.target_id, 'choice', pname(c.target_id)) order by s.seat)
                 from wolf_seats s
                 left join wolf_actions c on v_s.phase = 'night' and c.game_id = s.game_id and c.seq = v_s.seq
                                         and c.kind = 'wolf' and c.actor_id = s.player_id
                 where s.game_id = v_s.game_id and s.role = 'lobo' and s.player_id <> v_player) end,
      'pack_tally', v_tally,
      'pack_leader', case when v_leader is not null then json_build_object('id', v_leader, 'name', pname(v_leader)) end,
      'pack_leader_votes', case when v_pstatus is not null then v_topn end,
      'pack_size', v_wolves,
      'pack_status', v_pstatus,
      'pack_waiting', case when v_pstatus is not null then v_waiting end,
      'pack_tied', case when v_pstatus = 'tie' then v_tied end,
      'visions', case when v_me.role = 'vidente' then
                   (select json_agg(json_build_object('name', pname(a.target_id), 'role', wolf_role_name(t.role)) order by a.seq)
                    from wolf_actions a join wolf_seats t on t.game_id = a.game_id and t.player_id = a.target_id
                    where a.game_id = v_s.game_id and a.kind = 'seer' and a.actor_id = v_player) end,
      'witch', case when v_me.role = 'bruja' and v_s.phase = 'night_witch' then
                 json_build_object('victim', pname(wolf_victim(v_s.game_id, v_s.night_seq)),
                                   'victim_id', wolf_victim(v_s.game_id, v_s.night_seq),
                                   'both_allowed', v_cyc = 1, 'cycle_night', v_cyc,
                                   'next_both_night', v_cn + 4 - v_cyc,
                                   'choice', json_build_object('heal', v_heal, 'heal_name', pname(v_heal),
                                                               'poison', v_poison, 'poison_name', pname(v_poison))) end,
      'cycle', v_cycle
    );
  end if;

  return json_build_object(
    'status', v_s.status, 'phase', v_s.phase, 'night_no', v_s.night_no, 'day_no', v_s.day_no,
    'ends_at', v_s.ends_at, 'now', now(),
    'me', v_player,
    'away', is_away(v_player),
    'is_narrator', v_s.narrator_id = v_player,
    'narrator', pname(v_s.narrator_id),
    'joined', v_me.player_id is not null,
    'joined_count', (select count(*) from wolf_seats where game_id = v_s.game_id),
    'role', v_me.role, 'alive', v_me.alive, 'card_seen', v_me.card_seen, 'is_mayor', v_me.is_mayor,
    'death_text', v_me.death_text,
    'neighbors', case when v_left is not null then json_build_array(pname(v_left), pname(v_right)) end,
    'action', v_kind,
    'duties', case when v_s.phase = 'duty' and v_kind is not null then to_json(v_duties) end,
    'my_choice', (select json_object_agg(a.kind, case when a.kind = 'vote' and a.target_id is null then 'skip'
                                                      else a.target_id::text end)
                  from wolf_actions a
                  where a.game_id = v_s.game_id and a.seq = v_s.seq and a.actor_id = v_player),
    'extra', v_extra,
    'witch_name', wolf_witch_name(),
    'players', wolf_players_public(v_s.game_id, false, 0, ''),
    'deck', v_s.deck,
    'last_result', v_s.last_result,
    'winner', v_s.winner
  );
end $$;


-- =====================================================================
-- VISTA DEL NARRADOR
--   T4.1 acciones con 'skip' (No linchar)
--   T4.2 'pack': a quién eligió cada lobo vivo (en la noche)
--   T4.3 witch_name y witch_cycle (tipo de noche)
--   T4.4 seats[].duty_missing: deberes que faltan
-- =====================================================================
create or replace function public.wolf_narrator_view()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_s   wolf_state%rowtype;
  v_cn  integer;
  v_cyc integer;
begin
  if not wolf_is_narrator() then raise exception 'Solo el narrador'; end if;
  select * into v_s from wolf_state where event_id = active_event_id();
  v_cn := case when v_s.phase in ('night', 'night_witch') then greatest(v_s.night_no, 1) else v_s.night_no + 1 end;
  v_cyc := ((v_cn - 1) % 3) + 1;
  return json_build_object(
    'status', v_s.status, 'phase', v_s.phase, 'night_no', v_s.night_no, 'day_no', v_s.day_no,
    'ends_at', v_s.ends_at, 'now', now(), 'config', v_s.config, 'winner', v_s.winner, 'last_result', v_s.last_result,
    'witch_name', wolf_witch_name(),
    'witch_cycle', json_build_object('night', v_cn, 'both_allowed', v_cyc = 1, 'cycle_night', v_cyc,
                                     'next_both_night', v_cn + 4 - v_cyc),
    'seats', (select coalesce(json_agg(json_build_object(
                'id', s.player_id, 'name', pname(s.player_id), 'seat', s.seat, 'role', s.role, 'alive', s.alive,
                'away', p.away,
                'seen', s.card_seen, 'mayor', s.is_mayor, 'duty_hunter', s.duty_hunter, 'duty_mayor', s.duty_mayor,
                'heal_left', s.heal_left, 'kill_left', s.kill_left,
                'duty_missing', case when v_s.phase = 'duty' then
                  (select coalesce(json_agg(d), '[]'::json)
                   from unnest(array_remove(array[case when s.duty_hunter then 'shoot' end,
                                                  case when s.duty_mayor then 'successor' end], null)) as d
                   where not exists (select 1 from wolf_actions a where a.game_id = s.game_id and a.seq = v_s.seq
                                     and a.kind = d and a.actor_id = s.player_id)) end,
                'acted', exists (select 1 from wolf_actions a where a.game_id = s.game_id and a.seq = v_s.seq and a.actor_id = s.player_id))
              order by s.seat nulls last, s.joined_at), '[]'::json)
              from wolf_seats s join players p on p.id = s.player_id where s.game_id = v_s.game_id),
    'benched', wolf_benched_json(),
    'actions', (select coalesce(json_agg(json_build_object('kind', a.kind, 'actor', pname(a.actor_id),
                  'target', case when a.kind = 'vote' and a.target_id is null then '🙅 No linchar' else pname(a.target_id) end,
                  'skip', a.kind = 'vote' and a.target_id is null)), '[]'::json)
                from wolf_actions a where a.game_id = v_s.game_id and a.seq = v_s.seq),
    'pack', case when v_s.phase = 'night' then
              (select coalesce(json_agg(json_build_object('name', pname(s.player_id), 'away', p.away,
                        'choice', (select pname(a.target_id) from wolf_actions a where a.game_id = s.game_id and a.seq = v_s.seq
                                   and a.kind = 'wolf' and a.actor_id = s.player_id)) order by s.seat), '[]'::json)
               from wolf_seats s join players p on p.id = s.player_id
               where s.game_id = v_s.game_id and s.role = 'lobo' and s.alive) end,
    'victim', case when v_s.phase in ('night', 'night_witch') then pname(wolf_victim(v_s.game_id, v_s.night_seq)) end,
    'witch_actions', case when v_s.phase = 'night_witch' then
                       (select json_agg(json_build_object('kind', a.kind, 'target', pname(a.target_id)) order by a.created_at)
                        from wolf_actions a where a.game_id = v_s.game_id and a.seq = v_s.seq) end
  );
end $$;


-- =====================================================================
-- T4.3 · RESOLVER LA NOCHE (pociones sin límite, según el ciclo)
-- =====================================================================
create or replace function public.wolf_resolve_night()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s       wolf_state%rowtype;
  v_victim  uuid;
  v_witch   wolf_seats%rowtype;
  v_both    boolean;
  v_heal    uuid;
  v_heal_at timestamptz;
  v_healed  boolean := false;
  v_poison  uuid;
  v_pois_at timestamptz;
  v_before  uuid[];
  v_deaths  json;
begin
  -- Solo la llama wolf_advance (que ya verifica al narrador); nadie más puede resolver la noche
  if not wolf_is_narrator() then raise exception 'Solo el narrador'; end if;
  select * into v_s from wolf_state where event_id = active_event_id();
  v_victim := wolf_victim(v_s.game_id, v_s.night_seq);
  v_both := ((v_s.night_no - 1) % 3 = 0);
  select * into v_witch from wolf_seats where game_id = v_s.game_id and role = 'bruja' and alive limit 1;
  if v_witch.player_id is not null and v_s.phase = 'night_witch' then
    select target_id, created_at into v_heal, v_heal_at from wolf_actions
    where game_id = v_s.game_id and seq = v_s.seq and kind = 'heal' and actor_id = v_witch.player_id;
    select target_id, created_at into v_poison, v_pois_at from wolf_actions
    where game_id = v_s.game_id and seq = v_s.seq and kind = 'poison' and actor_id = v_witch.player_id;
    v_healed := v_victim is not null and v_heal is not null and v_heal = v_victim;
    -- Noche de "solo una": si por una carrera quedaron las dos, gana la más reciente
    if not v_both and v_healed and v_poison is not null then
      if v_heal_at >= v_pois_at then v_poison := null; else v_healed := false; end if;
    end if;
  end if;

  select array_agg(player_id) into v_before from wolf_seats where game_id = v_s.game_id and alive;
  if v_victim is not null and not v_healed then
    perform wolf_kill(v_s.game_id, v_victim, 'Atacado por los lobos (noche ' || v_s.night_no || ')');
  end if;
  if v_poison is not null then
    perform wolf_kill(v_s.game_id, v_poison, 'Envenenado (noche ' || v_s.night_no || ')');
  end if;

  select coalesce(json_agg(json_build_object('name', pname(player_id), 'role', wolf_role_name(role))), '[]'::json)
  into v_deaths from wolf_seats where game_id = v_s.game_id and not alive and player_id = any(v_before);

  update wolf_state set day_no = night_no,
    last_result = json_build_object('type', 'night', 'night', v_s.night_no, 'deaths', v_deaths)
  where event_id = v_s.event_id;
  perform wolf_after_deaths('dawn');
end $$;


-- =====================================================================
-- SIGUIENTE FASE
--   T4.1 votación: "No linchar" cuenta como un voto más (alcalde ×2); si gana o empata, nadie muere
--   T4.3 noche → turno de la bruja siempre que esté viva
--   T4.4 deberes: primero el disparo, después el sucesor (un sucesor muerto por el disparo no vale)
-- =====================================================================
create or replace function public.wolf_advance()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s       wolf_state%rowtype;
  v_top     uuid;
  v_topn    numeric;
  v_skipn   numeric;
  v_ties    integer;
  v_votes   json;
  v_before  uuid[];
  v_duty    uuid[];
  v_deaths  jsonb;
  v_prev    jsonb;
  v_succ    uuid;
  v_new     uuid;
  v_sdead   text;
  v_mduty   boolean := false;
  r         record;
begin
  if not wolf_is_narrator() then raise exception 'Solo el narrador'; end if;
  select * into v_s from wolf_state where event_id = active_event_id() for update;
  if v_s.status <> 'playing' then raise exception 'No hay partida en juego'; end if;

  if v_s.phase = 'dealt' then
    perform wolf_after_deaths('night');

  elsif v_s.phase = 'night' then
    if exists (select 1 from wolf_seats where game_id = v_s.game_id and role = 'bruja' and alive) then
      update wolf_state set phase = 'night_witch', seq = seq + 1,
        ends_at = now() + make_interval(secs => coalesce((config->>'witch')::int, 30))
      where event_id = v_s.event_id;
    else
      perform wolf_resolve_night();
    end if;

  elsif v_s.phase = 'night_witch' then
    perform wolf_resolve_night();

  elsif v_s.phase = 'dawn' then
    if v_s.day_no = 1 and coalesce((v_s.config->>'mayor')::boolean, true)
       and not exists (select 1 from wolf_seats where game_id = v_s.game_id and is_mayor and alive) then
      perform wolf_after_deaths('mayor');
    else
      perform wolf_after_deaths('debate');
    end if;

  elsif v_s.phase = 'mayor' then
    select a.target_id into v_top
    from wolf_actions a
    join wolf_seats vv on vv.game_id = a.game_id and vv.player_id = a.actor_id and vv.alive
    join wolf_seats tt on tt.game_id = a.game_id and tt.player_id = a.target_id and tt.alive
    where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'mayor'
    group by a.target_id order by count(*) desc, random() limit 1;
    if v_top is not null then
      update wolf_seats set is_mayor = (player_id = v_top) where game_id = v_s.game_id;
    end if;
    update wolf_state set last_result = json_build_object('type', 'mayor', 'name', pname(v_top)) where event_id = v_s.event_id;
    perform wolf_after_deaths('debate');

  elsif v_s.phase = 'debate' then
    perform wolf_after_deaths('vote');

  elsif v_s.phase = 'vote' then
    -- Conteo (el alcalde vale doble). target_id null = "🙅 No linchar"
    select coalesce(json_agg(json_build_object(
             'target', case when x.target_id is null then '🙅 No linchar' else pname(x.target_id) end,
             'votes', x.w, 'voters', x.voters, 'skip', x.target_id is null)
           order by x.w desc, (x.target_id is null) desc), '[]'::json)
    into v_votes from (
      select a.target_id, sum(case when vv.is_mayor then 2 else 1 end) as w,
             json_agg(pname(a.actor_id) || case when vv.is_mayor then ' 🎖️' else '' end) as voters
      from wolf_actions a
      join wolf_seats vv on vv.game_id = a.game_id and vv.player_id = a.actor_id and vv.alive
      left join wolf_seats tt on tt.game_id = a.game_id and tt.player_id = a.target_id
      where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'vote'
        and (a.target_id is null or tt.alive)
      group by a.target_id) x;

    select coalesce(sum(case when vv.is_mayor then 2 else 1 end), 0) into v_skipn
    from wolf_actions a
    join wolf_seats vv on vv.game_id = a.game_id and vv.player_id = a.actor_id and vv.alive
    where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'vote' and a.target_id is null;

    select x.target_id, x.w into v_top, v_topn from (
      select a.target_id, sum(case when vv.is_mayor then 2 else 1 end) as w
      from wolf_actions a
      join wolf_seats vv on vv.game_id = a.game_id and vv.player_id = a.actor_id and vv.alive
      join wolf_seats tt on tt.game_id = a.game_id and tt.player_id = a.target_id and tt.alive
      where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'vote'
      group by a.target_id) x order by x.w desc limit 1;
    select count(*) into v_ties from (
      select a.target_id from wolf_actions a
      join wolf_seats vv on vv.game_id = a.game_id and vv.player_id = a.actor_id and vv.alive
      join wolf_seats tt on tt.game_id = a.game_id and tt.player_id = a.target_id and tt.alive
      where a.game_id = v_s.game_id and a.seq = v_s.seq and a.kind = 'vote'
      group by a.target_id having sum(case when vv.is_mayor then 2 else 1 end) = v_topn) t;

    if v_skipn > 0 and v_skipn >= coalesce(v_topn, 0) then
      -- "No linchar" ganó o empató con el más votado: nadie muere
      update wolf_state set last_result = json_build_object('type', 'vote', 'day', v_s.day_no, 'votes', v_votes,
          'skipped', true),
          phase = 'verdict', seq = seq + 1, ends_at = null
      where event_id = v_s.event_id;
    elsif v_top is not null and v_ties = 1 then
      perform wolf_kill(v_s.game_id, v_top, 'Linchado por la aldea (día ' || v_s.day_no || ')');
      update wolf_state set last_result = json_build_object('type', 'vote', 'day', v_s.day_no, 'votes', v_votes,
          'lynched', json_build_object('name', pname(v_top), 'role', (select wolf_role_name(role) from wolf_seats where game_id = v_s.game_id and player_id = v_top))),
          phase = 'verdict', seq = seq + 1, ends_at = null
      where event_id = v_s.event_id;
    else
      update wolf_state set last_result = json_build_object('type', 'vote', 'day', v_s.day_no, 'votes', v_votes,
          'tie', v_top is not null),
          phase = 'verdict', seq = seq + 1, ends_at = null
      where event_id = v_s.event_id;
    end if;
    -- Deberes o victoria se revisan al salir del veredicto

  elsif v_s.phase = 'verdict' then
    perform wolf_after_deaths('night');

  elsif v_s.phase = 'duty' then
    select array_agg(player_id) into v_before from wolf_seats where game_id = v_s.game_id and alive;
    -- Solo los deberes de ESTA fase: si el disparo mata a un cazador o al alcalde, tendrán su propia fase 'duty'
    select array_agg(player_id) into v_duty from wolf_seats where game_id = v_s.game_id and (duty_hunter or duty_mayor);
    v_mduty := exists (select 1 from wolf_seats where game_id = v_s.game_id and player_id = any(v_duty) and duty_mayor);

    -- 1) Disparos del cazador
    for r in select * from wolf_seats where game_id = v_s.game_id and player_id = any(v_duty) and duty_hunter loop
      for v_top in select target_id from wolf_actions
                   where game_id = v_s.game_id and seq = v_s.seq and kind = 'shoot' and actor_id = r.player_id loop
        perform wolf_kill(v_s.game_id, v_top, 'Disparo del cazador');
      end loop;
    end loop;

    -- 2) Sucesor del alcalde (si el elegido murió por el disparo, el pueblo queda sin alcalde)
    for r in select * from wolf_seats where game_id = v_s.game_id and player_id = any(v_duty) and duty_mayor loop
      v_succ := null;
      select target_id into v_succ from wolf_actions
      where game_id = v_s.game_id and seq = v_s.seq and kind = 'successor' and actor_id = r.player_id;
      update wolf_seats set is_mayor = false where game_id = v_s.game_id and player_id = r.player_id;
      if v_succ is not null and exists (select 1 from wolf_seats where game_id = v_s.game_id and player_id = v_succ and alive) then
        update wolf_seats set is_mayor = (player_id = v_succ) where game_id = v_s.game_id and alive;
        v_new := v_succ;
      else
        if v_succ is not null then v_sdead := pname(v_succ); end if;
      end if;
    end loop;

    update wolf_seats set duty_mayor = false, duty_hunter = false
    where game_id = v_s.game_id and player_id = any(v_duty);

    select coalesce(jsonb_agg(jsonb_build_object('name', pname(player_id), 'role', wolf_role_name(role))), '[]'::jsonb)
    into v_deaths from wolf_seats where game_id = v_s.game_id and not alive and player_id = any(v_before);
    if jsonb_array_length(v_deaths) > 0 or v_mduty then
      -- Se suman a las muertes de la noche (o del disparo anterior) para que el amanecer muestre todas
      v_prev := case when v_s.last_result->>'type' in ('night', 'shot') then coalesce(v_s.last_result->'deaths', '[]'::jsonb)
                     else '[]'::jsonb end;
      update wolf_state set last_result = jsonb_build_object('type', 'shot', 'deaths', v_prev || v_deaths,
          'successor', pname(v_new), 'mayor_lost', v_mduty and v_new is null, 'successor_died', v_sdead)
      where event_id = v_s.event_id;
    end if;
    perform wolf_after_deaths(coalesce(v_s.after_duty, 'night'));
  end if;

  perform wolf_bump();
end $$;


-- =====================================================================
-- PERMISOS
-- =====================================================================
grant execute on function
  public.wolf_witch_name(), public.wolf_role_name(text), public.wolf_set_config(jsonb),
  public.wolf_act(text, uuid), public.wolf_my_view(), public.wolf_narrator_view(),
  public.wolf_resolve_night(), public.wolf_advance()
to anon, authenticated;
