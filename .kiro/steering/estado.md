---
inclusion: always
---
# Estado de vitalmed-geo (actualizado 2026-12-10 01:00)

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

## Mapa base CARTO
- Desde septiembre de 2026 CARTO exige clave (`?key=`) en las teselas raster; sin clave llegan con la marca "API KEY REQUIRED". Gratis hasta 5 M teselas/mes, uso no comercial.
- La clave está en `CARTO_KEY` de `js/config.js`. Es pública por diseño (viaja en cada URL de tesela); no es un secreto.
- Al cierre de la v1 la restricción por dominio parecía NO estar guardada en el panel de CARTO. Revisar en https://dashboard.basemaps.carto.com. Si se restringe a `bienestarmedellinia.github.io`, localhost recibe 403: usar una segunda clave para desarrollo.
- No usar `Referrer-Policy: no-referrer`: CARTO rechaza la clave sin Referer/Origin.

## Pendientes
1. Validar visualmente la v1.1 (ver arriba).
2. Restringir la clave de CARTO al dominio (ver arriba).
3. Probar en Firefox, Safari y Edge (solo se probó Chromium headless).
4. PM2.5 fuera de v1: sus estaciones no tienen coordenadas en el KB.

## Notas operativas
- Se trabaja desde WSL en Windows con el Kiro IDE. En WSL `git` y `gh` pueden estar envueltos en funciones: usar `command git` y `command gh`.
- Al pegar heredocs en la terminal, la sangría los rompe: preferir comandos de una línea o crear el archivo desde el editor.
- Ver en local: `python3 -m http.server 8000` y abrir http://localhost:8000 (no `file://`).
- Los commits desde Windows salieron con el correo `watabares@solati.com.co`, que queda público. Si se prefiere el noreply: `command git config user.email "81271358+watabares@users.noreply.github.com"`.
