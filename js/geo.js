// Carga de límites territoriales, normalización de códigos y encuadre.
// Módulo puro: no toca el DOM ni MapLibre, se prueba en Node.
import { GEOJSON_URL } from "./config.js";

/** Error de carga del GeoJSON. `codigo` es "descarga" o "invalido" (Requisito 5.6). */
export class ErrorGeo extends Error {
  /**
   * @param {"descarga"|"invalido"} codigo
   * @param {string} [detalle]
   */
  constructor(codigo, detalle = "") {
    super("No se pudieron cargar los límites territoriales");
    this.name = "ErrorGeo";
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

/**
 * Convierte un código de territorio a Codigo_Normalizado: texto sin ceros a la izquierda.
 * Sirve para `codigo` del GeoJSON ("01") y para `comuna` del ranking (10). Requisitos 4.5 y 8.4.
 * @param {string|number} c
 * @returns {string} p. ej. "01" -> "1", 10 -> "10", "0" -> "0"
 * @throws {TypeError} si no es un entero no negativo o una cadena de dígitos
 */
export function normalizarCodigo(c) {
  let texto;
  if (typeof c === "number") {
    if (!Number.isSafeInteger(c) || c < 0) throw new TypeError(`Código inválido: ${c}`);
    texto = String(c);
  } else if (typeof c === "string") {
    texto = c.trim();
    if (!/^\d+$/.test(texto)) throw new TypeError(`Código inválido: ${JSON.stringify(c)}`);
  } else {
    throw new TypeError(`Código inválido: ${String(c)}`);
  }
  return texto.replace(/^0+(?=\d)/, "");
}

/** Recorre todas las posiciones [lon, lat] de una geometría Polygon o MultiPolygon. */
function* posiciones(geometria) {
  if (!geometria) return;
  const { type, coordinates } = geometria;
  if (type === "Polygon") {
    for (const anillo of coordinates) yield* anillo;
  } else if (type === "MultiPolygon") {
    for (const poligono of coordinates) for (const anillo of poligono) yield* anillo;
  }
}

/**
 * Rectángulo mínimo que contiene todas las coordenadas de los polígonos (Requisito 3.3).
 * @param {{features: Array<{geometry: object}>}} fc
 * @returns {[number, number, number, number]} [minLon, minLat, maxLon, maxLat]
 * @throws {RangeError} si la colección no tiene coordenadas
 */
export function calcularBbox(fc) {
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  for (const f of fc?.features ?? []) {
    for (const [lon, lat] of posiciones(f?.geometry)) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  if (minLon === Infinity) throw new RangeError("La colección no tiene coordenadas");
  return [minLon, minLat, maxLon, maxLat];
}

/**
 * Descarga `data/comunas.geojson` y añade `properties.cod` normalizado a cada feature.
 * Un error de red, un HTTP no exitoso, un cuerpo no JSON o una estructura inesperada
 * lanzan ErrorGeo (Requisito 5.6).
 * @param {typeof fetch} [fetchImpl]
 * @param {string} [url]
 * @returns {Promise<object>} FeatureCollection
 */
export async function cargarGeo(fetchImpl = globalThis.fetch, url = GEOJSON_URL) {
  let respuesta;
  try {
    respuesta = await fetchImpl(url);
  } catch (e) {
    throw new ErrorGeo("descarga", e?.message ?? String(e));
  }
  if (!respuesta || !respuesta.ok) {
    throw new ErrorGeo("descarga", `HTTP ${respuesta?.status ?? "?"}`);
  }
  let fc;
  try {
    fc = await respuesta.json();
  } catch (e) {
    throw new ErrorGeo("invalido", e?.message ?? String(e));
  }
  if (fc?.type !== "FeatureCollection" || !Array.isArray(fc.features)) {
    throw new ErrorGeo("invalido", "No es un FeatureCollection");
  }
  const features = fc.features.map((f) => {
    let cod;
    try {
      cod = normalizarCodigo(f?.properties?.codigo);
    } catch (e) {
      throw new ErrorGeo("invalido", e.message);
    }
    return { ...f, properties: { ...f.properties, cod } };
  });
  return { ...fc, features };
}
