// Cargador del KB publicado por `vitalmed`. Módulo ES nativo, sin build.
// No lee `indicadores.pm25_siata` en ningún punto (Requisitos 4.6 y 14.2).
import { KB_URL, KB_TIMEOUT_MS } from "./config.js";

/** Rutas que el KB debe tener (Requisito 4.4). El orden es el de `faltantes`. */
export const SECCIONES_REQUERIDAS = Object.freeze([
  "series.territorios",
  "series.catalogo",
  "series.datos",
  "indicadores.indice_priorizacion.ranking",
]);

/**
 * Error de carga del KB.
 * `codigo`: "descarga" | "invalido" | "seccion_ausente".
 * `detalle`: causa (texto) o, para "seccion_ausente", la lista de rutas ausentes.
 */
export class ErrorKB extends Error {
  constructor(codigo, detalle = null, opciones) {
    super(mensajePara(codigo, detalle), opciones);
    this.name = "ErrorKB";
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

function mensajePara(codigo, detalle) {
  if (codigo === "descarga") return "No se pudieron cargar los datos del KB.";
  if (codigo === "invalido") return "Los datos recibidos del KB son inválidos.";
  if (codigo === "seccion_ausente") {
    const lista = Array.isArray(detalle) ? detalle.join(", ") : String(detalle);
    return `Al KB le faltan secciones requeridas: ${lista}.`;
  }
  return "Error al cargar el KB.";
}

/** Recorre solo la ruta pedida; nunca enumera ni toca otras claves del KB. */
function existeRuta(obj, ruta) {
  let actual = obj;
  for (const clave of ruta.split(".")) {
    if (actual === null || typeof actual !== "object" || !Object.hasOwn(actual, clave)) {
      return false;
    }
    actual = actual[clave];
  }
  return actual !== null && actual !== undefined;
}

/**
 * Verifica las secciones requeridas (Requisitos 4.4 y 5.3).
 * Acepta cualquier valor (incluido `null` o un número) sin lanzar.
 * @returns {{ ok: boolean, faltantes: string[] }}
 */
export function validarKB(kb) {
  const faltantes = SECCIONES_REQUERIDAS.filter((ruta) => !existeRuta(kb, ruta));
  return { ok: faltantes.length === 0, faltantes };
}

/**
 * Descarga, interpreta y valida el KB (Requisitos 4.1, 5.1, 5.2, 5.3).
 * `fetchImpl` y `timeoutMs` se pueden inyectar para pruebas con fetch simulado
 * y temporizadores falsos. El plazo cubre la respuesta y la lectura del cuerpo,
 * y vence aunque el `fetchImpl` simulado ignore la señal de aborto.
 * @returns {Promise<object>} el KB validado
 * @throws {ErrorKB}
 */
export async function cargarKB(
  fetchImpl = globalThis.fetch,
  { timeoutMs = KB_TIMEOUT_MS, url = KB_URL } = {},
) {
  const controlador = new AbortController();
  let temporizador;
  const plazo = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => {
      controlador.abort();
      rechazar(new ErrorKB("descarga", `sin respuesta en ${timeoutMs} ms`));
    }, timeoutMs);
  });

  let texto;
  try {
    texto = await Promise.race([leerCuerpo(fetchImpl, url, controlador.signal), plazo]);
  } finally {
    clearTimeout(temporizador);
  }

  let kb;
  try {
    kb = JSON.parse(texto);
  } catch (causa) {
    throw new ErrorKB("invalido", "el cuerpo no es JSON válido", { cause: causa });
  }

  const { ok, faltantes } = validarKB(kb);
  if (!ok) throw new ErrorKB("seccion_ausente", faltantes);
  return kb;
}

/** Error de red, HTTP no exitoso, aborto o fallo al leer el cuerpo → "descarga". */
async function leerCuerpo(fetchImpl, url, signal) {
  let respuesta;
  try {
    respuesta = await fetchImpl(url, { signal, cache: "no-cache" });
  } catch (causa) {
    throw new ErrorKB("descarga", "error de red o descarga abortada", { cause: causa });
  }
  if (!respuesta || !respuesta.ok) {
    throw new ErrorKB("descarga", `HTTP ${respuesta?.status ?? "sin respuesta"}`);
  }
  try {
    return await respuesta.text();
  } catch (causa) {
    throw new ErrorKB("descarga", "fallo al leer el cuerpo", { cause: causa });
  }
}
