# Implementation Plan: Geoportal Bienestar Medellín

## Overview

Se implementa en JavaScript con módulos ES nativos, sin build. Primero la lógica pura con sus pruebas (Node, `node:test` y fast-check), luego la página con CSP y SRI, y al final la integración con MapLibre y la interfaz. Las tareas marcadas con `*` son pruebas opcionales.

## Tasks

- [x] 1. Preparar el proyecto
  - [x] 1.1 Crear `package.json` (solo `devDependencies`: `fast-check` y `jsdom`; script `test` con `node --test`), `package-lock.json` y `.gitignore` con `node_modules/`
    - Usar `"type": "module"`
    - _Requirements: 1.2_
  - [x] 1.2 Crear `.github/workflows/tests.yml` que ejecute en cada `push` y `pull_request` Node LTS, `npm ci` y `node --test`
    - El flujo no despliega: GitHub Pages publica desde la raíz
    - _Requirements: 1.2_
  - [x] 1.3 Crear `js/config.js` con `KB_URL`, `GEOJSON_URL` relativa, `KB_TIMEOUT_MS = 15000`, `PALETA` viridis de 5 colores, `COLOR_SIN_DATO`, `ANIO_INDICE = 2022`, `ANIO_MEDATA = 2022` y las 4 URLs de teselas CARTO `@2x`
    - _Requirements: 1.3, 3.2, 5.1, 7.7, 8.2_

- [x] 2. Implementar la carga de datos
  - [x] 2.1 Crear `js/geo.js` con `normalizarCodigo`, `calcularBbox` y `cargarGeo` (agrega `properties.cod`)
    - _Requirements: 3.3, 4.5, 5.6_
  - [x] 2.2 Escribir prueba de propiedad para la normalización de códigos
    - **Property 1: Normalización de códigos**
    - **Validates: Requirements 4.5, 8.4**
  - [x] 2.3 Escribir prueba de propiedad para el encuadre
    - **Property 15: El encuadre cubre todo el territorio**
    - **Validates: Requirements 3.3**
  - [x] 2.4 Crear `js/kb.js` con `ErrorKB`, `validarKB` y `cargarKB` (`AbortController` de 15 s; códigos `descarga`, `invalido`, `seccion_ausente`)
    - No leer `indicadores.pm25_siata`
    - _Requirements: 4.1, 4.4, 4.6, 5.1, 5.2, 5.3, 14.2_
  - [x] 2.5 Escribir prueba de propiedad para la validación del KB
    - **Property 2: La validación del KB informa exactamente lo que falta**
    - **Validates: Requirements 4.4, 5.3**
  - [x] 2.6 Escribir prueba de propiedad para la clasificación de fallos de carga, con `fetch` simulado y temporizadores falsos
    - **Property 3: Clasificación de los fallos de carga**
    - **Validates: Requirements 5.1, 5.2**

- [x] 3. Implementar el modelo y la clasificación
  - [x] 3.1 Crear `js/model.js` con `construirCapas`, `valoresPorTerritorio`, `serieTerritorio`, `serieCiudad`, `anioPorDefecto`, `aniosDisponibles`, `etiquetaUltimoAnio` y `fuentes`
    - Cruzar `String(ranking.comuna)` con el código normalizado
    - Capas derivadas solo del catálogo del KB, sin PM2.5
    - _Requirements: 4.2, 4.3, 4.6, 6.1, 6.2, 6.3, 8.1, 8.4, 8.5, 8.6, 8.7, 9.1, 9.3, 11.3, 12.5, 12.6, 14.1_
  - [x] 3.2 Escribir prueba de propiedad para las capas
    - **Property 4: Las capas salen del catálogo y excluyen el PM2.5**
    - **Validates: Requirements 4.2, 4.6, 6.1, 6.3, 14.1, 14.2**
  - [x] 3.3 Escribir prueba de propiedad para el cruce del ranking
    - **Property 9: Cruce del ranking con los territorios**
    - **Validates: Requirements 8.1, 8.4, 8.5, 8.6, 8.7**
  - [x] 3.4 Escribir prueba de propiedad para fuentes y último año
    - **Property 14: Fuentes y último año disponible**
    - **Validates: Requirements 12.5, 12.6**
  - [x] 3.5 Crear `js/classify.js` con `calcularCortes`, `clasePara`, `colorPara` y `construirLeyenda`
    - Solo valores no nulos y finitos. Con `d ≤ 5` valores distintos, una clase por valor distinto (una sola si todos son iguales)
    - Con `d > 5`, cuantiles de rango más cercano sin interpolación (`v[ceil(p·n) − 1]` para p = 0,2; 0,4; 0,6; 0,8) más el máximo, de modo que cada corte sea un valor del arreglo; deduplicados, entre 2 y 5 clases sin clases vacías (si queda un corte, agregar el mayor valor distinto menor que el máximo)
    - _Requirements: 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, 10.1, 10.2, 10.3, 10.5_
  - [x] 3.6 Escribir prueba de propiedad para las clases por cuantiles
    - **Property 7: Clases por cuantiles**
    - **Validates: Requirements 7.3, 7.5, 7.6**
  - [x] 3.7 Escribir prueba de propiedad para la asignación de color
    - **Property 8: Asignación de color**
    - **Validates: Requirements 7.1, 7.2, 8.6, 8.7**
  - [x] 3.8 Escribir prueba de propiedad para la leyenda
    - **Property 10: Contenido de la leyenda**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 12.4**

- [x] 4. Implementar el estado y el gráfico
  - [x] 4.1 Crear `js/store.js` con el estado único y las acciones `seleccionarCapa`, `seleccionarAnio` y `seleccionarTerritorio`
    - Capa por defecto: índice de priorización 2022; el índice fija el año en 2022 y bloquea el cambio de año
    - _Requirements: 6.4, 6.5, 6.6, 8.2, 8.3, 9.2, 9.3, 9.4, 11.9, 15.2_
  - [x] 4.2 Escribir prueba de propiedad para la capa activa única
    - **Property 5: Exactamente una capa activa**
    - **Validates: Requirements 6.5**
  - [x] 4.3 Escribir prueba de propiedad para el año tras seleccionar capa
    - **Property 6: El año resultante de seleccionar una capa**
    - **Validates: Requirements 8.2, 9.1, 9.3, 9.4**
  - [x] 4.4 Escribir prueba de propiedad para la ausencia de nuevas descargas
    - **Property 16: Navegar no vuelve a descargar**
    - **Validates: Requirements 15.1, 15.2**
  - [x] 4.5 Crear `js/chart.js` con `calcularDominio` y `construirGrafico` (SVG propio, dos series, leyenda de texto, `<title>` y `<desc>`)
    - Series distinguidas por color y por trazo
    - _Requirements: 11.3, 11.4, 11.5, 11.10, 11.11_
  - [x] 4.6 Escribir prueba de propiedad para las series de la Ficha
    - **Property 11: Series de la Ficha**
    - **Validates: Requirements 11.2, 11.3, 8.8**
  - [x] 4.7 Escribir prueba de propiedad para la escala común
    - **Property 12: Escala común del gráfico**
    - **Validates: Requirements 11.4**

- [x] 5. Checkpoint: lógica pura
  - Ejecutar `node --test` y confirmar que pasa. Consultar al usuario si surgen dudas.

- [x] 6. Crear la página, la CSP y los estilos
  - [x] 6.1 Crear `index.html` con `lang="es"`, la etiqueta `meta` de CSP al inicio de `<head>`, MapLibre con versión exacta, `integrity` y `crossorigin`, rutas relativas, contenedores del mapa, panel, leyenda, ficha, aviso y banner de error, y un único `<script type="module" src="js/main.js">`
    - Calcular el hash SRI sobre el archivo real del CDN y fijar la versión
    - Sin scripts, estilos ni manejadores en línea
    - _Requirements: 1.1, 1.3, 2.1, 2.2, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.12, 15.5_
  - [x] 6.2 Crear `css/app.css` con el mapa a pantalla completa, el panel superpuesto, el panel colapsable bajo 768 px, la leyenda, la ficha, el aviso y los estados de foco visibles, sin atributos `style`
    - _Requirements: 3.1, 3.4, 3.6, 6.7, 6.8, 6.9, 13.12_
  - [x] 6.3 Escribir pruebas estáticas sobre `index.html` y `js/`
    - Versión exacta, `integrity` y `crossorigin`; directivas de CSP; sin `<script>` en línea, sin `on*=` ni `style=`; rutas relativas; `lang="es"`; paleta sin semáforo; términos causales ausentes en cadenas estáticas
    - _Requirements: 1.3, 2.1, 2.2, 7.7, 7.8, 12.8, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.12, 15.5_

- [x] 7. Implementar la interfaz
  - [x] 7.1 Crear `js/ui-error.js` con el banner de errores, el indicador de carga y el botón Reintentar, y la detección de MapLibre y de WebGL
    - Mensajes de la sección Error Handling del diseño
    - Sin WebGL: no crear el mapa y ocultar el panel con una nota
    - _Requirements: 2.3, 2.4, 2.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_
  - [x] 7.2 Crear `js/map.js` con el estilo CARTO (4 URLs explícitas, `tileSize: 256`, atribución), la fuente GeoJSON con `promoteId`, las capas `fill` y `line`, `feature-state` para color y hover, encuadre, redimensionado, hover con rótulo y clic
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 7.1, 7.2, 7.4, 7.6, 11.1, 11.8_
  - [x] 7.3 Crear `js/ui-panel.js` con los grupos Índice, Salud y Social, el botón de ocultar o mostrar, el selector de año y la etiqueta "hasta AAAA"
    - Usar solo `textContent`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.7, 6.8, 6.9, 8.3, 9.1, 9.5, 12.6, 13.11_
  - [x] 7.4 Crear `js/ui-legend.js` con nombre, unidad, año, fuente, rangos y la entrada "Sin dato"
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 12.4, 13.11_
  - [x] 7.5 Crear `js/ui-ficha.js` con nombre, código, valor del año, gráfico, fuente, campos del índice, mensajes de "sin serie de Medellín" y "sin datos", cierre con botón y con Escape, y actualización al cambiar capa o año
    - _Requirements: 8.8, 9.2, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 12.4, 13.11_
  - [x] 7.6 Crear `js/ui-aviso.js` con el control siempre visible y el diálogo de asociación y no causalidad, MEData hasta 2022, PM2.5 fuera de v1 por falta de coordenadas y la lista de fuentes de los 31 indicadores
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.7, 13.11, 14.3_
  - [x] 7.7 Escribir prueba de propiedad con jsdom para el renderizado seguro
    - **Property 13: El texto del KB nunca se interpreta como HTML**
    - **Validates: Requirements 13.11**
  - [x] 7.8 Escribir pruebas de ejemplo para la capa por defecto, el índice con año 2022 y selector deshabilitado, la llamada de `fetch` con la URL exacta, los mensajes de error y los textos de transparencia
    - _Requirements: 4.1, 5.4, 5.5, 5.6, 5.7, 6.6, 8.2, 8.3, 12.1, 12.2, 12.7, 14.3_

- [x] 8. Integrar y documentar
  - [x] 8.1 Crear `js/main.js` que verifique MapLibre y WebGL, descargue KB y GeoJSON en paralelo una sola vez, valide, cruce códigos, cree el mapa, conecte el estado con el panel, la leyenda y la ficha, y repita la carga con Reintentar
    - _Requirements: 4.1, 4.3, 4.5, 5.1, 5.4, 5.5, 5.6, 6.6, 7.4, 15.1, 15.2_
  - [x] 8.2 Actualizar `README.md` con la descripción, la publicación en GitHub Pages desde la raíz, el origen de los datos, la política de CSP con la razón de cada origen y el procedimiento para la build CSP (`worker-src 'self'`)
    - _Requirements: 13.13, 13.14_
  - [x] 8.3 Probar en navegador con un servidor estático local: CSP sin violaciones en la consola, coropleta de las capas, cambio de año, hover, Ficha, teclado, vista móvil, y fallos simulados (CDN bloqueado, KB con error 404, KB sin una sección, sin WebGL)
    - _Requirements: 2.3, 2.4, 2.5, 3.1, 3.4, 3.6, 5.1, 5.3, 6.8, 6.9, 9.5, 11.10, 15.3, 15.4_

- [x] 9. Checkpoint final
  - Ejecutar `node --test`, revisar la consola del navegador sin errores de CSP y confirmar con el usuario antes de publicar.

- [x] 10. Unificar el formato numérico
  - [x] 10.1 Crear `js/format.js` con `SIN_DATO`, `FORMATO_NUMERO` (`Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "negative" })`), `formatearNumero(valor, vacio = "")` y `formatearValor(valor, unidad, vacio = SIN_DATO)`
    - Solo valores: años y códigos no pasan por este módulo
    - _Requirements: 16.2, 16.3, 16.6_
  - [x] 10.2 Escribir prueba de propiedad para el formato numérico en `tests/format.property.test.js`
    - **Property 17: Formato numérico con exactamente 2 decimales**
    - **Validates: Requirements 16.2, 16.3, 16.6, 10.9**
  - [x] 10.3 Reemplazar los formateadores duplicados por `js/format.js`: `formatearNumero` y `FORMATO` de `js/ui-ficha.js` (valor y campos del índice con `formatearNumero(v, "Sin dato")`), `FORMATO` y `formatearValor` de `js/main.js` (reexportar `formatearValor` desde `format.js`) y `formatear` de `js/chart.js` (eje de valores y texto alternativo)
    - Años del eje x, del encabezado de la Ficha y del selector de año siguen con `String(anio)`; códigos sin formato
    - _Requirements: 16.1, 16.4, 16.5, 16.6_
  - [x] 10.4 Actualizar las pruebas existentes cuyas expectativas cambian por el formato y agregar los ejemplos nuevos, sin aflojar el resto de aserciones
    - `tests/main.test.js`: `"1.234,5 %"` pasa a `"1.234,50 %"`; se conservan `"12,25 por 100.000"` y `"Sin dato"`
    - `tests/ui-ficha.test.js`: `"77,5 índice (0 a 100)"` → `"77,50 …"`, `["77,5", "300,25", "8"]` → `["77,50", "300,25", "8,00"]`, `"1.234,5 por 1.000"` → `"1.234,50 por 1.000"`; se conserva `"Comuna, código 1"`
    - `tests/chart.test.js`: rótulos del eje de valores con 2 decimales y del eje de años como `"2022"`
    - `tests/static.test.js`: ningún `Intl.NumberFormat` ni `toLocaleString` en `js/` fuera de `js/format.js`
    - Ejemplos: `formatearNumero(12.254) === "12,25"`, `formatearNumero(8) === "8,00"`, `formatearNumero(1234.5) === "1.234,50"`, `formatearNumero(-0.001) === "0,00"`, `formatearNumero(NaN) === ""`
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_

- [x] 11. Leyenda sin límites repetidos
  - [x] 11.1 Agregar `etiquetaClase(indice, cortes)` en `js/classify.js` y el campo `etiqueta` en cada clase de `construirLeyenda` ("≤ b" la primera, "> a – b" las demás, valor único con una sola clase, con `formatearNumero` de `format.js`); en `js/ui-legend.js` pintar `clase.etiqueta` y eliminar `textoRango` y el `formatearNumero` local
    - Conservar `desde` y `hasta` numéricos y el año como `Año AAAA` sin formato
    - _Requirements: 10.2, 10.6, 10.7, 10.8, 10.9, 16.1, 16.4_
  - [x] 11.2 Actualizar la prueba de propiedad de la leyenda en `tests/classify.leyenda.property.test.js` con las etiquetas, conservando las aserciones de contigüidad, cobertura, orden y colores; generar valores con a lo sumo 2 decimales
    - **Property 10: Contenido de la leyenda**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 12.4**
  - [x] 11.3 Actualizar `tests/ui-legend.test.js` (quitar `textoRango` y el formateador de hasta 2 decimales; esperar los textos "≤ b" y "> a – b") y `tests/classify.test.js` (clases con `etiqueta`), y agregar ejemplos con una sola clase y con 3 clases
    - _Requirements: 10.2, 10.6, 10.7, 10.8_

- [x] 12. Nombres del mapa base sobre la coropleta
  - [x] 12.1 En `js/config.js` reemplazar `TILES_CARTO` por `TILES_CARTO_FONDO` (`light_nolabels`) y `TILES_CARTO_NOMBRES` (`light_only_labels`), construidos con `urlsCarto(estilo)`: 4 URLs `a` a `d`, `@2x` y `?key=${CARTO_KEY}`, congeladas
    - _Requirements: 3.2, 3.8_
  - [x] 12.2 En `js/map.js` crear el estilo con las fuentes `carto-fondo` y `carto-nombres` (`tileSize: 256`, atribución solo en el fondo), las capas `mapa-base` y `mapa-nombres`, y agregar las capas `fill` y `line` con `addLayer(capa, ID_CAPA_NOMBRES)`; exportar `ID_FUENTE_FONDO`, `ID_FUENTE_NOMBRES`, `ID_CAPA_FONDO` e `ID_CAPA_NOMBRES` y quitar `ID_FUENTE_BASE`
    - Hover y clic siguen registrados solo sobre `territorios-relleno`; sin oyentes sobre `mapa-nombres`
    - _Requirements: 3.2, 3.5, 3.7, 3.9_
  - [x] 12.3 Actualizar las pruebas existentes del mapa base y agregar los ejemplos nuevos, sin aflojar el resto
    - `tests/config.test.js`: las 8 URLs exactas (`light_nolabels` y `light_only_labels`) y ninguna `light_all`
    - `tests/map.test.js`: dos fuentes raster con sus `tiles`, `tileSize: 256` y atribución; orden final `mapa-base`, `territorios-relleno`, `territorios-contorno`, `mapa-nombres`; hover y `queryRenderedFeatures` con `layers: [ID_CAPA_RELLENO]` con el doble de MapLibre
    - `tests/static.test.js`: orígenes CARTO tomados de `TILES_CARTO_FONDO` y `TILES_CARTO_NOMBRES` cubiertos por `img-src` y `connect-src`; la CSP de `index.html` no cambia
    - _Requirements: 3.2, 3.5, 3.7, 3.8, 3.9, 13.5, 13.6_

- [x] 13. Abrir la Ficha con teclado
  - [x] 13.1 En `js/ui-panel.js` agregar `opcionesTerritorio(kb, geo)` (códigos de `series.territorios`, nombre con `nombreTerritorio`, orden `localeCompare(…, "es")` con desempate por código) y el `<select id="panel-territorio">` con `<label>` visible "Territorio" y opción vacía inicial; en `change` llamar a `store.seleccionarTerritorio(valor || null)`; en cada notificación fijar `select.value = territorioSeleccionado ?? ""`; exponer `selectorTerritorio()` y `botonAlternar()`; estilos en `css/app.css`, sin `style`
    - _Requirements: 6.10, 11.12, 11.13, 11.14, 11.15, 11.16, 13.11, 13.12_
  - [x] 13.2 Escribir prueba de propiedad para las opciones del selector
    - **Property 18: Opciones del selector de territorio**
    - **Validates: Requirements 11.12**
  - [x] 13.3 En `js/ui-ficha.js` aceptar `focoAlCerrar` como elemento o función y registrar el motivo del cierre (`"boton"` o `"escape"`) para devolver el foco al selector, o al botón del panel si el selector no es visible; otros cierres solo mueven el foco si estaba dentro de la Ficha. En `js/main.js` pasar `focoAlCerrar: () => panel.selectorTerritorio() ?? panel.botonAlternar()`
    - _Requirements: 11.17, 11.18, 11.19_
  - [x] 13.4 Escribir prueba de propiedad con jsdom para la sincronía entre el selector y la Ficha
    - **Property 19: El selector de territorio refleja la Ficha**
    - **Validates: Requirements 11.13, 11.14, 11.15, 11.16**
  - [x] 13.5 Escribir pruebas de ejemplo con jsdom y actualizar `tests/ui-ficha.test.js` (tras cerrar con el botón el foco va a `focoAlCerrar`, no al mapa) y `tests/ui-panel.test.js`, sin aflojar el resto
    - Etiqueta visible "Territorio" asociada al `select`, opción vacía primera y 21 opciones
    - Elegir una opción produce la misma Ficha que `seleccionarTerritorio(cod)`; un clic simulado en el mapa actualiza el selector
    - Cerrar con el botón y con Escape devuelve el foco al selector; con el panel colapsado, al botón del panel; cerrar por clic en el mapa no mueve el foco
    - _Requirements: 6.10, 11.12, 11.13, 11.17, 11.18, 11.19_

- [x] 14. Verificar en navegador con un servidor estático local
  - Los nombres del mapa base se ven encima de la coropleta; hover con rótulo y clic que abre la Ficha siguen funcionando sobre los nombres
  - Leyenda con "≤ b" y "> a – b" y números con 2 decimales en leyenda, Ficha, rótulo y gráfico; años sin decimales
  - Abrir y cerrar la Ficha solo con teclado desde el selector "Territorio", con retorno del foco al selector
  - Consola sin violaciones de CSP (0)
  - _Requirements: 3.7, 3.9, 10.6, 11.12, 11.13, 11.17, 16.1, 16.4, 13.5, 13.6_

- [x] 15. Checkpoint final de los cambios
  - Ejecutar `node --test` y confirmar que pasa. Consultar al usuario si surgen dudas.

## Notes

- Las tareas con `*` son opcionales. Cada prueba de propiedad usa fast-check con al menos 100 iteraciones y lleva el comentario `Feature: geoportal-bienestar-medellin, Property N`.
- No se modifica el repositorio `vitalmed`. El KB solo se lee por HTTP.
- La tarea 8.3 es una verificación manual en el navegador.
- Las tareas 10 a 15 incorporan los nombres del mapa base sobre la coropleta, la leyenda con intervalos (a, b], el formato numérico uniforme y el selector de territorio. Ninguna es opcional. La tarea 14 es una verificación manual en el navegador.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["2.1", "2.4"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.5", "2.6", "3.1", "3.5"] },
    { "id": 4, "tasks": ["3.2", "3.3", "3.4", "3.6", "3.7", "3.8", "4.1", "4.5"] },
    { "id": 5, "tasks": ["4.2", "4.3", "4.4", "4.6", "4.7"] },
    { "id": 6, "tasks": ["5"] },
    { "id": 7, "tasks": ["6.1", "6.2"] },
    { "id": 8, "tasks": ["6.3", "7.1", "7.2", "7.3", "7.4", "7.5", "7.6"] },
    { "id": 9, "tasks": ["7.7", "7.8", "8.1"] },
    { "id": 10, "tasks": ["8.2", "8.3"] },
    { "id": 11, "tasks": ["9"] },
    { "id": 12, "tasks": ["10.1", "12.1"] },
    { "id": 13, "tasks": ["10.2", "10.3", "11.1", "12.2"] },
    { "id": 14, "tasks": ["10.4", "11.2", "11.3", "13.1"] },
    { "id": 15, "tasks": ["12.3", "13.2", "13.3"] },
    { "id": 16, "tasks": ["13.4", "13.5"] },
    { "id": 17, "tasks": ["14"] },
    { "id": 18, "tasks": ["15"] }
  ]
}
```
