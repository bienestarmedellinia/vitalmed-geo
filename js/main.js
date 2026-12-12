// Punto de entrada del Geoportal. Integra la carga de datos, el estado y la interfaz.
// Requisitos 2.3 a 2.5, 4.1, 4.3, 4.5, 5.1 a 5.7, 6.6, 7.4, 15.1 y 15.2.
//
// Flujo (design.md, "Flujo de arranque"):
// 1. El aviso metodológico se monta primero, para que funcione antes de cargar (12.3).
// 2. Se comprueban MapLibre y WebGL. Si falta alguno no se crea el mapa ni se descarga nada,
//    y el panel queda reemplazado por una nota (2.3, 2.4, 2.5).
// 3. Se descargan el KB y el GeoJSON en paralelo, una sola vez por carga (15.1).
// 4. Con ambos válidos se crea el mapa (una sola vez) y se inicia el estado con la capa por
//    defecto: índice de priorización 2022 (6.6).
// 5. Cada cambio de capa o año recalcula colores y leyenda sin descargas (7.4, 15.2).
// 6. Si falla una descarga, se informa el error, no se pinta coropleta (5.5) y Reintentar
//    repite las dos descargas sin crear otro mapa ni duplicar oyentes (5.4).
import { PALETA, COLOR_SIN_DATO } from "./config.js";
import { cargarKB } from "./kb.js";
import { cargarGeo } from "./geo.js";
import { crearStore } from "./store.js";
import { valoresPorTerritorio } from "./model.js";
import { calcularCortes, construirLeyenda } from "./classify.js";
import { crearMapa, coloresPorTerritorio, medirReserva } from "./map.js";
import { renderizarLeyenda } from "./ui-legend.js";
import { crearPanel } from "./ui-panel.js";
import { montarFicha, nombreTerritorio } from "./ui-ficha.js";
import { crearUiAviso } from "./ui-aviso.js";
import { crearUiError, comprobarEntorno } from "./ui-error.js";
import { formatearValor } from "./format.js";

/** Valor formateado en es-CO con 2 decimales y su unidad, o "Sin dato" (Requisito 16). */
export { formatearValor };

/** Menor valor numérico finito, o undefined si no hay ninguno. */
function minimoValido(valores) {
  let minimo;
  for (const v of valores) {
    if (typeof v === "number" && Number.isFinite(v) && (minimo === undefined || v < minimo)) minimo = v;
  }
  return minimo;
}

/**
 * Arranca la aplicación sobre el documento de index.html.
 *
 * @param {object} [opciones]
 * @param {Window} [opciones.ventana] ventana del navegador (o de jsdom en pruebas)
 * @param {Document} [opciones.documento]
 * @param {typeof fetch} [opciones.fetchImpl] se usa para las dos descargas
 * @param {object} [opciones.maplibregl] biblioteca MapLibre; por defecto `ventana.maplibregl`
 * @param {ReturnType<typeof crearStore>} [opciones.store] almacén; por defecto uno nuevo
 * @returns {{
 *   store: ReturnType<typeof crearStore>,
 *   listo: Promise<boolean>,
 *   cargar: () => Promise<boolean>,
 *   ultimaCarga: () => Promise<boolean>,
 *   obtenerMapa: () => ReturnType<typeof crearMapa> | null,
 *   destruir: () => void,
 * }}
 */
export function iniciarApp({
  ventana = globalThis.window,
  documento = ventana?.document ?? globalThis.document,
  fetchImpl = (...args) => ventana.fetch(...args),
  maplibregl = ventana?.maplibregl,
  store = crearStore(),
} = {}) {
  const contenedorMapa = documento.getElementById("mapa");
  const rotulo = documento.getElementById("mapa-rotulo");
  const contenedorLeyenda = documento.getElementById("leyenda");

  // El aviso no depende de los datos: se monta antes de cualquier descarga (12.3).
  const aviso = crearUiAviso({ documento, kb: null });

  let vistaMapa = null;
  let generacion = 0;
  let cargaActual = Promise.resolve(false);
  /** Valores y unidad de la capa vigente, para el rótulo de hover. */
  let valoresVigentes = new Map();
  let unidadVigente = "";
  /** Claves de lo último pintado, para no repintar si solo cambia el territorio. */
  let pintado = null;

  const uiError = crearUiError({ documento, onReintentar: () => cargar() });

  // MapLibre y WebGL (2.3, 2.4). `comprobarEntorno` lee `maplibregl` de la ventana que recibe,
  // así que se le pasa el que se usará realmente.
  const entorno = comprobarEntorno({
    maplibregl,
    document: documento,
    WebGLRenderingContext: ventana?.WebGLRenderingContext,
  });
  if (!entorno.ok) {
    // Sin mapa no se descargan datos ni se montan controles que no harían nada (2.5).
    uiError.marcarSinMapa(entorno.codigo);
    return {
      store,
      listo: Promise.resolve(false),
      cargar: () => Promise.resolve(false),
      ultimaCarga: () => Promise.resolve(false),
      obtenerMapa: () => null,
      destruir() {
        aviso.destruir();
        uiError.destruir();
      },
    };
  }

  const panel = crearPanel({ store, documento, ventana });
  // Al cerrar con el botón o Escape, el foco vuelve al selector "Territorio" (se crea al
  // cargar el KB, por eso se resuelve de forma perezosa). Sin selector, va al botón del panel;
  // si el panel está colapsado, montarFicha lleva el foco a ese botón (11.17, 11.18).
  const ficha = montarFicha({
    store,
    documento,
    focoAlCerrar: () => panel.selectorTerritorio() ?? panel.botonAlternar(),
  });

  /** Quita la coropleta y la leyenda (5.5). */
  function limpiarCoropleta() {
    pintado = null;
    valoresVigentes = new Map();
    unidadVigente = "";
    vistaMapa?.aplicarColores(new Map());
    if (contenedorLeyenda) renderizarLeyenda(contenedorLeyenda, null, { documento });
  }

  /** Recalcula colores y leyenda de la capa y el año activos, sin descargas (7.4, 15.2). */
  function actualizarCoropleta(estado) {
    if (estado.fase !== "listo" || estado.kb === null) {
      if (pintado !== null || valoresVigentes.size > 0) limpiarCoropleta();
      return;
    }
    const capa = store.capaActiva();
    if (capa === null) {
      limpiarCoropleta();
      return;
    }
    const claves = [estado.kb, capa.id, estado.anio];
    if (pintado && claves.every((v, i) => v === pintado[i])) return;
    pintado = claves;

    const valores = valoresPorTerritorio(estado.kb, capa, estado.anio);
    valoresVigentes = valores;
    unidadVigente = capa.unidad;
    vistaMapa?.aplicarColores(coloresPorTerritorio(valores, PALETA, COLOR_SIN_DATO));

    const lista = [...valores.values()];
    const cortes = calcularCortes(lista);
    const leyenda = construirLeyenda(capa, estado.anio, cortes, PALETA, COLOR_SIN_DATO, minimoValido(lista));
    if (contenedorLeyenda) renderizarLeyenda(contenedorLeyenda, leyenda, { documento });
  }

  /** Nombre y valor del territorio bajo el puntero (7.9). */
  function textoRotulo(cod) {
    const { kb, geo } = store.obtenerEstado();
    return {
      nombre: nombreTerritorio(geo, kb, cod),
      valor: formatearValor(valoresVigentes.get(cod) ?? null, unidadVigente),
    };
  }

  // Un único suscriptor para toda la vida de la app: Reintentar no lo duplica.
  const bajaCoropleta = store.suscribir(actualizarCoropleta);

  /**
   * Descarga el KB y el GeoJSON en paralelo (exactamente 2 llamadas a fetch) y, si ambos
   * son válidos, crea el mapa la primera vez e inicia el estado.
   * @returns {Promise<boolean>} true si la carga terminó bien
   */
  async function ejecutarCarga() {
    const propia = ++generacion;
    uiError.ocultarError();
    uiError.mostrarCarga();
    store.establecerFase("cargando");
    let kb;
    let geo;
    try {
      // El primer fallo se informa; los errores del KB y del GeoJSON tienen mensajes distintos (5.6).
      [kb, geo] = await Promise.all([cargarKB(fetchImpl), cargarGeo(fetchImpl)]);
    } catch (error) {
      if (propia !== generacion) return false;
      store.establecerFase("error");
      limpiarCoropleta();
      uiError.mostrarError(error);
      return false;
    }
    if (propia !== generacion) return false;

    try {
      // El mapa se crea una sola vez; los reintentos reutilizan el existente.
      if (vistaMapa === null) {
        vistaMapa = crearMapa({
          maplibregl,
          contenedor: contenedorMapa,
          rotulo,
          geo,
          alClicTerritorio: (cod) => store.seleccionarTerritorio(cod),
          textoRotulo,
          ventana,
          medirReserva: () => medirReserva(documento, ventana),
        });
      }
    } catch {
      store.establecerFase("error");
      limpiarCoropleta();
      uiError.mostrarError("maplibre");
      return false;
    }

    // `geo` trae `properties.cod` normalizado (4.5) y `valoresPorTerritorio` recorre los
    // códigos de `series.territorios` (4.3): el cruce se hace por ese código común.
    store.iniciar(kb, geo);
    aviso.actualizarFuentes(kb);
    uiError.ocultarCarga();
    return true;
  }

  function cargar() {
    cargaActual = ejecutarCarga();
    return cargaActual;
  }

  const listo = cargar();

  return {
    store,
    listo,
    cargar,
    ultimaCarga: () => cargaActual,
    obtenerMapa: () => vistaMapa,
    destruir() {
      generacion++;
      bajaCoropleta();
      ficha.destruir();
      panel.destruir();
      aviso.destruir();
      uiError.destruir();
      vistaMapa?.destruir();
      vistaMapa = null;
    },
  };
}

/** Arranque automático solo en el navegador (en Node no hay `window`). */
function arrancarEnNavegador() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.document !== document) return;
  const arrancar = () => iniciarApp({ ventana: window, documento: document });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancar, { once: true });
  } else {
    arrancar();
  }
}

arrancarEnNavegador();
