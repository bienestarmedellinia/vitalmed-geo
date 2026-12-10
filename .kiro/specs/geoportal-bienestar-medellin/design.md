# Design Document

## Overview

El Geoportal es una aplicación de una sola página, estática, escrita en JavaScript con módulos ES nativos (sin transpilar ni empaquetar). Se sirve tal cual desde la raíz del repositorio `vitalmed-geo` en GitHub Pages. En tiempo de ejecución descarga el KB de `vitalmed` y `data/comunas.geojson`, los cruza por código de Territorio y pinta una coropleta con MapLibre GL sobre un mapa base raster de CARTO.

### Decisiones clave

| Decisión | Elección | Motivo |
|---|---|---|
| Lenguaje y módulos | JavaScript con `<script type="module">` | No requiere build. Los módulos puros se prueban directamente en Node. |
| Mapa base | Dos fuentes raster CARTO: `light_nolabels` debajo de la coropleta y `light_only_labels` encima | Los nombres quedan legibles sobre los colores. Al ser raster no necesitan glifos ni fuentes, lo que mantiene `font-src` cerrado. Las dos salen de `basemaps.cartocdn.com`, así que la CSP no cambia. |
| Formato numérico | Un único helper `js/format.js` con `Intl.NumberFormat("es-CO")` y exactamente 2 decimales | Reemplaza los cuatro formateadores duplicados (`ui-legend`, `ui-ficha`, `main`, `chart`), que hoy usan hasta 2 decimales y producen "77,5" junto a "300,25". |
| Leyenda | Clases como intervalos (a, b]: "≤ b" la primera y "> a – b" las demás | Evita que un mismo límite parezca incluido en dos clases adyacentes. |
| Ficha por teclado | `<select>` "Territorio" en el panel, sincronizado con `territorioSeleccionado` | Un `select` nativo ya es operable con teclado y lector de pantalla, sin tener que hacer enfocables los polígonos del canvas. |
| MapLibre | CDN con versión exacta y SRI. Build estándar primero, build CSP como respaldo | La build estándar crea su worker con `blob:`, por eso la CSP admite `worker-src blob:`. |
| Capas | Una sola fuente GeoJSON y una capa `fill` más una `line` de resaltado. El color se asigna con `feature-state` | Cambiar capa o año solo actualiza el estado, sin recargar geometría ni datos. |
| Datos | Un único `fetch` del KB y uno del GeoJSON por carga de página, guardados en un almacén en memoria | Cumple 15.1 y 15.2. |
| Escala de color | Viridis de hasta 5 clases: una por valor distinto si hay 5 o menos, cuantiles sobre valores no nulos si hay más | Secuencial y apta para daltonismo. No usa semáforo porque en algunos indicadores un valor alto es favorable. |
| Gráfico de la Ficha | SVG generado por código propio | Evita otra biblioteca y mantiene la CSP estricta (11.11). |
| CSP | Etiqueta `meta http-equiv` | GitHub Pages no permite cabeceras propias. Limitación: `frame-ancestors` no se aplica desde `meta`. |
| Texto del KB | Siempre con `textContent`, nunca `innerHTML` | Cumple 13.11. |
| Pruebas | `node:test` + fast-check, `package.json` solo con dependencias de desarrollo, ejecutadas en CI de GitHub Actions | El sitio publicado no depende de `node_modules`. |

### Datos verificados del KB y del GeoJSON

Se inspeccionaron ambos archivos publicados durante el diseño:

- `knowledge_base.json` tiene las claves `meta`, `indicadores`, `territorios`, `fuentes`, `series`. `series` contiene `territorios`, `catalogo`, `datos`, `correlaciones`, `nota_correlaciones`.
- `series.catalogo` tiene 31 entradas: 10 con `dimension = "salud"` y 21 con `"social"`.
- `indicadores.indice_priorizacion.ranking` tiene 21 registros, con `comuna` numérico (por ejemplo `10`) y los campos `nombre`, `indice`, `n_mortalidad`, `n_suicidio`, `tasa_mortalidad`, `tasa_suicidio`.
- `comunas.geojson` tiene 21 features de tipo `Polygon`, con `codigo` de dos dígitos ("01" a "16", "50" a "90").

## Architecture

```mermaid
flowchart TD
    HTML[index.html<br/>CSP + SRI MapLibre] --> MAIN[js/main.js]
    MAIN --> LOADER[js/kb.js<br/>fetch + timeout 15 s + validación]
    MAIN --> GEO[js/geo.js<br/>carga GeoJSON, normaliza códigos, bbox]
    LOADER --> STORE[js/store.js<br/>estado: capa activa, año, territorio]
    GEO --> STORE
    STORE --> MODEL[js/model.js<br/>capas, años, valores por territorio]
    MODEL --> CLASS[js/classify.js<br/>cuantiles, colores, etiquetas de clase]
    FMT[js/format.js<br/>formatearNumero es-CO, 2 decimales]
    CLASS --> FMT
    LEG --> FMT
    FICHA --> FMT
    CHART --> FMT
    MAIN --> FMT
    STORE --> MAPV[js/map.js<br/>MapLibre, feature-state, hover, clic]
    STORE --> PANEL[js/ui-panel.js<br/>panel de capas, selector de año<br/>y selector de territorio]
    STORE --> LEG[js/ui-legend.js]
    STORE --> FICHA[js/ui-ficha.js]
    FICHA --> CHART[js/chart.js<br/>SVG propio]
    MAIN --> NOTICE[js/ui-aviso.js<br/>aviso metodológico]
    MAIN --> ERR[js/ui-error.js<br/>mensajes y reintento]
```

### Flujo de arranque

```mermaid
sequenceDiagram
    participant U as Usuario
    participant M as main.js
    participant K as kb.js
    participant G as geo.js
    participant Map as map.js
    U->>M: abre la página
    M->>M: comprueba MapLibre y WebGL
    alt falta MapLibre o WebGL
        M-->>U: mensaje claro (2.3, 2.4)
    else disponible
        M-->>U: indicador de carga
        par descargas en paralelo
            M->>K: cargarKB()
            M->>G: cargarGeo()
        end
        alt error en KB o GeoJSON
            M-->>U: mensaje + botón Reintentar
        else todo correcto
            M->>Map: crear mapa, fuente, capas, encuadre
            M->>M: capa por defecto = índice de priorización 2022
            M-->>U: coropleta, leyenda y panel
        end
    end
    U->>M: elige capa o año
    M->>Map: setFeatureState por territorio (sin descargas)
    U->>Map: clic en territorio
    Map->>M: abre Ficha
    U->>M: elige territorio en el selector (teclado)
    M->>M: seleccionarTerritorio(cod): abre la misma Ficha
```

### Estructura del repositorio

```
index.html
css/app.css
js/ main.js, kb.js, geo.js, store.js, model.js, classify.js,
    map.js, chart.js, ui-panel.js, ui-legend.js, ui-ficha.js,
    ui-aviso.js, ui-error.js, config.js, format.js
data/comunas.geojson        (existente, no se duplica)
tests/                      (node:test + fast-check)
package.json                (solo devDependencies de pruebas)
package-lock.json           (necesario para npm ci)
.gitignore                  (node_modules/)
.github/workflows/tests.yml (CI de pruebas)
README.md                   (incluye razones de ajustes de CSP, 13.14)
```

## Components and Interfaces

Los módulos `kb`, `geo`, `model`, `classify`, `chart`, `format` y `store` no tocan el DOM global ni MapLibre, así que se prueban en Node. Los módulos `map`, `ui-*` y `main` hacen la integración con el navegador.

### config.js

Constantes: `KB_URL`, `GEOJSON_URL = "data/comunas.geojson"` (ruta relativa), `KB_TIMEOUT_MS = 15000`, `PALETA` (5 colores viridis), `COLOR_SIN_DATO`, `ANIO_INDICE = 2022`, `ANIO_MEDATA = 2022`, `CARTO_KEY`, `TILES_CARTO_FONDO` y `TILES_CARTO_NOMBRES`.

- `CARTO_KEY` es la clave pública de CARTO Basemaps, restringida por dominio. No es un secreto: viaja en cada URL de tesela.
- `TILES_CARTO_FONDO` y `TILES_CARTO_NOMBRES` son arreglos congelados con 4 URLs cada uno, construidos por una función interna `urlsCarto(estilo)`:

  ```js
  const urlsCarto = (estilo) => Object.freeze(
    ["a", "b", "c", "d"].map(
      (s) => `https://${s}.basemaps.cartocdn.com/${estilo}/{z}/{x}/{y}@2x.png?key=${CARTO_KEY}`,
    ),
  );
  export const TILES_CARTO_FONDO = urlsCarto("light_nolabels");
  export const TILES_CARTO_NOMBRES = urlsCarto("light_only_labels");
  ```

- `TILES_CARTO` (teselas `light_all`) se elimina. Ningún módulo debe pedir `light_all`, porque sus nombres quedarían debajo de la coropleta.

### format.js

Único punto de formato numérico de la interfaz (requisito 16). Sustituye a `formatearNumero` de `ui-legend.js` y de `ui-ficha.js`, a `FORMATO`/`formatearValor` de `main.js` y a `formatear` de `chart.js`.

```js
export const SIN_DATO = "Sin dato";
export const FORMATO_NUMERO = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "negative",   // -0,001 se muestra "0,00", no "-0,00" (16.3)
});
formatearNumero(valor, vacio = "") -> string            // número finito -> "1.234,50"; otro -> vacio
formatearValor(valor, unidad, vacio = SIN_DATO) -> string  // "12,25 por 100.000" o "Sin dato"
```

- Solo formatea valores. Los años y los códigos de Territorio no pasan por aquí: se muestran con `String(anio)` y `String(cod)` (16.4, 16.5).
- `formatearValor` agrega la unidad recortada, separada por un espacio, solo si no está vacía.
- `main.js` reexporta `formatearValor` desde `format.js`, para que las pruebas que lo importan de `main.js` sigan funcionando. `ui-legend.js` y `ui-ficha.js` dejan de exportar su propio `formatearNumero`; si se conserva el nombre en sus exportaciones, debe ser una reexportación del de `format.js`.
- Limitación aceptada: dos cortes distintos que difieren en menos de 0,005 se muestran con el mismo texto (por ejemplo "> 1,00 – 1,00"). La clasificación sigue siendo correcta; solo coincide el texto.
- `signDisplay: "negative"` está disponible en Node 20 o superior y en las versiones actuales de Chrome, Firefox, Safari y Edge (15.3).

### kb.js

```js
// Códigos de error: "descarga" | "invalido" | "seccion_ausente"
cargarKB(fetchImpl = fetch, { timeoutMs = 15000 } = {}) -> Promise<KB>   // lanza ErrorKB
validarKB(kb) -> { ok: boolean, faltantes: string[] }
class ErrorKB extends Error { codigo; detalle }
```

- `cargarKB` usa `AbortController` con 15 s. Un error de red, un `response.ok === false` o el aborto producen `ErrorKB("descarga")`. Un cuerpo que no se puede interpretar como JSON produce `ErrorKB("invalido")`.
- `validarKB` exige las rutas `series.territorios`, `series.catalogo`, `series.datos` e `indicadores.indice_priorizacion.ranking`. Devuelve la lista exacta de rutas ausentes. Si hay alguna, `cargarKB` lanza `ErrorKB("seccion_ausente")` con esa lista.
- El módulo no lee `indicadores.pm25_siata` en ningún punto.

### geo.js

```js
normalizarCodigo(c: string|number) -> string      // "01" -> "1", 10 -> "10"
cargarGeo(fetchImpl) -> Promise<FeatureCollection> // añade properties.cod normalizado
calcularBbox(fc) -> [minLon, minLat, maxLon, maxLat]
```

`normalizarCodigo` quita ceros a la izquierda y devuelve texto. Aplica tanto a `codigo` del GeoJSON como a `comuna` (numérico) del ranking.

### model.js

```js
construirCapas(kb) -> { indice: Capa, grupos: { salud: Capa[], social: Capa[] } }
valoresPorTerritorio(kb, capa, anio) -> Map<cod, number|null>
serieTerritorio(kb, capa, cod) -> Array<{anio, valor}>        // ascendente
serieCiudad(kb, capa) -> Array<{anio, valor}> | null
registroRanking(kb, cod) -> {indice, tasa_mortalidad, tasa_suicidio} | null  // para la Ficha (8.8)
anioPorDefecto(capa) -> number                                 // último de anios; 2022 para el índice
aniosDisponibles(capa) -> number[]
etiquetaUltimoAnio(capa) -> number | null                      // solo si el último año < 2022
fuentes(kb) -> Array<{clave, nombre, fuente}>
```

`Capa` es `{ id, tipo: "indicador"|"indice", nombre, unidad, fuente, dimension?, anios }`. Para el índice, `unidad` es "índice (0 a 100)", `fuente` sale de `indicadores.indice_priorizacion.fuente` y `anios = [2022]`.

`valoresPorTerritorio` recorre los 21 códigos de `series.territorios`. Para un indicador lee `series.datos[clave].valores[cod][anio]`. Para el índice cruza `String(ranking[i].comuna)` con el código normalizado. Un territorio sin registro recibe `null`.

### classify.js

```js
calcularCortes(valores: number[]) -> number[]      // límites superiores, longitud = nº de clases
clasePara(valor, cortes) -> number                 // 0..n-1
colorPara(valor|null, cortes, paleta, neutro) -> string
construirLeyenda(capa, anio, cortes, paleta, neutro, minimo?) -> Leyenda
etiquetaClase(indice, cortes) -> string             // texto de la clase `indice` (10.6, 10.7)
```

Reglas:

- Entrada: solo valores no nulos y finitos.
- Sea `d` el número de valores distintos.
- Si `d ≤ 5`, hay exactamente `d` clases, una por valor distinto: los cortes son los valores distintos ordenados. Con `d = 1` hay una sola clase.
- Si `d > 5`, hay entre 2 y 5 clases por cuantiles de rango más cercano, sin interpolación, de modo que cada corte es un valor del arreglo. Con los `n` valores ordenados de forma ascendente `v[0..n-1]`, el corte para `p ∈ {0,2; 0,4; 0,6; 0,8}` es `v[ceil(p·n) − 1]`, y el último corte es el máximo `v[n−1]`. Los cortes se deduplican para que ninguna clase quede vacía por empates.
- `clasePara(valor, cortes)` devuelve el primer índice `i` tal que `valor ≤ cortes[i]`. Así la clase `i` contiene los valores en `(cortes[i−1], cortes[i]]`, y la primera, los valores `≤ cortes[0]`. Si tras deduplicar queda un solo corte (todos los cuantiles coinciden con el máximo), se agrega como corte el mayor valor distinto menor que el máximo, lo que garantiza al menos 2 clases no vacías.
- Con menos de 5 clases se toman colores de la paleta en posiciones equidistantes, para conservar el contraste.
- `colorPara(null, ...)` devuelve siempre el color neutro, que no pertenece a la paleta.

Etiquetas de la Leyenda (requisito 10.2, 10.6 a 10.9). Con `f = formatearNumero` de `format.js`:

| Caso | Texto de la clase `i` |
|---|---|
| Una sola clase (`cortes.length === 1`) | `f(cortes[0])` |
| Primera clase, con 2 o más | `"≤ " + f(cortes[0])` |
| Clase `i ≥ 1` | `"> " + f(cortes[i−1]) + " – " + f(cortes[i])` |

- El separador es una raya corta (U+2013) entre espacios, igual que hoy. El signo es "≤" (U+2264).
- `construirLeyenda` conserva los campos numéricos `desde` y `hasta` de cada clase (la primera clase sigue con `desde = min(minimo, cortes[0])`) y agrega `etiqueta = etiquetaClase(i, cortes)`. Así la contigüidad se sigue verificando con números y el texto queda listo para pintar.
- La lógica de etiquetas vive en `classify.js` (puro, probado en Node) y no en `ui-legend.js`.

### store.js

Estado único: `{ capaId, anio, territorioSeleccionado, kb, geo, estado }`. Acciones: `seleccionarCapa(id)`, `seleccionarAnio(anio)`, `seleccionarTerritorio(cod|null)`. Los suscriptores se notifican de forma síncrona.

- `seleccionarCapa` fija `anio = anioPorDefecto(capa)` (último año disponible; 2022 para el índice).
- `seleccionarAnio` se ignora si la capa activa es el índice o si el año no está en sus `anios`.
- Solo hay una capa activa porque el estado guarda un único `capaId`.

### map.js

- Identificadores exportados: `ID_FUENTE_FONDO = "carto-fondo"`, `ID_FUENTE_NOMBRES = "carto-nombres"`, `ID_CAPA_FONDO = "mapa-base"`, `ID_CAPA_NOMBRES = "mapa-nombres"`, `ID_FUENTE_TERRITORIOS`, `ID_CAPA_RELLENO` e `ID_CAPA_CONTORNO`. `ID_FUENTE_BASE` (`"carto"`) se elimina.
- `crearEstilo()` devuelve un estilo propio con dos fuentes `raster`, cada una con `tileSize: 256` y sus 4 URLs explícitas en `tiles` (MapLibre no admite `{a-d}` ni `{r}`):
  - `carto-fondo`: `tiles: [...TILES_CARTO_FONDO]` (`light_nolabels`), con la atribución "© OpenStreetMap contributors © CARTO".
  - `carto-nombres`: `tiles: [...TILES_CARTO_NOMBRES]` (`light_only_labels`), sin atribución propia para no repetirla (es el mismo proveedor).
  - `layers`: `[{ id: "mapa-base", type: "raster", source: "carto-fondo" }, { id: "mapa-nombres", type: "raster", source: "carto-nombres" }]`.
- Son teselas raster con los nombres ya dibujados, así que no hay capas `symbol` ni se piden glifos.
- Orden de dibujo (3.2, 3.7): en el evento `load`, cada capa de `crearCapas()` se agrega con `mapa.addLayer(capa, ID_CAPA_NOMBRES)`, es decir, insertada antes de `mapa-nombres`. El orden final es `mapa-base` → `territorios-relleno` → `territorios-contorno` → `mapa-nombres`.
- Eventos de puntero (3.9): MapLibre no despacha eventos por capa raster ni las incluye en `queryRenderedFeatures`. El hover usa `mapa.on("mousemove" | "mouseleave", ID_CAPA_RELLENO, …)` y el clic usa `queryRenderedFeatures(e.point, { layers: [ID_CAPA_RELLENO] })`, que solo consultan la capa `fill`. Por eso la capa de nombres, aunque esté encima, no intercepta el hover ni el clic. No se registran oyentes sobre `mapa-nombres`.
- La CSP no cambia: `img-src` y `connect-src` ya permiten `https://*.basemaps.cartocdn.com`, que cubre los subdominios `a` a `d` de ambos estilos.
- Fuente `geojson` con `promoteId: "cod"`. Capa `fill` con `fill-color` leído de `feature-state.color` (por defecto el neutro) y capa `line` con ancho dependiente de `feature-state.hover`.
- Al cambiar capa o año, `aplicarColores()` llama a `setFeatureState` por cada uno de los 21 territorios.
- `fitBounds(calcularBbox(geo), { padding })` tras el evento `load`. `window.resize` llama a `map.resize()`.
- Hover: resalta el contorno y muestra un rótulo DOM con nombre y valor. El valor lo calcula `textoRotulo` de `main.js` con `formatearValor` de `format.js` (16.1, 16.6). Clic: `seleccionarTerritorio(cod)`. Clic fuera de un territorio: `seleccionarTerritorio(null)`.
- Detección de WebGL: `maplibregl.supported?.()` cuando exista, o una prueba con `canvas.getContext("webgl2"|"webgl")`.

### chart.js

```js
construirGrafico({ serieTerritorio, serieCiudad, etiquetas, unidad }) -> { svg: Element, dominio: {x:[a,b], y:[a,b]}, descripcion: string }
calcularDominio(serieTerritorio, serieCiudad) -> {x:[min,max], y:[min,max]}
```

El gráfico dibuja dos polilíneas sobre una escala común. El territorio usa un color de la paleta oscuro y trazo continuo. Medellín usa un gris oscuro y trazo discontinuo. Se distinguen también por una leyenda de texto dentro del SVG. La `descripcion` es el texto alternativo (`<title>`/`<desc>` y `aria-label`).

Formato (16.1, 16.4): los rótulos del eje de valores (mínimo y máximo de `dominio.y`) y los valores de la `descripcion` usan `formatearNumero` de `format.js`, en lugar de la función local `formatear`, que se elimina. Los rótulos del eje de años siguen con `String(anio)` y los años de la `descripcion` se escriben sin formato.

### ui-panel.js, ui-legend.js, ui-ficha.js, ui-aviso.js, ui-error.js

- **Panel**: `<nav aria-label="Capas">` con `<fieldset>` por grupo ("Índice de priorización", "Salud", "Social") y `input type="radio"` por capa. Botón de mostrar/ocultar con `aria-expanded`. Bajo 768 px inicia colapsado (regla CSS por `@media`, con la clase aplicada desde JS). El selector de año es un `<select>` con etiqueta, deshabilitado con 2022 para el índice. Junto a cada capa cuyo último año sea menor que 2022 se muestra "hasta AAAA".
- **Selector de territorio (panel)**: `<label for="panel-territorio">Territorio</label>` visible y `<select id="panel-territorio">`, construido junto al selector de año cuando hay KB. Detalle:
  - Función pura exportada `opcionesTerritorio(kb, geo) -> Array<{ cod, nombre }>`: recorre los códigos de `series.territorios` (normalizados con `normalizarCodigo`), toma el nombre con `nombreTerritorio(geo, kb, cod)` de `ui-ficha.js` y ordena con `a.nombre.localeCompare(b.nombre, "es")`, con desempate por código numérico para que el orden sea total.
  - La primera opción tiene `value=""` y el texto "Elegir territorio". Las demás tienen `value = cod` y el nombre como `textContent` (13.11).
  - Evento `change`: `store.seleccionarTerritorio(valor === "" ? null : valor)` (11.13, 11.14). Es la misma acción que dispara el clic en el mapa, así que la Ficha es idéntica.
  - En cada notificación del store, `select.value = territorioSeleccionado ?? ""` (11.15, 11.16). Al reconstruirse por un KB nuevo, se vuelve a fijar el valor.
  - El panel expone `selectorTerritorio() -> HTMLSelectElement|null` y `botonAlternar() -> HTMLButtonElement` para el retorno de foco.
- **Leyenda**: lista de clases con muestra de color y el texto `clase.etiqueta` que calcula `construirLeyenda` ("≤ b", "> a – b" o el valor único), entrada "Sin dato", nombre, unidad, año (`Año AAAA`, sin formato numérico) y fuente. `textoRango` y el `formatearNumero` local se eliminan de `ui-legend.js`.
- **Ficha**: tarjeta flotante con `role="dialog"`, `aria-labelledby`, botón de cierre y cierre con Escape. Muestra nombre y código, valor del año con unidad, gráfico con serie del Territorio frente a Medellín y fuente. Para el índice, muestra `indice`, `tasa_mortalidad` y `tasa_suicidio`. Mensajes para "sin serie de Medellín" y "sin datos para este territorio". El valor y los campos del índice usan `formatearNumero(v, "Sin dato")` de `format.js` (16.1, 16.6); el año del encabezado `(AAAA)` y el código no se formatean.
- **Retorno de foco de la Ficha (11.17 a 11.19)**: `montarFicha` acepta `focoAlCerrar` como elemento o como función que lo devuelve (el selector se crea después de cargar el KB). `cerrar(motivo)` recibe `"boton"` o `"escape"` y marca que el foco debe volver. Al ocultar:
  - Si el motivo es `"boton"` o `"escape"`, el foco va al resultado de `focoAlCerrar()`, es decir, al selector de territorio. Si el selector no es visible (panel colapsado, o `offsetParent === null` / `hidden`), va al botón de mostrar u ocultar del panel.
  - Si la Ficha se cierra por otra vía (clic en el mapa, opción vacía del selector, error de carga), solo se mueve el foco si estaba dentro de la Ficha, como hoy. Un clic en el mapa deja el foco donde estaba.
  - `main.js` pasa `focoAlCerrar: () => panel.selectorTerritorio() ?? panel.botonAlternar()`, con la comprobación de visibilidad descrita.
- **Aviso**: botón siempre visible "Acerca de los datos" que abre un diálogo con: asociación y no causalidad, MEData por comuna hasta 2022, PM2.5 fuera de v1 por falta de coordenadas de estaciones, y la lista de fuentes de los 31 indicadores.
- **Errores**: banner con texto específico y botón "Reintentar" (vuelve a ejecutar la carga). Los mensajes son: "No se pudieron cargar los datos del KB", "Los datos recibidos son inválidos", "Falta la sección X en los datos", "No se pudieron cargar los límites territoriales", "No se pudo cargar la biblioteca del mapa" y "El mapa requiere WebGL, que este navegador o dispositivo no admite".

### Seguridad: CSP y SRI

Etiqueta `meta` al inicio de `<head>`, antes de cualquier recurso:

```
default-src 'none';
script-src 'self' https://unpkg.com;
style-src 'self' https://unpkg.com;
img-src 'self' data: blob: https://*.basemaps.cartocdn.com;
connect-src 'self' blob: https://bienestarmedellinia.github.io https://*.basemaps.cartocdn.com;
worker-src blob:;
object-src 'none';
base-uri 'none';
form-action 'none'
```

- Sin `'unsafe-inline'` ni `'unsafe-eval'`. No hay scripts, estilos ni manejadores de eventos en línea. Los estilos dinámicos se asignan por clases o por la API `element.style`, que la CSP no bloquea.
- Las etiquetas `script` y `link` de MapLibre llevan versión exacta en la URL, `integrity="sha384-…"` y `crossorigin="anonymous"`. La versión y los hashes se fijan durante la implementación, calculándolos sobre el archivo real del CDN.
- Respaldo (13.13): si la build estándar falla bajo esta CSP, se usa `maplibre-gl-csp.js` con `maplibre-gl-csp-worker.js`. Los navegadores no aplican SRI a un worker, y un worker debe ser del mismo origen, así que en ese caso el worker se copia al repositorio con versión fija. Con la build CSP, `worker-src` pasa de `blob:` a `'self'` (se quita `blob:` si ya no hace falta), y el cambio y su razón se documentan en el README.
- Cada ajuste de la CSP se documenta en el README con su razón (13.14).
- El texto del KB (nombres, fuentes, unidades) se inserta con `textContent`, y los atributos se asignan con `setAttribute` sobre valores controlados.

## Data Models

```ts
type Cod = string;                       // normalizado: "1".."16", "50".."90"

interface Capa {
  id: string;                            // clave del indicador, o "indice_priorizacion"
  tipo: "indicador" | "indice";
  nombre: string; unidad: string; fuente: string;
  dimension?: "salud" | "social";
  anios: number[];
}

interface FilaRanking {
  comuna: number; nombre: string; indice: number;
  tasa_mortalidad: number; tasa_suicidio: number;   // más n_mortalidad y n_suicidio, no usados
}

interface Estado {
  capaId: string; anio: number;
  territorioSeleccionado: Cod | null;
  fase: "cargando" | "listo" | "error";
}

interface Leyenda {
  nombre: string; unidad: string; anio: number; fuente: string;
  clases: Array<{ color: string; desde: number; hasta: number; etiqueta: string }>;  // etiqueta: "≤ b" | "> a – b" | valor único
  sinDato: { color: string; etiqueta: "Sin dato" };
}
```

Fuentes de datos en el KB: `series.catalogo[]`, `series.datos[clave].valores[cod][anio]`, `series.datos[clave].ciudad[anio]`, `series.territorios[cod]`, `indicadores.indice_priorizacion.ranking[]`. `series.correlaciones` no se muestra en v1 (12.8).

## Error Handling

| Situación | Detección | Resultado |
|---|---|---|
| MapLibre no carga (SRI o red) | `typeof maplibregl === "undefined"` tras el arranque | Mensaje de biblioteca no cargada (2.3) |
| Sin WebGL | prueba de capacidad antes de crear el mapa | Mensaje de WebGL. No se crea el mapa. El panel queda sin acciones y se oculta con una nota, para no dejar controles muertos (2.4, 2.5) |
| Error de red, HTTP no exitoso o 15 s sin respuesta del KB | `ErrorKB("descarga")` | Mensaje de datos no cargados y botón Reintentar (5.1, 5.4) |
| Respuesta que no es JSON | `ErrorKB("invalido")` | Mensaje de datos inválidos (5.2) |
| KB sin secciones requeridas | `validarKB` | Mensaje que nombra la sección (5.3) |
| Fallo del GeoJSON | error de `cargarGeo` | Mensaje de límites territoriales (5.6) |
| KB no disponible | fase `error` | No se crea coropleta ni se muestran valores (5.5). El indicador de carga se oculta |
| Territorio sin valores o sin serie de ciudad | `serie*` vacía o `null` | Ficha con aviso específico (11.6, 11.7) |
| Valor `null`, `NaN` o ausente | filtro previo a cuantiles | Color neutro y "Sin dato" |
| Valor no finito al formatear | `formatearNumero` / `formatearValor` | "Sin dato" en la Ficha y en el rótulo; nunca "NaN" ni "∞" (16.6) |
| Selector de territorio oculto al cerrar la Ficha | panel colapsado o selector sin crear | El foco va al botón de mostrar u ocultar del panel (11.18) |
| Teselas de nombres no cargan | error de tesela de MapLibre | El mapa sigue con el fondo y la coropleta; solo faltan los nombres |

Los errores del KB y del GeoJSON se tratan por separado: ambas descargas se lanzan en paralelo y se informa el primer fallo. El botón Reintentar repite las dos cargas.

## Testing Strategy

- **Propiedades (fast-check, mínimo 100 iteraciones cada una)** para la lógica pura de `kb`, `geo`, `model`, `classify`, `chart`, `format` y `store`, y para el selector de territorio con jsdom (Propiedades 18 y 19). Cada prueba lleva el comentario `Feature: geoportal-bienestar-medellin, Property N: <texto>`.
- **Ejemplos y casos borde (node:test)**: capa por defecto (6.6), año fijo del índice (8.2, 8.3), todos los valores iguales (7.6), sin serie de ciudad (11.6), sin datos del territorio (11.7), llamada del `fetch` con la URL exacta (4.1), textos de transparencia (12.1, 12.2, 12.7, 14.3).
- **Pruebas estáticas (SMOKE)** sobre `index.html` y `js/`: versión exacta, `integrity` y `crossorigin` (2.1, 2.2); directivas de CSP (13.1 a 13.9); ausencia de `<script>` en línea, de `on*=` y de `style=` (13.10, 13.12); rutas relativas (1.3); `lang="es"` (15.5); términos causales prohibidos en las cadenas estáticas (12.8); paleta viridis sin semáforo (7.7, 7.8); atribución y teselas CARTO `light_nolabels` y `light_only_labels`, sin `light_all`, cubiertas por los orígenes de la CSP (3.2, 3.5, 3.8); ningún `Intl.NumberFormat` ni `toLocaleString` fuera de `js/format.js` (16.1).
- **Ejemplos del mapa (doble de MapLibre)**: dos fuentes raster con 4 URLs, `@2x`, `tileSize: 256` y `?key=`; capas `fill` y `line` insertadas antes de `mapa-nombres`; hover y clic resueltos sobre `territorios-relleno` aunque `mapa-nombres` esté encima (3.7, 3.9).
- **Ejemplos de formato y leyenda**: `formatearNumero(12.254) === "12,25"`, `formatearNumero(8) === "8,00"`, `formatearNumero(1234.5) === "1.234,50"`, `formatearNumero(-0.001) === "0,00"`; rótulo "12,25 por 100.000"; Ficha "77,50", "300,25", "8,00"; leyenda con una sola clase y con 3 clases (10.6, 10.7, 16.2, 16.3); años del gráfico y del selector como "2022" (16.4).
- **Ejemplos del selector de territorio (jsdom)**: etiqueta visible "Territorio", opción vacía primera, 21 opciones; elegir abre la Ficha; clic en el mapa actualiza el selector; cerrar con el botón o con Escape devuelve el foco al selector, o al botón del panel si está colapsado; cerrar por clic en el mapa no mueve el foco (11.12 a 11.19).
- **Integración en navegador (manual o con Playwright, opcional)**: mapa a pantalla completa, redimensionado, panel colapsable bajo 768 px, hover, clic y cierre de la Ficha, teclado y lectores de pantalla, toque en móvil, fallos simulados (bloqueo del CDN, KB con 404, sin WebGL) y comprobación de que la consola no muestra violaciones de CSP.
- **DOM seguro**: prueba con jsdom (Propiedad 13) sobre los renderizadores del panel, la leyenda y la Ficha.
- **CI**: `.github/workflows/tests.yml` se ejecuta en cada `push` y `pull_request`, con Node LTS, `npm ci` y `node --test`. El flujo no despliega: GitHub Pages publica desde la raíz del repositorio sin build.
- **Higiene del repositorio**: `.gitignore` excluye `node_modules/`.
- Las pruebas no usan red: el KB de prueba se genera con fast-check o se carga de un archivo local.
- **Pruebas existentes afectadas por los cambios de 3.x, 10.x, 11.12 a 11.19 y 16**: `tests/config.test.js` (URLs `light_all`), `tests/map.test.js` (`sources.carto`, `TILES_CARTO`), `tests/static.test.js` (orígenes CARTO desde `TILES_CARTO`), `tests/ui-legend.test.js` (`textoRango`, `formatearNumero` y formato de hasta 2 decimales), `tests/classify.test.js` (clases sin `etiqueta`), `tests/classify.leyenda.property.test.js` (Property 10), `tests/main.test.js` (`"1.234,5 %"`), `tests/ui-ficha.test.js` (`"77,5"`, `"8"` y foco al mapa tras cerrar). Se actualizan solo las expectativas que cambian por el spec; las demás aserciones se conservan.

## Correctness Properties

*Una propiedad es una característica que debe cumplirse en todas las ejecuciones válidas del sistema. Es un enunciado formal de lo que el sistema debe hacer. Las propiedades enlazan las especificaciones legibles con la verificación automática.*

### Property 1: Normalización de códigos

*For any* entero `n` entre 1 y 90 y cualquier relleno de ceros a la izquierda, `normalizarCodigo` de la forma rellenada y de `n` devuelve `String(n)`, y aplicar `normalizarCodigo` dos veces da el mismo resultado que una.

**Validates: Requirements 4.5, 8.4**

### Property 2: La validación del KB informa exactamente lo que falta

*For any* KB al que se le quita un subconjunto de las cuatro secciones requeridas, `validarKB` devuelve `ok = false` y `faltantes` contiene exactamente las rutas quitadas. Si no se quita ninguna, devuelve `ok = true`.

**Validates: Requirements 4.4, 5.3**

### Property 3: Clasificación de los fallos de carga

*For any* fallo de descarga (error de red, estado HTTP fuera de 200 a 299, o respuesta que no llega en 15 s) `cargarKB` lanza un error con código `descarga`, y *for any* cuerpo de respuesta que no sea JSON válido lanza un error con código `invalido`.

**Validates: Requirements 5.1, 5.2**

### Property 4: Las capas salen del catálogo y excluyen el PM2.5

*For any* catálogo de indicadores y cualquier KB que incluya o no `indicadores.pm25_siata`, `construirCapas` produce un grupo `salud` y un grupo `social` cuya unión tiene exactamente las entradas del catálogo, sin duplicados ni pérdidas, cada una con `nombre`, `unidad` y `fuente` idénticos a los del catálogo, y ninguna capa referencia `pm25_siata`.

**Validates: Requirements 4.2, 4.6, 6.1, 6.3, 14.1, 14.2**

### Property 5: Exactamente una capa activa

*For any* secuencia de acciones `seleccionarCapa` sobre capas válidas, el estado tiene en todo momento una sola `capaId`, igual a la última capa seleccionada.

**Validates: Requirements 6.5**

### Property 6: El año resultante de seleccionar una capa

*For any* capa con lista de años `anios` y cualquier año activo previo (esté o no en `anios`), tras `seleccionarCapa` el año activo es `max(anios)`. Para el índice de priorización es 2022. Los años que ofrece el selector son exactamente `anios`.

**Validates: Requirements 8.2, 9.1, 9.3, 9.4**

### Property 7: Clases por cuantiles

*For any* arreglo no vacío de números finitos con `d` valores distintos, si `d ≤ 5` entonces `calcularCortes` devuelve exactamente `d` clases, una por valor distinto; si `d > 5` devuelve entre 2 y 5 clases y ninguna queda vacía (cada clase recibe al menos un valor del arreglo). En ambos casos cada corte es un valor del arreglo, los cortes son estrictamente crecientes y el último es el máximo. Además, para todo par de valores `a ≤ b`, `clasePara(a) ≤ clasePara(b)`.

**Validates: Requirements 7.3, 7.5, 7.6**

### Property 8: Asignación de color

*For any* conjunto de valores y cualquier valor `v`, `colorPara(v)` es un color de la paleta cuando `v` no es nulo, es el color neutro cuando `v` es nulo o ausente, el neutro no pertenece a la paleta, y dos valores iguales reciben el mismo color.

**Validates: Requirements 7.1, 7.2, 8.6, 8.7**

### Property 9: Cruce del ranking con los territorios

*For any* ranking con `comuna` numérico y subconjunto de los 21 territorios, `valoresPorTerritorio` para el índice asigna a cada territorio presente su `indice` y a cada territorio ausente `null`, usando como llave `String(comuna)` igual al `cod` normalizado del GeoJSON.

**Validates: Requirements 8.1, 8.4, 8.5, 8.6, 8.7**

### Property 10: Contenido de la leyenda

*For any* capa, año y conjunto no vacío de valores finitos, con `cortes = calcularCortes(valores)`, `k = cortes.length` y `f = formatearNumero`, `construirLeyenda` cumple:

- incluye el nombre, la unidad, el año y la fuente de la capa, y una entrada `Sin dato`;
- tiene `k` clases ordenadas, contiguas (`clases[i].desde === clases[i−1].hasta` para `i ≥ 1`) y que cubren desde el mínimo hasta el máximo de los valores (`clases[0].desde = mínimo`, `clases[k−1].hasta = máximo`);
- si `k = 1`, `clases[0].etiqueta === f(cortes[0])`;
- si `k ≥ 2`, `clases[0].etiqueta === "≤ " + f(cortes[0])` y, para `i ≥ 1`, `clases[i].etiqueta === "> " + f(cortes[i−1]) + " – " + f(cortes[i])`;
- cada límite superior `cortes[i]` aparece como límite incluido (tras "≤ " o tras "– ") solo en la clase `i`; en la clase `i + 1` aparece solo tras "> ".

El generador usa valores con a lo sumo 2 decimales (enteros divididos entre 100), para que cortes distintos tengan textos distintos (ver la limitación descrita en `format.js`).

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 12.4**

### Property 11: Series de la Ficha

*For any* indicador, territorio y KB válidos, `serieTerritorio` contiene exactamente los años con valor para ese territorio, en orden ascendente, `serieCiudad` contiene exactamente los de `ciudad`, y el valor mostrado para el año activo es el de `serieTerritorio` en ese año.

**Validates: Requirements 11.2, 11.3, 8.8**

### Property 12: Escala común del gráfico

*For any* par de series, `calcularDominio` devuelve un dominio que contiene todos los años y todos los valores de ambas series, y el SVG usa ese dominio único para las dos polilíneas.

**Validates: Requirements 11.4**

### Property 13: El texto del KB nunca se interpreta como HTML

*For any* cadena con caracteres HTML (por ejemplo `<img onerror=…>`) usada como nombre, unidad o fuente en el KB, los renderizadores del panel, la leyenda, la Ficha y el aviso no crean elementos a partir de esa cadena, y el texto aparece literal en `textContent`.

**Validates: Requirements 13.11**

### Property 14: Fuentes y último año disponible

*For any* catálogo, la lista de fuentes del aviso contiene la `fuente` de cada entrada, y `etiquetaUltimoAnio` devuelve `max(anios)` si y solo si `max(anios) < 2022`, y `null` en otro caso.

**Validates: Requirements 12.5, 12.6**

### Property 15: El encuadre cubre todo el territorio

*For any* colección de polígonos, `calcularBbox` devuelve un rectángulo que contiene todas las coordenadas de todos los polígonos y cuyos límites son alcanzados por alguna coordenada.

**Validates: Requirements 3.3**

### Property 16: Navegar no vuelve a descargar

*For any* secuencia de acciones `seleccionarCapa`, `seleccionarAnio` y `seleccionarTerritorio` después de la carga inicial, el número de llamadas a `fetch` permanece en dos (KB y GeoJSON).

**Validates: Requirements 15.1, 15.2**

### Property 17: Formato numérico con exactamente 2 decimales

*For any* número finito `x` con `|x| ≤ 10⁹`, `formatearNumero(x)` coincide con `^-?\d{1,3}(\.\d{3})*,\d{2}$` (coma decimal, exactamente 2 decimales, punto como separador de miles); al quitar los puntos, cambiar la coma por punto y convertir a número se obtiene `y` con `|y − x| ≤ 0,005` (más una tolerancia de coma flotante); y si `y = 0` el texto es `"0,00"`, sin signo. *For any* valor que no sea un número finito (`null`, `undefined`, `NaN`, `±Infinity`, texto), `formatearNumero(v, vacio)` devuelve `vacio` y `formatearValor(v, unidad)` devuelve `"Sin dato"`.

**Validates: Requirements 16.2, 16.3, 16.6, 10.9**

### Property 18: Opciones del selector de territorio

*For any* `series.territorios` con códigos válidos (con o sin ceros a la izquierda) y nombres arbitrarios (con acentos, mayúsculas, espacios o repetidos), `opcionesTerritorio(kb, geo)` devuelve cada código normalizado exactamente una vez, con el nombre que da `nombreTerritorio`, y para cada par consecutivo `a, b` se cumple `a.nombre.localeCompare(b.nombre, "es") < 0`, o `= 0` con `Number(a.cod) < Number(b.cod)`. El `select` renderizado tiene como primera opción la de `value=""`, seguida de esas opciones en el mismo orden.

**Validates: Requirements 11.12**

### Property 19: El selector de territorio refleja la Ficha

*For any* secuencia de acciones sobre el panel y la Ficha montados con jsdom (`seleccionarTerritorio(cod)` como lo hace el clic en el mapa, `seleccionarTerritorio(null)`, elección de una opción del selector, elección de la opción vacía, clic en el botón de cierre, tecla Escape, `seleccionarCapa` y `seleccionarAnio`), después de cada acción `select.value === (territorioSeleccionado ?? "")`, y la Ficha está abierta si y solo si `select.value !== ""`, mostrando el Territorio `select.value`.

**Validates: Requirements 11.13, 11.14, 11.15, 11.16**

### Cobertura de requisitos

Los criterios no listados en una propiedad se verifican con las pruebas de ejemplo, estáticas o de integración descritas en la estrategia: Requisito 1 (estático), 2.1 a 2.5 (estático e integración), 3.1, 3.2, 3.4 a 3.9 (integración, ejemplo con doble de MapLibre y estático), 4.1 y 4.7 (ejemplo y revisión), 5.4 a 5.7 (ejemplo), 6.2, 6.4, 6.6 a 6.10 (ejemplo e integración), 7.4, 7.7 a 7.9 (ejemplo y estático), 8.2, 8.3 (ejemplo), 9.2, 9.5 (integración), 11.1, 11.5, 11.6 a 11.11 (ejemplo, caso borde y estático), 11.13 y 11.17 a 11.19 (ejemplo con jsdom e integración), 12.1 a 12.3, 12.7, 12.8 (ejemplo y estático), 13.1 a 13.10, 13.12 (estático), 13.13 y 13.14 (verificación manual documentada), 14.3 (ejemplo), 15.3 a 15.5 (manual y estático), 16.1, 16.4 y 16.5 (ejemplo por punto de uso y prueba estática de un único formateador).
