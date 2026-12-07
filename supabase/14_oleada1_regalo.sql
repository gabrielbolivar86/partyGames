-- =====================================================================
-- Party Games App · Oleada 1: El Regalo con un voto y sin "para" doble
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere fases 1 a 11 (hasta 13_fase11_temas.sql).
--
--   • Votos por persona: 1 por defecto (el anfitrión puede elegir 1, 2 o 3 en la pestaña 🎁).
--     El servidor limita a least(votos_por_persona, greatest(1, frases_votables - 1)),
--     para que nunca se pueda "votar todo".
--   • Frase propia (no se puede votar):
--       - 3 jugadores o menos: se puede votar cualquiera (autovoto permitido).
--       - Exactamente 4: solo la frase que TÚ empezaste (donde escribiste el objeto).
--       - 5 o más: cualquier frase donde escribiste algo (objeto, uso o reacción).
--   • "¿Para qué sirve?": se quita el "para" / "sirve para" / "es para" / "que sirve para"
--     del inicio, así la frase no sale "que sirve para para…".
-- =====================================================================

alter table public.gift_game add column if not exists votes_per_person integer not null default 1;

alter table public.gift_game drop constraint if exists gift_game_votes_per_person_check;
alter table public.gift_game add constraint gift_game_votes_per_person_check
  check (votes_per_person between 1 and 3);

-- =====================================================================
-- AUXILIARES
-- =====================================================================

-- Limpia la respuesta de "¿para qué sirve?": quita al inicio "para", "sirve para", "es para"
-- o "que sirve para" (sin importar mayúsculas, espacios ni signos). "paraguas" no se toca.
-- Devuelve null si no queda nada. Misma regla que cleanUseText() en src/lib/gift.js.
create or replace function public.gift_clean_use(p_text text)
returns text language sql immutable as $$
  select nullif(trim(regexp_replace(
    trim(coalesce(p_text, '')),
    '^[[:space:][:punct:]¿¡…-]*((que\s+)?sirve\s+para|es\s+para|para)(?![[:alnum:]_áéíóúüñÁÉÍÓÚÜÑ])[[:space:][:punct:]¿¡…-]*',
    '', 'i')), '')
$$;

-- ¿Esta frase es "propia" del jugador? (no la puede votar). p_n = jugadores de la ronda.
create or replace function public.gift_is_mine(p_giver uuid, p_object uuid, p_use uuid, p_reaction uuid,
                                               p_player uuid, p_n integer)
returns boolean language sql immutable as $$
  select case
    when p_player is null or p_n <= 3 then false
    -- Con 4, cada frase tiene 3 autores: solo cuenta la que empezaste (así quedan 3 opciones)
    when p_n = 4 then coalesce(p_player in (p_giver, coalesce(p_object, p_giver)), false)
    else coalesce(p_player in (coalesce(p_object, p_giver), p_use, p_reaction), false)
  end
$$;

-- Cuántas frases puede votar este jugador: nunca todas las que tiene disponibles
create or replace function public.gift_max_votes(p_round uuid, p_player uuid, p_setting integer)
returns integer language sql stable security definer set search_path = public as $$
  with r as (select count(*)::int as n from gift_chains where round_id = p_round)
  select least(greatest(coalesce(p_setting, 1), 1),
               greatest(1, (select count(*)::int from gift_chains c, r
                            where c.round_id = p_round
                              and not gift_is_mine(c.giver_id, c.object_writer_id, c.use_writer_id, c.reaction_writer_id,
                                                   p_player, r.n)) - 1))
$$;

-- =====================================================================
-- ESCRITURA
-- =====================================================================

-- Guardar una parte concreta (cadena + parte). El "uso" se limpia del "para" inicial.
create or replace function public.save_gift_text(p_chain uuid, p_part text, p_text text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_g      gift_game%rowtype;
  v_txt    text := nullif(trim(coalesce(p_text, '')), '');
begin
  if v_player is null then raise exception 'Tu celular no está aprobado'; end if;
  select * into v_g from gift_game where event_id = v_event;
  if v_g.status is distinct from 'writing' then
    return json_build_object('ok', false, 'error', 'Ya no se puede escribir ⏰');
  end if;
  if v_g.ends_at is not null and now() > v_g.ends_at + interval '3 seconds' then
    return json_build_object('ok', false, 'error', '¡Se acabó el tiempo! ⏰');
  end if;
  if p_part = 'use' and v_txt is not null then
    v_txt := gift_clean_use(v_txt);
    if v_txt is null then return json_build_object('ok', false, 'error', 'Escribe para qué sirve'); end if;
  end if;
  if char_length(coalesce(v_txt, '')) > 80 then return json_build_object('ok', false, 'error', 'Máximo 80 caracteres'); end if;

  if p_part = 'object' then
    update gift_chains set object_text = v_txt
    where id = p_chain and round_id = v_g.current_round_id and coalesce(object_writer_id, giver_id) = v_player;
  elsif p_part = 'use' then
    update gift_chains set use_text = v_txt where id = p_chain and round_id = v_g.current_round_id and use_writer_id = v_player;
  elsif p_part = 'reaction' then
    update gift_chains set reaction_text = v_txt where id = p_chain and round_id = v_g.current_round_id and reaction_writer_id = v_player;
  else
    raise exception 'Parte inválida';
  end if;
  if not found then return json_build_object('ok', false, 'error', 'Esa parte ya no es tuya'); end if;

  perform gift_refresh_progress(v_g.current_round_id);
  return json_build_object('ok', true);
end $$;

-- Cerrar la escritura (interno): arma las frases (lo que falte se rellena) y pasa a lectura.
-- El uso pasa por gift_clean_use() para cubrir textos guardados antes de esta versión.
create or replace function public.gift_do_close_writing()
returns void language plpgsql security definer set search_path = public as $$
declare v_g gift_game%rowtype;
begin
  select * into v_g from gift_game where event_id = active_event_id() for update;
  if v_g.status <> 'writing' then return; end if;

  update gift_chains c set phrase =
    pname(c.giver_id) || ' le regaló a ' || pname(c.recipient_id) || ' ' ||
    coalesce(c.object_text, (array['un regalo misterioso', 'una caja vacía', 'un calcetín sin par'])[1 + floor(random() * 3)::int]) ||
    ', que sirve para ' ||
    coalesce(gift_clean_use(c.use_text), (array['nada en absoluto', 'decorar el baño', 'molestar a los vecinos'])[1 + floor(random() * 3)::int]) ||
    ', y al recibirlo exclamó: «' ||
    coalesce(c.reaction_text, (array['…¿gracias?', '¡No puede ser!', '¡Justo lo que necesitaba!'])[1 + floor(random() * 3)::int]) || '»'
  where c.round_id = v_g.current_round_id;

  update gift_game set status = 'reading', read_index = 1, ends_at = null, updated_at = now() where event_id = v_g.event_id;
end $$;

-- =====================================================================
-- VOTACIÓN
-- =====================================================================

create or replace function public.get_gift_status()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_g      gift_game%rowtype;
  v_tasks  json;
  v_n      integer;
begin
  select * into v_g from gift_game where event_id = v_event;
  if v_g.status is null or v_g.status = 'none' or v_g.current_round_id is null then
    return json_build_object('status', 'none');
  end if;
  v_tasks := gift_my_tasks(v_g.current_round_id, v_player);
  select count(*) into v_n from gift_chains where round_id = v_g.current_round_id;

  return json_build_object(
    'status', v_g.status,
    'round_id', v_g.current_round_id,
    'now', now(),
    'ends_at', case when v_g.status = 'writing' then v_g.ends_at end,
    'seconds', v_g.writing_seconds,
    'participant', json_array_length(v_tasks) > 0 or exists (
                     select 1 from gift_chains where round_id = v_g.current_round_id and giver_id = v_player),
    'tasks', v_tasks,
    'progress', json_build_object('done', v_g.parts_done, 'total', v_g.parts_total),
    'votes_per_person', v_g.votes_per_person,
    'max_votes', case when v_g.status in ('reading', 'voting', 'results') then
                   gift_max_votes(v_g.current_round_id, v_player, v_g.votes_per_person) end,
    'phrases', case when v_g.status in ('voting', 'results') then
                 (select coalesce(json_agg(json_build_object(
                     'id', c.id, 'n', c.read_order, 'phrase', c.phrase,
                     'mine', gift_is_mine(c.giver_id, c.object_writer_id, c.use_writer_id, c.reaction_writer_id, v_player, v_n))
                     order by c.read_order), '[]'::json)
                  from gift_chains c where c.round_id = v_g.current_round_id) end,
    'my_votes', (select coalesce(json_agg(chain_id), '[]'::json) from gift_votes
                 where round_id = v_g.current_round_id and voter_id = v_player),
    'podium', case when v_g.status = 'results' then gift_podium_json(v_g.current_round_id, v_g.reveal_step) end
  );
end $$;

-- Votar: reemplaza la selección anterior. Máximo gift_max_votes() frases y nunca las propias.
create or replace function public.vote_gift(p_chains uuid[])
returns json language plpgsql security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_g      gift_game%rowtype;
  v_ids    uuid[];
  v_n      integer;
  v_max    integer;
begin
  if v_player is null then raise exception 'Tu celular no está aprobado'; end if;
  select * into v_g from gift_game where event_id = v_event;
  if v_g.status is distinct from 'voting' then return json_build_object('ok', false, 'error', 'La votación no está abierta'); end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_chains, '{}')) as x where x is not null;
  v_max := gift_max_votes(v_g.current_round_id, v_player, v_g.votes_per_person);
  if cardinality(v_ids) > v_max then
    return json_build_object('ok', false, 'error',
      case when v_max = 1 then 'Solo puedes votar 1 frase' else 'Máximo ' || v_max || ' frases' end);
  end if;

  select count(*) into v_n from gift_chains where round_id = v_g.current_round_id;
  if exists (select 1 from unnest(v_ids) as x
             where not exists (
               select 1 from gift_chains c
               where c.id = x and c.round_id = v_g.current_round_id
                 and not gift_is_mine(c.giver_id, c.object_writer_id, c.use_writer_id, c.reaction_writer_id, v_player, v_n))) then
    return json_build_object('ok', false, 'error', 'No puedes votar una frase donde participaste');
  end if;

  delete from gift_votes where round_id = v_g.current_round_id and voter_id = v_player;
  insert into gift_votes (round_id, voter_id, chain_id)
  select v_g.current_round_id, v_player, x from unnest(v_ids) as x;

  perform gift_refresh_progress(v_g.current_round_id);
  return json_build_object('ok', true);
end $$;

-- Pantalla: igual que antes + cuántos votos tiene cada jugador (para el título)
create or replace function public.get_gift_board()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_g gift_game%rowtype;
begin
  select * into v_g from gift_game where event_id = active_event_id();
  if v_g.status is null or v_g.status = 'none' or v_g.current_round_id is null then
    return json_build_object('status', 'none');
  end if;
  return json_build_object(
    'status', v_g.status,
    'now', now(),
    'ends_at', case when v_g.status = 'writing' then v_g.ends_at end,
    'number', (select number from gift_rounds where id = v_g.current_round_id),
    'progress', json_build_object('done', v_g.parts_done, 'total', v_g.parts_total),
    'players', (select count(*) from gift_chains where round_id = v_g.current_round_id),
    'voters_done', v_g.voters_done,
    'read_index', v_g.read_index,
    -- Votos de un jugador de la ronda (todos tienen el mismo límite)
    'max_votes', gift_max_votes(v_g.current_round_id,
                   (select giver_id from gift_chains where round_id = v_g.current_round_id limit 1), v_g.votes_per_person),
    'current', case when v_g.status = 'reading' then
                 (select json_build_object('n', c.read_order, 'phrase', c.phrase)
                  from gift_chains c where c.round_id = v_g.current_round_id and c.read_order = v_g.read_index) end,
    'phrases', case when v_g.status = 'voting' then gift_phrases_json(v_g.current_round_id) end,
    'reveal_step', v_g.reveal_step,
    'podium', case when v_g.status = 'results' then gift_podium_json(v_g.current_round_id, v_g.reveal_step) end
  );
end $$;

-- =====================================================================
-- ADMIN
-- =====================================================================

-- Votos por persona (1 a 3). No se cambia con la votación abierta.
create or replace function public.admin_gift_votes(p_n integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_event uuid;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  if p_n is null or p_n not between 1 and 3 then raise exception 'Entre 1 y 3 votos por persona'; end if;
  v_event := ensure_event_rows();
  if (select status from gift_game where event_id = v_event) = 'voting' then
    raise exception 'No se puede cambiar con la votación abierta';
  end if;
  update gift_game set votes_per_person = p_n, updated_at = now() where event_id = v_event;
end $$;

create or replace function public.admin_gift_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_event uuid := active_event_id();
  v_g     gift_game%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  select * into v_g from gift_game where event_id = v_event;
  return json_build_object(
    'status', coalesce(v_g.status, 'none'),
    'now', now(),
    'ends_at', case when v_g.status = 'writing' then v_g.ends_at end,
    'settings', json_build_object('p1', coalesce(v_g.pts_1, 10), 'p2', coalesce(v_g.pts_2, 6), 'p3', coalesce(v_g.pts_3, 4),
                                  'seconds', coalesce(v_g.writing_seconds, 30),
                                  'votes', coalesce(v_g.votes_per_person, 1)),
    'votes_per_person', coalesce(v_g.votes_per_person, 1),
    'max_votes', case when v_g.current_round_id is not null then
                   gift_max_votes(v_g.current_round_id,
                     (select giver_id from gift_chains where round_id = v_g.current_round_id limit 1), v_g.votes_per_person) end,
    'read_index', v_g.read_index,
    'reveal_step', v_g.reveal_step,
    'progress', json_build_object('done', v_g.parts_done, 'total', v_g.parts_total),
    'voters_done', v_g.voters_done,
    'count', (select count(*) from gift_chains where round_id = v_g.current_round_id),
    -- Quién no ha terminado (sin revelar QUÉ escribió) y cuántas partes le faltan
    'missing', (select coalesce(json_agg(json_build_object('id', x.pid, 'name', pname(x.pid), 'parts', x.n,
                                                           'away', is_away(x.pid)) order by pname(x.pid)), '[]'::json) from (
                  select p.pid, count(*) as n from (
                    select coalesce(object_writer_id, giver_id) as pid from gift_chains where round_id = v_g.current_round_id and object_text is null
                    union all select use_writer_id from gift_chains where round_id = v_g.current_round_id and use_text is null
                    union all select reaction_writer_id from gift_chains where round_id = v_g.current_round_id and reaction_text is null) p
                  group by p.pid) x),
    'current', (select json_build_object('n', c.read_order, 'phrase', c.phrase)
                from gift_chains c where c.round_id = v_g.current_round_id and c.read_order = v_g.read_index),
    'results', (select coalesce(json_agg(json_build_object('place', c.place, 'votes', c.votes, 'tied', c.tied, 'phrase', c.phrase,
                   'authors', json_build_array(pname(coalesce(c.object_writer_id, c.giver_id)), pname(c.use_writer_id), pname(c.reaction_writer_id)))
                   order by c.place), '[]'::json)
                from gift_chains c where c.round_id = v_g.current_round_id and c.place is not null and c.place <= 5)
  );
end $$;

-- Permisos (igual que los scripts anteriores)
grant execute on function
  public.gift_clean_use(text),
  public.gift_is_mine(uuid, uuid, uuid, uuid, uuid, integer),
  public.gift_max_votes(uuid, uuid, integer),
  public.save_gift_text(uuid, text, text),
  public.gift_do_close_writing(),
  public.get_gift_status(),
  public.vote_gift(uuid[]),
  public.get_gift_board(),
  public.admin_gift_votes(integer),
  public.admin_gift_overview()
to anon, authenticated;
