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
