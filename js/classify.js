// Clasificación de valores en clases de color para la coropleta. Módulo ES nativo, sin DOM.
// Requisitos 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, 10.1, 10.2, 10.3, 10.5, 10.6 a 10.9.

import { formatearNumero } from "./format.js";

/** Número máximo de clases (tamaño de la paleta viridis). */
const MAX_CLASES = 5;

/** Probabilidades de los cuantiles intermedios. El último corte es siempre el máximo. */
const PROBABILIDADES = [0.2, 0.4, 0.6, 0.8];

/** @param {unknown} v */
function esValido(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Valores no nulos y finitos, ordenados de forma ascendente.
 * @param {Iterable<unknown>} valores
 * @returns {number[]}
 */
function validosOrdenados(valores) {
  return Array.from(valores ?? [], (v) => v)
    .filter(esValido)
    .sort((a, b) => a - b);
}

/**
 * Calcula los límites superiores de cada clase. La clase `i` contiene los valores
 * en `(cortes[i-1], cortes[i]]` y la primera, los valores `<= cortes[0]`.
 *
 * - Se ignoran `null`, `undefined`, `NaN` e infinitos.
 * - Con `d <= 5` valores distintos, una clase por valor distinto (una sola si todos son iguales).
 * - Con `d > 5`, cuantiles de rango más cercano sin interpolación (`v[ceil(p·n) − 1]`)
 *   para p = 0,2; 0,4; 0,6; 0,8, más el máximo. Se deduplican, por lo que cada corte
 *   es un valor del arreglo y ninguna clase queda vacía. Si queda un solo corte, se agrega
 *   el mayor valor distinto menor que el máximo (al menos 2 clases).
 *
 * @param {Iterable<number|null|undefined>} valores
 * @returns {number[]} cortes estrictamente crecientes; vacío si no hay valores válidos
 */
export function calcularCortes(valores) {
  const v = validosOrdenados(valores);
  const n = v.length;
  if (n === 0) return [];

  const distintos = [...new Set(v)];
  if (distintos.length <= MAX_CLASES) return distintos;

  const candidatos = PROBABILIDADES.map((p) => v[Math.max(0, Math.ceil(p * n) - 1)]);
  candidatos.push(v[n - 1]);
  const cortes = [...new Set(candidatos)].sort((a, b) => a - b);

  if (cortes.length === 1) {
    // Todos los cuantiles coinciden con el máximo: el penúltimo valor distinto da la segunda clase.
    cortes.unshift(distintos[distintos.length - 2]);
  }
  return cortes;
}

/**
 * Índice de clase de un valor: el primer `i` con `valor <= cortes[i]`.
 * Un valor mayor que el último corte cae en la última clase.
 * @param {number} valor
 * @param {number[]} cortes
 * @returns {number} entre 0 y cortes.length − 1, o −1 si no hay cortes o el valor no es válido
 */
export function clasePara(valor, cortes) {
  if (!esValido(valor) || !Array.isArray(cortes) || cortes.length === 0) return -1;
  for (let i = 0; i < cortes.length; i++) {
    if (valor <= cortes[i]) return i;
  }
  return cortes.length - 1;
}

/**
 * Colores de la paleta para `k` clases, tomados en posiciones equidistantes para conservar
 * el contraste cuando hay menos clases que colores. Con una clase se usa el color central.
 * @param {number} k
 * @param {readonly string[]} paleta
 * @returns {string[]}
 */
function coloresClases(k, paleta) {
  const m = paleta.length;
  if (k <= 0 || m === 0) return [];
  if (k === 1) return [paleta[Math.floor((m - 1) / 2)]];
  if (k >= m) return paleta.slice(0, m);
  return Array.from({ length: k }, (_, i) => paleta[Math.round((i * (m - 1)) / (k - 1))]);
}

/**
 * Color de un valor. Los valores nulos, ausentes o no finitos reciben el color neutro.
 * @param {number|null|undefined} valor
 * @param {number[]} cortes
 * @param {readonly string[]} paleta
 * @param {string} neutro
 * @returns {string}
 */
export function colorPara(valor, cortes, paleta, neutro) {
  const i = clasePara(/** @type {number} */ (valor), cortes);
  if (i < 0) return neutro;
  return coloresClases(cortes.length, paleta)[i] ?? neutro;
}

/**
 * Texto de la clase `indice` de la leyenda (requisitos 10.6 a 10.9). Las clases son
 * intervalos (a, b]: cada límite aparece incluido ("≤ b" o "– b") en una sola clase.
 *
 * - Una sola clase: solo su valor único, `f(cortes[0])`.
 * - Primera clase con 2 o más: `"≤ " + f(cortes[0])`.
 * - Clase `i ≥ 1`: `"> " + f(cortes[i−1]) + " – " + f(cortes[i])`.
 *
 * `f` es `formatearNumero` de format.js (2 decimales, es-CO).
 * @param {number} indice
 * @param {number[]} cortes
 * @returns {string} "" si el índice está fuera de rango o no hay cortes
 */
export function etiquetaClase(indice, cortes) {
  if (!Array.isArray(cortes) || !Number.isInteger(indice)) return "";
  if (indice < 0 || indice >= cortes.length) return "";
  if (cortes.length === 1) return formatearNumero(cortes[0]);
  if (indice === 0) return `≤ ${formatearNumero(cortes[0])}`;
  return `> ${formatearNumero(cortes[indice - 1])} – ${formatearNumero(cortes[indice])}`;
}

/**
 * Leyenda de la capa activa: nombre, unidad, año, fuente, clases con color, rango y
 * etiqueta, y la entrada "Sin dato".
 *
 * Los rangos son contiguos: la clase `i` va de `cortes[i-1]` a `cortes[i]`. La primera clase
 * empieza en `minimo` cuando se indica (el menor valor válido de la capa en el año); si no,
 * en `cortes[0]`. `etiqueta` es `etiquetaClase(i, cortes)`, lista para pintar.
 *
 * @param {{nombre: string, unidad: string, fuente: string}} capa
 * @param {number} anio
 * @param {number[]} cortes
 * @param {readonly string[]} paleta
 * @param {string} neutro
 * @param {number} [minimo]
 * @returns {{nombre: string, unidad: string, anio: number, fuente: string,
 *   clases: Array<{color: string, desde: number, hasta: number, etiqueta: string}>,
 *   sinDato: {color: string, etiqueta: "Sin dato"}}}
 */
export function construirLeyenda(capa, anio, cortes, paleta, neutro, minimo) {
  const lista = Array.isArray(cortes) ? cortes : [];
  const colores = coloresClases(lista.length, paleta);
  const inicio = esValido(minimo) && lista.length > 0 ? Math.min(minimo, lista[0]) : lista[0];
  return {
    nombre: capa?.nombre ?? "",
    unidad: capa?.unidad ?? "",
    anio,
    fuente: capa?.fuente ?? "",
    clases: lista.map((hasta, i) => ({
      color: colores[i],
      desde: i === 0 ? inicio : lista[i - 1],
      hasta,
      etiqueta: etiquetaClase(i, lista),
    })),
    sinDato: { color: neutro, etiqueta: "Sin dato" },
  };
}
