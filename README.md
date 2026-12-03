# Plan Salud

Web instalable en el celular (PWA) para seguir el plan de comidas y el peso.

- **Calendario del mes:** el punto de cada día indica entreno o descanso, y las barritas, cuántas comidas cumpliste.
- **Semana:** muestra las kcal planeadas de cada día.
- **Día:** las 4 comidas con kcal y macros, los ingredientes en gramos y la preparación. Las marcás como hechas y cargás el peso en ayunas.
- **Gráfico de peso:** muestra tu evolución contra el ritmo necesario para llegar a la meta.

## Cómo cambiar el plan

El código (`app.js`) no se toca. Todo el plan está en la carpeta `datos/`:

| Archivo | Qué tiene |
|---|---|
| `datos/alimentos.json` | Valores cada 100 g de cada alimento (kcal, proteína, carbohidratos, grasas, fibra). |
| `datos/recetas.json` | Las recetas: nombre, preparación e ingredientes en gramos (`g`) o unidades (`u`). |
| `datos/semana.json` | Qué receta va en cada comida de cada día, el tipo de día (entreno o descanso) y el objetivo de peso. |

Las kcal y los macros se calculan solos a partir de los gramos.

**Ejemplos:**
- *Cambiar cantidades:* en `recetas.json`, editá el número de `g` o `u` del ingrediente.
- *Nueva receta:* agregala en `recetas.json` con un id nuevo y ponela en el día que quieras en `semana.json`.
- *Cambiar un día:* en `semana.json`, cambiá el id de receta de esa comida o el `tipo` del día.
- *Nuevo alimento:* agregalo en `alimentos.json` con sus valores cada 100 g. Si se cuenta por unidad, agregá `unidad` con los gramos de una unidad.

Los cambios aparecen en la app la próxima vez que la abras con internet.

## Registros

El peso, las comidas cumplidas y los cambios de tipo de día se guardan en el celular. Si conectás GitHub, también se guardan solos en este repo, en la rama **`registro`** (archivo `registro.json`). Va en una rama aparte para que la web no se republique con cada cambio.

**Para conectar GitHub (una sola vez por dispositivo):**
1. En GitHub, andá a Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
2. En *Repository access*, elegí **Only select repositories** → `seguimiento-salud`.
3. En *Permissions* → *Repository permissions*, poné **Contents: Read and write**.
4. Generá el token, copialo y pegalo en la web, en **Tus registros → Guardar en GitHub**.

El botón **💬 Claude** abre la conversación con Claude y copia un resumen del día para pegarlo en el mensaje.

## Instalar en el celular

1. Abrí la web publicada en GitHub Pages.
2. En Android (Chrome), tocá el menú ⋮ y elegí **Instalar app** o **Agregar a pantalla principal**.
3. En iPhone (Safari), tocá **Compartir** y elegí **Agregar a inicio**.

## Notificaciones

GitHub Actions (`.github/workflows/recordatorios.yml`) corre cada 10 minutos y manda los avisos de `datos/recordatorios.json` a la web instalada. Los avisos pueden llegar hasta unos 15 minutos tarde.

- **Horarios y textos:** se editan en `datos/recordatorios.json`.
- **Clave:** el repo necesita el secreto `VAPID_PRIVATE`, en Settings → Secrets and variables → Actions.
- **Activar en el celu:** en la web, andá a Tus registros → Notificaciones → Activar. Antes tiene que estar conectado GitHub.
- **Probar:** en la pestaña Actions → Recordatorios → Run workflow.
