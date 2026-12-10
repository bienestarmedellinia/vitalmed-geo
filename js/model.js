// Modelo de capas, años y valores por territorio, derivado del KB.
// Módulo puro: no toca el DOM ni MapLibre, se prueba en Node.
// Las capas salen solo de `series.catalogo` y del índice de priorización.
// No lee `indicadores.pm25_siata` en ningún punto (Requisitos 4.6, 14.1 y 14.2).
import { ANIO_INDICE, ANIO_MEDATA } from "./config.js";
import { normalizarCodigo } from "./geo.js";

/** Identificador de la capa del índice de priorización. */
export const ID_INDICE = "indice_priorizacion";

/** Nombre y unidad fijos del índice (el KB no los trae en `indice_priorizacion`). */
const NOMBRE_INDICE = "Índice de priorización";
const UNIDAD_INDICE = "índice (0 a 100)";

/** Claves de PM2.5: nunca se ofrecen como capa (Requisito 14.1). */
const ES_PM25 = /^pm25/i;

/**
 * @typedef {Object} Capa
 * @property {string} id clave del indicador o "indice_priorizacion"
 * @property {"indicador"|"indice"} tipo
 * @property {string} nombre
 * @property {string} unidad
 * @property {string} fuente
 * @property {"salud"|"social"} [dimension]
 * @property {number[]} anios ascendentes y sin repetir
 */

/** Devuelve `v` si es un número finito; si no, null. */
function numeroONull(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Normaliza un código sin lanzar: devuelve null si no es válido. */
function codigoSeguro(c) {
  try {
    return normalizarCodigo(c);
  } catch {
    return null;
  }
}

/** Años enteros, sin repetir, en orden ascendente. */
function normalizarAnios(anios) {
  if (!Array.isArray(anios)) return [];
  const set = new Set();
  for (const a of anios) {
    const n = typeof a === "string" ? Number(a) : a;
    if (Number.isInteger(n)) set.add(n);
  }
  return [...set].sort((x, y) => x - y);
}

/** Entradas válidas del catálogo: sin PM2.5, sin claves repetidas (gana la primera). */
function entradasCatalogo(kb) {
  const catalogo = kb?.series?.catalogo;
  if (!Array.isArray(catalogo)) return [];
  const vistas = new Set();
  const salida = [];
  for (const e of catalogo) {
    const clave = e?.clave;
    if (typeof clave !== "string" || clave === "" || ES_PM25.test(clave)) continue;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    salida.push(e);
  }
  return salida;
}

/** Capa del índice de priorización (año fijo 2022). */
function capaIndice(kb) {
  const fuente = kb?.indicadores?.indice_priorizacion?.fuente;
  return {
    id: ID_INDICE,
    tipo: "indice",
    nombre: NOMBRE_INDICE,
    unidad: UNIDAD_INDICE,
    fuente: typeof fuente === "string" ? fuente : "",
    anios: [ANIO_INDICE],
  };
}

/**
 * Construye las capas a partir del catálogo del KB (Requisitos 4.2, 6.1, 6.2, 6.3).
 * Los indicadores se agrupan por `dimension` ("salud" o "social"); otras dimensiones se omiten
 * porque el panel solo tiene esos dos grupos. `nombre`, `unidad` y `fuente` se copian tal cual.
 * @param {object} kb
 * @returns {{ indice: Capa, grupos: { salud: Capa[], social: Capa[] } }}
 */
export function construirCapas(kb) {
  const grupos = { salud: [], social: [] };
  for (const e of entradasCatalogo(kb)) {
    const dimension = e.dimension;
    if (dimension !== "salud" && dimension !== "social") continue;
    grupos[dimension].push({
      id: e.clave,
      tipo: "indicador",
      nombre: e.nombre,
      unidad: e.unidad,
      fuente: e.fuente,
      dimension,
      anios: normalizarAnios(e.anios),
    });
  }
  return { indice: capaIndice(kb), grupos };
}

/** Códigos normalizados de `series.territorios`, en el orden del KB. */
function codigosTerritorios(kb) {
  const territorios = kb?.series?.territorios;
  if (!territorios || typeof territorios !== "object") return [];
  const codigos = [];
  for (const c of Object.keys(territorios)) {
    const cod = codigoSeguro(c);
    if (cod !== null && !codigos.includes(cod)) codigos.push(cod);
  }
  return codigos;
}

/** Mapa cod normalizado -> registro del ranking. `comuna` se pasa a texto antes de cruzar (8.4). */
function rankingPorCodigo(kb) {
  const ranking = kb?.indicadores?.indice_priorizacion?.ranking;
  const mapa = new Map();
  if (!Array.isArray(ranking)) return mapa;
  for (const fila of ranking) {
    if (fila?.comuna === undefined || fila?.comuna === null) continue;
    const cod = codigoSeguro(String(fila.comuna));
    if (cod !== null && !mapa.has(cod)) mapa.set(cod, fila);
  }
  return mapa;
}

/** Mapa cod normalizado -> { anio: valor } de `series.datos[clave].valores`. */
function valoresPorCodigo(kb, clave) {
  const valores = kb?.series?.datos?.[clave]?.valores;
  const mapa = new Map();
  if (!valores || typeof valores !== "object") return mapa;
  for (const [c, porAnio] of Object.entries(valores)) {
    const cod = codigoSeguro(c);
    if (cod !== null && porAnio && typeof porAnio === "object" && !mapa.has(cod)) {
      mapa.set(cod, porAnio);
    }
  }
  return mapa;
}

/** Convierte `{ "2012": 1.5, ... }` en una serie ascendente con solo valores finitos. */
function serieDesdeObjeto(porAnio) {
  if (!porAnio || typeof porAnio !== "object") return [];
  const serie = [];
  for (const [a, v] of Object.entries(porAnio)) {
    const anio = Number(a);
    const valor = numeroONull(v);
    if (Number.isInteger(anio) && valor !== null) serie.push({ anio, valor });
  }
  return serie.sort((x, y) => x.anio - y.anio);
}

/**
 * Valor de cada territorio de `series.territorios` para la capa y el año (Requisitos 8.1, 8.4 a 8.7).
 * Indicador: `series.datos[clave].valores[cod][anio]`. Índice: campo `indice` del ranking,
 * cruzando `String(comuna)` con el código normalizado (el año del índice es siempre 2022).
 * Un territorio sin registro o con valor no numérico recibe null.
 * @param {object} kb
 * @param {Capa} capa
 * @param {number} anio
 * @returns {Map<string, number|null>}
 */
export function valoresPorTerritorio(kb, capa, anio) {
  const resultado = new Map();
  const codigos = codigosTerritorios(kb);
  if (capa?.tipo === "indice") {
    const ranking = rankingPorCodigo(kb);
    for (const cod of codigos) resultado.set(cod, numeroONull(ranking.get(cod)?.indice));
    return resultado;
  }
  const valores = valoresPorCodigo(kb, capa?.id);
  for (const cod of codigos) {
    resultado.set(cod, numeroONull(valores.get(cod)?.[String(anio)]));
  }
  return resultado;
}

/**
 * Serie histórica de un territorio, en orden ascendente de año (Requisito 11.3).
 * Para el índice es un único punto 2022 si el territorio está en el ranking.
 * @param {object} kb
 * @param {Capa} capa
 * @param {string|number} cod
 * @returns {Array<{anio: number, valor: number}>}
 */
export function serieTerritorio(kb, capa, cod) {
  const codigo = codigoSeguro(typeof cod === "number" ? cod : String(cod ?? ""));
  if (codigo === null) return [];
  if (capa?.tipo === "indice") {
    const valor = numeroONull(rankingPorCodigo(kb).get(codigo)?.indice);
    return valor === null ? [] : [{ anio: ANIO_INDICE, valor }];
  }
  return serieDesdeObjeto(valoresPorCodigo(kb, capa?.id).get(codigo));
}

/**
 * Registro del ranking del índice para un territorio, para la Ficha (Requisito 8.8).
 * Cruza `String(comuna)` con el código normalizado, igual que `valoresPorTerritorio`.
 * Devuelve `indice`, `tasa_mortalidad` y `tasa_suicidio` (null si no son números finitos),
 * o null si el código no es válido o el territorio no está en el ranking.
 * @param {object} kb
 * @param {string|number} cod
 * @returns {{indice: number|null, tasa_mortalidad: number|null, tasa_suicidio: number|null} | null}
 */
export function registroRanking(kb, cod) {
  const codigo = codigoSeguro(typeof cod === "number" ? cod : String(cod ?? ""));
  if (codigo === null) return null;
  const fila = rankingPorCodigo(kb).get(codigo);
  if (!fila) return null;
  return {
    indice: numeroONull(fila.indice),
    tasa_mortalidad: numeroONull(fila.tasa_mortalidad),
    tasa_suicidio: numeroONull(fila.tasa_suicidio),
  };
}

/**
 * Serie de Medellín (`series.datos[clave].ciudad`), ascendente. Devuelve null si no existe
 * o no tiene valores numéricos, y siempre para el índice (Requisitos 11.4 y 11.6).
 * @param {object} kb
 * @param {Capa} capa
 * @returns {Array<{anio: number, valor: number}> | null}
 */
export function serieCiudad(kb, capa) {
  if (capa?.tipo !== "indicador") return null;
  const serie = serieDesdeObjeto(kb?.series?.datos?.[capa.id]?.ciudad);
  return serie.length > 0 ? serie : null;
}

/**
 * Años que ofrece el selector para la capa (Requisito 9.1).
 * @param {Capa} capa
 * @returns {number[]}
 */
export function aniosDisponibles(capa) {
  if (capa?.tipo === "indice") return [ANIO_INDICE];
  return normalizarAnios(capa?.anios);
}

/**
 * Año que se activa al seleccionar la capa: el último de `anios`; 2022 para el índice
 * (Requisitos 6.6, 8.2, 9.3, 9.4). Devuelve null si la capa no tiene años.
 * @param {Capa} capa
 * @returns {number|null}
 */
export function anioPorDefecto(capa) {
  const anios = aniosDisponibles(capa);
  return anios.length > 0 ? anios[anios.length - 1] : null;
}

/**
 * Último año disponible si termina antes de 2022, para mostrarlo junto a la capa (Requisito 12.6).
 * @param {Capa} capa
 * @returns {number|null}
 */
export function etiquetaUltimoAnio(capa) {
  const ultimo = anioPorDefecto(capa);
  return ultimo !== null && ultimo < ANIO_MEDATA ? ultimo : null;
}

/**
 * Fuente de cada indicador del catálogo, para el aviso metodológico (Requisitos 12.5 y 14.1).
 * Sale de `series.catalogo`, no de `kb.fuentes`, que incluye SIATA (PM2.5).
 * @param {object} kb
 * @returns {Array<{clave: string, nombre: string, fuente: string}>}
 */
export function fuentes(kb) {
  return entradasCatalogo(kb).map((e) => ({
    clave: e.clave,
    nombre: e.nombre,
    fuente: e.fuente,
  }));
}
