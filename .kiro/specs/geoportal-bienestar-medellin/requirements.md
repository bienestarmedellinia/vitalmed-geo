# Requirements Document

## Introduction

Geoportal de Bienestar Medellín, inspirado en el geoportal SIATA. Es un sitio estático publicado en GitHub Pages desde la raíz del repositorio `vitalmed-geo`, sin paso de build. Muestra un mapa a pantalla completa con MapLibre GL y mapa base CARTO, con los nombres del mapa base por encima de la coropleta. Un panel lateral permite elegir entre 31 indicadores por comuna (agrupados en salud y social) y el índice de priorización 2022, que se pintan como coropleta. El usuario elige el año, ve una leyenda y abre una ficha al hacer clic en una comuna o al elegirla en un selector operable con teclado, con su serie histórica frente a Medellín. Los valores numéricos se muestran con un formato uniforme de 2 decimales.

Los datos se leen en tiempo de ejecución del Knowledge Base (KB) publicado por el repositorio `vitalmed`, que no se modifica ni se duplica. Los límites territoriales vienen de `data/comunas.geojson`. El portal declara que los datos muestran asociación y no causalidad, que MEData llega a 2022 y cuál es la fuente de cada indicador. El PM2.5 queda fuera de la versión 1 porque sus estaciones no tienen coordenadas.

## Glossary

- **Geoportal**: Sitio web estático que contiene el mapa, el Panel_Capas, la Leyenda, la Ficha y los avisos de transparencia.
- **KB**: Archivo JSON publicado en `https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json`, generado por el repositorio `vitalmed`.
- **Cargador_KB**: Componente del Geoportal que descarga y valida el KB.
- **Territorio**: Comuna (códigos 1 a 16) o corregimiento (códigos 50 a 90) incluido en `series.territorios` del KB. Son 21 en total.
- **Codigo_Normalizado**: Código de Territorio sin ceros a la izquierda (por ejemplo "1" en lugar de "01"), usado como llave común entre el GeoJSON y el KB.
- **GeoJSON_Comunas**: Archivo `data/comunas.geojson` en EPSG:4326 con propiedades `codigo` y `nombre`.
- **Indicador**: Una de las 31 entradas de `series.catalogo`, con `clave`, `nombre`, `unidad`, `tema`, `dimension`, `fuente` y `anios`.
- **Dimension**: Agrupación de un Indicador, con valor `salud` o `social`.
- **Indice_Priorizacion**: Índice de `indicadores.indice_priorizacion.ranking` del KB, con valor por comuna para el año 2022.
- **Capa**: Un Indicador o el Indice_Priorizacion, seleccionable para pintar en el mapa.
- **Capa_Activa**: La Capa que el mapa muestra como coropleta en un momento dado.
- **Panel_Capas**: Panel lateral que lista las Capas agrupadas por Dimension y contiene los controles de selección.
- **Selector_Anio**: Control que fija el año mostrado en la Capa_Activa.
- **Anio_Activo**: Año fijado por el Selector_Anio.
- **Leyenda**: Elemento que muestra los rangos de color, la unidad y el Anio_Activo de la Capa_Activa.
- **Ficha**: Ventana emergente asociada a un Territorio, con su serie histórica frente a Medellín.
- **Serie_Ciudad**: Valores anuales de Medellín en `series.datos[clave].ciudad`.
- **Mapa_Base**: Mosaicos de fondo CARTO `light_nolabels` (sin nombres), dibujados debajo de la coropleta.
- **Capa_Nombres**: Mosaicos CARTO `light_only_labels` (solo nombres de lugares y vías), dibujados encima de la coropleta.
- **Selector_Territorio**: Control `select` del Panel_Capas, con la etiqueta visible "Territorio", que abre la Ficha del Territorio elegido.
- **Formato_Numerico**: Formato de los valores numéricos de la interfaz: convención `es-CO` (coma decimal y punto como separador de miles) con exactamente 2 decimales.
- **MapLibre**: Biblioteca MapLibre GL JS cargada desde un CDN.
- **CSP**: Content-Security-Policy definida en el Geoportal.
- **Aviso_Metodologico**: Texto visible del Geoportal con las declaraciones de asociación, cobertura temporal y fuentes.

## Requirements

### Requirement 1: Publicación estática sin build

**User Story:** Como mantenedor, quiero un sitio estático en la raíz del repositorio, para publicarlo en GitHub Pages sin compilar nada.

#### Acceptance Criteria

1. THE Geoportal SHALL tener su punto de entrada en `index.html` en la raíz del repositorio.
2. THE Geoportal SHALL funcionar solo con archivos estáticos, sin paso de build ni gestor de paquetes.
3. THE Geoportal SHALL referenciar los recursos propios con rutas relativas, de modo que funcione bajo la ruta de proyecto de GitHub Pages.
4. THE Geoportal SHALL conservar `data/comunas.geojson` como única copia de datos territoriales dentro del repositorio.

### Requirement 2: Carga de MapLibre con versión fija e integridad

**User Story:** Como mantenedor, quiero cargar MapLibre desde un CDN con versión fija y SRI, para evitar cambios inesperados o código alterado.

#### Acceptance Criteria

1. THE Geoportal SHALL cargar MapLibre desde un CDN con una versión exacta en la URL, sin etiquetas como `latest` ni rangos.
2. THE Geoportal SHALL declarar en cada etiqueta `script` y `link` de MapLibre un atributo `integrity` con hash SRI y el atributo `crossorigin`.
3. IF el navegador rechaza MapLibre por fallo de integridad o de red, THEN THE Geoportal SHALL mostrar un mensaje que indique que no se pudo cargar la biblioteca del mapa.
4. IF el navegador no admite WebGL, THEN THE Geoportal SHALL mostrar un mensaje visible que indique que el mapa requiere WebGL y que el navegador o el dispositivo no lo admite.
5. IF el navegador no admite WebGL, THEN THE Geoportal SHALL no mostrar un mapa vacío ni dejar sin respuesta los controles del Panel_Capas.

### Requirement 3: Mapa a pantalla completa con mapa base CARTO

**User Story:** Como usuario, quiero un mapa que ocupe toda la pantalla con un mapa base claro, para explorar el territorio sin distracciones.

#### Acceptance Criteria

1. THE Geoportal SHALL mostrar el mapa ocupando el 100 % del ancho y del alto de la ventana.
2. THE Geoportal SHALL usar como Mapa_Base los mosaicos CARTO `light_nolabels`, dibujados debajo de las capas de relleno y de contorno de la coropleta.
3. WHEN el mapa termina de cargar, THE Geoportal SHALL encuadrar la vista sobre la extensión de GeoJSON_Comunas.
4. WHEN el tamaño de la ventana cambia, THE Geoportal SHALL redimensionar el mapa para que siga ocupando toda la ventana.
5. THE Geoportal SHALL mostrar la atribución de CARTO y de OpenStreetMap sobre el mapa.
6. THE Geoportal SHALL dibujar el Panel_Capas, la Leyenda y el Aviso_Metodologico sobre el mapa sin reducir su área.
7. THE Geoportal SHALL dibujar la Capa_Nombres encima de las capas de relleno y de contorno de la coropleta, de modo que los nombres del mapa base queden visibles sobre los colores.
8. THE Geoportal SHALL obtener el Mapa_Base y la Capa_Nombres del mismo host `basemaps.cartocdn.com`, con 4 subdominios explícitos (`a` a `d`), mosaicos de alta resolución (`@2x`) de 256 px y la clave de CARTO en el parámetro `key`.
9. WHILE la Capa_Nombres está dibujada, THE Geoportal SHALL resolver el hover y el clic sobre un Territorio con la capa de relleno de la coropleta, con el mismo resultado que si la Capa_Nombres no existiera.

### Requirement 4: Lectura del KB sin duplicar el pipeline

**User Story:** Como mantenedor, quiero que el portal lea el KB publicado por vitalmed, para no duplicar el pipeline ni sus datos.

#### Acceptance Criteria

1. WHEN el Geoportal inicia, THE Cargador_KB SHALL descargar el KB desde `https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json`.
2. THE Geoportal SHALL derivar la lista de Indicadores de `series.catalogo` del KB, sin definir los indicadores en su propio código ni en archivos de datos propios.
3. THE Geoportal SHALL derivar nombres de Territorio de `series.territorios` del KB.
4. WHEN el Cargador_KB recibe el KB, THE Cargador_KB SHALL verificar que existan `series.territorios`, `series.catalogo`, `series.datos` e `indicadores.indice_priorizacion.ranking`.
5. THE Geoportal SHALL convertir cada `codigo` de GeoJSON_Comunas a Codigo_Normalizado antes de cruzarlo con el KB.
6. THE Geoportal SHALL excluir `indicadores.pm25_siata` de las Capas y del mapa.
7. THE Geoportal SHALL no escribir ni modificar nada en el repositorio `vitalmed`.

### Requirement 5: Mensaje claro ante fallo del KB

**User Story:** Como usuario, quiero un mensaje claro si los datos no cargan, para saber qué pasó en lugar de ver un mapa vacío.

#### Acceptance Criteria

1. IF la descarga del KB falla por error de red, por respuesta HTTP distinta de éxito o porque se agotan 15 segundos de espera, THEN THE Geoportal SHALL mostrar un mensaje visible que indique que no se pudieron cargar los datos del KB.
2. IF el contenido recibido no es JSON válido, THEN THE Geoportal SHALL mostrar un mensaje visible que indique que los datos recibidos son inválidos.
3. IF al KB le falta alguna de las secciones exigidas en el requisito 4.4, THEN THE Geoportal SHALL mostrar un mensaje visible que nombre la sección ausente.
4. IF el KB no carga, THEN THE Geoportal SHALL ofrecer una acción para reintentar la carga.
5. IF el KB no carga, THEN THE Geoportal SHALL no mostrar ninguna coropleta ni valores de indicadores.
6. IF GeoJSON_Comunas no carga, THEN THE Geoportal SHALL mostrar un mensaje visible que indique que no se pudieron cargar los límites territoriales.
7. WHILE el Geoportal espera la carga del KB, THE Geoportal SHALL mostrar un indicador de carga.

### Requirement 6: Panel lateral de capas

**User Story:** Como usuario, quiero un panel lateral con los indicadores agrupados en salud y social, para elegir qué mapear.

#### Acceptance Criteria

1. THE Panel_Capas SHALL listar los 31 Indicadores de `series.catalogo` agrupados por Dimension, con los grupos "Salud" y "Social".
2. THE Panel_Capas SHALL listar el Indice_Priorizacion como una Capa separada de los grupos de Dimension.
3. THE Panel_Capas SHALL mostrar el nombre de cada Capa tal como figura en el KB.
4. WHEN el usuario selecciona una Capa, THE Geoportal SHALL establecerla como Capa_Activa y pintar la coropleta correspondiente.
5. THE Geoportal SHALL mantener exactamente una Capa_Activa a la vez.
6. WHEN el Geoportal termina de cargar el KB, THE Geoportal SHALL activar el Indice_Priorizacion con Anio_Activo 2022 como Capa_Activa por defecto.
7. THE Panel_Capas SHALL permitir ocultarse y volver a mostrarse con un control visible.
8. WHILE el ancho de la ventana es menor que 768 px, THE Panel_Capas SHALL mostrarse como panel desplegable que inicia colapsado.
9. THE Panel_Capas SHALL ser operable con teclado y exponer a tecnologías de asistencia el nombre y el estado de selección de cada Capa.
10. THE Panel_Capas SHALL incluir el Selector_Territorio, para que la Ficha de cualquier Territorio se pueda abrir solo con teclado (requisitos 11.12 a 11.19).

### Requirement 7: Coropleta por comuna

**User Story:** Como usuario, quiero ver el indicador pintado por comuna, para comparar territorios de un vistazo.

#### Acceptance Criteria

1. WHEN existe una Capa_Activa y un Anio_Activo, THE Geoportal SHALL colorear cada Territorio de GeoJSON_Comunas según su valor para ese año.
2. WHERE el valor de un Territorio para el Anio_Activo no existe, THE Geoportal SHALL pintar ese Territorio con un color neutro distinto de toda la escala.
3. THE Geoportal SHALL calcular las clases de color por cuantiles sobre los valores no nulos de la Capa_Activa en el Anio_Activo, con hasta 5 clases.
4. WHEN cambia la Capa_Activa o el Anio_Activo, THE Geoportal SHALL actualizar la coropleta sin recargar la página.
5. IF los valores no nulos de la Capa_Activa en el Anio_Activo tienen menos de 5 valores distintos, THEN THE Geoportal SHALL usar tantas clases como valores distintos haya.
6. IF todos los valores no nulos de la Capa_Activa en el Anio_Activo son iguales, THEN THE Geoportal SHALL usar una sola clase.
7. THE Geoportal SHALL usar una escala de color secuencial perceptualmente uniforme y apta para daltonismo (viridis), con contraste suficiente entre clases adyacentes.
8. THE Geoportal SHALL no usar escalas divergentes ni de semáforo (rojo, amarillo, verde), porque en algunos indicadores un valor alto es favorable.
9. WHEN el puntero pasa sobre un Territorio, THE Geoportal SHALL resaltar su contorno y mostrar su nombre y su valor.

### Requirement 8: Índice de priorización 2022

**User Story:** Como usuario, quiero ver el índice de priorización 2022 en el mapa, para identificar comunas que requieren atención.

#### Acceptance Criteria

1. WHEN el usuario selecciona el Indice_Priorizacion, THE Geoportal SHALL colorear cada Territorio según el campo `indice` de `indicadores.indice_priorizacion.ranking`.
2. WHEN el Indice_Priorizacion es la Capa_Activa, THE Geoportal SHALL fijar el Anio_Activo en 2022.
3. WHILE el Indice_Priorizacion es la Capa_Activa, THE Selector_Anio SHALL mostrarse deshabilitado con el valor 2022.
4. THE Geoportal SHALL convertir el campo `comuna` del ranking, que es numérico, a texto antes de cruzarlo con el Codigo_Normalizado de GeoJSON_Comunas.
5. THE Geoportal SHALL tratar el ranking como un conjunto de 21 Territorios (comunas y corregimientos) y colorear cada uno con su `indice`.
6. IF un Territorio no tiene registro en el ranking, THEN THE Geoportal SHALL pintarlo con el color neutro de datos ausentes.
7. WHERE un Territorio tiene registro en el ranking, THE Geoportal SHALL no pintarlo con el color neutro.
8. WHEN el usuario abre la Ficha de un Territorio con el Indice_Priorizacion como Capa_Activa, THE Ficha SHALL mostrar `indice`, `tasa_mortalidad` y `tasa_suicidio` de ese Territorio.

### Requirement 9: Selector de año

**User Story:** Como usuario, quiero cambiar el año del indicador, para ver su evolución en el tiempo.

#### Acceptance Criteria

1. WHILE un Indicador es la Capa_Activa, THE Selector_Anio SHALL ofrecer los años del campo `anios` de ese Indicador.
2. WHEN el usuario cambia el Anio_Activo, THE Geoportal SHALL actualizar la coropleta, la Leyenda y el valor mostrado en la Ficha abierta.
3. WHEN el usuario selecciona un Indicador, THE Geoportal SHALL establecer como Anio_Activo el último año de `anios` de ese Indicador.
4. IF el Anio_Activo no está en `anios` del Indicador recién seleccionado, THEN THE Geoportal SHALL usar el último año de `anios` de ese Indicador.
5. THE Selector_Anio SHALL ser operable con teclado y exponer su valor actual a tecnologías de asistencia.

### Requirement 10: Leyenda

**User Story:** Como usuario, quiero una leyenda, para interpretar los colores del mapa.

#### Acceptance Criteria

1. THE Leyenda SHALL mostrar el nombre de la Capa_Activa, su unidad y el Anio_Activo.
2. THE Leyenda SHALL mostrar el rango numérico de cada color de la escala vigente, interpretado como intervalo (a, b], donde `b` es el límite superior de la clase y `a` el límite superior de la clase anterior.
3. THE Leyenda SHALL incluir una entrada para "Sin dato" con el color neutro.
4. WHEN cambia la Capa_Activa o el Anio_Activo, THE Leyenda SHALL actualizarse para reflejar la escala vigente.
5. THE Leyenda SHALL mostrar la fuente de la Capa_Activa.
6. WHERE la escala vigente tiene 2 o más clases, THE Leyenda SHALL mostrar la primera clase con el texto "≤ b" y cada una de las demás con el texto "> a – b".
7. IF la escala vigente tiene una sola clase, THEN THE Leyenda SHALL mostrar como texto de esa clase solo su valor único.
8. THE Leyenda SHALL mostrar cada límite superior como límite incluido ("≤ b" o "– b") en una sola clase; en la clase siguiente ese límite aparece solo precedido de ">".
9. THE Leyenda SHALL mostrar los límites con el Formato_Numerico (requisito 16).

### Requirement 11: Ficha emergente por comuna

**User Story:** Como usuario, quiero hacer clic en una comuna y ver su serie histórica frente a Medellín, para saber cómo se compara con la ciudad.

#### Acceptance Criteria

1. WHEN el usuario hace clic en un Territorio, THE Geoportal SHALL abrir una Ficha con el nombre y el código de ese Territorio.
2. THE Ficha SHALL mostrar el valor del Territorio para el Anio_Activo, con su unidad.
3. THE Ficha SHALL mostrar la serie histórica del Territorio para la Capa_Activa en todos los años disponibles.
4. THE Ficha SHALL mostrar la Serie_Ciudad de la Capa_Activa junto a la serie del Territorio, en el mismo gráfico y con la misma escala.
5. THE Ficha SHALL distinguir las dos series por color y por una leyenda de texto.
6. WHERE la Serie_Ciudad no existe para la Capa_Activa, THE Ficha SHALL mostrar solo la serie del Territorio e indicar que no hay serie de Medellín.
7. IF el Territorio no tiene valores para la Capa_Activa, THEN THE Ficha SHALL indicar que no hay datos para ese Territorio.
8. WHEN el usuario cierra la Ficha o hace clic en el mapa fuera de un Territorio, THE Geoportal SHALL cerrar la Ficha.
9. WHEN la Capa_Activa cambia con una Ficha abierta, THE Ficha SHALL actualizarse a la nueva Capa_Activa para el mismo Territorio.
10. THE Ficha SHALL ser cerrable con la tecla Escape y exponer un texto alternativo que describa la serie a tecnologías de asistencia.
11. THE Ficha SHALL dibujar el gráfico con SVG generado por código propio, sin cargar bibliotecas de gráficos adicionales.
12. THE Selector_Territorio SHALL ofrecer una opción vacía inicial seguida de una opción por cada uno de los 21 Territorios de `series.territorios`, ordenadas por nombre de Territorio con la comparación de texto en español (`localeCompare` con `"es"`).
13. WHEN el usuario elige un Territorio en el Selector_Territorio, THE Geoportal SHALL abrir la Ficha de ese Territorio con el mismo contenido que produce un clic sobre ese Territorio en el mapa.
14. WHEN el usuario elige la opción vacía del Selector_Territorio, THE Geoportal SHALL cerrar la Ficha.
15. WHILE una Ficha está abierta, THE Selector_Territorio SHALL mostrar como opción elegida el Territorio de esa Ficha, también cuando la Ficha se abrió con un clic en el mapa.
16. WHILE no hay ninguna Ficha abierta, THE Selector_Territorio SHALL mostrar como opción elegida la opción vacía.
17. WHEN el usuario cierra la Ficha con el botón de cierre o con la tecla Escape, THE Geoportal SHALL mover el foco al Selector_Territorio.
18. IF el usuario cierra la Ficha con el botón de cierre o con la tecla Escape mientras el Selector_Territorio está oculto porque el Panel_Capas está colapsado, THEN THE Geoportal SHALL mover el foco al control de mostrar u ocultar del Panel_Capas.
19. WHEN la Ficha se cierra por un clic en el mapa, THE Geoportal SHALL dejar el foco en el elemento que lo tenía.

### Requirement 12: Transparencia metodológica

**User Story:** Como usuario, quiero saber qué significan los datos y de dónde vienen, para no sacar conclusiones indebidas.

#### Acceptance Criteria

1. THE Aviso_Metodologico SHALL declarar que los datos muestran asociación y no causalidad.
2. THE Aviso_Metodologico SHALL declarar que los datos de MEData por comuna llegan hasta 2022.
3. THE Aviso_Metodologico SHALL ser accesible desde un control visible en todo momento, sin necesidad de seleccionar una Capa.
4. THE Geoportal SHALL mostrar la fuente (`fuente`) de cada Indicador tomada del KB, en la Leyenda y en la Ficha.
5. THE Aviso_Metodologico SHALL incluir una lista de las fuentes de los 31 Indicadores, derivada del KB.
6. WHERE el campo `anios` de un Indicador termina antes de 2022, THE Geoportal SHALL mostrar junto a esa Capa el último año disponible.
7. THE Aviso_Metodologico SHALL declarar que el PM2.5 no está incluido en esta versión.
8. THE Geoportal SHALL no mostrar `series.correlaciones` como relación causal ni usar términos causales ("causa", "provoca", "efecto de") en sus textos.

### Requirement 13: Política de seguridad de contenido estricta

**User Story:** Como mantenedor, quiero una CSP estricta, para reducir el riesgo de inyección de contenido.

#### Acceptance Criteria

1. THE Geoportal SHALL declarar una CSP mediante etiqueta `meta http-equiv="Content-Security-Policy"`, porque GitHub Pages no permite configurar cabeceras.
2. THE CSP SHALL fijar `default-src 'none'`.
3. THE CSP SHALL permitir `script-src` solo para `'self'` y el origen exacto del CDN de MapLibre.
4. THE CSP SHALL no contener `'unsafe-inline'` ni `'unsafe-eval'` en `script-src`.
5. THE CSP SHALL permitir `connect-src` solo para `'self'`, `blob:`, `https://bienestarmedellinia.github.io` y los orígenes de los mosaicos CARTO.
6. THE CSP SHALL permitir `img-src` solo para `'self'`, `data:`, `blob:` y los orígenes de los mosaicos CARTO.
7. THE CSP SHALL fijar `worker-src blob:`.
8. THE CSP SHALL fijar `style-src` solo con `'self'` y el origen del CDN de MapLibre.
9. THE CSP SHALL fijar `object-src 'none'`, `base-uri 'none'` y `form-action 'none'`.
10. THE Geoportal SHALL mantener todo su JavaScript en archivos externos, sin scripts ni manejadores de eventos en línea.
11. THE Geoportal SHALL insertar el texto proveniente del KB en el DOM como texto, sin interpretarlo como HTML.
12. THE Geoportal SHALL evitar atributos `style` en línea propios y asignar estilos mediante hojas de estilo y clases.
13. IF la build estándar de MapLibre no funciona bajo la CSP, THEN THE Geoportal SHALL usar la build CSP de MapLibre, con versión fija y los mismos requisitos de integridad cuando el navegador los admita.
14. WHERE la CSP bloquea un recurso necesario para el mapa, THE Geoportal SHALL ajustar solo el origen mínimo requerido y registrar la razón en la documentación del repositorio.

### Requirement 14: Exclusión del PM2.5 en v1

**User Story:** Como mantenedor, quiero dejar fuera el PM2.5, porque sus estaciones no tienen coordenadas y no se puede mapear.

#### Acceptance Criteria

1. THE Panel_Capas SHALL no ofrecer ninguna Capa de PM2.5.
2. THE Geoportal SHALL no leer ni mostrar datos de `indicadores.pm25_siata`.
3. THE Aviso_Metodologico SHALL indicar que el PM2.5 queda para una versión posterior por falta de coordenadas de estaciones.

### Requirement 15: Rendimiento y compatibilidad

**User Story:** Como usuario, quiero que el portal cargue rápido y funcione en distintos dispositivos, para consultarlo desde cualquier lugar.

#### Acceptance Criteria

1. THE Geoportal SHALL descargar el KB una sola vez por carga de página.
2. WHEN el usuario cambia de Capa o de año, THE Geoportal SHALL actualizar el mapa sin nuevas descargas del KB ni del GeoJSON_Comunas.
3. THE Geoportal SHALL funcionar en las versiones actuales de Chrome, Firefox, Safari y Edge.
4. THE Geoportal SHALL ser utilizable con pantalla táctil, incluyendo abrir la Ficha con un toque.
5. THE Geoportal SHALL usar el idioma español en todos los textos de interfaz y declarar `lang="es"` en el documento.

### Requirement 16: Formato numérico uniforme

**User Story:** Como usuario, quiero que todos los números se muestren con el mismo formato, para comparar valores entre la Leyenda, la Ficha, el rótulo y el gráfico sin confusiones.

#### Acceptance Criteria

1. THE Geoportal SHALL mostrar con el Formato_Numerico los límites de la Leyenda, el valor de la Ficha para el Anio_Activo, los campos `indice`, `tasa_mortalidad` y `tasa_suicidio` de la Ficha, el valor del rótulo de hover, los rótulos del eje de valores del gráfico y los valores del texto alternativo del gráfico.
2. THE Formato_Numerico SHALL producir, para todo número finito, un texto con coma decimal y exactamente 2 dígitos después de la coma, según `Intl.NumberFormat("es-CO")` con `minimumFractionDigits` y `maximumFractionDigits` iguales a 2.
3. THE Formato_Numerico SHALL mostrar como "0,00", sin signo, todo valor que se redondea a cero, incluidos los negativos cercanos a cero.
4. THE Geoportal SHALL mostrar los años (eje de años del gráfico, Anio_Activo en la Leyenda y en la Ficha, opciones del Selector_Anio y etiqueta "hasta AAAA") como enteros sin decimales ni separador de miles.
5. THE Geoportal SHALL mostrar los códigos de Territorio como texto, sin aplicar el Formato_Numerico.
6. IF el valor de la Ficha o del rótulo de hover es nulo o no finito, THEN THE Geoportal SHALL mostrar "Sin dato" en lugar de un número.
