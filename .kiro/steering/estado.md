---
inclusion: always
---
# Estado de vitalmed-geo (actualizado tras la v1.2: encuadre, Ficha de un año y scroll del panel)

## Qué es
Geoportal tipo SIATA de Bienestar Medellín. Copia de la parte de visualización del proyecto `bienestarmedellinia/vitalmed`, que queda intacto como backup funcional. Este repo NO duplica el pipeline: solo lee el KB publicado por `vitalmed` (ver `datos.md`).

- Sitio: https://bienestarmedellinia.github.io/vitalmed-geo/ (GitHub Pages desde `main` / raíz, activado el 2026-12-10).
- Spec: `.kiro/specs/geoportal-bienestar-medellin/` (requirements, design, tasks). 47 tareas completas, incluidas las opcionales.
- Commit de la v1: `562594d`. CI `tests.yml` (Node 22, `npm ci`, `node --test`): 247 pruebas, verde en GitHub.
- MapLibre 5.24.1 desde unpkg con SRI (hashes verificados contra el CDN). La 6.x se descartó: solo publica módulos ES, sin el global `maplibregl` ni la build CSP.
- Verificado contra el KB real: valida OK; 10 capas de salud, 21 sociales y el índice; los 21 territorios tienen dato en el año por defecto de las 32 capas; índice La Candelaria 100, Santa Elena 28,3.

## v1.1 (commit 61a2508, 2026-12-10) — publicado, CI 301/301 verde
- Nombres del mapa base ENCIMA de la coropleta: fondo `light_nolabels`, polígonos en medio, `light_only_labels` arriba (mismo host, CSP sin cambios). Hover y clic solo escuchan la capa `fill`.
- Leyenda con clases (a, b]: primera "≤ b", resto "> a – b". Verificado con el KB real (natalidad 2022: ≤ 674,41 … > 952,20 – 1.142,92; índice: ≤ 35,40 … > 58,20 – 100,00).
- `js/format.js`: `Intl.NumberFormat("es-CO")` con exactamente 2 decimales en leyenda, ficha, hover y ejes; "Sin dato" para nulos.
- Selector "Territorio" en el panel (lo crea JS, id `panel-territorio`): abre la Ficha con teclado; al cerrar vuelve a la opción vacía y el foco regresa al selector.
- Validado visualmente el 2026-12-09 (captura de la v1): cifras de la Ficha, serie vs Medellín, cortes y colores coinciden con el KB.
- FALTA validación visual de la v1.1: captura del usuario con Ctrl+F5 (nombres legibles, selector Territorio, leyenda nueva).

## v1.2 (commit b9f976d, 2026-12-12) — publicado, CI 306/306 verde, Pages desplegado
- **Encuadre con padding por lados:** `calcularPaddingEncuadre` y `medirReserva` en `js/map.js`. El padding de `fitBounds` (y el inicial del constructor) es `{top, bottom, left, right}`: `left` = 24 px + ancho del panel (`--ancho-panel`), `right` = 24 px + ancho de la Ficha (`--ancho-ficha`). La Ficha se reserva aunque esté cerrada; con el panel plegado no se reserva el panel. Con el mapa < 768 px (`ANCHO_MAPA_MOVIL`, igual al breakpoint del CSS) o si los lados superan el 70 % del ancho, vuelve al margen uniforme de 24 px. `main.js` pasa `medirReserva` a `crearMapa`. No se reencuadra al redimensionar.
- **Ficha con un solo año:** si la serie del territorio tiene un único año, no se dibuja el gráfico y queda solo el aviso `TEXTOS.unSoloAnio(anio)` (`js/ui-ficha.js`); tampoco se muestra el de "sin serie de Medellín". Afecta a la capa del índice (solo 2022).
- **Indicador de scroll en la lista de capas:** CSS puro en `#panel-contenido` (`css/app.css`): sombras arriba y abajo con `background-attachment: local, local, scroll, scroll`; solo se ven mientras hay contenido por desplazar en esa dirección. CSP sin cambios.
- Pruebas nuevas: `tests/map.test.js` (padding, `medirReserva`), `tests/ui-ficha.test.js` (un año), `tests/static.test.js` (sombras de scroll).
- FALTA validación visual en el sitio publicado (Ctrl+F5): en pantalla ancha el mapa no queda tapado por el panel ni la Ficha; la Ficha del Índice sale sin gráfico y con el aviso de 2022; la lista de capas muestra sombra arriba o abajo al hacer scroll.

## Mapa base CARTO
- Desde septiembre de 2026 CARTO exige clave (`?key=`) en las teselas raster; sin clave llegan con la marca "API KEY REQUIRED". Gratis hasta 5 M teselas/mes, uso no comercial.
- La clave está en `CARTO_KEY` de `js/config.js`. Es pública por diseño (viaja en cada URL de tesela); no es un secreto.
- Al cierre de la v1 la restricción por dominio parecía NO estar guardada en el panel de CARTO. Revisar en https://dashboard.basemaps.carto.com. Si se restringe a `bienestarmedellinia.github.io`, localhost recibe 403: usar una segunda clave para desarrollo.
- No usar `Referrer-Policy: no-referrer`: CARTO rechaza la clave sin Referer/Origin.

## Pendientes
1. Validar visualmente la v1.1 y la v1.2 (ver arriba).
2. Restringir la clave de CARTO al dominio (ver arriba).
3. Probar en Firefox, Safari y Edge (solo se probó Chromium headless).
4. PM2.5 fuera de v1: sus estaciones no tienen coordenadas en el KB.

## Notas operativas
- Se trabaja desde WSL en Windows con el Kiro IDE. En WSL `git` y `gh` pueden estar envueltos en funciones: usar `command git` y `command gh`.
- Desde PowerShell, `$(...)` se expande antes de llegar a bash: usar comillas simples o `wsl -d OracleLinux_9_5 --cd <ruta> -- bash -c '...'`. En PowerShell `node` no existe: correr las pruebas por `wsl`. Usar `git --no-pager` para que `diff` no se quede esperando.
- Ver el CI tras un push: `command gh run list --limit 3`; esperar un run con `command gh run watch <id> --exit-status`. Cada push corre `tests` y `pages build and deployment`.
- Al pegar heredocs en la terminal, la sangría los rompe: preferir comandos de una línea o crear el archivo desde el editor.
- Ver en local: `python3 -m http.server 8000` y abrir http://localhost:8000 (no `file://`).
- Los commits desde Windows salieron con el correo `watabares@solati.com.co`, que queda público. Si se prefiere el noreply: `command git config user.email "81271358+watabares@users.noreply.github.com"`.

## Relación con otros repos (2026-12-12)
- Lee el KB publicado por `vitalmed` (constante `KB_URL` en `js/config.js`). No toca su pipeline.
- Las capas nuevas (clima, dengue, etc.) se desarrollan en un repo de experimentos aparte. Para mostrarlas aquí, su KB debe ser público y `KB_URL` se apunta a él. Hasta entonces este mapa no cambia de fuente.
- Carpeta local de trabajo: `~/MedellinBienestarBasadoEnDatos/` (junto a `vitalmed-lab`).
