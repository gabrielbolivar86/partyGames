# 🛠️ Plan de implementación · Oleada 1

> **Estado:** listo para ejecutar · **Creado:** 2026-12-07 · **Versión objetivo:** `0.2.0`
> **Origen:** notas de la última fiesta (Samuel) · **Revisado:** 2026-12-07 con sus correcciones (autovoto solo en El Regalo, ciclo de 3 noches de la Bruja/Yatiri, manada más clara).
> 📘 Contexto de la app: [DOCUMENTACION.md](./DOCUMENTACION.md) · 📝 Registro y progreso: [CHANGELOG.md](./CHANGELOG.md)

Este archivo está pensado para que **un solo prompt en Claude Code** lo ejecute completo con subagentes (uno por tarea), registre el avance en `CHANGELOG.md` y, al terminar, deje un resumen y vuelva a dejar este archivo listo para la **Oleada 2**.

---

## ▶️ Prompt para pegar en Claude Code

Abrir Claude Code en `C:\dev\Personal\partyGames` y pegar:

```
Lee PLAN_IMPLEMENTACION.md y ejecútalo completo siguiendo sus "Reglas de ejecución". Antes de empezar, revisa en CHANGELOG.md el bloque de progreso de esta oleada para retomar donde se quedó (salta las tareas ✅). Lanza un subagente por tarea respetando fases, dependencias y dueños de archivos; registra cada inicio y fin en CHANGELOG.md. Al terminar, escribe el resumen de la oleada en CHANGELOG.md, actualiza DOCUMENTACION.md y deja PLAN_IMPLEMENTACION.md listo para la siguiente oleada.
```

El mismo prompt sirve para **retomar** si la ejecución se corta: solo hay que volver a pegarlo.

---

## 📏 Reglas de ejecución (para el orquestador)

El "orquestador" es la sesión principal de Claude Code que lee este plan. Los "agentes" son los subagentes que lanza.

1. **Solo el orquestador escribe en `CHANGELOG.md`, `DOCUMENTACION.md`, `README.md`, `package.json` y este plan, y solo él hace commits.** Los agentes editan únicamente los archivos de su tarea (tabla "Dueños de archivos") y terminan con un informe.
2. **Progreso en el log.** Al empezar (T0) el orquestador crea en `CHANGELOG.md`, justo debajo de la línea `---` que sigue a la plantilla, el bloque:

   ```markdown
   ## [AAAA-MM-DD] Oleada 1 · EN CURSO
   <!-- PROGRESO-OLEADA-1 -->
   | Tarea | Estado | Inicio | Fin | Commit | Notas |
   |---|---|---|---|---|---|
   | T0 Preparación | ⏳ Pendiente | | | | |
   | T1.1 Regalo: un voto | ⏳ Pendiente | | | | |
   | T1.2 Regalo: sin "para" doble | ⏳ Pendiente | | | | |
   | T2 Impostor: orden aleatorio | ⏳ Pendiente | | | | |
   | T3 Registro según juegos activos | ⏳ Pendiente | | | | |
   | T4.1 Lobo: no linchar | ⏳ Pendiente | | | | |
   | T4.2 Lobo: la manada ve a quién elige cada lobo | ⏳ Pendiente | | | | |
   | T4.3 Lobo: Bruja / Yatiri | ⏳ Pendiente | | | | |
   | T4.4 Lobo: cazador-alcalde elige sucesor | ⏳ Pendiente | | | | |
   | T5 QR en los tableros de la TV | ⏳ Pendiente | | | | |
   | T6 Cierre | ⏳ Pendiente | | | | |
   ```

   Estados: `⏳ Pendiente` · `🔄 En curso` · `✅ Hecha` · `❌ Falló` · `⏭️ Omitida`. Hora en formato local `HH:MM`.
3. **Antes de lanzar una tarea** se marca `🔄 En curso` con la hora. **Al terminar** se marca `✅ Hecha` con la hora, el hash corto del commit y una nota de una línea. Si falla, `❌ Falló` con el motivo, y se sigue con las tareas que no dependen de ella.
4. **Retomar.** Si el bloque `PROGRESO-OLEADA-1` ya existe, no se crea otro: se leen los estados. Las `✅` se saltan. Una `🔄` o `❌` se vuelve a lanzar entera: el agente debe revisar con `git status` / `git diff` qué quedó a medias y completarlo (todas las tareas son repetibles: el SQL usa `create or replace` / `if not exists` y los cambios de código se verifican antes de aplicarse).
5. **Commits.** Uno por tarea (o subtarea), hecho por el orquestador después del informe del agente: `Oleada 1 · T1.1: descripción corta`. Nunca se suben `.env` ni `.claude/`.
6. **Fases y paralelismo.** Fase A (T1, T2, T3, T4) en paralelo, porque no comparten archivos. Fase B (T5) cuando la Fase A terminó. T6 al final. Dentro de T1 y T4 las subtareas van **en orden** y las hace el mismo agente.
7. **SQL.** Cada tarea con base de datos crea **su propio script numerado** (ver tabla). Los scripts no borran datos, se pueden correr varias veces y llevan la cabecera estándar de los scripts existentes. **Nadie corre SQL contra Supabase**: lo corre Samuel a mano después, en orden. Antes de reescribir una función, el agente busca su **última versión** (`grep -n "function public.<nombre>" supabase/*.sql` y toma la del script de número más alto) y parte de ella.
8. **Pruebas.** Cada agente corre `npm test` al terminar. El orquestador corre `npm test` y `npm run build` en T6. Si algo falla, se vuelve a correr solo lo que falló mientras se arregla.
9. **Informe de cada agente** (lo que devuelve al orquestador): archivos tocados, script SQL creado, funciones SQL reemplazadas, CSS que necesita y no pudo escribir (solo T1–T3), pruebas corridas y pasos de prueba manual.
10. **Al terminar todo (T6):** el bloque de progreso se reemplaza por el resumen de la oleada (formato de la plantilla del CHANGELOG), se actualizan DOCUMENTACION.md y README.md, y **este archivo se sobrescribe** con la plantilla de la Oleada 2 (ver T6).

### Dueños de archivos (nadie toca archivos de otra tarea)

| Tarea | Agente | Archivos que puede editar | Script SQL nuevo |
|---|---|---|---|
| T1 | `regalo` | `src/components/GiftGame.jsx`, `src/components/GiftBoard.jsx`, `src/pages/admin/Gift.jsx`, nuevo `src/lib/gift.js` + `src/lib/gift.test.js` | `supabase/14_oleada1_regalo.sql` |
| T2 | `impostor` | `src/pages/admin/Impostor.jsx` (solo textos, si hace falta), `src/lib/impostor.js` | `supabase/15_oleada1_impostor.sql` |
| T3 | `registro` | `src/pages/Join.jsx`, `src/pages/Home.jsx`, `src/components/PersonaGame.jsx`, `src/hooks/useMe.js` | `supabase/16_oleada1_registro.sql` |
| T4 | `lobo` | `src/components/WolfPlay.jsx`, `WolfNarrator.jsx`, `WolfBoard.jsx`, `src/pages/admin/Wolf.jsx`, `src/lib/wolfRoles.js` + nuevo `src/lib/wolfRoles.test.js`, **`src/styles.css`** (solo en Fase A) | `supabase/17_oleada1_lobo.sql` |
| T5 | `qr-tv` | `src/pages/Dashboard.jsx`, nuevo `src/components/JoinQrCorner.jsx`, `src/styles.css`, y los `*Board.jsx` / `CostumeReveal.jsx` / `FinalResults.jsx` solo si hace falta espacio | sin SQL |

Funciones SQL compartidas: `get_my_games()` solo la puede reescribir T4 (si la necesita). `wolf_act`, `wolf_my_view`, `wolf_advance`, `wolf_resolve_night`, `wolf_role_name`, `wolf_players_public`, `wolf_narrator_view` son de T4. `register_player` y `my_status` son de T3. Las funciones del disfraz (`get_costume_status`, `save_costume_ballot`, `admin_costume_close`) **no se tocan** en esta oleada. `vote_gift`, `get_gift_status`, `save_gift_text`, `gift_do_close_writing`, `admin_gift_*` son de T1. `admin_impostor_start` es de T2.

---

## T0 · Preparación (orquestador, sin agente)

1. `git status`. Si `DOCUMENTACION.md`, `CHANGELOG.md` o `PLAN_IMPLEMENTACION.md` no están en git, commit `Docs: documentación, changelog y plan de la Oleada 1` (sin `.claude/` ni `.env`).
2. Si hay otros cambios sin commit que no son de esta oleada, **parar y preguntar** a Samuel.
3. Crear la rama `oleada-1` (o seguir en ella si existe).
4. Crear el bloque de progreso en `CHANGELOG.md` (regla 2) y marcar T0 ✅.

---

## T1 · El Regalo: un voto por persona y sin "para" doble · agente `regalo`

### T1.1 Análisis: ¿un voto o tres? → **Recomendación: un voto por persona**

Cómo funciona hoy (`vote_gift` en `09_fase8_ausentes_pestanas.sql`, `Voting` en `GiftGame.jsx`): cada quien marca **hasta 3** frases y no puede votar frases donde escribió algo. Cada frase tiene 3 autores (objeto, uso, reacción), así que con **N** jugadores cada persona solo puede votar **N − 3** frases:

| Jugadores | Frases que puedo votar | Con 3 votos | Con 1 voto |
|---|---|---|---|
| 4 | 1 | Voto forzado: todas empatan con 1 voto | Igual de forzado (ver regla especial abajo) |
| 5 | 2 | Voto todo lo que puedo: casi siempre empate | Elijo 1 de 2 |
| 6 | 3 | **Voto todo: las 6 frases quedan con 3 votos, empate total** | Elijo 1 de 3 |
| 8 | 5 | Funciona | Funciona, gana la favorita clara |
| 12 | 9 | Funciona | Funciona |

Conclusión: con los grupos típicos de la fiesta (5 a 8) **tres votos hacen que todos voten casi todo y el resultado sale empatado o al azar** (el desempate es `random()`). Un voto obliga a elegir, el podio refleja la frase favorita y se lee más rápido en la TV.

**Decisión propuesta:**
- Por defecto **1 voto por persona**.
- Ajuste del anfitrión en la pestaña 🎁 (`admin/Gift.jsx`): "Votos por persona" 1, 2 o 3 (columna nueva `gift_game.votes_per_person integer not null default 1`).
- El servidor **limita** los votos a `least(votes_per_person, greatest(1, frases_votables - 1))`, para que nunca se pueda "votar todo".
- **Autovoto (regla de Samuel, solo para El Regalo):** con **más de 3 jugadores** nadie puede votar una frase propia; con 3 o menos sí. Como hoy El Regalo pide mínimo 4, en la práctica el autovoto queda siempre prohibido; la regla se escribe igual en el servidor (`if participantes <= 3 then se permite`) por si algún día se baja el mínimo. En los demás juegos el autovoto queda **como está hoy** (en el Hombre Lobo se sigue pudiendo votar por uno mismo para alcalde).
- **Caso de 4 jugadores:** con 4, cada frase tiene 3 autores, así que a cada persona le quedaría una sola frase votable (voto forzado y empate seguro). Decidido (Samuel lo aprobó): con exactamente 4 jugadores, "frase propia" = la frase **que tú empezaste** (donde escribiste el objeto), y así hay 3 opciones reales.
- Empates: se mantienen como hoy (`tied` y puntos para todos los empatados en ese lugar); con 1 voto también puede haber empates, y está bien.

**Cambios:**
- `supabase/14_oleada1_regalo.sql`: columna `votes_per_person`; nueva `admin_gift_votes(p_n integer)` (solo admin, 1 a 3); reescribir `vote_gift` (límite calculado y regla de 4); `get_gift_status` devuelve `max_votes` y marca `mine` según la regla de 4; `admin_gift_overview` devuelve `votes_per_person`.
- `GiftGame.jsx` (`Voting`): usar `data.max_votes` en lugar del 3 fijo. Con 1 voto, tocar otra frase **cambia** el voto (no muestra "quita una"). Textos: "Elige tu favorita" / "Elige tus N favoritas"; en estado `reading`: "Luego votas tu favorita". Actualizar el comentario de la cabecera.
- `GiftBoard.jsx` y `admin/Gift.jsx`: cambiar los textos que digan "3 favoritos"; agregar el selector de votos por persona.

**Criterios de aceptación:**
- Con el ajuste en 1, un invitado solo puede tener 1 voto guardado (probado también llamando a `vote_gift` con 2 ids: el servidor responde error).
- Con 6 jugadores y ajuste en 3, el servidor permite como máximo 2.
- Con 4 jugadores, cada uno ve 3 frases votables (todas menos la que empezó).
- Con 5 o más jugadores nunca se puede votar una frase donde uno escribió algo (ni desde la interfaz ni por RPC).

### T1.2 Quitar el "para" repetido

Hoy la frase se arma en `gift_do_close_writing()` como `…, que sirve para ` + `use_text`. La pregunta en el celular es "¿para qué sirve?", y la gente responde "para espantar…", así que sale **"que sirve para para espantar…"**.

**Cambios:**
- Nuevo `src/lib/gift.js` con `cleanUseText(text)`: quita al inicio (sin importar mayúsculas, espacios ni signos como `¿`, `-`, `…`) las fórmulas **"para"**, **"sirve para"**, **"es para"** y **"que sirve para"**, y luego recorta espacios. Ejemplos en `gift.test.js`: `"Para espantar"` → `"espantar"`; `"  sirve para nada"` → `"nada"`; `"paraguas gigante"` → sin cambios (solo la palabra completa); `"para"` solo → `""`.
- `GiftStep` en `GiftGame.jsx`: aplicar `cleanUseText` al guardar la parte `use` (si queda vacío, no se guarda y se avisa "Escribe para qué sirve"). Cambiar la pregunta a "Un regalo misterioso… **sirve para…**" y el placeholder a "ej. espantar a los vecinos", para que no invite a escribir "para".
- `14_oleada1_regalo.sql`: la misma limpieza en el servidor (es la regla que manda): en `save_gift_text`, si `p_part = 'use'`, `regexp_replace(trim(p_text), '^[[:space:][:punct:]¿¡…]*((que\s+)?sirve\s+para|es\s+para|para)\M[[:space:][:punct:]]*', '', 'i')`. En `gift_do_close_writing` aplicar la misma función (`gift_clean_use(text)`, nueva, `immutable`) al armar la frase, para cubrir textos viejos.

**Criterios de aceptación:**
- Escribir "para espantar a los vecinos" produce la frase "…que sirve para espantar a los vecinos…" (un solo "para").
- "paraguas" no se toca.
- `npm test` pasa con las pruebas nuevas.

---

## T2 · El Impostor: que el impostor no hable siempre primero · agente `impostor`

**Causa encontrada** (`admin_impostor_start` en `09_fase8_ausentes_pestanas.sql`):

```sql
row_number() over (order by random()) as imp_rank,
row_number() over (order by random()) as speak
```

Las dos ventanas tienen la **misma definición**, así que Postgres las calcula con un solo ordenamiento y `imp_rank = speak` en cada fila. Resultado: los impostores siempre reciben los primeros turnos (`speak_order` 1…k). Con 2 impostores, hablan 1.º y 2.º siempre.

**Cambios (`supabase/15_oleada1_impostor.sql`, reescribe `admin_impostor_start` partiendo de la versión del 09):**
1. Elegir impostores con su propio azar (por ejemplo una subconsulta con `random() as r_imp` y otra con `random() as r_speak`, o en dos pasos dentro del plpgsql).
2. Orden de turnos con esta regla:
   - Con probabilidad **12 %** (constante `c_first_chance` comentada al inicio de la función): un impostor al azar habla **primero**; el resto, en orden aleatorio.
   - Si no: el **turno 1 es siempre de un tripulante**, y con 5 o más jugadores también el **turno 2**; los demás (impostores incluidos) en orden aleatorio a partir de ahí.
   - Si no hay suficientes tripulantes para cubrir esos turnos, se rellena con lo que haya (nunca falla).
3. Agregar al final del script, comentada, una consulta de verificación que simule el reparto muchas veces (por ejemplo, con `generate_series` sobre la misma lógica en un bloque `do $$ … $$` que solo hace `raise notice` de porcentajes y no escribe nada), para que Samuel pueda comprobar el reparto si quiere.
4. `admin/Impostor.jsx`: solo si hay un texto que hable del orden de turnos, ajustarlo. No hay cambios de interfaz obligatorios.

**Criterios de aceptación:**
- Elección del impostor y orden de turnos son independientes.
- En la simulación: un impostor habla primero entre el 10 % y el 20 % de las rondas; con 5 o más jugadores, en el turno 2 lo hace con mucha menor frecuencia que en los turnos 3 en adelante.
- Funciona con 3 jugadores y con 2 impostores de 5.

---

## T3 · Registro solo con las preguntas de los juegos activos · agente `registro`

**Objetivo:** quitar las preguntas de juegos que no están activos en la fiesta, tanto en el **registro** como en el **menú del invitado**, y pedirlas en el menú solo cuando el anfitrión activa ese juego.

Hoy `Join.jsx` siempre pregunta "¿Vienes disfrazado?" y el dato curioso, aunque la fiesta no tenga activos "Mejor disfraz" ni "¿Quién es el personaje?". Y `Home.jsx` siempre muestra `MyFactCard` y "Sin disfraz".

La lista de juegos activos ya llega al celular: `party.games` (de `party_json()`, columna `events.enabled_games`). Si viene `null` (base vieja), se consideran todos activos (`gameEnabled` de `src/lib/games.js`).

**Cambios:**
- `Join.jsx` (`RegisterForm`): recibe `party` y muestra el bloque de disfraz solo si `gameEnabled(party.games, 'costume')`, y el dato curioso solo si `gameEnabled(party.games, 'persona')`. Si no se muestran, se envía `p_has_costume = false`, `p_costume = ''`, `p_fun_fact = ''`.
- `supabase/16_oleada1_registro.sql`:
  - Columna `players.costume_answered boolean not null default true` (los invitados actuales quedan como "ya respondieron").
  - `register_player`: si el juego `costume` **no** está activo en la fiesta, guarda `has_costume = false` y `costume_answered = false`; si está activo, `costume_answered = true`. (Misma firma; la regla la decide el servidor.)
  - Nueva `set_my_costume(p_has_costume boolean, p_costume text)`: el propio invitado guarda su respuesta (`costume_answered = true`). Mismas validaciones que el registro. Error si la votación del disfraz ya está cerrada.
  - `my_status` devuelve `costume_answered` dentro de `player` (partir de la versión del `11_fase10_multifiesta.sql`).
- `Home.jsx` (`Menu`):
  - Si `costume` está activo y `me.player.costume_answered` es `false`: tarjeta arriba de todo "🎭 ¡Se activó Mejor disfraz! ¿Vienes disfrazado?" con Sí/No y el campo de disfraz (componente nuevo `CostumeQuestion` dentro de `Home.jsx`). Al guardar, refresca `me` (`useMe`).
  - "Sin disfraz" / nombre del disfraz en la cabecera: solo si `costume` está activo.
  - `MyFactCard` solo si `persona` está activo. Si está activo y el invitado no tiene datos, la tarjeta se muestra **arriba** con el texto "🕵️ Se activó ¿Quién es el personaje? Escribe un dato curioso para jugar" (cambio en `PersonaGame.jsx` / `MyFactCard`, por ejemplo con una prop `highlight`).
- `useMe.js`: solo si hace falta exponer un `refresh` para después de guardar.

**Criterios de aceptación:**
- Fiesta sin disfraz ni personaje: el registro solo pide nombre y apodo.
- Al activar "Mejor disfraz" desde 🏠 Mi fiesta, los invitados que no respondieron ven la pregunta en su menú; al responder "Sí" aparecen como candidatos en la votación.
- Al activar "¿Quién es el personaje?", aparece la tarjeta para escribir el dato.
- Con todo activo, el registro se ve igual que hoy.

- Si se apaga un juego después, sus preguntas y tarjetas desaparecen del menú (las respuestas guardadas no se borran).

---

## T4 · Hombre Lobo · agente `lobo`

Las cuatro subtareas tocan las mismas funciones (`wolf_act`, `wolf_my_view`…), por eso van **en orden** dentro del mismo agente y en un solo script `supabase/17_oleada1_lobo.sql` (cada subtarea agrega su sección; las funciones se reescriben una sola vez con todos los cambios juntos).

> **Autovoto:** en el Hombre Lobo se queda **como está hoy** (decisión de Samuel). No se cambia la elección de alcalde ni el linchamiento.

### T4.1 Votación de linchamiento: opción "No linchar a nadie"

**Cambios:**
- `wolf_act`: nuevo `p_kind = 'vote_skip'` en fase `vote`: guarda una fila `kind = 'vote'` con `target_id = null` (votar a alguien la reemplaza; `p_kind = 'vote'` con `p_target = null` sigue siendo "deshacer").
- `wolf_my_view`: en `my_choice`, un voto con `target_id` nulo se devuelve como `'skip'` (así `get_my_games` ve que ya votó y no marca "¡Te toca!"; revisar que la condición de `get_my_games` siga bien y, solo si no, reescribirla).
- `wolf_advance` (fase `vote`): contar "No linchar" con el mismo peso que cualquier voto (alcalde ×2). Si "No linchar" tiene **más votos o empata** con el más votado, nadie muere: `last_result` con `'skipped': true` y los votos (incluida la fila "🙅 No linchar"). El empate entre personas sigue como hoy (nadie muere).
- `wolf_players_public` (indicador `voted` de la TV): contar también el voto "No linchar".
- `WolfPlay.jsx`: botón "🙅 No linchar a nadie" debajo de la lista, marcado cuando `choice.vote === 'skip'`; en el resultado del día, mostrar "La aldea decidió no linchar a nadie".
- `WolfNarrator.jsx` y `WolfBoard.jsx`: mostrar los votos de "No linchar" y el resultado. Guion del narrador en `wolfRoles.js`: agregar la frase para cuando no se lincha.

**Criterios:** se puede elegir y deshacer "No linchar"; si gana o empata, nadie muere y la partida pasa a la noche; la TV cuenta ese voto como emitido.

### T4.2 Lobos: ver claramente a quién elige la manada

Hoy cada lobo ve solo una línea pequeña ("Tu manada eligió: Ana → Pedro · …"). La regla **no cambia** (decisión de Samuel): muere la persona **con más votos de la manada** (`wolf_victim`; si hay empate, la app elige una de las empatadas). Lo que cambia es que se vea claro, para que la manada vote junta.

**Cambios:**
- `wolf_my_view` (`extra.pack`): por cada compañero, su nombre y su elección; además `pack_tally` (cada objetivo con sus votos y quiénes lo eligieron), `pack_leader` (quién moriría ahora mismo) y `pack_status`: `agreed` (todos eligieron al mismo), `tie` (empate entre los más votados), `split` (hay un más votado pero no todos coinciden) o `waiting` (falta alguien por elegir). No se cambia `wolf_victim`.
- `WolfPlay.jsx` (caso `wolf`):
  - En cada botón de la lista, debajo del nombre, los lobos que lo eligieron ("🐺 Ana, Luis") y el número de votos; el más votado se resalta.
  - Cartel grande arriba según `pack_status`: ✅ verde "Todos de acuerdo: atacan a **Pedro**" · 🟡 amarillo "Ahora mismo moriría **Pedro** (2 de 3 votos). Pónganse de acuerdo" · ⚠️ naranja "Empate entre Pedro y Ana: si no se ponen de acuerdo, la app elige a uno de los dos" · ⏳ gris "Esperando a: Luis".
  - Texto fijo: "Muere quien tenga más votos de la manada. Voten juntos."
- `WolfNarrator.jsx`: en la noche, a quién eligió cada lobo y quién moriría ahora mismo.
- `wolfRoles.js`: actualizar `ROLES.lobo.does` y el guion del narrador ("Lobos, pónganse de acuerdo en silencio: muere quien tenga más votos").
- `styles.css`: estilos del cartel y de las etiquetas de la manada en los botones.

**Criterios:** cada lobo ve en todo momento quién eligió a quién y quién moriría; la regla de quién muere sigue siendo la misma de hoy; con un solo lobo funciona igual que hoy.

### T4.3 Bruja / Yatiri: ciclo de 3 noches y acción clara

**Reglas nuevas (de Samuel):**
- **Nombre configurable:** "Bruja" o "Yatiri", se elige al armar la baraja. Se guarda en `wolf_state.config` como `"witch_name": "Bruja" | "Yatiri"` (por defecto Bruja). La clave interna del rol sigue siendo `bruja`.
- **Pociones sin límite por partida:** ya no son de un solo uso. Puede actuar **todas las noches**, siguiendo un **ciclo de 3 noches**:
  - **Noche 1 del ciclo** (noches 1, 4, 7…): puede **salvar y envenenar** (las dos, una, o ninguna).
  - **Noches 2 y 3 del ciclo** (noches 2, 3, 5, 6…): puede hacer **solo una**: salvar **o** envenenar.
  - Luego el ciclo vuelve a empezar.
  - Fórmula: `ambas_permitidas = ((night_no - 1) % 3 = 0)`.
- **Salvar:** solo a la víctima de los lobos (como hoy; incluye salvarse a sí misma). Si los lobos no eligieron a nadie, no hay víctima y solo puede envenenar.
- **Envenenar:** a cualquier jugador vivo menos ella misma.
- El ciclo se cuenta por número de noche de la partida (aunque ella no haya hecho nada).

**Cambios SQL (`17_oleada1_lobo.sql`):**
- `wolf_role_name(p_role)`: deja de ser `immutable` (pasa a `stable`) y para `bruja` devuelve el `witch_name` de la partida activa.
- `wolf_act` (fase `night_witch`): quitar las condiciones `heal_left` / `kill_left`; en noches de "solo una", guardar `heal` borra el `poison` de la misma noche y viceversa; en noches de "ambas", las dos pueden coexistir.
- `wolf_resolve_night`: aplicar salvar y/o envenenar según el ciclo (si por una carrera hubiera dos acciones en una noche de "solo una", gana la más reciente). Dejar de apagar `heal_left` / `kill_left` (las columnas quedan sin uso; no se borran).
- `wolf_advance` (paso `night` → `night_witch`): hay turno de bruja siempre que esté viva.
- `wolf_my_view`: `extra.witch` con `victim`, `victim_id`, `both_allowed` (bool), `cycle_night` (1, 2 o 3), `next_both_night` (noche en que vuelve a poder hacer ambas) y `choice` (`{ heal, poison }`). `potions` se reemplaza por un resumen del ciclo.
- `wolf_narrator_view`: nombre elegido, acción de esta noche y si es noche de "ambas" o de "solo una".
- `wolf_set_config`: aceptar `witch_name`.

**Cambios de interfaz:**
- `wolfRoles.js`: `ROLES.bruja` con nombre dinámico (por ejemplo `roleOf('bruja', { witchName })`), emoji 🧪 para Bruja y 🌿 para Yatiri, texto `does` nuevo ("Cada noche ves a quién atacaron los lobos. Cada 3 noches puedes salvar y envenenar; en las dos noches siguientes, solo una de las dos."). `keyFromName` reconoce "Bruja" y "Yatiri". Revisar el peso del rol en el balance (sube, porque ahora actúa todas las noches) y el guion del narrador.
- `WolfPlay.jsx` (caso `witch`), rediseño:
  - Arriba, la regla de **esta** noche en grande: "🌕 Esta noche puedes **salvar y envenenar**" o "🌗 Esta noche solo puedes hacer **una**: salvar **o** envenenar", con "Próxima noche con las dos: noche {n}".
  - Dos bloques grandes y separados por color: **💚 Salvar a {víctima}** (verde) y **☠️ Envenenar a…** (rojo, abre la lista). En noches de "solo una", elegir uno apaga el otro con el aviso "Solo puedes una esta noche: cambiaste a ENVENENAR".
  - Cartel fijo de resumen con lo que va a pasar: "Vas a **SALVAR** a Ana" (verde) y/o "Vas a **ENVENENAR** a Pedro" (rojo), o "No harás nada esta noche" (gris). Cada acción se puede deshacer.
- `WolfNarrator.jsx`: en la noche de la bruja, "🧪 {nombre} salva a X" / "☠️ envenena a X" con los mismos colores, y el tipo de noche del ciclo.
- `admin/Wolf.jsx`: selector "Nombre del rol: Bruja / Yatiri" en la configuración de la baraja.
- `WolfBoard.jsx`: usar el nombre elegido en la baraja pública y en los muertos.
- `styles.css`: clases para los bloques, el cartel de acción y la regla de la noche (verde/rojo con buen contraste en los 8 temas; `npm test` revisa contraste y estilo).
- `wolfRoles.test.js` nuevo: nombre dinámico, `keyFromName('Yatiri') === 'bruja'`, helper del ciclo (`witchCycle(night_no)` → `{ both, cycleNight, nextBoth }`, también en `wolfRoles.js`), baraja sugerida sin cambios de conteo.

**Criterios de aceptación:**
- Noche 1: puede salvar y envenenar la misma noche. Noches 2 y 3: solo una (ni desde la interfaz ni por RPC). Noche 4: otra vez ambas.
- Puede usar las pociones en todas las noches de la partida.
- Con "Yatiri" elegido, todas las pantallas (celular, narrador, TV, resultados) dicen Yatiri.
- En el celular siempre se ve, en grande y con color, qué acción o acciones quedaron elegidas y qué permite la noche actual.

---

### T4.4 Arreglo: el cazador que también era alcalde no puede elegir sucesor

**Error reportado en la fiesta:** cuando muere el cazador, no aparece la opción de elegir al nuevo alcalde.

**Causa encontrada:** en la fase `duty`, `wolf_my_view` (script 09) calcula una sola acción: `case when v_me.duty_hunter then 'shoot' when v_me.duty_mayor then 'successor' end`. Si el muerto es **cazador y alcalde a la vez**, solo se le muestra "¿A quién disparas?" y nunca "¿Quién te sucede?". El narrador avanza, `wolf_advance` quita el alcalde y, como no hubo elección de sucesor, **el pueblo se queda sin alcalde**. (El servidor sí aceptaría las dos acciones: `wolf_act` valida `shoot` y `successor` por separado; el problema es solo lo que se muestra.)

**Cambios:**
- `wolf_my_view`: en `duty`, devolver `duties` con la lista de deberes pendientes (`['shoot', 'successor']`, uno o ambos). Mantener `action` por compatibilidad (`'duty'` si hay alguno).
- `WolfPlay.jsx`: en `duty`, mostrar **los dos** pickers si tiene los dos deberes: primero "🏹 ¿A quién disparas?" y debajo "🎖️ Eras alcalde: ¿quién te sucede?". Si disparó a alguien, ese jugador no aparece como opción de sucesor.
- `get_my_games` (solo si hace falta): "¡Te toca!" mientras falte cualquiera de los dos deberes.
- `WolfNarrator.jsx`: en `duty`, indicar qué deberes faltan ("Ana: falta disparo · falta sucesor") para que no avance antes de tiempo.
- `wolf_advance` (fase `duty`): procesar primero el disparo y después el sucesor, e ignorar un sucesor que haya muerto por ese disparo (si pasa, el pueblo queda sin alcalde y `last_result` lo dice).
- Revisar también el caso en que el cazador dispara al alcalde: el alcalde muerto debe recibir su propia fase `duty` para elegir sucesor (hoy debería pasar por `wolf_after_deaths`; comprobarlo).

**Criterios:** un cazador-alcalde muerto ve y puede completar las dos acciones; el nuevo alcalde queda asignado; si el cazador mata al alcalde, ese alcalde elige sucesor.

---

## T5 · QR para unirse en los tableros de juego · agente `qr-tv` (Fase B)

Hoy el QR de registro solo aparece en la tabla general (`LeaderboardScreen` en `Dashboard.jsx`). En cuanto la TV cambia a un juego (`CostumeReveal`, `HuntBoard`, `PersonaBoard`, `ImpostorBoard`, `GiftBoard`, `WolfBoard`, `FinalResults`) desaparece, y quien llega tarde no puede unirse.

**Cambios:**
- Nuevo `src/components/JoinQrCorner.jsx`: QR pequeño (≈130 px) con `joinUrl()` y el texto "¿Llegaste? Escanea", en una esquina inferior fija; respeta `?noqr` igual que hoy.
- `Dashboard.jsx`: mostrarlo en **todos los modos de juego** (no en la tabla general, que ya tiene el grande). Opcional: también en `final`, más pequeño.
- `styles.css`: estilos del recuadro (fondo blanco para que el QR se lea en todos los temas) y ajustes para que no tape contenido de los tableros en pantallas de 1280×720 y 1920×1080. Si algún tablero necesita margen, ajustarlo con CSS o, solo si hace falta, en su `*Board.jsx`.
- Aplicar aquí el CSS que T1–T3 hayan pedido en sus informes (el orquestador se lo pasa al agente).

**Criterios de aceptación:**
- En cada modo de juego de la TV se ve el QR y lleva al registro de la fiesta correcta.
- `#/p/<fiesta>/dashboard?noqr` lo oculta en todos los modos.
- No tapa información en 1280×720 (comprobar con la app corriendo si se puede, por ejemplo `npm run dev` y el navegador).
- `npm test` pasa.

---

## T6 · Cierre (orquestador)

1. Correr `npm test` y `npm run build`. Arreglar o anotar fallas.
2. Revisar que los scripts `14` a `17` existan y que cada uno empiece con la cabecera estándar ("Pega TODO este archivo… NO borra datos… Requiere …").
3. **Reemplazar** el bloque `PROGRESO-OLEADA-1` del CHANGELOG por una entrada normal (formato de la plantilla):
   - Título: `## [AAAA-MM-DD] Oleada 1: mejoras tras la fiesta (v0.2.0)`.
   - Agregado / Cambiado / Arreglado por tarea, con la causa de cada arreglo (orden del impostor, "para" doble).
   - Decisiones tomadas (un voto y regla de autovoto en El Regalo, manada más clara, cazador-alcalde con sucesor, ciclo de 3 noches de la Bruja/Yatiri).
   - **Base de datos:** "correr en orden `14_oleada1_regalo.sql`, `15_oleada1_impostor.sql`, `16_oleada1_registro.sql`, `17_oleada1_lobo.sql`".
   - Commits de la oleada y tareas omitidas o fallidas, si hubo.
   - **Pruebas manuales pendientes** (lista corta sacada de los informes de los agentes).
4. Actualizar `DOCUMENTACION.md`: fecha y versión, tabla de scripts (14–17), reglas nuevas de los juegos, nuevo componente `JoinQrCorner`, nuevos `lib/gift.js` y tests, sección "Dónde estamos", y quitar el enlace "Plan en curso" (o dejarlo apuntando al plan vacío de la Oleada 2).
5. Actualizar `README.md` en las secciones de El Regalo, El Impostor, Hombre Lobo y registro, y la sección "Estructura" con los scripts nuevos.
6. `package.json`: versión `0.2.0`.
7. **Sobrescribir este archivo** con la plantilla de abajo (Oleada 2), conservando el "Prompt para pegar" y las "Reglas de ejecución" (cambiando `1` por `2` en nombres de bloque, rama y commits).
8. Commit `Oleada 1 · cierre: resumen, documentación y plan listo para la Oleada 2`. No hacer push ni merge sin preguntar.

### Plantilla para dejar este archivo después del cierre

```markdown
# 🛠️ Plan de implementación · Oleada 2

> **Estado:** vacío, esperando tareas · **Oleada anterior:** 1 (ver resumen en CHANGELOG.md)
> 📘 [DOCUMENTACION.md](./DOCUMENTACION.md) · 📝 [CHANGELOG.md](./CHANGELOG.md)

## ▶️ Prompt para pegar en Claude Code
(el mismo de la Oleada 1)

## 📏 Reglas de ejecución
(copiar las de la Oleada 1 con el número 2: bloque PROGRESO-OLEADA-2, rama oleada-2, commits "Oleada 2 · Tn: …", scripts SQL desde el siguiente número libre)

## Tareas
_Todavía no hay tareas. Agregar aquí las mejoras de la Oleada 2 con: archivos reales, enfoque, criterios de aceptación, agente, fase y dueños de archivos._
```

---

## ✅ Prueba manual para Samuel (después de correr los SQL)

1. Fiesta nueva sin "Mejor disfraz" ni "Personaje": el registro solo pide nombre y apodo. Activar ambos: aparecen las preguntas en el menú del invitado.
2. El Regalo con 5–6 personas: escribir "para…" en el uso y ver la frase sin "para para"; votar: solo se puede 1 frase y nunca una donde escribiste.
3. El Impostor con 2 impostores, varias rondas: el primero en hablar cambia y casi nunca es impostor.
4. Hombre Lobo con 2 lobos: que elijan distinto y ver el aviso de quién moriría; matar a un cazador que sea alcalde y ver que elige sucesor; votar "No linchar"; probar la Yatiri: noche 1 salvar y envenenar, noches 2 y 3 solo una, noche 4 otra vez ambas.
5. TV en cada juego: se ve el QR en la esquina.
