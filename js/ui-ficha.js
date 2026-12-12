// Ficha emergente por territorio (Requisitos 8.8, 9.2, 11.1 a 11.10, 12.4 y 13.11).
// Muestra nombre y código, valor del año activo con su unidad, la serie del territorio frente a
// Medellín (SVG de js/chart.js), los campos del índice de priorización y la fuente.
// Se abre y cierra según `territorioSeleccionado` del store y se actualiza al cambiar capa o año.
// Todo el texto se inserta con textContent; no usa innerHTML ni atributos `style` (13.11, 13.12).
import { construirGrafico } from "./chart.js";
import { normalizarCodigo } from "./geo.js";
import { registroRanking, serieCiudad, serieTerritorio, valoresPorTerritorio } from "./model.js";
import { SIN_DATO, formatearNumero } from "./format.js";

/** Textos de la Ficha. */
export const TEXTOS = Object.freeze({
  sinSerieCiudad: "No hay serie de Medellín para esta capa.",
  sinDatos: "No hay datos de esta capa para este territorio.",
  unSoloAnio: (anio) => `Solo hay datos de ${anio}: no hay serie histórica para graficar.`,
  sinDatoAnio: SIN_DATO,
  fuente: "Fuente: ",
  ciudad: "Medellín",
  camposIndice: Object.freeze([
    ["indice", "Índice"],
    ["tasa_mortalidad", "Tasa de mortalidad"],
    ["tasa_suicidio", "Tasa de suicidio"],
  ]),
});

function codigoSeguro(c) {
  try {
    return normalizarCodigo(c);
  } catch {
    return null;
  }
}

/** Texto seguro a partir de un valor del KB o del GeoJSON. */
function texto(v) {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Nombre del territorio: primero `properties.nombre` del GeoJSON, después `series.territorios`
 * del KB, y como último recurso "Territorio <cod>".
 * @param {object|null} geo FeatureCollection con `properties.cod` normalizado
 * @param {object|null} kb
 * @param {string} cod código normalizado
 * @returns {string}
 */
export function nombreTerritorio(geo, kb, cod) {
  const features = Array.isArray(geo?.features) ? geo.features : [];
  for (const f of features) {
    const p = f?.properties;
    const fcod = p?.cod ?? codigoSeguro(p?.codigo);
    if (fcod === cod && texto(p?.nombre)) return texto(p.nombre);
  }
  const territorios = kb?.series?.territorios;
  if (territorios && typeof territorios === "object") {
    for (const [c, nombre] of Object.entries(territorios)) {
      if (codigoSeguro(c) === cod && texto(nombre)) return texto(nombre);
    }
  }
  return `Territorio ${cod}`;
}

/** Etiqueta del código: comunas 1 a 16, corregimientos 50 a 90. */
export function etiquetaCodigo(cod) {
  const n = Number(cod);
  const tipo = Number.isInteger(n) && n >= 50 ? "Corregimiento" : "Comuna";
  return `${tipo}, código ${cod}`;
}

/**
 * Modelo de vista de la Ficha. Puro: no toca el DOM.
 * @param {{kb: object, geo: object|null, capa: import("./model.js").Capa, anio: number, cod: string|number}} p
 */
export function datosFicha({ kb, geo, capa, anio, cod }) {
  const codigo = codigoSeguro(cod);
  if (codigo === null || !capa) return null;
  const serieT = serieTerritorio(kb, capa, codigo);
  const serieC = serieCiudad(kb, capa);
  const valor = valoresPorTerritorio(kb, capa, anio).get(codigo) ?? null;
  return {
    cod: codigo,
    nombre: nombreTerritorio(geo, kb, codigo),
    etiquetaCodigo: etiquetaCodigo(codigo),
    capa: texto(capa.nombre),
    unidad: texto(capa.unidad),
    fuente: texto(capa.fuente),
    anio,
    valor,
    serieTerritorio: serieT,
    serieCiudad: serieC,
    ranking: capa.tipo === "indice" ? registroRanking(kb, codigo) : null,
    esIndice: capa.tipo === "indice",
    sinDatos: serieT.length === 0,
    sinSerieCiudad: serieC === null,
  };
}

/** Motivos de cierre que devuelven el foco a `focoAlCerrar` (Requisitos 11.17 y 11.18). */
export const MOTIVOS_CIERRE = Object.freeze(["boton", "escape"]);

/**
 * Indica si un elemento oculto por estado del DOM (no por layout).
 *
 * Se eligió no usar `offsetParent` ni `getComputedStyle`: jsdom no calcula layout y
 * `offsetParent` siempre es null allí. El panel colapsado se expresa en el DOM con
 * `aria-expanded="false"` en #panel-alternar, que controla #panel-contenido
 * (`aria-controls`), y css/app.css oculta ese contenido con la misma condición.
 * No se usa la clase `.colapsado` de #panel-capas porque también envuelve al botón, que
 * sigue visible. Se revisan el nodo y sus ancestros: `hidden`, `inert`,
 * `aria-hidden="true"`, o ser el destino de un `aria-controls` cuyo control tiene
 * `aria-expanded="false"`.
 * @param {Element|null|undefined} nodo
 * @returns {boolean}
 */
export function ocultoEnDom(nodo) {
  if (!nodo || !nodo.isConnected) return true;
  const doc = nodo.ownerDocument;
  for (let n = nodo; n && n.nodeType === 1; n = n.parentElement) {
    if (n.hidden || n.hasAttribute("inert") || n.getAttribute("aria-hidden") === "true") return true;
    if (n.id && controlesColapsados(doc).some((c) => tokens(c.getAttribute("aria-controls")).includes(n.id))) {
      return true;
    }
  }
  return false;
}

function tokens(v) {
  return typeof v === "string" ? v.split(/\s+/).filter(Boolean) : [];
}

function controlesColapsados(doc) {
  return [...doc.querySelectorAll('[aria-controls][aria-expanded="false"]')];
}

/**
 * Control de mostrar u ocultar (aria-expanded="false") de un contenedor que encierra `nodo`,
 * o null. Es el destino del foco cuando el selector no es visible (11.18).
 */
function controlQueLoOculta(nodo) {
  const doc = nodo.ownerDocument;
  for (const control of controlesColapsados(doc)) {
    const contiene = tokens(control.getAttribute("aria-controls")).some((id) => {
      const objetivo = doc.getElementById(id);
      return objetivo !== null && objetivo.contains(nodo);
    });
    if (contiene && !ocultoEnDom(control)) return control;
  }
  return null;
}

/**
 * Monta la Ficha sobre el DOM de index.html y la conecta con el store.
 * @param {object} opciones
 * @param {{obtenerEstado: Function, suscribir: Function, capaActiva: Function, seleccionarTerritorio: Function}} opciones.store
 * @param {Document} [opciones.documento] inyectable para pruebas con jsdom
 * @param {HTMLElement|(() => HTMLElement|null|undefined)} [opciones.focoAlCerrar] destino del foco al
 *   cerrar con el botón o con Escape (11.17). Puede ser una función, porque el selector de
 *   territorio se crea después de cargar el KB. Si el destino está oculto (panel colapsado),
 *   el foco va al control `aria-expanded="false"` que lo oculta (11.18).
 * @returns {{ actualizar: () => void, cerrar: (motivo?: "boton"|"escape") => void, destruir: () => void }}
 */
export function montarFicha({ store, documento, focoAlCerrar } = {}) {
  const doc = documento ?? globalThis.document;
  const seccion = doc.getElementById("ficha");
  const titulo = doc.getElementById("ficha-titulo");
  const cerrarBtn = doc.getElementById("ficha-cerrar");
  const contenido = doc.getElementById("ficha-contenido");
  if (!seccion || !titulo || !cerrarBtn || !contenido) {
    throw new Error("Falta el marcado de la Ficha (#ficha, #ficha-titulo, #ficha-cerrar, #ficha-contenido)");
  }

  let previo = null; // claves de lo último dibujado
  let focoPrevio = null; // elemento con foco antes de abrir

  const el = (nombre, clase, txt) => {
    const nodo = doc.createElement(nombre);
    if (clase) nodo.className = clase;
    if (txt !== undefined) nodo.textContent = txt;
    return nodo;
  };

  /** Motivo del cierre en curso ("boton" o "escape"), o null para otros cierres. */
  let motivoCierre = null;

  /**
   * Cierra la Ficha. Con motivo "boton" o "escape" el foco vuelve a `focoAlCerrar` (11.17,
   * 11.18); sin motivo (clic en el mapa, opción vacía, cambio de fase) solo se mueve si
   * estaba dentro de la Ficha (11.19).
   * @param {"boton"|"escape"} [motivo]
   */
  function cerrar(motivo) {
    motivoCierre = MOTIVOS_CIERRE.includes(motivo) ? motivo : null;
    try {
      // El store notifica de forma síncrona: `ocultar` consume el motivo dentro de esta llamada.
      store.seleccionarTerritorio(null);
    } finally {
      motivoCierre = null;
    }
  }

  const alClicCerrar = () => cerrar("boton");

  function enFicha(nodo) {
    return nodo !== null && nodo !== undefined && seccion.contains(nodo);
  }

  /** Resuelve `focoAlCerrar` (elemento o función) sin dejar que un error rompa el cierre. */
  function destinoConfigurado() {
    try {
      const d = typeof focoAlCerrar === "function" ? focoAlCerrar() : focoAlCerrar;
      return d && typeof d.focus === "function" ? d : null;
    } catch {
      return null;
    }
  }

  /** Enfoca el primer candidato visible y habilitado; devuelve true si el foco quedó en él. */
  function enfocar(candidatos) {
    for (const c of candidatos) {
      if (!c || typeof c.focus !== "function" || c === doc.body) continue;
      if (c.disabled === true || ocultoEnDom(c) || enFicha(c)) continue;
      c.focus({ preventScroll: true });
      if (doc.activeElement === c) return true;
    }
    return false;
  }

  /** Destino configurado o, si está oculto, el control que lo oculta (botón del panel). */
  function candidatosConfigurados() {
    const d = destinoConfigurado();
    if (!d) return [];
    return ocultoEnDom(d) && d.isConnected ? [controlQueLoOculta(d)] : [d];
  }

  function ocultar() {
    if (seccion.hidden) return;
    const focoDentro = enFicha(doc.activeElement);
    const motivo = motivoCierre;
    const anterior = focoPrevio;
    seccion.hidden = true;
    titulo.replaceChildren();
    contenido.replaceChildren();
    focoPrevio = null;
    const mapa = doc.getElementById("mapa");
    if (motivo !== null) {
      // Botón o Escape: al selector, o al botón del panel si el selector no se ve (11.17, 11.18).
      // Si no hay destino configurado, se conserva el comportamiento anterior.
      enfocar([...candidatosConfigurados(), anterior, mapa]);
    } else if (focoDentro) {
      // Otros cierres: solo se devuelve el foco si estaba en la Ficha, para no quitarlo de
      // otro control (11.19).
      enfocar([anterior, ...candidatosConfigurados(), mapa]);
    }
  }

  function dibujar(d) {
    titulo.replaceChildren(doc.createTextNode(d.nombre), el("span", "ficha-codigo", d.etiquetaCodigo));

    const nodos = [];
    nodos.push(el("p", "ficha-capa", `${d.capa} (${d.anio})`));

    const valor = el("p", "ficha-valor", formatearNumero(d.valor, TEXTOS.sinDatoAnio));
    if (d.valor !== null && d.unidad) {
      valor.append(" ", el("span", "ficha-unidad", d.unidad));
    }
    nodos.push(valor);

    if (d.esIndice && d.ranking) {
      const dl = el("dl", "ficha-datos");
      for (const [clave, etiqueta] of TEXTOS.camposIndice) {
        dl.append(el("dt", null, etiqueta), el("dd", null, formatearNumero(d.ranking[clave], TEXTOS.sinDatoAnio)));
      }
      nodos.push(dl);
    }

    if (d.sinDatos) {
      nodos.push(el("p", "ficha-mensaje", TEXTOS.sinDatos));
    } else if (d.serieTerritorio.length === 1) {
      // Con un solo año no hay serie que dibujar: se omite el gráfico y queda solo el aviso.
      nodos.push(el("p", "ficha-mensaje", TEXTOS.unSoloAnio(d.serieTerritorio[0].anio)));
    } else {
      const { svg } = construirGrafico({
        serieTerritorio: d.serieTerritorio,
        serieCiudad: d.serieCiudad,
        etiquetas: { territorio: d.nombre, ciudad: TEXTOS.ciudad },
        unidad: d.unidad,
        documento: doc,
      });
      const contenedor = el("div", "ficha-grafico");
      contenedor.appendChild(svg);
      nodos.push(contenedor);
      if (d.sinSerieCiudad) nodos.push(el("p", "ficha-mensaje", TEXTOS.sinSerieCiudad));
    }

    if (d.fuente) nodos.push(el("p", "ficha-fuente", TEXTOS.fuente + d.fuente));
    contenido.replaceChildren(...nodos);
  }

  function actualizar() {
    const estado = store.obtenerEstado();
    const capa = estado.fase === "listo" ? store.capaActiva() : null;
    const cod = estado.territorioSeleccionado;
    const d = capa && cod !== null && estado.kb
      ? datosFicha({ kb: estado.kb, geo: estado.geo, capa, anio: estado.anio, cod })
      : null;
    if (d === null) {
      previo = null;
      ocultar();
      return;
    }
    const claves = [estado.kb, estado.geo, capa.id, estado.anio, d.cod];
    if (previo && !seccion.hidden && claves.every((v, i) => v === previo[i])) return;
    previo = claves;
    const abriendo = seccion.hidden;
    if (abriendo) focoPrevio = doc.activeElement;
    dibujar(d);
    seccion.hidden = false;
    if (abriendo) cerrarBtn.focus?.({ preventScroll: true });
  }

  function alPulsarTecla(evento) {
    if (evento.key !== "Escape" || seccion.hidden || evento.defaultPrevented) return;
    // Un diálogo modal abierto (el aviso) gestiona su propio Escape.
    if (doc.querySelector("dialog[open]")) return;
    evento.preventDefault();
    cerrar("escape");
  }

  cerrarBtn.addEventListener("click", alClicCerrar);
  doc.addEventListener("keydown", alPulsarTecla);
  const baja = store.suscribir(actualizar);
  actualizar();

  return {
    actualizar,
    cerrar,
    destruir() {
      baja();
      cerrarBtn.removeEventListener("click", alClicCerrar);
      doc.removeEventListener("keydown", alPulsarTecla);
    },
  };
}
