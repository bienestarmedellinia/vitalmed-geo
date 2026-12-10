// Estado único del Geoportal: capa activa, año activo, territorio seleccionado y datos cargados.
// Módulo puro: no toca el DOM ni MapLibre, y ninguna acción descarga datos (Requisito 15.2).
// Los suscriptores se notifican de forma síncrona tras cada cambio aceptado.
import { normalizarCodigo } from "./geo.js";
import { ID_INDICE, construirCapas, anioPorDefecto, aniosDisponibles } from "./model.js";

/**
 * @typedef {import("./model.js").Capa} Capa
 * @typedef {"cargando"|"listo"|"error"} Fase
 * @typedef {Object} Estado
 * @property {string|null} capaId única capa activa (Requisito 6.5)
 * @property {number|null} anio año activo
 * @property {string|null} territorioSeleccionado código normalizado o null
 * @property {object|null} kb
 * @property {object|null} geo
 * @property {Fase} fase
 */

/** Normaliza un código sin lanzar: devuelve null si no es válido. */
function codigoSeguro(c) {
  try {
    return normalizarCodigo(c);
  } catch {
    return null;
  }
}

/** Índice id -> Capa con el índice y todos los indicadores de los grupos. */
function indexarCapas(kb) {
  const { indice, grupos } = construirCapas(kb);
  const mapa = new Map([[indice.id, indice]]);
  for (const capa of [...grupos.salud, ...grupos.social]) mapa.set(capa.id, capa);
  return mapa;
}

/**
 * Crea un almacén de estado independiente.
 * @returns {{
 *   obtenerEstado: () => Readonly<Estado>,
 *   suscribir: (fn: (estado: Readonly<Estado>) => void) => () => void,
 *   iniciar: (kb: object, geo: object) => void,
 *   establecerFase: (fase: Fase) => void,
 *   seleccionarCapa: (id: string) => boolean,
 *   seleccionarAnio: (anio: number) => boolean,
 *   seleccionarTerritorio: (cod: string|number|null) => boolean,
 *   capaActiva: () => Capa|null,
 *   aniosSelector: () => number[],
 *   anioBloqueado: () => boolean,
 * }}
 */
export function crearStore() {
  /** @type {Estado} */
  let estado = Object.freeze({
    capaId: null,
    anio: null,
    territorioSeleccionado: null,
    kb: null,
    geo: null,
    fase: "cargando",
  });
  /** @type {Map<string, Capa>} */
  let capas = new Map();
  const suscriptores = new Set();

  function actualizar(cambios) {
    estado = Object.freeze({ ...estado, ...cambios });
    for (const fn of [...suscriptores]) fn(estado);
  }

  function capaActiva() {
    return estado.capaId === null ? null : capas.get(estado.capaId) ?? null;
  }

  return {
    obtenerEstado: () => estado,

    /** Registra un suscriptor y devuelve la función para darlo de baja. */
    suscribir(fn) {
      suscriptores.add(fn);
      return () => suscriptores.delete(fn);
    },

    /**
     * Guarda los datos ya descargados y activa la capa por defecto: índice de priorización
     * con año 2022 (Requisito 6.6). No descarga nada.
     */
    iniciar(kb, geo) {
      capas = indexarCapas(kb);
      const indice = capas.get(ID_INDICE);
      actualizar({
        kb,
        geo,
        fase: "listo",
        capaId: ID_INDICE,
        anio: anioPorDefecto(indice),
        territorioSeleccionado: null,
      });
    },

    /** Cambia la fase de carga. Con "cargando" o "error" se descartan los datos y la selección (5.5). */
    establecerFase(fase) {
      if (fase === "listo") {
        if (estado.kb === null) return;
        actualizar({ fase });
        return;
      }
      if (fase !== "cargando" && fase !== "error") return;
      capas = new Map();
      actualizar({ fase, kb: null, geo: null, capaId: null, anio: null, territorioSeleccionado: null });
    },

    /**
     * Activa la capa `id` y fija el año en su último año disponible; 2022 para el índice
     * (Requisitos 6.4, 6.5, 8.2, 9.3, 9.4). Conserva el territorio seleccionado para que la
     * Ficha abierta se actualice a la nueva capa (11.9). Ignora ids desconocidos.
     * @returns {boolean} true si se aplicó
     */
    seleccionarCapa(id) {
      const capa = capas.get(id);
      if (estado.fase !== "listo" || capa === undefined) return false;
      actualizar({ capaId: capa.id, anio: anioPorDefecto(capa) });
      return true;
    },

    /**
     * Cambia el año activo (Requisito 9.2). Se ignora si la capa activa es el índice,
     * cuyo año está bloqueado en 2022 (8.3), o si el año no está en los `anios` de la capa.
     * @returns {boolean} true si se aplicó
     */
    seleccionarAnio(anio) {
      const capa = capaActiva();
      if (estado.fase !== "listo" || capa === null || capa.tipo === "indice") return false;
      const n = typeof anio === "string" ? Number(anio) : anio;
      if (!aniosDisponibles(capa).includes(n)) return false;
      actualizar({ anio: n });
      return true;
    },

    /**
     * Selecciona un territorio (abre la Ficha) o lo deselecciona con null (cierra la Ficha).
     * El código se normaliza ("01" -> "1"). Códigos inválidos se ignoran.
     * @returns {boolean} true si se aplicó
     */
    seleccionarTerritorio(cod) {
      if (cod === null || cod === undefined) {
        actualizar({ territorioSeleccionado: null });
        return true;
      }
      const codigo = codigoSeguro(cod);
      if (estado.fase !== "listo" || codigo === null) return false;
      actualizar({ territorioSeleccionado: codigo });
      return true;
    },

    capaActiva,

    /** Años que ofrece el selector para la capa activa (Requisito 9.1). */
    aniosSelector() {
      const capa = capaActiva();
      return capa === null ? [] : aniosDisponibles(capa);
    },

    /** true cuando el selector de año debe mostrarse deshabilitado (índice, Requisito 8.3). */
    anioBloqueado() {
      return capaActiva()?.tipo === "indice";
    },
  };
}

/** Almacén único de la aplicación. */
export const store = crearStore();
export const obtenerEstado = store.obtenerEstado;
export const suscribir = store.suscribir;
export const iniciar = store.iniciar;
export const establecerFase = store.establecerFase;
export const seleccionarCapa = store.seleccionarCapa;
export const seleccionarAnio = store.seleccionarAnio;
export const seleccionarTerritorio = store.seleccionarTerritorio;
export const capaActiva = store.capaActiva;
export const aniosSelector = store.aniosSelector;
export const anioBloqueado = store.anioBloqueado;
