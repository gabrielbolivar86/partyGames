-- =====================================================================
-- Party Games App · Código Secreto (con imágenes)
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- ✅ NO borra datos. Se puede correr varias veces. Requiere los scripts 1 a 18.
--
-- Dos equipos, 20 imágenes en la TV y un jefe por equipo que es el único que ve
-- de quién es cada una. El jefe da una palabra y un número; su equipo conversa,
-- arma una selección de hasta 3 imágenes y vota cuál destapar.
--
-- Azar: cada cosa (imágenes, posición, dueño, equipos, jefes, equipo que
-- empieza) se sortea en su PROPIA consulta. Dos "row_number() over (order by
-- random())" iguales en una consulta comparten el orden: así fallaba El Impostor.
--
-- Seguridad: pic_state es pública (tiempo real) y no lleva secretos. El dueño de
-- cada imagen vive en pic_cards, que nadie lee directo: solo sale destapado, a los
-- jefes o al terminar.
-- =====================================================================

-- =====================================================================
-- TABLAS
-- =====================================================================
create table if not exists public.pic_state (
  event_id      uuid primary key references public.events(id) on delete cascade,
  status        text not null default 'none' check (status in ('none', 'setup', 'playing', 'finished')),
  game_id       uuid,
  -- Ajustes
  turn_seconds  integer not null default 60 check (turn_seconds between 0 and 600),  -- 0 = sin límite
  extra_seconds integer not null default 10 check (extra_seconds between 0 and 60),  -- 0 = apagado
  vote_mode     text not null default 'auto' check (vote_mode in ('auto', 'all', 'majority')),
  boss_mode     text not null default 'random' check (boss_mode in ('random', 'manual')),
  pts_win       integer not null default 10 check (pts_win between 0 and 500),
  -- Partida
  starts        text check (starts in ('r', 'b')),
  turn          text check (turn in ('r', 'b')),
  turn_no       integer not null default 0,
  phase         text check (phase in ('ready', 'clue', 'guess')),  -- ready: 1.er turno, el reloj aún no corre
  clue_word     text,
  clue_count    integer,
  hits          integer not null default 0,
  bonus         boolean not null default false,  -- buscando las pendientes de pistas anteriores
  owed_r        integer not null default 0,
  owed_b        integer not null default 0,
  ends_at       timestamptz,
  last_event    jsonb,
  winner        text check (winner in ('r', 'b')),
  version       bigint not null default 0,
  updated_at    timestamptz not null default now()
);

-- Historial: sirve para no repetir imágenes ni jefes
create table if not exists public.pic_games (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  number     integer not null,
  images     integer[] not null default '{}',
  started    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists pic_games_event_idx on public.pic_games (event_id, number desc);

create table if not exists public.pic_seats (
  game_id   uuid not null references public.pic_games(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  team      text not null check (team in ('r', 'b')),
  is_boss   boolean not null default false,
  knows_key boolean not null default false,  -- ya vio los colores: no puede votar aunque deje de ser jefe
  last_seen timestamptz not null default now(),
  primary key (game_id, player_id)
);

-- PRIVADO: tiene el dueño de cada imagen (r, b, n = neutral, k = asesino)
create table if not exists public.pic_cards (
  game_id  uuid not null references public.pic_games(id) on delete cascade,
  pos      integer not null check (pos between 1 and 20),
  image    integer not null,
  owner    text not null check (owner in ('r', 'b', 'n', 'k')),
  revealed boolean not null default false,
  primary key (game_id, pos)
);

create table if not exists public.pic_selection (
  game_id  uuid not null references public.pic_games(id) on delete cascade,
  pos      integer not null,
  added_by uuid references public.players(id) on delete set null,
  added_at timestamptz not null default clock_timestamp(),
  primary key (game_id, pos)
);

-- Un voto por persona: una imagen de la selección, o 0 = parar aquí
create table if not exists public.pic_votes (
  game_id   uuid not null references public.pic_games(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  pos       integer not null,
  primary key (game_id, player_id)
);

create table if not exists public.pic_clues (
  game_id uuid not null references public.pic_games(id) on delete cascade,
  turn_no integer not null,
  team    text not null,
  word    text not null,
  count   integer not null,
  hits    integer not null default 0,
  primary key (game_id, turn_no)
);

insert into public.pic_state (event_id) select id from public.events on conflict do nothing;

alter table public.pic_state     enable row level security;
alter table public.pic_games     enable row level security;
alter table public.pic_seats     enable row level security;
alter table public.pic_cards     enable row level security;
alter table public.pic_selection enable row level security;
alter table public.pic_votes     enable row level security;
alter table public.pic_clues     enable row level security;

drop policy if exists "pic: lectura pública" on public.pic_state;
create policy "pic: lectura pública" on public.pic_state for select to anon, authenticated using (true);
-- Las demás tablas: sin políticas → solo vía funciones
revoke all on public.pic_state, public.pic_games, public.pic_seats, public.pic_cards,
  public.pic_selection, public.pic_votes, public.pic_clues from anon, authenticated;
grant select on public.pic_state to anon, authenticated;

-- =====================================================================
-- AUXILIARES (internas: al final se les quita el permiso a la app)
-- =====================================================================

-- Cuántas imágenes hay en public/pictures (igual que PICTURE_COUNT en src/lib/pictures.js)
create or replace function public.pic_image_count()
returns integer language sql immutable as $$ select 100 $$;

create or replace function public.pic_other(p_team text)
returns text language sql immutable as $$ select case when p_team = 'r' then 'b' else 'r' end $$;

-- Fila de estado de esta fiesta, bloqueada: ordena los toques que llegan a la vez
create or replace function public.pic_lock()
returns public.pic_state language plpgsql security definer set search_path = public as $$
declare v_event uuid := active_event_id(); v_s pic_state%rowtype;
begin
  if v_event is null then raise exception 'No hay una fiesta activa'; end if;
  insert into pic_state (event_id) values (v_event) on conflict do nothing;
  select * into v_s from pic_state where event_id = v_event for update;
  return v_s;
end $$;

create or replace function public.pic_bump(p_event uuid)
returns void language sql security definer set search_path = public as $$
  update pic_state set version = version + 1, updated_at = now() where event_id = p_event
$$;

create or replace function public.pic_left(p_game uuid, p_team text)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from pic_cards where game_id = p_game and owner = p_team and not revealed
$$;

-- ¿Cuenta su voto? Ni jefe, ni alguien que ya vio los colores, ni ausente, ni desconectado
create or replace function public.pic_voters(p_game uuid, p_team text)
returns setof uuid language sql stable security definer set search_path = public as $$
  select s.player_id from pic_seats s join players p on p.id = s.player_id
  where s.game_id = p_game and s.team = p_team and not s.is_boss and not s.knows_key
    and not p.away and s.last_seen > now() - interval '90 seconds'
$$;

-- Votos iguales que hacen falta. El tipo de acuerdo sale del tamaño del equipo (no cambia
-- si alguien se desconecta); la cantidad, de quienes están conectados.
create or replace function public.pic_need(p_game uuid, p_team text, p_mode text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare
  v_team integer := (select count(*) from pic_seats
                     where game_id = p_game and team = p_team and not is_boss and not knows_key);
  v_here integer := (select count(*) from pic_voters(p_game, p_team));
begin
  if p_mode = 'all' or (p_mode = 'auto' and v_team <= 4) then return greatest(v_here, 1); end if;
  return greatest(v_here, 1) / 2 + 1;
end $$;

create or replace function public.pic_finish(p_event uuid, p_winner text, p_ev jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_n integer;
begin
  select * into v_s from pic_state where event_id = p_event;
  if v_s.status <> 'playing' then return; end if;
  select number into v_n from pic_games where id = v_s.game_id;
  if v_s.pts_win > 0 then
    insert into points_ledger (event_id, player_id, source, points, reason)
    select p_event, player_id, 'pictures', v_s.pts_win, 'Código Secreto: ganó su equipo (partida #' || v_n || ')'
    from pic_seats where game_id = v_s.game_id and team = p_winner;
  end if;
  delete from pic_votes where game_id = v_s.game_id;
  delete from pic_selection where game_id = v_s.game_id;
  update pic_state set status = 'finished', phase = null, winner = p_winner, ends_at = null, last_event = p_ev
  where event_id = p_event;
end $$;

-- Cierra el turno: guarda lo pendiente y le toca al otro equipo con el reloj completo
create or replace function public.pic_end_turn(p_event uuid, p_ev jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_owed integer;
begin
  select * into v_s from pic_state where event_id = p_event;
  v_owed := case when v_s.turn = 'r' then v_s.owed_r else v_s.owed_b end;
  if v_s.phase = 'guess' and not v_s.bonus then v_owed := v_owed + v_s.clue_count - v_s.hits; end if;
  v_owed := greatest(0, least(v_owed, pic_left(v_s.game_id, v_s.turn)));
  delete from pic_votes where game_id = v_s.game_id;
  delete from pic_selection where game_id = v_s.game_id;
  update pic_state set
    owed_r = case when turn = 'r' then v_owed else least(owed_r, pic_left(game_id, 'r')) end,
    owed_b = case when turn = 'b' then v_owed else least(owed_b, pic_left(game_id, 'b')) end,
    turn = pic_other(turn), turn_no = turn_no + 1, phase = 'clue', clue_word = null, clue_count = null,
    hits = 0, bonus = false, last_event = p_ev || jsonb_build_object('owed', v_owed),
    ends_at = case when turn_seconds > 0 then now() + make_interval(secs => turn_seconds) end
  where event_id = p_event;
end $$;

-- Destapa una imagen y aplica las reglas
create or replace function public.pic_reveal(p_event uuid, p_pos integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s     pic_state%rowtype;
  v_owner text;
  v_image integer;
  v_owed  integer;
  v_left  integer;
  v_plus  integer := 0;
  v_ev    jsonb;
begin
  select * into v_s from pic_state where event_id = p_event;
  update pic_cards set revealed = true where game_id = v_s.game_id and pos = p_pos and not revealed
  returning owner, image into v_owner, v_image;
  if v_owner is null then return; end if;
  delete from pic_selection where game_id = v_s.game_id and pos = p_pos;
  delete from pic_votes where game_id = v_s.game_id;

  v_ev := jsonb_build_object('pos', p_pos, 'image', v_image, 'owner', v_owner, 'team', v_s.turn,
            'word', v_s.clue_word, 'count', v_s.clue_count, 'at', clock_timestamp());

  if v_owner = 'k' then
    perform pic_finish(p_event, pic_other(v_s.turn), v_ev || '{"type":"killer"}'); return;
  end if;
  if v_owner in ('r', 'b') and pic_left(v_s.game_id, v_owner) = 0 then
    if v_owner = v_s.turn and not v_s.bonus then
      update pic_clues set hits = hits + 1 where game_id = v_s.game_id and turn_no = v_s.turn_no;
    end if;
    perform pic_finish(p_event, v_owner, v_ev || '{"type":"win"}'); return;
  end if;
  if v_owner <> v_s.turn then
    perform pic_end_turn(p_event, v_ev || jsonb_build_object('type', 'miss', 'hits', v_s.hits)); return;
  end if;

  -- Era de su equipo
  v_left := pic_left(v_s.game_id, v_s.turn);
  v_owed := least(case when v_s.turn = 'r' then v_s.owed_r else v_s.owed_b end, v_left);
  if v_s.bonus then
    v_owed := least(greatest(v_owed - 1, 0), v_left);
    update pic_state set owed_r = case when turn = 'r' then v_owed else owed_r end,
                         owed_b = case when turn = 'b' then v_owed else owed_b end,
                         last_event = v_ev || jsonb_build_object('type', 'hit', 'bonus', true, 'plus', 0, 'owed', v_owed)
    where event_id = p_event;
    if v_owed = 0 then
      perform pic_end_turn(p_event, v_ev || jsonb_build_object('type', 'done', 'bonus', true, 'plus', 0));
    end if;
    return;
  end if;

  v_plus := case when v_s.ends_at is null then 0 else v_s.extra_seconds end;
  update pic_clues set hits = hits + 1 where game_id = v_s.game_id and turn_no = v_s.turn_no;
  update pic_state set hits = hits + 1, ends_at = ends_at + make_interval(secs => v_plus),
    owed_r = case when turn = 'r' then v_owed else owed_r end,
    owed_b = case when turn = 'b' then v_owed else owed_b end,
    bonus = (v_s.hits + 1 >= v_s.clue_count and v_owed > 0),
    last_event = v_ev || jsonb_build_object('type', 'hit', 'plus', v_plus, 'hits', v_s.hits + 1, 'owed', v_owed,
                   'bonus', v_s.hits + 1 >= v_s.clue_count and v_owed > 0)
  where event_id = p_event;
  if v_s.hits + 1 >= v_s.clue_count and v_owed = 0 then
    perform pic_end_turn(p_event, v_ev || jsonb_build_object('type', 'done', 'plus', 0, 'hits', v_s.hits + 1));
  end if;
end $$;

-- ¿Ya hay acuerdo? Destapa o para. Devuelve si pasó algo.
create or replace function public.pic_check(p_event uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_pos integer;
begin
  select * into v_s from pic_state where event_id = p_event;
  if v_s.status <> 'playing' or v_s.phase <> 'guess' then return false; end if;
  select v.pos into v_pos from pic_votes v
  where v.game_id = v_s.game_id and v.player_id in (select pic_voters(v_s.game_id, v_s.turn))
  group by v.pos having count(*) >= pic_need(v_s.game_id, v_s.turn, v_s.vote_mode)
  limit 1;
  if v_pos is null then return false; end if;
  if v_pos = 0 then
    perform pic_end_turn(p_event, jsonb_build_object('type', 'stop', 'team', v_s.turn, 'word', v_s.clue_word,
      'count', v_s.clue_count, 'hits', v_s.hits, 'at', clock_timestamp()));
  else
    perform pic_reveal(p_event, v_pos);
  end if;
  return true;
end $$;

-- Se acabó el tiempo → pasa el turno
create or replace function public.pic_expire(p_event uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  select * into v_s from pic_state where event_id = p_event;
  if v_s.status = 'playing' and v_s.ends_at is not null and clock_timestamp() >= v_s.ends_at then
    perform pic_end_turn(p_event, jsonb_build_object('type', 'time', 'team', v_s.turn, 'word', v_s.clue_word,
      'count', v_s.clue_count, 'hits', v_s.hits, 'at', clock_timestamp()));
    return true;
  end if;
  return false;
end $$;

-- Sortea jefe para cada equipo que no tenga: primero quien menos veces lo fue
create or replace function public.pic_draw_bosses(p_event uuid, p_game uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_t text; v_id uuid;
begin
  foreach v_t in array array['r', 'b'] loop
    if exists (select 1 from pic_seats where game_id = p_game and team = v_t and is_boss) then continue; end if;
    select s.player_id into v_id from pic_seats s
    where s.game_id = p_game and s.team = v_t
    order by (select count(*) from pic_seats o join pic_games g on g.id = o.game_id
              where g.event_id = p_event and g.started and o.is_boss and o.player_id = s.player_id), random()
    limit 1;
    update pic_seats set is_boss = true where game_id = p_game and player_id = v_id;
  end loop;
end $$;

-- Reparte de nuevo a estas personas: equipos parejos al azar
create or replace function public.pic_deal_teams(p_event uuid, p_game uuid, p_players uuid[], p_boss_mode text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_all    uuid[];
  v_bosses uuid[] := '{}';
  v_first  text := case when random() < 0.5 then 'r' else 'b' end;
begin
  if p_boss_mode = 'random' then
    -- Los jefes salen de todo el grupo (así nadie repite mientras falte alguien) y después se reparte
    v_bosses := array(select u from unnest(p_players) u
      order by (select count(*) from pic_seats o join pic_games g on g.id = o.game_id
                where g.event_id = p_event and g.started and o.is_boss and o.player_id = u),
      -- a igualdad, mejor alguien que no lo fue en la partida anterior
      u in (select o.player_id from pic_seats o where o.is_boss and o.game_id =
            (select id from pic_games where event_id = p_event and started order by number desc limit 1)),
      random() limit 2);
  end if;
  v_all := array(select u from unnest(p_players) u where u <> all(v_bosses) order by random());
  if cardinality(v_bosses) = 2 then
    v_bosses := array(select u from unnest(v_bosses) u order by random());
  end if;
  delete from pic_seats where game_id = p_game;
  insert into pic_seats (game_id, player_id, team, is_boss)
  select p_game, t.u, case when t.ord % 2 = 1 then v_first else pic_other(v_first) end, t.ord <= cardinality(v_bosses)
  from unnest(v_bosses || v_all) with ordinality as t(u, ord);
end $$;

-- Lo que ve todo el mundo; con p_key también los colores
create or replace function public.pic_view(p_key boolean)
returns json language plpgsql stable security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_open boolean;
begin
  select * into v_s from pic_state where event_id = active_event_id();
  if v_s.event_id is null or v_s.status = 'none' then return json_build_object('status', 'none', 'now', clock_timestamp()); end if;
  v_open := p_key or v_s.status = 'finished';
  return json_build_object(
    'now', clock_timestamp(), 'status', v_s.status, 'game_id', v_s.game_id,
    'number', (select number from pic_games where id = v_s.game_id),
    'settings', json_build_object('turn_seconds', v_s.turn_seconds, 'extra_seconds', v_s.extra_seconds,
      'vote_mode', v_s.vote_mode, 'boss_mode', v_s.boss_mode, 'pts_win', v_s.pts_win),
    'starts', v_s.starts, 'turn', v_s.turn, 'turn_no', v_s.turn_no, 'phase', v_s.phase,
    'clue', case when v_s.clue_word is not null then json_build_object('word', v_s.clue_word, 'count', v_s.clue_count) end,
    'hits', v_s.hits, 'bonus', v_s.bonus, 'owed', case when v_s.turn = 'r' then v_s.owed_r else v_s.owed_b end,
    'owed_words', (select coalesce(json_agg(c.word order by c.turn_no), '[]') from pic_clues c
                   where c.game_id = v_s.game_id and c.team = v_s.turn and c.hits < c.count and c.turn_no < v_s.turn_no),
    'ends_at', v_s.ends_at, 'winner', v_s.winner, 'last_event', v_s.last_event,
    'left', case when v_s.status in ('playing', 'finished')
              then json_build_object('r', pic_left(v_s.game_id, 'r'), 'b', pic_left(v_s.game_id, 'b')) end,
    'cards', case when v_s.status in ('playing', 'finished') then
      (select json_agg(json_build_object('pos', pos, 'image', image, 'revealed', revealed,
                'owner', case when revealed or v_open then owner end) order by pos)
       from pic_cards where game_id = v_s.game_id) else '[]'::json end,
    'selection', (select coalesce(json_agg(json_build_object('pos', x.pos, 'image', c.image, 'by', pname(x.added_by),
                    'voters', (select coalesce(json_agg(pname(v.player_id) order by pname(v.player_id)), '[]') from pic_votes v
                               where v.game_id = x.game_id and v.pos = x.pos
                                 and v.player_id in (select pic_voters(v_s.game_id, v_s.turn)))) order by x.added_at), '[]')
                  from pic_selection x join pic_cards c on c.game_id = x.game_id and c.pos = x.pos
                  where x.game_id = v_s.game_id),
    'stop_voters', (select coalesce(json_agg(pname(v.player_id)), '[]') from pic_votes v
                    where v.game_id = v_s.game_id and v.pos = 0
                      and v.player_id in (select pic_voters(v_s.game_id, v_s.turn))),
    'need', case when v_s.status = 'playing' then pic_need(v_s.game_id, v_s.turn, v_s.vote_mode) end,
    'voters', case when v_s.status = 'playing' then (select count(*) from pic_voters(v_s.game_id, v_s.turn)) end,
    'teams', (select coalesce(json_agg(json_build_object('id', p.id, 'name', coalesce(p.nickname, p.name), 'team', s.team,
                'boss', s.is_boss, 'spectator', s.knows_key and not s.is_boss, 'away', p.away,
                'offline', v_s.status = 'playing' and s.last_seen <= now() - interval '90 seconds')
                order by s.team desc, s.is_boss desc, lower(p.name)), '[]')
              from pic_seats s join players p on p.id = s.player_id where s.game_id = v_s.game_id)
  );
end $$;

-- =====================================================================
-- RPC: PANTALLA E INVITADOS
-- =====================================================================
create or replace function public.pic_board()
returns json language sql stable security definer set search_path = public as $$ select pic_view(false) $$;

create or replace function public.pic_my_view()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_player uuid := current_player_id();
  v_s      pic_state%rowtype;
  v_seat   pic_seats%rowtype;
begin
  select * into v_s from pic_state where event_id = active_event_id();
  if v_player is not null then
    select * into v_seat from pic_seats where game_id = v_s.game_id and player_id = v_player;
  end if;
  return json_build_object(
    'view', pic_view(coalesce(v_seat.is_boss, false) and v_s.status = 'playing'),
    'me', case when v_seat.player_id is not null then json_build_object('id', v_player, 'team', v_seat.team,
      'boss', v_seat.is_boss, 'spectator', v_seat.knows_key and not v_seat.is_boss, 'away', is_away(v_player),
      'vote', (select pos from pic_votes where game_id = v_s.game_id and player_id = v_player)) end);
end $$;

-- "Sigo aquí" (cada 20 s) y reloj: cualquiera puede llamarla; el servidor decide si pasó algo
create or replace function public.pic_tick()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_s      pic_state%rowtype;
  v_was    boolean;
begin
  select * into v_s from pic_state where event_id = v_event;
  if v_s.status is distinct from 'playing' then return; end if;
  v_s := pic_lock();
  if v_s.status <> 'playing' then return; end if;
  if v_player is not null then
    select last_seen <= now() - interval '90 seconds' into v_was from pic_seats
    where game_id = v_s.game_id and player_id = v_player;
    update pic_seats set last_seen = now() where game_id = v_s.game_id and player_id = v_player;
  end if;
  -- Avisar solo si algo cambió: terminó el tiempo, alguien se desconectó y ya hay acuerdo, o alguien volvió
  if pic_expire(v_event) or pic_check(v_event) or coalesce(v_was, false) then perform pic_bump(v_event); end if;
end $$;

-- El jefe del primer turno pone a correr el reloj (el anfitrión también puede)
create or replace function public.pic_begin()
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype := pic_lock();
begin
  if v_s.status <> 'playing' or v_s.phase <> 'ready' then return; end if;
  if not is_admin() and not exists (select 1 from pic_seats where game_id = v_s.game_id
       and player_id = current_player_id() and is_boss and team = v_s.turn) then
    raise exception 'Solo el jefe que empieza puede hacer esto';
  end if;
  update pic_state set phase = 'clue',
    ends_at = case when turn_seconds > 0 then now() + make_interval(secs => turn_seconds) end
  where event_id = v_s.event_id;
  perform pic_bump(v_s.event_id);
end $$;

create or replace function public.pic_give_clue(p_word text, p_count integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype := pic_lock(); v_word text := upper(trim(coalesce(p_word, ''))); v_left integer;
begin
  if v_s.status <> 'playing' then raise exception 'No hay una partida en juego'; end if;
  if not exists (select 1 from pic_seats where game_id = v_s.game_id and player_id = current_player_id()
                 and is_boss and team = v_s.turn) then raise exception 'No es tu turno de dar la pista'; end if;
  if pic_expire(v_s.event_id) then perform pic_bump(v_s.event_id); return; end if;
  if v_s.phase <> 'clue' then raise exception 'La pista ya está dada'; end if;
  if v_word = '' or v_word ~ '\s' or char_length(v_word) > 24 then
    raise exception 'La pista es una sola palabra, de hasta 24 letras';
  end if;
  v_left := pic_left(v_s.game_id, v_s.turn);
  if p_count is null or p_count < 1 or p_count > v_left then raise exception 'El número va de 1 a %', v_left; end if;
  insert into pic_clues (game_id, turn_no, team, word, count) values (v_s.game_id, v_s.turn_no, v_s.turn, v_word, p_count);
  update pic_state set phase = 'guess', clue_word = v_word, clue_count = p_count, hits = 0, bonus = false,
    last_event = jsonb_build_object('type', 'clue', 'team', turn, 'word', v_word, 'count', p_count, 'at', clock_timestamp())
  where event_id = v_s.event_id;
  perform pic_bump(v_s.event_id);
end $$;

-- ¿Puedo tocar? Devuelve null si el tiempo ya se acabó (el turno pasa solo)
create or replace function public.pic_can_play()
returns public.pic_state language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype := pic_lock(); v_me uuid := current_player_id();
begin
  if v_s.status <> 'playing' then raise exception 'No hay una partida en juego'; end if;
  update pic_seats set last_seen = now() where game_id = v_s.game_id and player_id = v_me;
  if pic_expire(v_s.event_id) then perform pic_bump(v_s.event_id); return null; end if;
  if v_s.phase <> 'guess' then raise exception 'Todavía no hay pista'; end if;
  if v_me is null or v_me not in (select pic_voters(v_s.game_id, v_s.turn)) then
    raise exception 'Ahora no te toca elegir';
  end if;
  return v_s;
end $$;

-- Agregar o quitar una imagen de la selección del equipo (máximo 3)
create or replace function public.pic_select(p_pos integer, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype := pic_can_play();
begin
  if v_s.event_id is null then return; end if;
  if p_on then
    if exists (select 1 from pic_selection where game_id = v_s.game_id and pos = p_pos) then return; end if;
    if not exists (select 1 from pic_cards where game_id = v_s.game_id and pos = p_pos and not revealed) then
      raise exception 'Esa imagen ya está destapada';
    end if;
    if (select count(*) from pic_selection where game_id = v_s.game_id) >= 3 then
      raise exception 'La selección ya tiene 3 imágenes. Quita una primero.';
    end if;
    insert into pic_selection (game_id, pos, added_by) values (v_s.game_id, p_pos, current_player_id());
  else
    delete from pic_votes where game_id = v_s.game_id and pos = p_pos;
    delete from pic_selection where game_id = v_s.game_id and pos = p_pos;
  end if;
  perform pic_bump(v_s.event_id);
end $$;

-- p_pos: una imagen de la selección, 0 = parar aquí, null = quitar mi voto.
-- p_turn_no: el turno que veía el celular; si ya cambió, el voto no cuenta.
create or replace function public.pic_vote(p_pos integer, p_turn_no integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype := pic_can_play(); v_me uuid := current_player_id();
begin
  if v_s.event_id is null or v_s.turn_no <> p_turn_no then return; end if;
  if p_pos is null then
    delete from pic_votes where game_id = v_s.game_id and player_id = v_me;
  else
    if p_pos = 0 and v_s.hits = 0 then raise exception 'Primero destapen al menos una imagen'; end if;
    if p_pos <> 0 and not exists (select 1 from pic_selection where game_id = v_s.game_id and pos = p_pos) then
      raise exception 'Esa imagen ya no está en la selección';
    end if;
    insert into pic_votes (game_id, player_id, pos) values (v_s.game_id, v_me, p_pos)
    on conflict (game_id, player_id) do update set pos = excluded.pos;
    perform pic_check(v_s.event_id);
  end if;
  perform pic_bump(v_s.event_id);
end $$;

-- =====================================================================
-- RPC: ANFITRIÓN (nunca recibe los colores: puede jugar)
-- =====================================================================
create or replace function public.admin_pic_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  select * into v_s from pic_state where event_id = active_event_id();
  return json_build_object('view', pic_view(false), 'settings', json_build_object(
    'turn_seconds', coalesce(v_s.turn_seconds, 60), 'extra_seconds', coalesce(v_s.extra_seconds, 10),
    'vote_mode', coalesce(v_s.vote_mode, 'auto'), 'boss_mode', coalesce(v_s.boss_mode, 'random'),
    'pts_win', coalesce(v_s.pts_win, 10)));
end $$;

create or replace function public.admin_pic_settings(
  p_turn integer, p_extra integer, p_vote text, p_points integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status = 'playing' then raise exception 'Los ajustes se cambian entre partidas'; end if;
  if p_turn not between 0 and 600 or p_extra not between 0 and 60 or p_points not between 0 and 500
     or p_vote not in ('auto', 'all', 'majority') then raise exception 'Ajuste inválido'; end if;
  update pic_state set turn_seconds = p_turn, extra_seconds = p_extra, vote_mode = p_vote, pts_win = p_points
  where event_id = v_s.event_id;
  perform pic_bump(v_s.event_id);
end $$;

-- Armar equipos al azar con estas personas (también sirve para "mezclar" y "otra partida")
create or replace function public.admin_pic_prepare(p_players uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_ids uuid[]; v_game uuid;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status = 'playing' then raise exception 'Ya hay una partida en juego. Termínala o cancélala.'; end if;
  v_ids := array(select id from players where id = any(p_players) and event_id = v_s.event_id and approved and not away);
  if cardinality(v_ids) < 4 then raise exception 'Se necesitan al menos 4 jugadores presentes'; end if;
  if v_s.status = 'setup' then
    v_game := v_s.game_id;
  else
    insert into pic_games (event_id, number)
    values (v_s.event_id, (select coalesce(max(number), 0) + 1 from pic_games where event_id = v_s.event_id))
    returning id into v_game;
  end if;
  perform pic_deal_teams(v_s.event_id, v_game, v_ids, v_s.boss_mode);
  update pic_state set status = 'setup', game_id = v_game, phase = null, turn = null, starts = null, winner = null,
    last_event = null, clue_word = null, clue_count = null, ends_at = null, hits = 0, bonus = false, owed_r = 0, owed_b = 0, turn_no = 0
  where event_id = v_s.event_id;
  update dashboard_state set mode = 'pictures', updated_at = now() where event_id = v_s.event_id;
  perform pic_bump(v_s.event_id);
end $$;

-- Jefes: 'random' los sortea de nuevo; 'manual' los deja para que el anfitrión los elija
create or replace function public.admin_pic_boss_mode(p_mode text)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  if p_mode not in ('random', 'manual') then raise exception 'Opción inválida'; end if;
  v_s := pic_lock();
  if v_s.status = 'playing' then raise exception 'La partida ya empezó'; end if;
  update pic_state set boss_mode = p_mode where event_id = v_s.event_id;
  if v_s.status = 'setup' and p_mode = 'random' then
    update pic_seats set is_boss = false where game_id = v_s.game_id;
    perform pic_draw_bosses(v_s.event_id, v_s.game_id);
  end if;
  perform pic_bump(v_s.event_id);
end $$;

-- Nombrar jefe. En plena partida reemplaza al anterior, que ya no podrá votar porque vio los colores.
create or replace function public.admin_pic_set_boss(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_team text;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status not in ('setup', 'playing') then raise exception 'No hay una partida abierta'; end if;
  select team into v_team from pic_seats where game_id = v_s.game_id and player_id = p_player;
  if v_team is null then raise exception 'Esa persona no está en la partida'; end if;
  update pic_seats set is_boss = (player_id = p_player), knows_key = knows_key or (v_s.status = 'playing' and player_id = p_player)
  where game_id = v_s.game_id and team = v_team;
  delete from pic_votes where game_id = v_s.game_id and player_id = p_player;
  if v_s.status = 'playing' then perform pic_check(v_s.event_id);
  else update pic_state set boss_mode = 'manual' where event_id = v_s.event_id; end if;
  perform pic_bump(v_s.event_id);
end $$;

-- Pasar a alguien al otro equipo (antes de empezar)
create or replace function public.admin_pic_move(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status <> 'setup' then raise exception 'Los equipos se cambian antes de empezar'; end if;
  update pic_seats set team = pic_other(team), is_boss = false where game_id = v_s.game_id and player_id = p_player;
  if v_s.boss_mode = 'random' then perform pic_draw_bosses(v_s.event_id, v_s.game_id); end if;
  perform pic_bump(v_s.event_id);
end $$;

-- Alguien llegó tarde: entra al equipo con menos gente
create or replace function public.admin_pic_add(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype; v_team text;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status not in ('setup', 'playing') then raise exception 'No hay una partida abierta'; end if;
  if not exists (select 1 from players where id = p_player and event_id = v_s.event_id and approved and not away) then
    raise exception 'Esa persona no está disponible';
  end if;
  select t into v_team from unnest(array['r', 'b']) t
  order by (select count(*) from pic_seats where game_id = v_s.game_id and team = t), random() limit 1;
  insert into pic_seats (game_id, player_id, team) values (v_s.game_id, p_player, v_team) on conflict do nothing;
  perform pic_bump(v_s.event_id);
end $$;

-- Empezar: aquí se sortea todo el tablero
create or replace function public.admin_pic_start()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s      pic_state%rowtype;
  v_recent integer[];
  v_ever   integer[];
  v_images integer[];
  v_owners text[];
  v_starts text;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status <> 'setup' then raise exception 'Primero arma los equipos'; end if;
  if exists (select 1 from unnest(array['r', 'b']) t
             where (select count(*) from pic_seats where game_id = v_s.game_id and team = t) < 2) then
    raise exception 'Cada equipo necesita al menos 2 personas';
  end if;
  if (select count(*) from pic_seats where game_id = v_s.game_id and is_boss) <> 2 then
    raise exception 'Falta elegir un jefe para cada equipo';
  end if;

  -- 1) Imágenes: primero las que nunca salieron en esta fiesta; nunca las de las 3 partidas anteriores
  v_recent := array(select unnest(images) from (select images from pic_games
                    where event_id = v_s.event_id and started order by number desc limit 3) g);
  v_ever := array(select distinct unnest(images) from pic_games where event_id = v_s.event_id and started);
  v_images := array(select i from generate_series(1, pic_image_count()) i
                    order by i = any(v_recent), i = any(v_ever), random() limit 20);
  -- 2) Sus lugares en el tablero (barajado aparte)
  v_images := array(select i from unnest(v_images) i order by random());
  -- 3) Quién empieza: busca 8 imágenes; el otro, 7
  v_starts := case when random() < 0.5 then 'r' else 'b' end;
  -- 4) De quién es cada lugar (otro barajado)
  v_owners := array_fill(v_starts, array[8]) || array_fill(pic_other(v_starts), array[7])
              || array_fill('n'::text, array[4]) || array['k'::text];
  v_owners := array(select o from unnest(v_owners) o order by random());

  delete from pic_cards where game_id = v_s.game_id;
  insert into pic_cards (game_id, pos, image, owner)
  select v_s.game_id, p, v_images[p], v_owners[p] from generate_series(1, 20) p;
  update pic_games set images = v_images, started = true where id = v_s.game_id;
  update pic_seats set knows_key = is_boss, last_seen = now() where game_id = v_s.game_id;
  update pic_state set status = 'playing', starts = v_starts, turn = v_starts, turn_no = 1, phase = 'ready',
    hits = 0, bonus = false, owed_r = 0, owed_b = 0, ends_at = null, winner = null, clue_word = null, clue_count = null,
    last_event = jsonb_build_object('type', 'start', 'team', v_starts, 'at', clock_timestamp())
  where event_id = v_s.event_id;
  update dashboard_state set mode = 'pictures', updated_at = now() where event_id = v_s.event_id;
  perform pic_bump(v_s.event_id);
end $$;

-- Pasar el turno a mano (por si el equipo se quedó trabado)
create or replace function public.admin_pic_skip()
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status <> 'playing' then raise exception 'No hay una partida en juego'; end if;
  perform pic_end_turn(v_s.event_id, jsonb_build_object('type', 'stop', 'team', v_s.turn, 'word', v_s.clue_word,
    'count', v_s.clue_count, 'hits', v_s.hits, 'at', clock_timestamp()));
  perform pic_bump(v_s.event_id);
end $$;

-- Cancelar o cerrar la partida (sin puntos)
create or replace function public.admin_pic_cancel()
returns void language plpgsql security definer set search_path = public as $$
declare v_s pic_state%rowtype;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  v_s := pic_lock();
  if v_s.status = 'setup' then delete from pic_games where id = v_s.game_id; end if;
  update pic_state set status = 'none', game_id = null, phase = null, turn = null, ends_at = null, last_event = null, winner = null
  where event_id = v_s.event_id;
  update dashboard_state set mode = 'leaderboard', updated_at = now() where event_id = v_s.event_id and mode = 'pictures';
  perform pic_bump(v_s.event_id);
end $$;

-- =====================================================================
-- FUNCIONES COMPARTIDAS: la última versión de cada una más este juego
-- =====================================================================
alter table public.events alter column enabled_games
  set default array['costume', 'codes', 'persona', 'impostor', 'gift', 'wolf', 'pictures'];

-- Parte de la versión de 11_fase10_multifiesta.sql
create or replace function public.admin_set_games(p_games text[])
returns void language plpgsql security definer set search_path = public as $$
declare v_event uuid := active_event_id();
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  if exists (select 1 from unnest(coalesce(p_games, '{}')) g
             where g not in ('costume', 'codes', 'persona', 'impostor', 'gift', 'wolf', 'pictures')) then
    raise exception 'Juego desconocido';
  end if;
  update events set enabled_games = coalesce(p_games, '{}') where id = v_event;
  perform ensure_rows_for(v_event);
  -- Toca la pantalla para que todos (tiempo real) recarguen
  update dashboard_state set updated_at = now() where event_id = v_event;
end $$;

-- Parte de la versión de 08_fase7_lobo.sql
create or replace function public.admin_set_dashboard(p_mode text)
returns void language plpgsql security definer set search_path = public as $$
declare v_event uuid;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  if p_mode not in ('leaderboard', 'costume_reveal', 'codes', 'persona', 'impostor', 'gift', 'wolf', 'pictures', 'final') then
    raise exception 'Modo inválido';
  end if;
  v_event := ensure_event_rows();
  update dashboard_state set mode = p_mode, updated_at = now() where event_id = v_event;
end $$;

-- Parte de la versión de 09_fase8_ausentes_pestanas.sql
create or replace function public.away_changed(p_player uuid, p_away boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_event uuid := active_event_id();
  v_w     wolf_state%rowtype;
  v_i     impostor_game%rowtype;
  v_c     pic_state%rowtype;
begin
  -- Hombre Lobo
  select * into v_w from wolf_state where event_id = v_event;
  if v_w.status in ('lobby', 'setup') then
    perform wolf_sync_lobby();
  elsif v_w.status = 'playing' and p_away then
    -- Lo que eligió (o lo que eligieron sobre él) en la fase actual deja de contar
    delete from wolf_actions where game_id = v_w.game_id and seq = v_w.seq
      and (actor_id = p_player or target_id = p_player);
  end if;
  update wolf_state set version = version + 1, updated_at = now() where event_id = v_event;

  -- Impostor: sus votos (y los votos hacia él) de la votación abierta dejan de contar
  select * into v_i from impostor_game where event_id = v_event;
  if p_away and v_i.status = 'playing' and v_i.vote_status = 'open' then
    delete from impostor_votes where round_id = v_i.current_round_id and vote_no = v_i.vote_no
      and (voter_id = p_player or target_id = p_player);
  end if;
  update impostor_game set updated_at = now() where event_id = v_event;
  update gift_game set updated_at = now() where event_id = v_event;

  -- Código Secreto: su voto deja de contar, y quizá con eso ya hay acuerdo
  if exists (select 1 from pic_state where event_id = v_event and status in ('setup', 'playing')) then
    v_c := pic_lock();
    if p_away then delete from pic_votes where game_id = v_c.game_id and player_id = p_player;
    else update pic_seats set last_seen = now() where game_id = v_c.game_id and player_id = p_player; end if;
    if not pic_expire(v_event) then perform pic_check(v_event); end if;
    perform pic_bump(v_event);
  end if;
end $$;

-- Parte de la versión de 09_fase8_ausentes_pestanas.sql
create or replace function public.get_my_games()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_event  uuid := active_event_id();
  v_player uuid := current_player_id();
  v_c      text;
  v_h      text;
  v_p      persona_game%rowtype;
  v_pr     persona_rounds%rowtype;
  v_i      impostor_game%rowtype;
  v_g      gift_game%rowtype;
  v_w      wolf_state%rowtype;
  v_wv     json;
  v_cs     pic_state%rowtype;
  v_seat   pic_seats%rowtype;
  v_games  json[] := '{}';
  v_att    boolean;
  v_act    text;
begin
  if v_player is null then return json_build_object('away', false, 'games', '[]'::json); end if;

  -- 🐺 Hombre Lobo
  select * into v_w from wolf_state where event_id = v_event;
  if v_w.status in ('lobby', 'setup', 'playing', 'finished') and v_w.game_id is not null then
    v_wv := wolf_my_view();
    v_act := v_wv->>'action';
    v_att := v_w.status = 'playing' and v_w.narrator_id is distinct from v_player and (
               (coalesce((v_wv->>'joined')::boolean, false) and not coalesce((v_wv->>'card_seen')::boolean, true))
               or (v_act in ('wolf', 'seer', 'mayor', 'vote', 'shoot', 'successor') and (v_wv->'my_choice'->>v_act) is null)
               or v_act = 'witch');
    v_games := v_games || json_build_object('id', 'wolf', 'key', 'wolf:' || v_w.game_id, 'status', v_w.status,
                 'narrator', v_w.narrator_id = v_player, 'attention', coalesce(v_att, false),
                 'live', v_w.status <> 'finished');
  end if;

  -- 🖼 Código Secreto (mientras se arman los equipos todavía no aparece)
  select * into v_cs from pic_state where event_id = v_event;
  if v_cs.status in ('playing', 'finished') then
    select * into v_seat from pic_seats where game_id = v_cs.game_id and player_id = v_player;
    v_att := v_cs.status = 'playing' and v_seat.team = v_cs.turn and (
               (v_seat.is_boss and v_cs.phase in ('ready', 'clue'))
               or (v_cs.phase = 'guess' and not v_seat.is_boss and not v_seat.knows_key and not is_away(v_player)
                   and not exists (select 1 from pic_votes where game_id = v_cs.game_id and player_id = v_player)));
    v_games := v_games || json_build_object('id', 'pictures', 'key', 'pictures:' || v_cs.game_id, 'status', v_cs.status,
                 'attention', coalesce(v_att, false), 'live', v_cs.status = 'playing');
  end if;

  -- 🎁 Regalo Loco
  select * into v_g from gift_game where event_id = v_event;
  if v_g.status is not null and v_g.status <> 'none' and v_g.current_round_id is not null then
    v_att := (v_g.status = 'writing' and exists (
                select 1 from gift_chains c where c.round_id = v_g.current_round_id and (
                  (coalesce(c.object_writer_id, c.giver_id) = v_player and c.object_text is null)
                  or (c.use_writer_id = v_player and c.use_text is null)
                  or (c.reaction_writer_id = v_player and c.reaction_text is null))))
          or (v_g.status = 'voting' and not exists (
                select 1 from gift_votes where round_id = v_g.current_round_id and voter_id = v_player));
    v_games := v_games || json_build_object('id', 'gift', 'key', 'gift:' || v_g.current_round_id, 'status', v_g.status,
                 'attention', v_att, 'live', v_g.status <> 'results');
  end if;

  -- 🃏 Impostor
  select * into v_i from impostor_game where event_id = v_event;
  if v_i.status in ('playing', 'finished') and v_i.current_round_id is not null then
    v_att := v_i.status = 'playing' and v_i.vote_status = 'open' and not is_away(v_player)
             and exists (select 1 from impostor_players where round_id = v_i.current_round_id and player_id = v_player and alive)
             and not exists (select 1 from impostor_votes where round_id = v_i.current_round_id and vote_no = v_i.vote_no and voter_id = v_player);
    v_games := v_games || json_build_object('id', 'impostor', 'key', 'impostor:' || v_i.current_round_id, 'status', v_i.status,
                 'attention', v_att, 'live', v_i.status = 'playing');
  end if;

  -- 🕵️ ¿Quién es el personaje?
  select * into v_p from persona_game where event_id = v_event;
  if v_p.round_status in ('voting', 'revealed') and v_p.current_round_id is not null then
    select * into v_pr from persona_rounds where id = v_p.current_round_id;
    v_att := v_p.round_status = 'voting' and v_pr.owner_id <> v_player and now() < v_pr.ends_at
             and not exists (select 1 from persona_votes where round_id = v_pr.id and voter_id = v_player);
    v_games := v_games || json_build_object('id', 'persona', 'key', 'persona:' || v_p.current_round_id, 'status', v_p.round_status,
                 'attention', v_att, 'live', v_p.round_status = 'voting');
  end if;

  -- 🔍 Caza de códigos
  select status into v_h from code_hunt where event_id = v_event;
  if v_h = 'open' then
    v_games := v_games || json_build_object('id', 'codes', 'key', 'codes:open', 'status', v_h, 'attention', false, 'live', true);
  end if;

  -- 🎭 Disfraces
  select status into v_c from costume_contest where event_id = v_event;
  if v_c = 'open' then
    v_games := v_games || json_build_object('id', 'costume', 'key', 'costume:open', 'status', v_c,
                 'attention', not exists (select 1 from costume_ballots where voter_id = v_player), 'live', true);
  end if;

  return json_build_object('away', is_away(v_player), 'games', to_json(v_games));
end $$;

-- Parte de la versión de 09_fase8_ausentes_pestanas.sql
create or replace function public.admin_reset(p_scope text, p_confirm text, p_event_name text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_event uuid;
begin
  if not is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
  if p_confirm is distinct from 'BORRAR' then raise exception 'Confirmación incorrecta'; end if;
  if p_scope not in ('points', 'all') then raise exception 'Opción inválida'; end if;
  v_event := ensure_event_rows();

  delete from points_ledger   where event_id = v_event;
  delete from costume_ballots where event_id = v_event;
  delete from costume_results where event_id = v_event;
  update costume_contest
  set status = 'not_started', reveal_step = 0, opened_at = null, closed_at = null, updated_at = now()
  where event_id = v_event;
  delete from hunt_claims where event_id = v_event;
  delete from hunt_failed where player_id in (select id from players where event_id = v_event);
  update code_hunt set status = 'not_started', updated_at = now() where event_id = v_event;
  delete from persona_rounds where event_id = v_event;
  update persona_game
  set current_round_id = null, round_status = 'none', ends_at = null, votes_count = 0, updated_at = now()
  where event_id = v_event;
  delete from impostor_rounds where event_id = v_event;
  update impostor_game
  set status = 'none', current_round_id = null, vote_no = 0, vote_status = 'none', last_result = null, updated_at = now()
  where event_id = v_event;
  delete from gift_rounds where event_id = v_event;
  update gift_game
  set status = 'none', current_round_id = null, read_index = 0, reveal_step = 0, ends_at = null,
      parts_done = 0, parts_total = 0, voters_done = 0, updated_at = now()
  where event_id = v_event;
  delete from wolf_actions where event_id = v_event;
  delete from wolf_seats where event_id = v_event;
  update wolf_state set status = 'none', phase = null, game_id = null, narrator_id = null, ends_at = null,
    last_result = null, winner = null, excluded = '{}', version = version + 1, updated_at = now()
  where event_id = v_event;
  -- Código Secreto: se conserva qué imágenes salieron, para no repetirlas
  update pic_state set status = 'none', game_id = null, phase = null, turn = null, ends_at = null, last_event = null,
    winner = null, version = version + 1, updated_at = now()
  where event_id = v_event;
  update players set away = false, away_since = null where event_id = v_event and away;
  update dashboard_state set mode = 'leaderboard', frozen_at = null, updated_at = now() where event_id = v_event;

  if p_scope = 'all' then
    delete from players where event_id = v_event and not is_admin;
    if coalesce(trim(p_event_name), '') <> '' then
      update events set name = trim(p_event_name) where id = v_event;
    end if;
  end if;
end $$;

-- =====================================================================
-- PERMISOS Y TIEMPO REAL
-- =====================================================================
-- Internas: si la app pudiera llamarlas, cualquiera vería los colores o destaparía imágenes
revoke execute on function
  public.pic_view(boolean), public.pic_lock(), public.pic_bump(uuid), public.pic_left(uuid, text),
  public.pic_voters(uuid, text), public.pic_need(uuid, text, text), public.pic_finish(uuid, text, jsonb),
  public.pic_end_turn(uuid, jsonb), public.pic_reveal(uuid, integer), public.pic_check(uuid), public.pic_expire(uuid),
  public.pic_draw_bosses(uuid, uuid), public.pic_deal_teams(uuid, uuid, uuid[], text), public.pic_can_play()
from public, anon, authenticated;

grant execute on function
  public.pic_board(), public.pic_my_view(), public.pic_tick(), public.pic_begin(), public.pic_give_clue(text, integer),
  public.pic_select(integer, boolean), public.pic_vote(integer, integer), public.admin_pic_overview(),
  public.admin_pic_settings(integer, integer, text, integer), public.admin_pic_prepare(uuid[]),
  public.admin_pic_boss_mode(text), public.admin_pic_set_boss(uuid), public.admin_pic_move(uuid),
  public.admin_pic_add(uuid), public.admin_pic_start(), public.admin_pic_skip(), public.admin_pic_cancel(),
  public.admin_set_games(text[]), public.admin_set_dashboard(text), public.get_my_games(),
  public.admin_reset(text, text, text)
to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pic_state') then
    alter publication supabase_realtime add table public.pic_state;
  end if;
end $$;
