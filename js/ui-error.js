// Banner de errores, indicador de carga, botón Reintentar y detección del entorno
// (MapLibre y WebGL). Requisitos 2.3, 2.4, 2.5, 5.1 a 5.7.
// Solo alterna `hidden`, `disabled` y clases; el texto se asigna con `textContent`.
import { ErrorKB } from "./kb.js";
import { ErrorGeo } from "./geo.js";

/** Mensajes de la sección Error Handling del diseño. */
export const MENSAJES = Object.freeze({
  descarga: "No se pudieron cargar los datos del KB.",
  invalido: "Los datos recibidos son inválidos.",
  geo: "No se pudieron cargar los límites territoriales.",
  maplibre: "No se pudo cargar la biblioteca del mapa.",
  webgl: "El mapa requiere WebGL, que este navegador o dispositivo no admite.",
  desconocido: "Ocurrió un error inesperado al cargar el geoportal.",
});

/** Nota que reemplaza al panel cuando no se puede mostrar el mapa (Requisito 2.5). */
export const NOTA_PANEL_SIN_MAPA =
  "Las capas no están disponibles porque el mapa no se puede mostrar en este navegador.";

/** Errores del entorno: recargar los datos no los resuelve, así que no hay Reintentar. */
const ERRORES_ENTORNO = new Set(["maplibre", "webgl"]);

/** "Falta la sección X en los datos." o "Faltan las secciones X, Y en los datos." (5.3). */
function mensajeSecciones(detalle) {
  const lista = (Array.isArray(detalle) ? detalle : [detalle])
    .filter((s) => s !== null && s !== undefined && String(s) !== "")
    .map(String);
  if (lista.length === 0) return "Faltan secciones requeridas en los datos.";
  if (lista.length === 1) return `Falta la sección ${lista[0]} en los datos.`;
  return `Faltan las secciones ${lista.join(", ")} en los datos.`;
}

/**
 * Traduce un error (ErrorKB, ErrorGeo o código "maplibre"/"webgl") al mensaje visible.
 * @param {unknown} error
 * @returns {string}
 */
export function mensajeDeError(error) {
  if (error === "maplibre" || error === "webgl") return MENSAJES[error];
  if (error instanceof ErrorGeo || error?.name === "ErrorGeo") return MENSAJES.geo;
  if (error instanceof ErrorKB || error?.name === "ErrorKB") {
    if (error.codigo === "descarga") return MENSAJES.descarga;
    if (error.codigo === "invalido") return MENSAJES.invalido;
    if (error.codigo === "seccion_ausente") return mensajeSecciones(error.detalle);
  }
  return MENSAJES.desconocido;
}

/** `true` si el script de MapLibre se cargó (no lo bloqueó el SRI ni la red). Requisito 2.3. */
export function detectarMapLibre(ventana = globalThis) {
  return typeof ventana?.maplibregl !== "undefined" && ventana.maplibregl !== null;
}

/**
 * Prueba de capacidad WebGL antes de crear el mapa (Requisito 2.4).
 * Crea un canvas fuera del documento y pide un contexto WebGL2 o WebGL.
 * Cualquier excepción cuenta como "no admitido".
 */
export function detectarWebGL(ventana = globalThis) {
  try {
    const doc = ventana?.document;
    if (!doc || typeof ventana.WebGLRenderingContext === "undefined") return false;
    const canvas = doc.createElement("canvas");
    if (typeof canvas.getContext !== "function") return false;
    const ctx = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(ctx);
  } catch {
    return false;
  }
}

/**
 * Comprueba MapLibre y luego WebGL.
 * @returns {{ ok: true, codigo: null } | { ok: false, codigo: "maplibre" | "webgl" }}
 */
export function comprobarEntorno(ventana = globalThis) {
  if (!detectarMapLibre(ventana)) return { ok: false, codigo: "maplibre" };
  if (!detectarWebGL(ventana)) return { ok: false, codigo: "webgl" };
  return { ok: true, codigo: null };
}

/**
 * Controlador del banner de errores y del indicador de carga.
 * @param {{ documento?: Document, onReintentar?: () => unknown }} [opciones]
 *   `onReintentar` repite las cargas del KB y del GeoJSON; si devuelve una promesa,
 *   el botón queda deshabilitado hasta que se resuelva.
 */
export function crearUiError({ documento = globalThis.document, onReintentar = null } = {}) {
  const banner = documento.getElementById("error-banner");
  const mensaje = documento.getElementById("error-mensaje");
  const boton = documento.getElementById("error-reintentar");
  const carga = documento.getElementById("estado-carga");
  const mapa = documento.getElementById("mapa");
  const panel = documento.getElementById("panel-capas");

  let reintentando = false;

  async function alReintentar() {
    if (reintentando || typeof onReintentar !== "function") return;
    reintentando = true;
    boton.disabled = true;
    try {
      await onReintentar();
    } catch {
      // El llamador informa los fallos con mostrarError; aquí solo se libera el botón.
    } finally {
      reintentando = false;
      boton.disabled = false;
    }
  }
  boton?.addEventListener("click", alReintentar);

  /** Muestra el indicador de carga y oculta el banner (Requisito 5.7). */
  function mostrarCarga() {
    if (carga) carga.hidden = false;
    if (banner) banner.hidden = true;
  }

  function ocultarCarga() {
    if (carga) carga.hidden = true;
  }

  /**
   * Muestra el mensaje del error y oculta el indicador de carga (5.1 a 5.6).
   * El botón Reintentar solo aparece en fallos de carga de datos (5.4).
   */
  function mostrarError(error) {
    ocultarCarga();
    mensaje.textContent = mensajeDeError(error);
    const esEntorno = ERRORES_ENTORNO.has(error);
    boton.hidden = esEntorno || typeof onReintentar !== "function";
    banner.hidden = false;
  }

  function ocultarError() {
    banner.hidden = true;
    mensaje.textContent = "";
  }

  /**
   * Sin MapLibre o sin WebGL: no se crea el mapa, se marca #mapa con `.sin-mapa`
   * y el panel se vacía y se reemplaza por una nota (Requisitos 2.4 y 2.5).
   * @param {"maplibre"|"webgl"} codigo
   */
  function marcarSinMapa(codigo) {
    mostrarError(codigo);
    mapa?.classList.add("sin-mapa");
    if (!panel) return;
    for (const hijo of panel.children) {
      if (!hijo.classList.contains("panel-nota")) hijo.hidden = true;
    }
    documento.getElementById("panel-contenido")?.replaceChildren();
    let nota = panel.querySelector(".panel-nota");
    if (!nota) {
      nota = documento.createElement("p");
      nota.className = "panel-nota";
      panel.append(nota);
    }
    nota.textContent = NOTA_PANEL_SIN_MAPA;
  }

  function destruir() {
    boton?.removeEventListener("click", alReintentar);
  }

  return { mostrarCarga, ocultarCarga, mostrarError, ocultarError, marcarSinMapa, destruir };
}
