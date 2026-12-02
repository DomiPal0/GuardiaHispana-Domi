# GUARDIA HISPANA · Archivo de Guerras y Sala de Guerra

Archivo histórico y sala táctica de la alianza **Guardia Hispana** (DomiStats ID `1237184`), con 765+ guerras registradas, estadísticas completas, gráfico interactivo mensual/anual de victorias y derrotas, filtros avanzados, exportador CSV y generador de asignaciones para WhatsApp.

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `guardia-hispana-guerras`).
2. Sube todos los archivos del proyecto a la rama `main`.
3. Ve a **Settings → Actions → General → Workflow permissions**, elige **Read and write permissions** y guarda (**Save**).
4. Ve a **Settings → Pages** y en **Source** selecciona **GitHub Actions**.
5. Abre **Actions → Refresh and Deploy Guardia Hispana Archive** y ejecuta **Run workflow**.

## Actualización automática diaria

El flujo `.github/workflows/update-wars.yml` se ejecuta todos los días a las **13:00 UTC** y **23:00 UTC**, consulta:
- `https://domistats.com/alliance/1237184` (gloria actual, ranking, división y lista de jugadores `.player-name.m-nick` con etiqueta `ATK`).
- `https://domistats.com/alliance_wars/1237184?page=1` (resultados diarios de guerras mundiales).

Actualiza `data/wars.json` y `data/war-plan.json`, compila la aplicación (`npm run build`) y republica la página automáticamente.

## Uso local

```sh
npm install
npm run dev
```

Para validar el snapshot local de guerras sin consultar DomiStats:

```sh
python3 scripts/update_wars.py --from-cache
```
