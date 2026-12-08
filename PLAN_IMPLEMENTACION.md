# 🛠️ Plan de implementación · Oleada 2

> **Estado:** vacío, esperando tareas · **Oleada anterior:** 1 (v0.2.0, ver resumen en [CHANGELOG.md](./CHANGELOG.md))
> 📘 [DOCUMENTACION.md](./DOCUMENTACION.md) · 📝 [CHANGELOG.md](./CHANGELOG.md)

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
   ## [AAAA-MM-DD] Oleada 2 · EN CURSO
   <!-- PROGRESO-OLEADA-2 -->
   | Tarea | Estado | Inicio | Fin | Commit | Notas |
   |---|---|---|---|---|---|
   | T0 Preparación | ⏳ Pendiente | | | | |
   | (una fila por tarea o subtarea de la sección "Tareas") | ⏳ Pendiente | | | | |
   | Tn Cierre | ⏳ Pendiente | | | | |
   ```

   Estados: `⏳ Pendiente` · `🔄 En curso` · `✅ Hecha` · `❌ Falló` · `⏭️ Omitida`. Hora en formato local `HH:MM`.
3. **Antes de lanzar una tarea** se marca `🔄 En curso` con la hora. **Al terminar** se marca `✅ Hecha` con la hora, el hash corto del commit y una nota de una línea. Si falla, `❌ Falló` con el motivo, y se sigue con las tareas que no dependen de ella.
4. **Retomar.** Si el bloque `PROGRESO-OLEADA-2` ya existe, no se crea otro: se leen los estados. Las `✅` se saltan. Una `🔄` o `❌` se vuelve a lanzar entera: el agente debe revisar con `git status` / `git diff` qué quedó a medias y completarlo (todas las tareas son repetibles: el SQL usa `create or replace` / `if not exists` y los cambios de código se verifican antes de aplicarse).
5. **Commits.** Uno por tarea (o subtarea), hecho por el orquestador después del informe del agente: `Oleada 2 · T1: descripción corta`. Nunca se suben `.env` ni `.claude/`.
6. **Fases y paralelismo.** Las tareas que no comparten archivos van en paralelo (misma fase); las que dependen de otras, en una fase posterior. El cierre va al final. Las subtareas de una misma tarea van **en orden** y las hace el mismo agente.
7. **SQL.** Cada tarea con base de datos crea **su propio script numerado** (ver tabla). Los scripts no borran datos, se pueden correr varias veces y llevan la cabecera estándar de los scripts existentes. **Nadie corre SQL contra Supabase**: lo corre Samuel a mano después, en orden. Antes de reescribir una función, el agente busca su **última versión** (`grep -n "function public.<nombre>" supabase/*.sql` y toma la del script de número más alto) y parte de ella.
8. **Pruebas.** Cada agente corre `npm test` al terminar. El orquestador corre `npm test` y `npm run build` en el cierre. Si algo falla, se vuelve a correr solo lo que falló mientras se arregla.
9. **Informe de cada agente** (lo que devuelve al orquestador): archivos tocados, script SQL creado, funciones SQL reemplazadas, CSS que necesita y no pudo escribir (si no es dueño de `styles.css`), pruebas corridas y pasos de prueba manual.
10. **Al terminar todo (cierre):** el bloque de progreso se reemplaza por el resumen de la oleada (formato de la plantilla del CHANGELOG), se actualizan DOCUMENTACION.md y README.md, y **este archivo se sobrescribe** con la plantilla de la Oleada 3 (igual a esta, con el número siguiente).
11. **Rama.** Se trabaja en la rama `oleada-2`. No se hace merge a `main` ni `git push` sin preguntar a Samuel. Nadie corre SQL contra Supabase.

### Dueños de archivos

| Tarea | Agente | Archivos que puede editar | Script SQL nuevo |
|---|---|---|---|
| _(por definir)_ | | | desde `supabase/18_oleada2_….sql` |

Antes de reescribir una función SQL, buscar su última versión: tras la Oleada 1, varias viven en `14` a `17` (`vote_gift`, `get_gift_status`, `admin_impostor_start`, `register_player`, `my_status`, `wolf_act`, `wolf_my_view`, `wolf_advance`, `wolf_resolve_night`, `wolf_narrator_view`…).

---

## Tareas

_Todavía no hay tareas. Agregar aquí las mejoras de la Oleada 2 con: archivos reales, enfoque, criterios de aceptación, agente, fase y dueños de archivos._

Ideas pendientes que dejó la Oleada 1 (ver también "Qué hacer después" en DOCUMENTACION.md):
- Revisar la baraja sugerida del Hombre Lobo para 9–11 jugadores (sale 🔴 con el nuevo peso de la Bruja/Yatiri).
- `admin_update_player` debería marcar `costume_answered = true` al editar el disfraz de un invitado.
