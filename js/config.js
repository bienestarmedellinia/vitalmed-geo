// Constantes de configuración del Geoportal. Módulo ES nativo, sin build.

/** KB publicado por el repositorio `vitalmed` (Requisito 4.1). */
export const KB_URL = "https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json";

/** Límites de comunas. Ruta relativa para servir desde la raíz de GitHub Pages (Requisito 1.3). */
export const GEOJSON_URL = "data/comunas.geojson";

/** Tiempo máximo de espera de la descarga del KB, en milisegundos (Requisito 5.1). */
export const KB_TIMEOUT_MS = 15000;

/** Viridis de 5 clases, de menor a mayor valor (Requisito 7.7). */
export const PALETA = Object.freeze([
  "#440154",
  "#3b528b",
  "#21918c",
  "#5ec962",
  "#fde725",
]);

/** Color neutro para territorios sin dato. No pertenece a PALETA (Requisito 7.2). */
export const COLOR_SIN_DATO = "#bdbdbd";

/** Año fijo del índice de priorización (Requisito 8.2). */
export const ANIO_INDICE = 2022;

/** Último año con datos de MEData. */
export const ANIO_MEDATA = 2022;

/**
 * Clave de CARTO Basemaps. Es una clave pública restringida por dominio
 * (bienestarmedellinia.github.io), no un secreto: viaja en cada URL de tesela.
 * Para rotarla, crea una nueva en https://dashboard.basemaps.carto.com y reemplázala aquí.
 */
export const CARTO_KEY = "cb1_5ny7_1_ba14b2ba11b2f6b869a1b6c9";
/**
 * Teselas raster CARTO de un estilo en alta resolución. MapLibre no admite {a-d} ni {r},
 * por eso se listan los 4 subdominios. CARTO exige la clave en `?key=`.
 * @param {string} estilo Nombre del estilo CARTO (p. ej. "light_nolabels").
 * @returns {readonly string[]} 4 URLs congeladas, una por subdominio a-d.
 */
const urlsCarto = (estilo) => Object.freeze(
  ["a", "b", "c", "d"].map(
    (s) => `https://${s}.basemaps.cartocdn.com/${estilo}/{z}/{x}/{y}@2x.png?key=${CARTO_KEY}`,
  ),
);
/** Mapa base sin nombres, debajo de la coropleta (Requisito 3.2). */
export const TILES_CARTO_FONDO = urlsCarto("light_nolabels");
/** Solo nombres de lugares y vías, encima de la coropleta (Requisito 3.8). */
export const TILES_CARTO_NOMBRES = urlsCarto("light_only_labels");
