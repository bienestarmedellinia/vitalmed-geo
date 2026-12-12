// Mapa MapLibre: mapa base CARTO, coropleta por feature-state, encuadre, hover y clic.
// Requisitos 3.1 a 3.5, 7.1, 7.2, 7.4, 7.6, 7.9, 11.1 y 11.8.
//
// `maplibregl` se recibe como parámetro (en el navegador es el global del script clásico)
// para poder probar el módulo en Node con un doble. El módulo no conoce el store: avisa los
// clics por `alClicTerritorio` y recibe los colores ya calculados en `aplicarColores`.
import { TILES_CARTO_FONDO, TILES_CARTO_NOMBRES, PALETA, COLOR_SIN_DATO } from "./config.js";
import { calcularBbox } from "./geo.js";
import { calcularCortes, colorPara } from "./classify.js";

/** Identificadores de fuentes y capas del estilo. */
export const ID_FUENTE_FONDO = "carto-fondo";
export const ID_FUENTE_NOMBRES = "carto-nombres";
export const ID_CAPA_FONDO = "mapa-base";
export const ID_CAPA_NOMBRES = "mapa-nombres";
export const ID_FUENTE_TERRITORIOS = "territorios";
export const ID_CAPA_RELLENO = "territorios-relleno";
export const ID_CAPA_CONTORNO = "territorios-contorno";

/**
 * Atribución del mapa base (Requisito 3.5). Es una cadena constante del código, no del KB;
 * MapLibre la inserta como HTML para que los enlaces funcionen.
 */
export const ATRIBUCION_CARTO =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors ' +
  '© <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>';

/** Margen en píxeles del encuadre inicial (Requisito 3.3). */
export const PADDING_ENCUADRE = 24;

/** Ancho del mapa por debajo del cual el panel y la Ficha ya no se reservan (diseño móvil, ver css/app.css). */
export const ANCHO_MAPA_MOVIL = 768;
/** Fracción máxima del ancho del mapa que pueden ocupar los márgenes laterales del encuadre. */
const FRACCION_MAXIMA_LATERAL = 0.7;
/**
 * Margen del encuadre que deja libres el panel de capas (izquierda) y la Ficha (derecha).
 * Con el mapa estrecho (diseño móvil) o si los márgenes se comerían el mapa, se usa solo `base`.
 * @param {{anchoMapa: number, anchoPanel?: number, anchoFicha?: number, base?: number}} p
 * @returns {{top: number, bottom: number, left: number, right: number}}
 */
export function calcularPaddingEncuadre({ anchoMapa, anchoPanel = 0, anchoFicha = 0, base = PADDING_ENCUADRE }) {
  const uniforme = { top: base, bottom: base, left: base, right: base };
  if (!(anchoMapa >= ANCHO_MAPA_MOVIL)) return uniforme;
  const left = base + Math.max(0, anchoPanel);
  const right = base + Math.max(0, anchoFicha);
  if (left + right > anchoMapa * FRACCION_MAXIMA_LATERAL) return uniforme;
  return { top: base, bottom: base, left, right };
}
/** Convierte "20rem" o "320px" a píxeles; 0 si no se entiende. */
function aPixeles(valor, pxPorRem) {
  const m = /^\s*(-?\d*\.?\d+)(rem|px)\s*$/.exec(String(valor ?? ""));
  if (!m) return 0;
  return m[2] === "rem" ? Number(m[1]) * pxPorRem : Number(m[1]);
}
/**
 * Anchos que ocupan el panel de capas y la Ficha, leídos de `--ancho-panel` y `--ancho-ficha`
 * (css/app.css). La Ficha se reserva aunque esté cerrada, porque el encuadre inicial ocurre
 * antes de abrirla. Con el panel plegado solo queda su botón, que no se reserva.
 * @param {Document} documento
 * @param {Window} [ventana]
 * @returns {{anchoPanel: number, anchoFicha: number}}
 */
export function medirReserva(documento, ventana = documento?.defaultView) {
  const raiz = documento?.documentElement;
  if (!raiz || !ventana?.getComputedStyle) return { anchoPanel: 0, anchoFicha: 0 };
  const estilo = ventana.getComputedStyle(raiz);
  const pxPorRem = parseFloat(estilo.fontSize) || 16;
  const plegado = documento.getElementById("panel-alternar")?.getAttribute("aria-expanded") === "false";
  return {
    anchoPanel: plegado ? 0 : aPixeles(estilo.getPropertyValue("--ancho-panel"), pxPorRem),
    anchoFicha: aPixeles(estilo.getPropertyValue("--ancho-ficha"), pxPorRem),
  };
}
/** Distancia en píxeles entre el puntero y el rótulo. */
const DESPLAZAMIENTO_ROTULO = 14;

/**
 * Estilo MapLibre con dos fuentes raster CARTO: el fondo sin nombres y los nombres solos,
 * que quedan encima de la coropleta (Requisitos 3.2, 3.7). Las 4 URLs se listan porque
 * MapLibre no admite `{a-d}` ni `{r}`. Los nombres vienen dibujados en la tesela, así que no
 * hay capas `symbol` ni se piden glifos. La atribución va solo en el fondo para no repetirla
 * (Requisito 3.5).
 * @returns {object}
 */
export function crearEstilo() {
  return {
    version: 8,
    sources: {
      [ID_FUENTE_FONDO]: {
        type: "raster",
        tiles: [...TILES_CARTO_FONDO],
        tileSize: 256,
        attribution: ATRIBUCION_CARTO,
      },
      [ID_FUENTE_NOMBRES]: {
        type: "raster",
        tiles: [...TILES_CARTO_NOMBRES],
        tileSize: 256,
      },
    },
    layers: [
      { id: ID_CAPA_FONDO, type: "raster", source: ID_FUENTE_FONDO },
      { id: ID_CAPA_NOMBRES, type: "raster", source: ID_FUENTE_NOMBRES },
    ],
  };
}

/**
 * Capas de la coropleta. El color sale de `feature-state.color` y, si falta, del neutro
 * (Requisito 7.2). El contorno se engrosa con `feature-state.hover` (Requisito 7.9).
 * @returns {[object, object]}
 */
export function crearCapas() {
  const hover = ["boolean", ["feature-state", "hover"], false];
  return [
    {
      id: ID_CAPA_RELLENO,
      type: "fill",
      source: ID_FUENTE_TERRITORIOS,
      paint: {
        "fill-color": ["coalesce", ["feature-state", "color"], COLOR_SIN_DATO],
        "fill-opacity": 0.78,
      },
    },
    {
      id: ID_CAPA_CONTORNO,
      type: "line",
      source: ID_FUENTE_TERRITORIOS,
      paint: {
        "line-color": ["case", hover, "#1a1a1a", "#ffffff"],
        "line-width": ["case", hover, 3, 0.8],
      },
    },
  ];
}

/**
 * Color de cada territorio para un conjunto de valores (Requisitos 7.1, 7.2, 7.6).
 * Los cortes se calculan sobre los valores no nulos; los nulos reciben el neutro.
 * @param {Map<string, number|null>} valores
 * @param {readonly string[]} [paleta]
 * @param {string} [neutro]
 * @returns {Map<string, string>}
 */
export function coloresPorTerritorio(valores, paleta = PALETA, neutro = COLOR_SIN_DATO) {
  const cortes = calcularCortes(valores.values());
  const colores = new Map();
  for (const [cod, valor] of valores) colores.set(cod, colorPara(valor, cortes, paleta, neutro));
  return colores;
}

/**
 * Crea el mapa, la fuente de territorios y sus capas.
 *
 * @param {object} opciones
 * @param {object} opciones.maplibregl biblioteca MapLibre (global en el navegador o un doble)
 * @param {HTMLElement} opciones.contenedor elemento `#mapa`
 * @param {HTMLElement|null} [opciones.rotulo] elemento `#mapa-rotulo`
 * @param {object} opciones.geo FeatureCollection con `properties.cod` normalizado
 * @param {(cod: string|null) => void} [opciones.alClicTerritorio] clic en un territorio
 *   (código) o fuera de todos (null)
 * @param {(cod: string) => {nombre: string, valor: string}} [opciones.textoRotulo]
 *   texto del rótulo de hover; por defecto el código y "Sin dato"
 * @param {Window} [opciones.ventana] objeto con `addEventListener("resize")`
 * @param {() => {anchoPanel: number, anchoFicha: number}} [opciones.medirReserva] anchos en
 *   píxeles que tapan el panel de capas y la Ficha; fijan el padding del encuadre
 * @returns {{
 *   mapa: object,
 *   listo: Promise<void>,
 *   aplicarColores: (colores: Map<string, string|null>) => void,
 *   destruir: () => void,
 * }}
 */
export function crearMapa({
  maplibregl,
  contenedor,
  rotulo = null,
  geo,
  alClicTerritorio = () => {},
  textoRotulo = (cod) => ({ nombre: cod, valor: "Sin dato" }),
  ventana = globalThis.window,
  medirReserva: medir = () => ({ anchoPanel: 0, anchoFicha: 0 }),
}) {
  if (!maplibregl?.Map) throw new TypeError("MapLibre no está disponible");
  const bbox = calcularBbox(geo);
  const codigos = geo.features.map((f) => f.properties.cod);
  /** Padding del encuadre: deja libre lo que tapan el panel y la Ficha (Requisito 3.3). */
  const paddingEncuadre = () =>
    calcularPaddingEncuadre({ anchoMapa: contenedor.clientWidth || 0, ...medir() });

  const mapa = new maplibregl.Map({
    container: contenedor,
    style: crearEstilo(),
    bounds: bbox,
    fitBoundsOptions: { padding: paddingEncuadre() },
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
  });
  mapa.touchZoomRotate?.disableRotation?.();

  let cargado = false;
  /** Últimos colores pedidos antes de `load`; se aplican al cargar. */
  let pendientes = null;
  /** Código del territorio bajo el puntero. */
  let enHover = null;

  const rotuloNombre = crearHijoRotulo("rotulo-nombre");
  const rotuloValor = crearHijoRotulo("rotulo-valor");

  function crearHijoRotulo(clase) {
    if (!rotulo) return null;
    const el = rotulo.ownerDocument.createElement("span");
    el.className = clase;
    rotulo.appendChild(el);
    return el;
  }

  function pintar(colores) {
    for (const cod of codigos) {
      const color = colores.get(cod) ?? COLOR_SIN_DATO;
      mapa.setFeatureState({ source: ID_FUENTE_TERRITORIOS, id: cod }, { color });
    }
  }

  /** Actualiza solo el estado de cada territorio, sin recargar geometría (Requisito 7.4). */
  function aplicarColores(colores) {
    if (cargado) pintar(colores);
    else pendientes = colores;
  }

  function fijarHover(cod) {
    if (enHover === cod) return;
    if (enHover !== null) {
      mapa.setFeatureState({ source: ID_FUENTE_TERRITORIOS, id: enHover }, { hover: false });
    }
    enHover = cod;
    if (cod !== null) {
      mapa.setFeatureState({ source: ID_FUENTE_TERRITORIOS, id: cod }, { hover: true });
    }
    contenedor.classList.toggle("sobre-territorio", cod !== null);
  }

  function mostrarRotulo(cod, punto) {
    if (!rotulo) return;
    const { nombre, valor } = textoRotulo(cod);
    rotuloNombre.textContent = nombre;
    rotuloValor.textContent = valor;
    rotulo.hidden = false;
    let x = punto.x + DESPLAZAMIENTO_ROTULO;
    let y = punto.y + DESPLAZAMIENTO_ROTULO;
    // Si el rótulo se sale por la derecha o por abajo, se pasa al otro lado del puntero.
    const ancho = contenedor.clientWidth || 0;
    const alto = contenedor.clientHeight || 0;
    if (ancho && x + rotulo.offsetWidth > ancho) x = punto.x - DESPLAZAMIENTO_ROTULO - rotulo.offsetWidth;
    if (alto && y + rotulo.offsetHeight > alto) y = punto.y - DESPLAZAMIENTO_ROTULO - rotulo.offsetHeight;
    rotulo.style.transform = `translate(${Math.max(0, Math.round(x))}px, ${Math.max(0, Math.round(y))}px)`;
  }

  function ocultarRotulo() {
    if (rotulo) rotulo.hidden = true;
  }

  function alMover(e) {
    const id = e.features?.[0]?.id;
    if (id === undefined || id === null) return;
    const cod = String(id);
    fijarHover(cod);
    mostrarRotulo(cod, e.point);
  }

  function alSalir() {
    fijarHover(null);
    ocultarRotulo();
  }

  /** Clic en un territorio abre la Ficha; fuera de todos la cierra (Requisitos 11.1, 11.8). */
  function alClic(e) {
    const features = mapa.queryRenderedFeatures(e.point, { layers: [ID_CAPA_RELLENO] });
    const id = features?.[0]?.id;
    // En pantallas táctiles el toque emite un mousemove que deja el rótulo encima de la Ficha.
    ocultarRotulo();
    alClicTerritorio(id === undefined || id === null ? null : String(id));
  }

  function alRedimensionar() {
    mapa.resize();
  }

  const listo = new Promise((resolver) => {
    mapa.on("load", () => {
      mapa.addSource(ID_FUENTE_TERRITORIOS, {
        type: "geojson",
        data: geo,
        promoteId: "cod",
      });
      // Se insertan antes de los nombres: fondo → relleno → contorno → nombres (Requisito 3.7).
      for (const capa of crearCapas()) mapa.addLayer(capa, ID_CAPA_NOMBRES);
      cargado = true;
      // Encuadre sobre la extensión del GeoJSON (Requisito 3.3).
      mapa.fitBounds(bbox, { padding: paddingEncuadre(), animate: false });
      if (pendientes) {
        pintar(pendientes);
        pendientes = null;
      }
      resolver();
    });
  });

  // Hover y clic solo sobre la capa `fill`; la capa raster de nombres, aunque esté encima,
  // no recibe oyentes ni entra en `queryRenderedFeatures` (Requisito 3.9).
  mapa.on("mousemove", ID_CAPA_RELLENO, alMover);
  mapa.on("mouseleave", ID_CAPA_RELLENO, alSalir);
  mapa.on("click", alClic);
  ventana?.addEventListener?.("resize", alRedimensionar);

  function destruir() {
    ventana?.removeEventListener?.("resize", alRedimensionar);
    ocultarRotulo();
    contenedor.classList.remove("sobre-territorio");
    if (rotulo) {
      rotuloNombre?.remove();
      rotuloValor?.remove();
    }
    mapa.remove();
  }

  return { mapa, listo, aplicarColores, destruir };
}
