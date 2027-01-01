# 📝 Registro de cambios (Changelog)

Aquí se anota **cada cambio** que se haga en Party Games, del más nuevo al más viejo, para que todo el equipo sepa dónde estamos.

> 📘 Para entender qué es la app, cómo está organizada, cómo correrla y qué falta por hacer, lee **[DOCUMENTACION.md](./DOCUMENTACION.md)**.
>
> 🛠️ La oleada de mejoras en curso está en **[PLAN_IMPLEMENTACION.md](./PLAN_IMPLEMENTACION.md)**. Mientras se ejecuta, su progreso (estado de cada tarea) se anota aquí abajo en un bloque `PROGRESO-OLEADA-N`; al terminar, ese bloque se reemplaza por el resumen de la oleada.

## Cómo agregar una entrada

Copia esta plantilla **arriba de todo** (debajo de esta sección) y llénala:

```markdown
## [AAAA-MM-DD] Título corto del cambio
**Autor:** nombre

### Agregado
- Algo nuevo.
### Cambiado
- Algo que ya existía y ahora funciona distinto.
### Arreglado
- Un error corregido.
### Quitado
- Algo que se eliminó.

**Base de datos:** correr `supabase/NN_....sql` (o "sin cambios").
**Archivos principales:** `src/...`
**Pendiente / notas:** lo que quedó por hacer.
```

Deja solo las secciones que apliquen. Si el cambio altera la estructura, las rutas o la forma de correr la app, actualiza también [DOCUMENTACION.md](./DOCUMENTACION.md).

---

## [2026-12-31] El registro ya no pregunta por el disfraz si el juego está apagado
**Autor:** Gabriel (con ayuda de Claude)

### Arreglado
- Si el anfitrión apagaba "Mejor disfraz" con el formulario de registro ya abierto en un celular, seguía saliendo "¿Vienes disfrazado?" y el disfraz era obligatorio. Ahora el formulario se actualiza solo (igual con el dato curioso de "¿Quién es el personaje?").
- Tampoco se pregunta si la votación del disfraz ya cerró.

**Base de datos:** sin cambios.
**Archivos principales:** `src/pages/Join.jsx`

## [2026-12-31] Juego nuevo: Código Secreto con imágenes
**Autor:** Gabriel (con ayuda de Claude)

### Agregado
- Dos equipos y 20 imágenes en la TV (8 del equipo que empieza, 7 del otro, 4 neutrales y 1 asesino). Solo los jefes ven los colores: dan una palabra y un número.
- El equipo elige y vota en una sola pantalla: cada persona agranda imágenes en su celular, las agrega a una selección de hasta 3 (también sale en la TV) y vota. Hasta 4 que votan, todos de acuerdo; desde 5, mayoría.
- Un solo reloj para todo el turno (30 s, 1 min, 2 min o sin límite), con tiempo extra opcional por acierto de la pista del turno.
- Panel del anfitrión: equipos al azar y parejos, jefes al azar o elegidos, mover gente, sumar a quien llega tarde y cambiar de jefe a mitad de partida.
- Cada partida sortea por separado imágenes, posiciones, colores, equipos, jefes y quién empieza, sin repetir imágenes ni jefes de la partida anterior si alcanza.

**Base de datos:** correr `supabase/19_codigo_secreto.sql` **antes** de publicar la app. Sin él, `pic_state` no existe y los avisos en vivo del menú dejan de llegar.
**Archivos principales:** `src/components/PictureGame.jsx`, `PictureBoard.jsx`, `PictureBits.jsx`, `src/pages/admin/Pictures.jsx`, `src/lib/pictures.js`, `public/pictures/`.
**Pendiente / notas:** en una fiesta que ya existe, activar el juego en "Mi fiesta". Falta probarlo en celulares reales.

---

## [2026-12-31] Modo de pruebas con jugadores simulados
**Autor:** Gabriel (con ayuda de Claude)

### Agregado
- En `#/owner`, **Modo de pruebas**: crea una fiesta aparte con 3 a 15 jugadores simulados y abre una página con la TV, el anfitrión y el celular de cada uno. En el celular se ve una pantalla a la vez.
- Los simulados **juegan solos** (al azar, solo con lo que ve su celular) o los maneja uno, todos o de a uno. "Le toca" marca a quién le falta hacer algo.
- Se puede **invitar a personas reales** con el enlace, agregar o sacar simulados y borrar la fiesta de prueba.

**Base de datos:** sin cambios. Cada simulado es una sesión anónima real, guardada en el navegador y reutilizada en la siguiente prueba.
**Archivos principales:** `src/pages/Lab.jsx`, `src/lib/bots.js` (qué decide cada simulado), `src/lib/lab.js` (sesiones y bucle), `src/lib/device.js` (memoria separada por marco, `?sim=`).
**Pendiente / notas:** no usarlo durante una fiesta real (los avisos en vivo llegan a todas las fiestas). En Caza de códigos y al adivinar la palabra en El Impostor, los simulados no actúan solos. Un juego nuevo se suma en `VIEWS` y `DECIDERS` de `bots.js`.

---

## [2026-12-31] Hombre Lobo: elegir cómo se sientan
**Autor:** Gabriel (con ayuda de Claude)

### Agregado
- Antes de repartir, el narrador elige: **la app los acomoda** (como antes), **como ya están sentados** (toca los nombres en orden) o **sin orden**. La mesa sale en la TV en los tres casos, y las cartas siempre se reparten al azar.

**Base de datos:** correr `supabase/18_lobo_asientos.sql`. Sin él, la opción no aparece y los asientos salen al azar.
**Archivos principales:** `src/components/WolfNarrator.jsx`, `WolfPlay.jsx`, `src/lib/wolfRoles.js`.

---

## [2026-12-31] Hombre Lobo más claro y animado
**Autor:** Gabriel (con ayuda de Claude)

### Agregado
- **"Cómo se juega" en 4 pasos** en la sala de espera (celular y TV).
- **Los 4 momentos de la ronda** (Noche, Amanece, Conversar, Votar) siempre a la vista, y un cartel animado al cambiar de fase.
- **Turno de la Bruja:** los demás atrapan estrellas en su celular, así ella no se delata por ser la única que lo toca.
- **TV:** de noche el cielo se oscurece, salen la luna, las estrellas y un lobo; al amanecer sale el sol. La carta de quien sale se da vuelta después de su nombre.
- **Narrador:** guion separado en "Lee en voz alta" y qué hacer, botón que dice qué viene, y los nombres de quienes faltan.
- Las animaciones se apagan si el celular pide menos movimiento.
### Cambiado
- Textos más cortos y simples. "Linchar" ahora es "expulsar" y quien sale del juego es un "fantasma".
- La Vidente confirma antes de ver una carta, y la carta se esconde sola.
- El celular se oscurece igual para todos de noche.
- Pausar, sacar o devolver jugadores a mano queda detrás de "Corregir".
- **Baraja sugerida:** con 9 jugadores, sin Bruja; con 10 y 11, 3 lobos.
### Arreglado
- El narrador siempre veía "0 ya vieron su carta": el aviso nunca se enviaba.
- La fogata de la TV no quedaba en el centro de la mesa.

**Base de datos:** sin cambios (sigue necesitando `17_oleada1_lobo.sql`).
**Archivos principales:** `src/components/WolfBits.jsx` (nuevo), `WolfPlay.jsx`, `WolfNarrator.jsx`, `WolfBoard.jsx`, `src/lib/wolfRoles.js`, `src/styles.css`.
**Pendiente / notas:** probar en celulares y en la TV reales.

---

## [2026-12-07] Oleada 1: mejoras tras la fiesta (v0.2.0)
**Autor:** Samuel (con ayuda de Claude) · **Rama:** `oleada-1` (sin unir a `main`, sin push)

### Agregado
- **El Regalo:** ajuste "🗳 Votos por persona" (1, 2 o 3; por defecto 1) en la pestaña 🎁. Nueva `src/lib/gift.js` (`cleanUseText`) con pruebas en `gift.test.js`. (T1)
- **Registro:** si el anfitrión activa *Mejor disfraz* después, el invitado que no respondió ve arriba de su menú "🎭 ¡Se activó Mejor disfraz! ¿Vienes disfrazado?" (`CostumeQuestion`); si activa *¿Quién es el personaje?*, sube la tarjeta para escribir el dato curioso. `refreshMe()` en `useMe.js`. (T3)
- **Hombre Lobo:** botón "🙅 No linchar a nadie" (T4.1); la manada ve a quién eligió cada lobo, cuántos votos tiene cada objetivo y un cartel de color con quién moriría ahora mismo (T4.2); nombre del rol **Bruja o Yatiri** (🧪/🌿) elegible en la baraja (T4.3). Nuevo `src/lib/wolfRoles.test.js` (16 pruebas).
- **TV:** `src/components/JoinQrCorner.jsx`, QR pequeño "¿Llegaste? Escanea" en la esquina de todos los tableros de juego (más pequeño en resultados finales); `?noqr` lo oculta. (T5)

### Cambiado
- **El Regalo:** 1 voto por persona por defecto. El servidor limita los votos a `least(votos_por_persona, max(1, frases_votables − 1))`, así nunca se puede "votar todo" (con 6 jugadores y el ajuste en 3, el máximo real es 2). Con 1 voto, tocar otra frase cambia el voto. **Autovoto:** con 5 o más jugadores no se puede votar ninguna frase donde uno escribió; con exactamente 4, solo queda bloqueada la que uno empezó (3 opciones reales); con 3 o menos se permitiría. `vote_gift` ahora responde error en vez de ignorar votos inválidos. La pregunta del uso dice "sirve para…". (T1)
- **Registro:** solo pregunta por el disfraz si *Mejor disfraz* está activo y por el dato curioso si *¿Quién es el personaje?* está activo; la regla la decide también el servidor (`register_player`). La cabecera "Sin disfraz" y `MyFactCard` solo salen con su juego activo. (T3)
- **Bruja / Yatiri:** pociones sin límite; actúa todas las noches en un **ciclo de 3**: la 1.ª noche del ciclo (1, 4, 7…) puede salvar y envenenar, las 2 siguientes solo una de las dos (validado en el servidor). Celular rediseñado con la regla de la noche, bloques verde/rojo y cartel de lo que va a pasar. Peso de la bruja en el balance 4 → 5. (T4.3)
- **Guion del narrador:** frases para "No linchar", la manada y el ciclo de la bruja. (T4)

### Arreglado
- **El Impostor siempre hablaba primero.** Causa: en `admin_impostor_start` la elección del impostor y el orden de turnos usaban dos `row_number() over (order by random())` con la misma definición, que Postgres calcula con un solo ordenamiento, así que salían iguales. Ahora son independientes: un impostor abre solo el 12 % de las veces; si no, abre un tripulante (dos con 5 o más jugadores). (T2)
- **"que sirve para para…" en El Regalo.** Causa: la frase se arma con "que sirve para " + la respuesta, y la gente respondía "para…". Se quita el "para" / "sirve para" / "es para" inicial en el celular y en el servidor (`gift_clean_use`, también al cerrar la escritura). "paraguas" no se toca. (T1)
- **Cazador-alcalde sin sucesor.** Causa: en la fase de deberes `wolf_my_view` devolvía una sola acción (primero el disparo). Ahora devuelve `duties` y el celular muestra los dos pickers; `wolf_advance` procesa disparo → sucesor y avisa si el elegido murió por el disparo. Si el cazador mata al alcalde, ese alcalde recibe su propia fase para elegir sucesor. (T4.4)
- `wolf_resolve_night` ahora solo la puede llamar el narrador. (T4)

### Decisiones tomadas
- El Regalo: **un voto** por persona por defecto y autovoto prohibido con más de 3 jugadores (con 4, "propia" = la que empezaste). En los demás juegos el autovoto queda igual (en el Lobo se puede votar por uno mismo para alcalde).
- Hombre Lobo: la regla de la manada **no cambia** (muere el más votado por los lobos; con empate, la app elige); solo se muestra claro.
- Cazador-alcalde: hace las dos cosas, primero disparo y luego sucesor.
- Bruja/Yatiri: ciclo de 3 noches `ambas = ((noche − 1) % 3 = 0)`; el nombre se guarda en `wolf_state.config.witch_name`.

**Nota de la unión a `main`:** en `main` había un commit del 2026-11-22 (`b6bd9c8`, `14_fase12_votar_propio.sql`) que permitía votar las frases propias en El Regalo. Queda reemplazado por la regla de esta oleada (decisión de Samuel del 2026-12-07): `14_oleada1_regalo.sql` vuelve a definir `vote_gift`, así que debe correrse **después** de `14_fase12_votar_propio.sql` si ese ya se corrió.
**Base de datos:** correr en orden `14_oleada1_regalo.sql`, `15_oleada1_impostor.sql`, `16_oleada1_registro.sql`, `17_oleada1_lobo.sql`. Ninguno se ha corrido todavía: el SQL no tiene pruebas automáticas, así que si algo falla, Supabase dirá la línea.
**Archivos principales:** `src/components/Gift*.jsx`, `src/pages/admin/Gift.jsx`, `src/lib/gift.js`, `src/pages/Join.jsx`, `src/pages/Home.jsx`, `src/components/PersonaGame.jsx`, `src/hooks/useMe.js`, `src/components/Wolf*.jsx`, `src/pages/admin/Wolf.jsx`, `src/lib/wolfRoles.js`, `src/pages/Dashboard.jsx`, `src/components/JoinQrCorner.jsx`, `src/styles.css`.
**Funciones SQL nuevas:** `admin_gift_votes`, `gift_clean_use`, `gift_is_mine`, `gift_max_votes`, `party_game_on`, `set_my_costume`, `wolf_witch_name`.

**Commits:** `0b8266d` docs · `1d1075a` T1 · `7e65eb4` T2 · `614df65` T3 · `444d943` T4 · `78cdd66` T5 · cierre (este). Tareas fallidas u omitidas: ninguna.
**Pruebas:** `npm test` 4 archivos, 36 pruebas en verde; `npm run build` compila (solo el aviso de siempre por el tamaño del chunk).

**Pendiente / notas:**
- La baraja sugerida del Lobo para 9 jugadores pasa a 🔴 en el medidor por el nuevo peso de la bruja (la de 10 y 11 ya salía 🔴).
- `admin_update_player` (script 03) no marca `costume_answered`: si el anfitrión edita el disfraz de un invitado que no respondió, a ese invitado le sigue saliendo la pregunta.
- El layout del QR de la TV no se comprobó en pantalla (solo se revisó el CSS).

**Pruebas manuales pendientes** (después de correr los SQL):
1. Fiesta sin *Mejor disfraz* ni *Personaje*: el registro solo pide nombre y apodo. Activarlos: aparecen la pregunta del disfraz y la tarjeta del dato en el menú, sin recargar; quien responde "Sí" sale como candidato. Apagarlos: desaparecen.
2. El Regalo con 5–6 personas: escribir "para espantar…" y ver la frase con un solo "para"; votar: solo 1 frase, tocar otra cambia el voto, las propias bloqueadas. Con el ajuste en 3 y 6 jugadores, máximo 2. Con 4 jugadores, 3 frases votables.
3. El Impostor con 3 jugadores y con 5 (2 impostores), varias rondas: el primero en hablar cambia y casi nunca es impostor (opcional: correr la simulación comentada al final del `15`).
4. Hombre Lobo: 2 lobos eligiendo distinto (carteles esperando / dividido / empate / de acuerdo); votar "No linchar" (empate con una persona → nadie muere; con el alcalde ×2 a la persona → muere); Yatiri: noche 1 salvar y envenenar, noches 2 y 3 solo una, noche 4 otra vez ambas; cazador-alcalde muerto de noche elige disparo y sucesor; cazador que dispara al alcalde → ese alcalde elige sucesor.
5. TV a 1280×720 en cada modo de juego: QR abajo a la derecha sin tapar nada y apuntando a la fiesta correcta; `?noqr` lo oculta en todos los modos.

---

## [2026-12-07] Plan de la Oleada 1: mejoras tras la última fiesta
**Autor:** Samuel (con ayuda de Claude)

### Agregado
- `PLAN_IMPLEMENTACION.md`: plan de la Oleada 1, listo para correr con un solo prompt en Claude Code (un subagente por tarea, fases, dueños de archivos y reglas para retomar desde este registro).
- Tareas: El Regalo con 1 voto por persona, sin autovoto con más de 3 jugadores y sin "para" repetido; El Impostor con orden de turnos aleatorio; registro y menú con solo las preguntas de los juegos activos; Hombre Lobo con opción "No linchar", cada lobo ve a quién elige su manada y quién moriría (sigue muriendo el más votado), arreglo del cazador-alcalde que no podía elegir sucesor y Bruja/Yatiri con ciclo de 3 noches (una noche puede salvar y envenenar, las dos siguientes solo una); QR para unirse en los tableros de la TV.
- Enlaces al plan desde `DOCUMENTACION.md` y desde este registro.

### Hallazgos al revisar el código
- **Autovoto:** El Regalo ya bloquea votar frases propias; el plan deja la regla explícita (prohibido con más de 3 jugadores). En el Hombre Lobo el autovoto se mantiene como está, por decisión de Samuel.
- **Impostor siempre primero:** en `admin_impostor_start` el impostor y el orden de turnos salen del mismo `row_number() over (order by random())`, así que los impostores reciben siempre los primeros turnos.
- **Cazador-alcalde sin sucesor:** en la fase de deberes `wolf_my_view` muestra solo una acción (primero el disparo), así que el cazador que también era alcalde nunca ve "¿Quién te sucede?" y el pueblo se queda sin alcalde.
- **El Regalo con 3 votos:** con 6 jugadores cada uno solo puede votar 3 frases, así que si usa sus 3 votos todas las frases empatan.

**Base de datos:** sin cambios. **Código:** sin cambios (solo el plan).

---

## [2026-12-07] Documentación inicial y estado actual del proyecto
**Autor:** Samuel (con ayuda de Claude)

### Agregado
- `DOCUMENTACION.md`: qué es la app, tecnología, estructura de carpetas, cómo funciona por dentro, cómo correrla y lista de próximos pasos.
- `CHANGELOG.md`: este registro de cambios.

**Base de datos:** sin cambios. **Código:** sin cambios.

### Estado de la app a esta fecha (versión `0.1.0`)
- **6 juegos:** Mejor disfraz, Caza de códigos, ¿Quién es el personaje?, El Impostor, El Regalo y Hombre Lobo (etapa 1).
- **Varias fiestas a la vez**, con dueño (`#/owner`), anfitriones con enlace y contraseña, y juegos a elegir por fiesta.
- **8 temas visuales** por fiesta con el estilo "cartas y stickers".
- Puntos manuales, tabla congelada, resultados finales, QR del wifi opcional y modo "Me ausento un rato".
- Scripts SQL `01` a `13` en `supabase/`.
- Pruebas automáticas: contraste de temas y estilo (`npm test`).

### Pendientes detectados al revisar el código
Detalle en la sección "Qué hacer después" de [DOCUMENTACION.md](./DOCUMENTACION.md#7-qué-hacer-después):
- Falta `.env.example` (el README dice que existe).
- Falta `.github/workflows/deploy.yml` (el README dice que existe).
- La sección "Estructura" del README está desactualizada (llega hasta la fase 9).
- El plan de la fase 11 tiene las casillas sin marcar aunque ya está hecho.
- Falta el documento de diseño `fase5-hombre-lobo.md` para la etapa 2 del Hombre Lobo.

---

## Historial anterior (reconstruido desde git)

Estas entradas se armaron a partir de los commits, antes de que existiera este registro.

## [2026-11-18] Fase 11: temas por fiesta y rediseño "cartas y stickers"
### Agregado
- 8 temas: Fiesta (default), Halloween, Navidad, Baby shower niño, Baby shower niña, Revelación de género, Neutro verde y Neutro azul.
- Selector de tema en **🏠 Mi fiesta** y en el panel del dueño (`ThemePicker`, `ThemeSync`).
- Catálogo `src/lib/themes.js` y pruebas `themes.test.js` y `styles.lint.test.js`.
- Íconos Tabler y fuentes Bricolage Grotesque y Nunito.
- Diseño y plan en `docs/superpowers/`.
### Cambiado
- Nuevo estilo en entrada, espera, inicio, juegos en el celular, TV y panel del admin.
### Arreglado
- Legibilidad en el tema Halloween, cartas secretas y TVs que no soportan `color-mix`.

**Base de datos:** `13_fase11_temas.sql` (columna `events.theme`).

## [2026-11-18] Fase 10: varias fiestas, anfitriones y juegos a elegir
### Agregado
- Rol de **dueño** (`#/owner`) que crea fiestas con enlace y contraseña de anfitrión.
- Login de **anfitrión** en `#/p/<fiesta>/anfitrion`.
- Pestaña **🏠 Mi fiesta**: enlaces, QR, juegos activos de la fiesta y wifi opcional.
- Catálogo de juegos `src/lib/games.js`.
### Cambiado
- Todas las rutas ahora van por fiesta (`#/p/<fiesta>/...`). Las rutas viejas redirigen a `halloween-2026`.
- Las contraseñas del wifi y del anfitrión ya no se pueden leer desde la app.

**Base de datos:** `11_fase10_multifiesta.sql` y `12_hacerme_dueno.sql`.

## [2026-11-06] Fases 8 y 9: pestañas, ausentes y El Regalo rápido
### Agregado
- Cada juego en su pestaña a pantalla completa, aviso "¡Empezó!" y punto rojo de "te toca".
- Modo **⏸️ Me ausento un rato** para invitados y admin.
- Temporizador en El Regalo; luego, una pregunta a la vez con 30 s cada una y resultados de golpe.
### Cambiado
- "El Regalo Loco" pasa a llamarse **El Regalo**.

**Base de datos:** `09_fase8_ausentes_pestanas.sql` y `10_fase9_regalo_rapido.sql`.

## [2026-11-06] Fase 7: Hombre Lobo (etapa 1)
### Agregado
- Roles Lobo, Aldeano, Vidente, Bruja, Cazador y Alcalde; narrador con guion; noche simultánea; baraja sugerida con medidor de balance; mesa en la TV.

**Base de datos:** `08_fase7_lobo.sql`.

## [2026-11-06] Fase 6: El Regalo Loco y wifi
### Agregado
- Juego El Regalo Loco (frases a ciegas y votación).
- QR del wifi en la pantalla.

**Base de datos:** `07_fase6_regalo_wifi.sql`.

## [2026-11-06] Fase 5: El Impostor y resultados finales
### Agregado
- Juego El Impostor con banco de 67 palabras en 6 categorías.
- Tabla congelada y resultados finales de la noche.

**Base de datos:** `06_fase5_impostor_final.sql`.

## [2026-11-05] Fases 3 y 4: Caza de códigos y ¿Quién es el personaje?
### Agregado
- Caza de códigos de 6 caracteres con hoja para imprimir y tablero en la TV.
- ¿Quién es el personaje?: datos curiosos, votación con tiempo y revelación con gráfico.

**Base de datos:** `04_fase3_codigos.sql` y `05_fase4_personaje.sql`.

## [2026-11-05] Fase 2: Mejor disfraz y limpieza
### Agregado
- Votación del mejor disfraz (Borda normalizado) con revelación en la TV.
- Gestión de invitados y "Borrar todo" para una nueva fiesta.

**Base de datos:** `03_fase2_disfraces.sql`.

## [2026-11-05] Fase 1: base de la app
### Agregado
- Registro con aprobación del admin, modo admin/invitado, puntos (dar, quitar, deshacer) y dashboard en vivo con QR.

**Base de datos:** `01_fase1_schema.sql` y `02_hacerme_admin.sql`.
