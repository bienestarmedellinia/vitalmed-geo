# vitalmed-geo

Geoportal de bienestar de Medellín. Muestra en un mapa de coropletas, por comuna y corregimiento, los indicadores de salud y sociales del Knowledge Base (KB) de `vitalmed` y el índice de priorización 2022.

Es un sitio estático de una sola página: HTML, CSS y JavaScript con módulos ES nativos, sin transpilar ni empaquetar. El mapa usa [MapLibre GL JS](https://maplibre.org/) 5.24.1 sobre un mapa base raster de CARTO.

## Estructura

```
index.html            Página única con la CSP y la carga de MapLibre
css/app.css           Estilos (sin estilos en línea)
js/                   Módulos ES (main.js es el punto de entrada; config.js tiene las URL y constantes)
data/comunas.geojson  Límites territoriales
tests/                Pruebas con node:test, jsdom y fast-check
.github/workflows/    Pruebas en CI (no despliega)
```

## Origen de los datos

- **Indicadores e índice de priorización:** el KB publicado por el repositorio `vitalmed` en `https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json` (`KB_URL` en `js/config.js`). Se descarga por HTTP en cada carga, con un tiempo máximo de 15 s. El geoportal solo lo lee: no lo modifica ni guarda una copia en este repositorio.
- **Límites territoriales:** `data/comunas.geojson`, en EPSG:4326, con 21 polígonos y las propiedades `codigo` y `nombre`. Es la única copia de datos territoriales del repositorio. Los códigos se normalizan sin ceros a la izquierda ("01" pasa a "1") para cruzarlos con el KB.
- **Mapa base:** teselas raster `light_all` de CARTO (`https://{a-d}.basemaps.cartocdn.com`). CARTO exige una clave en cada tesela (parámetro `?key=`). La clave está en `CARTO_KEY` de `js/config.js`. Es pública y está restringida al dominio `bienestarmedellinia.github.io`, así que desde `localhost` las teselas se rechazan (403); para desarrollo local hace falta otra clave que liste `localhost` y `127.0.0.1`. Para rotarla, crea una nueva en el [panel de CARTO Basemaps](https://dashboard.basemaps.carto.com), reemplaza `CARTO_KEY` y revoca la anterior. No uses `Referrer-Policy: no-referrer`: sin `Referer`/`Origin` CARTO rechaza la clave.

Los datos muestran asociación, no causalidad. MEData llega a 2022. La fuente de cada indicador aparece en el diálogo "Acerca de los datos".

**PM2.5 fuera de v1:** `indicadores.pm25_siata` no se lee ni se muestra, porque sus estaciones no tienen coordenadas y no se pueden ubicar en el mapa. Queda para una versión posterior.

## Publicación en GitHub Pages

GitHub Pages publica el sitio tal cual desde la **raíz** de la rama principal, sin paso de build:

1. En el repositorio: *Settings → Pages → Build and deployment → Source: Deploy from a branch*.
2. Rama `main` (o la rama principal) y carpeta `/ (root)`.

Todas las rutas internas son relativas (`css/app.css`, `js/main.js`, `data/comunas.geojson`), así que el sitio funciona bajo `https://<usuario>.github.io/vitalmed-geo/`. `node_modules` y `package.json` solo sirven para las pruebas; el sitio no los usa.

## Ejecución local

Los módulos ES y `fetch` no funcionan abriendo `index.html` con `file://`. Sirve la raíz con cualquier servidor estático:

```bash
python3 -m http.server 8000
# abrir http://localhost:8000/
```

El KB se sigue descargando desde `bienestarmedellinia.github.io`, así que hace falta conexión a internet.

## Pruebas

Requieren Node.js **≥ 20.19** (jsdom 29 exige `^20.19 || ^22.13 || >=24`). El CI usa Node 22.

```bash
npm ci
npm test        # equivale a: node --test
```

`tests/static.test.js` revisa `index.html`: la CSP exacta, el SRI de MapLibre y la ausencia de scripts, manejadores y estilos en línea.

## Política de seguridad de contenido (CSP)

GitHub Pages no permite configurar cabeceras HTTP, por eso la CSP se declara con `<meta http-equiv="Content-Security-Policy">` al inicio de `<head>`, después de `meta charset` y antes de cualquier `link` o `script`. La política vigente en `index.html` es:

```
default-src 'none'; script-src 'self' https://unpkg.com; style-src 'self' https://unpkg.com; img-src 'self' data: blob: https://*.basemaps.cartocdn.com; connect-src 'self' blob: https://bienestarmedellinia.github.io https://*.basemaps.cartocdn.com; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'
```

| Directiva | Valor | Razón |
|---|---|---|
| `default-src` | `'none'` | Todo lo que no se permite explícitamente queda bloqueado. |
| `script-src` | `'self'` | Módulos propios de `js/`. |
| | `https://unpkg.com` | `maplibre-gl.js` 5.24.1, con versión fija y SRI. Sin `'unsafe-inline'` ni `'unsafe-eval'`. |
| `style-src` | `'self'` | `css/app.css`. |
| | `https://unpkg.com` | `maplibre-gl.css` 5.24.1, con versión fija y SRI. |
| `img-src` | `'self'` | Imágenes propias del sitio. |
| | `data:` | Iconos y recursos que MapLibre y su CSS incrustan como URL `data:`. |
| | `blob:` | MapLibre decodifica las teselas descargadas en objetos `blob:` antes de pintarlas. |
| | `https://*.basemaps.cartocdn.com` | Teselas raster de CARTO (subdominios `a` a `d`). |
| `connect-src` | `'self'` | `fetch` de `data/comunas.geojson`. |
| | `blob:` | MapLibre lee recursos `blob:` desde el worker. |
| | `https://bienestarmedellinia.github.io` | Descarga del KB de `vitalmed`. |
| | `https://*.basemaps.cartocdn.com` | El worker de MapLibre descarga las teselas con `fetch`. |
| `worker-src` | `blob:` | La build estándar de MapLibre crea su web worker desde una URL `blob:`. |
| `object-src` | `'none'` | Sin plugins (`object`, `embed`). |
| `base-uri` | `'none'` | Impide cambiar la base de las URL relativas con `<base>`. |
| `form-action` | `'none'` | El sitio no envía formularios. |

Además:

- `script` y `link` de MapLibre llevan versión exacta en la URL, `integrity="sha384-…"` y `crossorigin="anonymous"`.
- No hay scripts, manejadores de eventos ni atributos `style` en línea. Los estilos dinámicos se asignan con clases o con la API `element.style`, que la CSP no bloquea.
- El texto del KB se inserta con `textContent`, nunca como HTML.
- Cualquier cambio en la CSP debe abrir solo el origen mínimo necesario y registrarse en este README con su razón.

### Por qué MapLibre 5.24.1 y no 6.x

MapLibre 6 solo publica módulos ESM, sin build UMD ni build CSP. La 5.24.1 publica la build estándar UMD (`maplibre-gl.js`, la que se usa hoy) y la build CSP (`maplibre-gl-csp.js` y `maplibre-gl-csp-worker.js`), que sirve de respaldo si la estándar falla bajo esta CSP.

## Respaldo: build CSP de MapLibre (`worker-src 'self'`)

Usar solo si la build estándar no funciona bajo la CSP (por ejemplo, si un navegador bloquea el worker `blob:`). La build CSP carga el worker desde un archivo en lugar de un `blob:`. Un worker debe ser del mismo origen y los navegadores no le aplican SRI, por eso se aloja en el propio sitio con versión fija.

1. Descargar ambos archivos de **la misma versión** que el CSS:

   ```bash
   mkdir -p vendor/maplibre-gl@5.24.1
   curl -fsSL -o vendor/maplibre-gl@5.24.1/maplibre-gl-csp.js        https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl-csp.js
   curl -fsSL -o vendor/maplibre-gl@5.24.1/maplibre-gl-csp-worker.js https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl-csp-worker.js
   ```

   El worker debe quedar en el repositorio. `maplibre-gl-csp.js` puede servirse desde unpkg o también desde `vendor/`.

2. En `index.html`, reemplazar el `script` de `maplibre-gl.js` por `maplibre-gl-csp.js` (si sigue en unpkg: misma versión, `integrity` nuevo y `crossorigin="anonymous"`).

3. Antes de crear el mapa (en `js/map.js`), indicar la ruta del worker, relativa al sitio:

   ```js
   maplibregl.setWorkerUrl("vendor/maplibre-gl@5.24.1/maplibre-gl-csp-worker.js");
   ```

4. En la CSP, cambiar `worker-src blob:` por `worker-src 'self'`. Quitar `blob:` de `img-src` y `connect-src` solo si se comprueba que el mapa ya no lo necesita.

5. Recalcular el SRI de cada archivo que cambie y ponerlo en su atributo `integrity`:

   ```bash
   curl -fsSL https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl-csp.js \
     | openssl dgst -sha384 -binary | openssl base64 -A
   # o sobre el archivo local:
   openssl dgst -sha384 -binary vendor/maplibre-gl@5.24.1/maplibre-gl-csp.js | openssl base64 -A
   ```

   El valor va como `integrity="sha384-<resultado>"`.

6. Actualizar `tests/static.test.js`: hoy exige `worker-src` exactamente igual a `["blob:"]` (prueba "worker-src blob: (13.7)"). Cambiarla a `["'self'"]` y ajustar, si aplica, las pruebas de `img-src`, `connect-src` y de la URL de MapLibre. Ejecutar `npm test`.

7. Registrar el cambio y su razón en la tabla de CSP de este README.
