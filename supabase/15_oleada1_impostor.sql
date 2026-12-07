-- =====================================================================
-- Party Games App · Oleada 1 · T2: El Impostor, que el impostor no hable
-- siempre primero
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere fases 1 a 11
--    (13_fase11_temas.sql).
--
-- Antes: la elección de impostores y el orden de turnos usaban dos ventanas
-- "row_number() over (order by random())" con la MISMA definición. Postgres
-- las calcula con un solo ordenamiento, así que salían iguales y los
-- impostores siempre hablaban 1.º (y 2.º).
--
-- Ahora (solo cambia admin_impostor_start; misma firma):
--   · Los impostores se eligen con su propio azar.
--   · Con probabilidad c_first_chance (12 %) un impostor al azar habla
--     primero y el resto va en orden aleatorio.
--   · Si no, el turno 1 es de un tripulante (y con 5+ jugadores también el
--     turno 2); el resto (impostores incluidos) en orden aleatorio.
--   · Si no hubiera tripulantes suficientes, se rellena con lo que haya.
-- Al final hay un bloque de simulación comentado para comprobar el reparto.
-- =====================================================================

-- Empezar: entran los elegidos que estén presentes (los ausentes entran en la siguiente ronda)
create or replace function public.admin_impostor_start(
  p_players uuid[], p_impostors integer, p_word text default null, p_hint text default null,
  p_category text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  -- Probabilidad de que un impostor abra la ronda (0.12 = 12 %)
  c_first_chance constant numeric := 0.12;
  v_event  uuid;
  v_g      impostor_game%rowtype;
  v_n      integer;
  v_word   text;
  v_hint   text;
  v_round  uuid;
  v_number integer;
  v_all    uuid[];   -- jugadores presentes, barajados para elegir impostores
  v_imps   uuid[];   -- impostores elegidos
  v_front  uuid[];   -- quienes abren la ronda
  v_order  uuid[];   -- orden final de turnos
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_event := ensure_event_rows();
  select * into v_g from impostor_game where event_id = v_event for update;
  if v_g.status = 'playing' then raise exception 'Ya hay una ronda en juego. Termínala o cancélala.'; end if;

  select count(*) into v_n from players
  where id = any(p_players) and event_id = v_event and approved and not away;
  if v_n < 3 then raise exception 'Se necesitan al menos 3 jugadores presentes'; end if;
  if p_impostors < 1 or p_impostors * 2 >= v_n then
    raise exception 'Con % jugadores puede haber entre 1 y % impostores', v_n, greatest(1, (v_n - 1) / 2);
  end if;

  if coalesce(trim(p_word), '') <> '' then
    if coalesce(trim(p_hint), '') = '' then raise exception 'Escribe también la pista para los impostores'; end if;
    v_word := trim(p_word); v_hint := trim(p_hint);
  else
    select w.word,
           case when w.hint2 is not null and random() < 0.5 then w.hint2 else w.hint end
    into v_word, v_hint
    from impostor_words w
    where p_category is null or p_category = '' or w.category = p_category
    order by (exists (select 1 from impostor_rounds r where r.event_id = v_event and r.word = w.word)), random()
    limit 1;
    if v_word is null then raise exception 'No hay palabras en esa categoría'; end if;
  end if;

  select coalesce(max(number), 0) + 1 into v_number from impostor_rounds where event_id = v_event;
  insert into impostor_rounds (event_id, number, word, hint, impostor_count)
  values (v_event, v_number, v_word, v_hint, p_impostors)
  returning id into v_round;

  -- 1) Impostores: su propio barajado
  v_all := array(
    select p.id from players p
    where p.id = any(p_players) and p.event_id = v_event and p.approved and not p.away
    order by random());
  v_imps := v_all[1:p_impostors];

  -- 2) Orden de turnos: barajados nuevos, independientes del anterior
  if random() < c_first_chance then
    -- Un impostor al azar abre la ronda
    v_front := array(select u from unnest(v_imps) u order by random() limit 1);
  else
    -- Abre un tripulante (dos con 5+ jugadores); si faltan, se rellena abajo
    v_front := array(select u from unnest(v_all) u where u <> all(v_imps)
                     order by random() limit case when v_n >= 5 then 2 else 1 end);
  end if;
  v_order := v_front || array(select u from unnest(v_all) u where u <> all(v_front) order by random());

  insert into impostor_players (round_id, player_id, role, speak_order)
  select v_round, t.u,
         case when t.u = any(v_imps) then 'impostor' else 'crew' end,
         t.ord::integer
  from unnest(v_order) with ordinality as t(u, ord);

  update impostor_game
  set status = 'playing', current_round_id = v_round, vote_no = 0, vote_kind = 'defense', vote_status = 'none',
      last_result = null, updated_at = now()
  where event_id = v_event;
  update dashboard_state set mode = 'impostor', updated_at = now() where event_id = v_event;
end $$;

grant execute on function public.admin_impostor_start(uuid[], integer, text, text, text) to anon, authenticated;

-- =====================================================================
-- (Opcional) Simulación del reparto de turnos. NO escribe nada: solo
-- muestra porcentajes en "Messages"/"Notices". Para usarla, quita los
-- "-- " del bloque y córrelo solo. Repite la misma lógica de arriba.
--   turno 1  = % de rondas en que un impostor habla primero (esperado ≈ 12 %)
--   turno 2  = % de rondas con un impostor en el turno 2
--   turnos 3+ = % de los turnos 3 en adelante ocupados por un impostor
-- =====================================================================
-- do $$
-- declare
--   c_first_chance constant numeric := 0.12;
--   c_iter constant integer := 20000;
--   v_cfg  integer[];
--   v_n    integer; v_k integer;
--   v_all  uuid[]; v_imps uuid[]; v_front uuid[]; v_order uuid[];
--   v_t1   integer; v_t2 integer; v_t3 integer; v_slots3 integer;
-- begin
--   foreach v_cfg slice 1 in array array[[3,1],[5,1],[5,2],[8,1],[8,2]] loop
--     v_n := v_cfg[1]; v_k := v_cfg[2];
--     v_t1 := 0; v_t2 := 0; v_t3 := 0; v_slots3 := 0;
--     for i in 1..c_iter loop
--       v_all := array(select gen_random_uuid() from generate_series(1, v_n));
--       v_all := array(select u from unnest(v_all) u order by random());
--       v_imps := v_all[1:v_k];
--       if random() < c_first_chance then
--         v_front := array(select u from unnest(v_imps) u order by random() limit 1);
--       else
--         v_front := array(select u from unnest(v_all) u where u <> all(v_imps)
--                          order by random() limit case when v_n >= 5 then 2 else 1 end);
--       end if;
--       v_order := v_front || array(select u from unnest(v_all) u where u <> all(v_front) order by random());
--       if v_order[1] = any(v_imps) then v_t1 := v_t1 + 1; end if;
--       if v_order[2] = any(v_imps) then v_t2 := v_t2 + 1; end if;
--       for j in 3..v_n loop
--         v_slots3 := v_slots3 + 1;
--         if v_order[j] = any(v_imps) then v_t3 := v_t3 + 1; end if;
--       end loop;
--     end loop;
--     raise notice '% jugadores, % impostor(es): turno 1 = % %%, turno 2 = % %%, turnos 3+ = % %%',
--       v_n, v_k,
--       round(100.0 * v_t1 / c_iter, 1),
--       round(100.0 * v_t2 / c_iter, 1),
--       round(100.0 * v_t3 / greatest(v_slots3, 1), 1);
--   end loop;
-- end $$;
