# 📘 Documentación de Party Games

> Estado del proyecto a **2026-12-07** · Versión `0.2.0` · Última oleada: *Oleada 1: mejoras tras la fiesta* (rama `oleada-1`, pendiente de unir a `main`)
>
> 📝 **Todos los cambios se registran en [CHANGELOG.md](./CHANGELOG.md).** Cada vez que alguien cambie algo en la app, debe agregar una entrada ahí y, si cambia cómo funciona la app, actualizar este documento.
>
> 🛠️ **Plan de mejoras: [PLAN_IMPLEMENTACION.md](./PLAN_IMPLEMENTACION.md).** La Oleada 1 terminó (resumen en el CHANGELOG); el plan quedó vacío, listo para la Oleada 2. Se ejecuta con un solo prompt en Claude Code y registra su avance en el CHANGELOG.
>
> Este documento es el resumen para el equipo. La guía de instalación paso a paso y el detalle de cada juego están en el [README.md](./README.md).

---

## 1. ¿Qué es?

**Party Games** es una aplicación web para animar fiestas en persona. Los invitados entran desde su celular escaneando un QR, el anfitrión controla los juegos desde su propio celular, y una TV o proyector muestra la "pantalla" con la tabla de puntos y lo que pasa en cada juego, todo **en tiempo real**.

Nació como la app de una fiesta de Halloween y hoy permite **varias fiestas a la vez**, cada una con su anfitrión, sus juegos y su tema visual.

### Los tres tipos de pantalla

| Quién | Dónde | Qué hace |
|---|---|---|
| 👻 **Invitado** | Su celular (`#/p/<fiesta>/`) | Se registra, espera aprobación, ve su puntaje y juega. |
| 🔑 **Anfitrión (admin)** | Su celular, misma URL con el interruptor **Admin** | Aprueba invitados, da puntos, lanza y controla los juegos, elige qué muestra la TV. |
| 📺 **Pantalla / TV** | `#/p/<fiesta>/dashboard` | Tabla general, QR de registro, revelaciones y tableros de cada juego (con un QR pequeño para unirse en la esquina). |
| 👑 **Dueño** | `#/owner` | Crea fiestas, les da un enlace y una contraseña de anfitrión. |
| 🤖 **Pruebas** | `#/owner/pruebas/<fiesta>` | Solo para el dueño: jugadores simulados, la TV y todos los celulares en una página, en una fiesta aparte (`prueba-…`). |

### Juegos incluidos (7)

| Juego | Para cuántos | Duración | En una frase |
|---|---|---|---|
| 🎭 Mejor disfraz | 3 o más | Toda la noche | Votación por ranking (Borda normalizado) y revelación del podio en la TV. |
| 🔍 Caza de códigos | 2 o más | Toda la noche | Códigos de 6 caracteres impresos y escondidos; quien los encuentra suma puntos. |
| 🕵️ ¿Quién es el personaje? | 4 o más | 1–2 min por ronda | Sale un dato curioso anónimo y todos votan de quién es. |
| 🃏 El Impostor | 3 a 12 | 5–10 min por ronda | Todos tienen la misma palabra menos el impostor; el orden de turnos es aleatorio y el impostor rara vez abre. |
| 🎁 El Regalo | 4 o más | 10–15 min | Frases a ciegas escritas por 3 personas; cada uno vota su favorita (1 voto por defecto, 2 o 3 configurable). |
| 🐺 Hombre Lobo | 4 a 18 + narrador | 20–40 min | Roles secretos en el celular, noche simultánea, narrador con guion; "No expulsar", Bruja o Yatiri con ciclo de 3 noches. |
| 🖼️ Código Secreto | 4 o más (ideal 6 a 12) | 10–20 min | Dos equipos y 20 imágenes en la TV; el jefe da una palabra y un número, y su equipo vota cuáles destapar. |

Además: puntos manuales (dar, quitar y deshacer), **tabla congelada** y **resultados finales de la noche**, QR del **wifi** opcional, modo **"⏸️ Me ausento un rato"**, y **8 temas visuales** por fiesta (Fiesta, Halloween, Navidad, Baby shower niño/niña, Revelación de género, Neutro verde, Neutro azul).

---

## 2. Tecnología

| Parte | Herramienta |
|---|---|
| Interfaz | React 18 + Vite 5, `react-router-dom` (HashRouter) |
| Backend | Supabase: Postgres, funciones RPC en SQL, Realtime (WebSocket) y login anónimo |
| Extras | `qrcode.react` (QR), `@tabler/icons-react` (íconos) |
| Pruebas | Vitest + jsdom |
| Publicación | Vercel (recomendado) o GitHub Pages. Costo: $0 |

No hay servidor propio: toda la lógica que escribe datos vive en **funciones SQL de Supabase**.

---

## 3. Cómo está organizado

```
partyGames/
├── index.html, vite.config.js, package.json
├── README.md              Guía de instalación y manual de cada fase/juego
├── DOCUMENTACION.md       Este documento (visión general del proyecto)
├── CHANGELOG.md           Registro de todos los cambios
├── PLAN_IMPLEMENTACION.md Plan de la oleada de mejoras en curso (se vacía al terminar)
├── supabase/              Scripts SQL, uno por fase (se corren en orden)
├── docs/superpowers/      Diseño y plan del rediseño de temas (fase 11)
└── src/
    ├── main.jsx, App.jsx  Entrada y rutas
    ├── styles.css         Todos los estilos y los 8 temas (un bloque por tema)
    ├── lib/               Lógica sin interfaz
    ├── hooks/             Datos en vivo desde Supabase
    ├── pages/             Pantallas completas (invitado, TV, dueño, anfitrión)
    │   └── admin/         Una pestaña del panel de admin por archivo
    └── components/        Piezas de cada juego (versión celular y versión TV)
```

### Rutas (`src/App.jsx`)

| Ruta | Pantalla |
|---|---|
| `#/owner` | `pages/Owner.jsx`: panel del dueño |
| `#/p/<fiesta>/` | `pages/GuestApp.jsx`: decide entre registro (`Join`), espera (`Waiting`), inicio del invitado (`Home`) y panel de admin (`AdminPanel`) |
| `#/p/<fiesta>/dashboard` | `pages/Dashboard.jsx`: la TV |
| `#/p/<fiesta>/anfitrion` | `pages/HostLogin.jsx`: entrar como anfitrión con contraseña |
| `#/p/<fiesta>/imprimir-codigos` | `pages/PrintCodes.jsx`: hoja de códigos |
| `#/`, `#/dashboard` (viejas) | Redirigen a la fiesta `halloween-2026` o a la última usada |

### Carpeta `src/lib/`

| Archivo | Qué hace |
|---|---|
| `supabase.js` | Cliente de Supabase. Agrega el header `x-party` con la fiesta actual en cada petición. |
| `urls.js` | Arma los enlaces de cada fiesta; fiesta por defecto `halloween-2026`. |
| `games.js` | Catálogo de juegos (nombre, pestaña de admin, modo de TV, jugadores, duración). |
| `themes.js` | Catálogo de los 8 temas. Probado en `themes.test.js`. |
| `impostor.js` | Sugerencia de cuántos impostores usar. |
| `gift.js` | `cleanUseText`: quita el "para" inicial del uso en El Regalo. Probado en `gift.test.js`. |
| `wolfRoles.js` | Roles del Hombre Lobo (Bruja o Yatiri con `roleOf(k, { witchName })`), ciclo de la bruja (`witchCycle`), baraja sugerida, medidor de balance y guion del narrador. Probado en `wolfRoles.test.js`. |
| `pictures.js` | Código Secreto: nombres de las 100 imágenes (`public/pictures/`, generadas con `scripts/build-pictures.mjs` desde Fluent Emoji, licencia MIT) y textos de cada jugada. Probado en `pictures.test.js`. |

### Carpeta `src/hooks/`

`useMe` (sesión anónima y estado del invitado; `refreshMe()` hace que todas las copias vuelvan a leer `my_status`), `useLeaderboard`, `useDashboard` (modo de la TV), `useMyGames` (juegos activos para las pestañas), `useCostume`, `useHunt`, `usePersona`, `useWakeLock` (que no se apague la pantalla), y dos genéricos: `useRealtimeRefresh` y `useLiveRpc`.

### Carpeta `src/components/`

Cada juego tiene una parte para el celular y otra para la TV:

| Juego | Celular | TV |
|---|---|---|
| Disfraz | `CostumeVote` | `CostumeReveal` |
| Códigos | `CodeHunt` | `HuntBoard` |
| Personaje | `PersonaGame`, `FactTips` | `PersonaBoard` |
| Impostor | `ImpostorGame` | `ImpostorBoard` |
| Regalo | `GiftGame` | `GiftBoard` |
| Hombre Lobo | `WolfPlay`, `WolfNarrator` | `WolfBoard` (piezas compartidas y animaciones en `WolfBits`) |
| Código Secreto | `PictureGame` (jefe, equipo, rival y espectador) | `PictureBoard` (piezas compartidas en `PictureBits`) |

Comunes: `LeaderboardList`, `FinalResults`, `JoinQrCorner` (QR pequeño para unirse en los tableros de la TV; `?noqr` lo oculta), `ThemePicker`, `ThemeSync` (aplica `data-theme` a la página), `Icon`, `Spinner`.

### Panel de admin (`src/pages/admin/`)

`Party` (🏠 Mi fiesta: enlaces, juegos activos, tema, wifi), `Players`, `Requests`, `Points`, `Costume`, `Codes`, `Persona`, `Impostor`, `Gift`, `Wolf`, `Pictures`, `Screen` (qué muestra la TV, congelar tabla, resultados finales), `Wifi`, `Settings` (reiniciar o borrar todo).

### Base de datos (`supabase/`)

Los scripts se corren **en orden** en el SQL Editor de Supabase:

| Script | Contenido |
|---|---|
| `01_fase1_schema.sql` | Tablas, seguridad y funciones base. ⚠️ **Correr una sola vez**: volver a correrlo borra todo. |
| `02_hacerme_admin.sql` | Convierte a un usuario en admin (trae el nombre `'Gabriel'`, hay que cambiarlo). |
| `03` a `10` | Fases 2 a 9: disfraces, códigos, personaje, impostor, regalo + wifi, lobo, ausentes y pestañas, regalo rápido. |
| `11_fase10_multifiesta.sql` | Varias fiestas, anfitriones, juegos a elegir. |
| `12_hacerme_dueno.sql` | Convierte a un usuario en dueño (también trae `'Gabriel'`). |
| `13_fase11_temas.sql` | Tema por fiesta (`events.theme`). |
| `14_oleada1_regalo.sql` | El Regalo: `votes_per_person`, regla de autovoto, límite de votos y limpieza del "para" (`gift_clean_use`). |
| `15_oleada1_impostor.sql` | El Impostor: elección del impostor y orden de turnos independientes (con simulación comentada). |
| `16_oleada1_registro.sql` | Registro según juegos activos: `players.costume_answered`, `set_my_costume`, `party_game_on`. |
| `17_oleada1_lobo.sql` | Hombre Lobo: No linchar, vista de la manada, Bruja/Yatiri con ciclo de 3 noches, cazador-alcalde con sucesor. |
| `18_lobo_asientos.sql` | Hombre Lobo: cómo se sientan (la app los acomoda, el orden real o sin orden). |
| `19_codigo_secreto.sql` | Código Secreto: tablas `pic_*`, sorteo del tablero, pistas, selección, votos, reloj y puntos. Redefine `get_my_games`, `admin_set_games`, `admin_set_dashboard`, `admin_reset` y `away_changed`: si vuelves a correr un script anterior, corre este otra vez al final. |

Del `03` en adelante los scripts **no borran datos** y se pueden correr varias veces. Si se vuelve a correr el 06, 07 u 08, hay que correr después el 09, porque pisan funciones.

---

## 4. Cómo funciona por dentro

- **Seguridad:** el celular solo **lee** datos públicos. Todo lo que **escribe** pasa por funciones RPC del servidor (`register_player`, `admin_add_points`, …) que verifican quién es el usuario. Cada dispositivo necesita aprobación del admin. Los datos curiosos y los roles del Lobo nunca se exponen: cada celular pide solo **su propia vista**.
- **Varias fiestas:** la app manda el enlace de la fiesta en el header `x-party` y la función `active_event_id()` del servidor elige la fiesta. Un celular puede tener un perfil distinto en cada fiesta.
- **Tiempo real:** patrón **"aviso + volver a pedir"**. Supabase Realtime avisa que algo cambió y la app vuelve a pedir los datos completos. Además se pone al día al volver a la pestaña y cada 30 s. La pantalla de "esperando aprobación" usa polling cada 3 s.
- **Temas:** cada fiesta guarda su tema en `events.theme`, llega con `get_dashboard()` y `ThemeSync` lo aplica. Los colores solo viven en `src/styles.css` y `src/lib/themes.js`.

---

## 5. Cómo correrla

Requisitos: Node.js 20 o más y un proyecto de Supabase configurado (ver [README.md](./README.md), secciones 0 y 1: crear el proyecto, correr los SQL, activar login anónimo y **subir el límite de registros anónimos a 300**).

```bash
npm install
# Crear .env con:
#   VITE_SUPABASE_URL=https://xxxx.supabase.co
#   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxx
npm run dev       # abre en http://localhost:5173 y en la red local (para probar con el celular)
npm test          # pruebas de contraste de temas y de estilo
npm run build     # genera dist/ para publicar
```

Publicar: subir a GitHub y conectar el repo en Vercel con las dos variables de entorno. Cada `git push` se publica solo.

> ⚠️ `.env` contiene las claves y está en `.gitignore`: nunca se sube. Nunca usar la clave `service_role` en la app.

---

## 6. Dónde estamos

- ✅ **Fases 1 a 11 terminadas** y en el repositorio (ver historial en [CHANGELOG.md](./CHANGELOG.md)).
- ✅ Seis juegos funcionando, varias fiestas, anfitriones con contraseña y 8 temas.
- ✅ El rediseño "cartas y stickers" (fase 11) quedó aplicado en celular, TV y panel.
- ✅ **Oleada 1 (v0.2.0)** hecha en la rama `oleada-1`: El Regalo con un voto, El Impostor con orden aleatorio, registro según juegos activos, mejoras del Hombre Lobo y QR en los tableros. 🟡 **Falta:** correr los SQL `14` a `17` en Supabase, la prueba manual y unir la rama a `main`.
- 🟡 Pruebas automáticas para temas y estilos (`themes.test.js`, `styles.lint.test.js`) y para `gift.js` y `wolfRoles.js`. La lógica de los juegos que vive en SQL no tiene pruebas automáticas.

---

## 7. Qué hacer después

> 🛠️ **Oleada 1 terminada** (resumen en [CHANGELOG.md](./CHANGELOG.md)). Las próximas mejoras se agregan en [PLAN_IMPLEMENTACION.md](./PLAN_IMPLEMENTACION.md) como **Oleada 2**.

Ordenado de lo más simple a lo más grande. Al terminar cada punto, anotarlo en [CHANGELOG.md](./CHANGELOG.md).

### Arreglos de documentación y configuración (rápidos)
1. **Crear `.env.example`.** El README y la propia app dicen "copia `.env.example`", pero ese archivo no existe en el repo.
2. **Crear o quitar `.github/workflows/deploy.yml`.** El README (opción B, GitHub Pages) dice que ya existe, pero no está. Si se usa solo Vercel, quitar la mención.
3. ~~Actualizar la sección "Estructura" del README~~ (hecho en la Oleada 1).
4. **Marcar el plan de la fase 11 como hecho** (`docs/superpowers/plans/2026-11-18-temas-neobrutal.md` tiene todas las casillas sin marcar aunque el trabajo ya está en el repo) y cambiar el estado del diseño de "borrador para aprobar" a "aprobado".
5. **Decidir qué hacer con la carpeta `.claude/`**, que no está en git: agregarla o ponerla en `.gitignore`.

### Mejoras de calidad
6. **Pruebas de la lógica de juegos:** `lib/wolfRoles.js` y `lib/gift.js` ya tienen pruebas (Oleada 1); falta `lib/impostor.js`.
7. **Correr `npm test` en cada push** (por ejemplo con GitHub Actions o en el build de Vercel).
8. **Probar los temas en pantallas reales** (TV, celulares pequeños), en especial Halloween, que es el único oscuro.

### Funciones nuevas
9. **Hombre Lobo, etapa 2:** roles avanzados (Cupido, Tonto, Traidor, Feroz, Infectador, Zorro, Flautista, Anciano, Lobo Blanco y Niña). El README menciona un documento `fase5-hombre-lobo.md` con el diseño, pero **no está en el repo**: hay que encontrarlo y agregarlo.
10. **Colores personalizados por el anfitrión**, que el diseño de la fase 11 dejó como "posible después".
11. ~~Balance del Hombre Lobo de 9 a 11 jugadores~~ (hecho el 31 de diciembre de 2026).
12. **`admin_update_player` no marca `costume_answered`:** si el anfitrión edita el disfraz de un invitado que no respondió, a ese invitado le sigue saliendo la pregunta.
13. **Revisar el paso de "hacerme admin / dueño"**, que hoy pide editar el nombre `'Gabriel'` dentro del SQL. Podría ser una pantalla o un script con un parámetro claro.

### Antes de cada fiesta
Seguir el checklist del [README.md](./README.md) (secciones 6 y 7): abrir el proyecto de Supabase el mismo día (los gratuitos se pausan tras 7 días sin uso), probar con un invitado de prueba y usar **🧹 Ajustes → Borrar todo** para empezar limpio.

---

## 8. Reglas para el equipo

- Cada cambio va con una entrada en **[CHANGELOG.md](./CHANGELOG.md)** (fecha, qué cambió, archivos y si hay que correr SQL).
- Si un cambio toca la base de datos, va en un **script nuevo numerado** en `supabase/` (`14_...sql`, `15_...sql`), que no borre datos y se pueda correr varias veces.
- Los commits siguen el estilo `Fase N: descripción corta` (en las oleadas, `Oleada N · Tn: descripción corta`).
- Si un cambio afecta la estructura, las rutas o cómo correr la app, actualizar este documento.
- Las mejoras grandes se agrupan en **oleadas**: se planifican en [PLAN_IMPLEMENTACION.md](./PLAN_IMPLEMENTACION.md), se ejecutan con subagentes y el avance queda en el CHANGELOG. Al cerrar una oleada, el plan se vacía y queda listo para la siguiente.
