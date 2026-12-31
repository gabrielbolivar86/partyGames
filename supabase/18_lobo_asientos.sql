-- =====================================================================
-- Party Games App · Hombre Lobo: cómo se sientan
--   wolf_state.config.seat_mode:
--     'app'  = la app sortea los asientos y cada celular dice entre quién sentarse (como siempre)
--     'real' = el narrador puso el orden en que ya están sentados (config.seat_order = lista de ids)
--     'none' = sin orden: la mesa sale en la TV solo como guía
--   En los tres casos las CARTAS se reparten al azar.
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere las fases 1 a 11 y la Oleada 1.
--    Si vuelves a correr 08 o 09, corre este después.
--
-- Función que reemplaza (misma firma): wolf_deal. Función nueva: wolf_seat_mode().
-- Sin este script la app funciona igual que antes: asientos al azar.
-- =====================================================================

create or replace function public.wolf_seat_mode()
returns text language sql stable security definer set search_path = public as $$
  select case when m in ('real', 'none') then m else 'app' end
  from (select (select config->>'seat_mode' from wolf_state where event_id = active_event_id()) as m) x
$$;

create or replace function public.wolf_deal(p_deck jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s      wolf_state%rowtype;
  v_n      integer;
  v_roles  text[] := '{}';
  v_role   text;
  v_k      integer;
  v_spec   integer := 0;
  v_full   jsonb;
begin
  if not wolf_is_narrator() then raise exception 'Solo el narrador'; end if;
  perform wolf_sync_lobby();
  select * into v_s from wolf_state where event_id = active_event_id() for update;
  if v_s.status <> 'setup' then raise exception 'Primero cierra la mesa'; end if;
  select count(*) into v_n from wolf_seats where game_id = v_s.game_id;
  if v_n < 4 then raise exception 'Se necesitan al menos 4 jugadores'; end if;

  for v_role, v_k in select key, value::int from jsonb_each_text(p_deck) loop
    if v_role not in ('lobo', 'vidente', 'bruja', 'cazador') then raise exception 'Rol no disponible: %', v_role; end if;
    if v_k < 0 then raise exception 'Cantidad inválida'; end if;
    v_roles := v_roles || array_fill(v_role, array[v_k]);
    v_spec := v_spec + v_k;
  end loop;
  if coalesce((p_deck->>'lobo')::int, 0) < 1 then raise exception 'Debe haber al menos 1 lobo'; end if;
  if v_spec > v_n then raise exception 'Hay más roles especiales (%) que jugadores (%)', v_spec, v_n; end if;
  v_roles := v_roles || array_fill('aldeano'::text, array[v_n - v_spec]);
  v_full := p_deck || jsonb_build_object('aldeano', v_n - v_spec);

  with o as (select t.pid, min(t.pos) as pos
             from jsonb_array_elements_text(case when v_s.config->>'seat_mode' = 'real' and jsonb_typeof(v_s.config->'seat_order') = 'array'
                                                 then v_s.config->'seat_order' else '[]'::jsonb end) with ordinality as t(pid, pos)
             group by t.pid),
       r as (select role, row_number() over (order by random()) as rn from unnest(v_roles) as role),
       -- p.rn reparte los roles (siempre al azar); p.sn es el asiento. Quien no esté en seat_order va al final.
       p as (select w2.player_id, row_number() over (order by random()) as rn,
                    row_number() over (order by o.pos nulls last, random()) as sn
             from wolf_seats w2 left join o on o.pid = w2.player_id::text
             where w2.game_id = v_s.game_id)
  update wolf_seats w set role = r.role, seat = p.sn, alive = true, card_seen = false, heal_left = true, kill_left = true,
                          is_mayor = false, duty_hunter = false, duty_mayor = false, death_text = null
  from p join r on r.rn = p.rn
  where w.game_id = v_s.game_id and w.player_id = p.player_id;

  update wolf_state
  set status = 'playing', phase = 'dealt', seq = seq + 1, night_no = 0, day_no = 0, ends_at = null, winner = null,
      last_result = null, deck = case when coalesce((config->>'public_deck')::boolean, true) then v_full end
  where event_id = v_s.event_id;
  update dashboard_state set mode = 'wolf', updated_at = now() where event_id = v_s.event_id;
  perform wolf_bump();
end $$;

grant execute on function public.wolf_seat_mode(), public.wolf_deal(jsonb) to anon, authenticated;
