// Ficha emergente por territorio (Requisitos 8.8, 9.2, 11.1 a 11.10, 12.4 y 13.11).
// Muestra nombre y código, valor del año activo con su unidad, la serie del territorio frente a
// Medellín (SVG de js/chart.js), los campos del índice de priorización y la fuente.
// Se abre y cierra según `territorioSeleccionado` del store y se actualiza al cambiar capa o año.
// Todo el texto se inserta con textContent; no usa innerHTML ni atributos `style` (13.11, 13.12).
import { construirGrafico } from "./chart.js";
import { normalizarCodigo } from "./geo.js";
import { registroRanking, serieCiudad, serieTerritorio, valoresPorTerritorio } from "./model.js";

/** Formato numérico de la interfaz (es-CO). */
const FORMATO = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

/** Textos de la Ficha. */
export const TEXTOS = Object.freeze({
  sinSerieCiudad: "No hay serie de Medellín para esta capa.",
  sinDatos: "No hay datos de esta capa para este territorio.",
  sinDatoAnio: "Sin dato",
  fuente: "Fuente: ",
  ciudad: "Medellín",
  camposIndice: Object.freeze([
    ["indice", "Índice"],
    ["tasa_mortalidad", "Tasa de mortalidad"],
    ["tasa_suicidio", "Tasa de suicidio"],
  ]),
});

/** Formatea un número en es-CO; null o no finito da "Sin dato". */
export function formatearNumero(v) {
  return typeof v === "number" && Number.isFinite(v) ? FORMATO.format(v) : TEXTOS.sinDatoAnio;
}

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

/**
 * Monta la Ficha sobre el DOM de index.html y la conecta con el store.
 * @param {object} opciones
 * @param {{obtenerEstado: Function, suscribir: Function, capaActiva: Function, seleccionarTerritorio: Function}} opciones.store
 * @param {Document} [opciones.documento] inyectable para pruebas con jsdom
 * @param {HTMLElement} [opciones.focoAlCerrar] destino del foco al cerrar si el elemento previo ya no sirve
 * @returns {{ actualizar: () => void, cerrar: () => void, destruir: () => void }}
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

  function cerrar() {
    store.seleccionarTerritorio(null);
  }

  function enFicha(nodo) {
    return nodo !== null && nodo !== undefined && seccion.contains(nodo);
  }

  function ocultar() {
    if (seccion.hidden) return;
    const focoDentro = enFicha(doc.activeElement);
    seccion.hidden = true;
    titulo.replaceChildren();
    contenido.replaceChildren();
    // Devuelve el foco solo si estaba en la Ficha, para no quitarlo de otro control.
    if (focoDentro) {
      const destino = focoPrevio && focoPrevio.isConnected && focoPrevio !== doc.body
        ? focoPrevio
        : focoAlCerrar ?? doc.getElementById("mapa");
      destino?.focus?.({ preventScroll: true });
    }
    focoPrevio = null;
  }

  function dibujar(d) {
    titulo.replaceChildren(doc.createTextNode(d.nombre), el("span", "ficha-codigo", d.etiquetaCodigo));

    const nodos = [];
    nodos.push(el("p", "ficha-capa", `${d.capa} (${d.anio})`));

    const valor = el("p", "ficha-valor", formatearNumero(d.valor));
    if (d.valor !== null && d.unidad) {
      valor.append(" ", el("span", "ficha-unidad", d.unidad));
    }
    nodos.push(valor);

    if (d.esIndice && d.ranking) {
      const dl = el("dl", "ficha-datos");
      for (const [clave, etiqueta] of TEXTOS.camposIndice) {
        dl.append(el("dt", null, etiqueta), el("dd", null, formatearNumero(d.ranking[clave])));
      }
      nodos.push(dl);
    }

    if (d.sinDatos) {
      nodos.push(el("p", "ficha-mensaje", TEXTOS.sinDatos));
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
    cerrar();
  }

  cerrarBtn.addEventListener("click", cerrar);
  doc.addEventListener("keydown", alPulsarTecla);
  const baja = store.suscribir(actualizar);
  actualizar();

  return {
    actualizar,
    cerrar,
    destruir() {
      baja();
      cerrarBtn.removeEventListener("click", cerrar);
      doc.removeEventListener("keydown", alPulsarTecla);
    },
  };
}
