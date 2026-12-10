  # Datos del geoportal
  - KB: https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json (189 KB, CORS *). Lo genera el repo vitalmed; NO modificar ese repo.
  - series.territorios: {"1": "Popular", ...} 21 territorios (comunas 1-16, corregimientos 50-90).
  - series.catalogo: lista de 31 {clave, nombre, unidad, tema, dimension (salud|social), fuente, anios}.
  - series.datos[clave].valores: {cod: {anio: valor}}; .ciudad: {anio: valor} (Medellín).
  - series.correlaciones: {resultado, factor, anio, n, pearson, spearman, significativa}.
  - indicadores.indice_priorizacion.ranking: {comuna, nombre, indice, tasa_mortalidad, tasa_suicidio} (2022).
  - indicadores.pm25_siata.serie: {estacion: {anio: valor}}. SIN coordenadas: no se mapea en v1.
  - data/comunas.geojson: GeoMedellín, EPSG:4326, properties {codigo: "01".."90", nombre}. Normalizar "01" -> "1" para cruzar con el KB.
  - Honestidad: asociación, no causalidad; MEData por comuna llega a 2022; ECV empleo a 2019.
