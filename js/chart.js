// Gráfico de la Ficha: SVG propio, sin bibliotecas (Requisito 11.11). Módulo ES nativo, sin build.
// Cumple la CSP: no usa atributos `style` ni innerHTML; todo el texto va por textContent.
import { PALETA } from "./config.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Geometría del gráfico en unidades del viewBox. */
export const GEOMETRIA = Object.freeze({
  ancho: 320,
  alto: 180,
  // Arriba: fila de la leyenda (y ≈ 10-14) y, debajo, la unidad (y = 28), sin solaparse.
  margen: Object.freeze({ arriba: 38, derecha: 12, abajo: 24, izquierda: 48 }),
});

/** Estilo de cada serie: se distinguen por color y por trazo (Requisito 11.5). */
export const ESTILOS = Object.freeze({
  territorio: Object.freeze({ color: PALETA[0], dasharray: null, grosor: 2.5 }),
  ciudad: Object.freeze({ color: "#424242", dasharray: "6 4", grosor: 2 }),
});

const ETIQUETA_CIUDAD = "Medellín";

/**
 * Puntos válidos de una serie (año y valor finitos). Acepta null o no-arreglos como vacíos.
 * @param {Array<{anio:number, valor:number}>|null|undefined} serie
 * @returns {Array<{anio:number, valor:number}>}
 */
function puntosValidos(serie) {
  if (!Array.isArray(serie)) return [];
  return serie.filter(
    (p) => p && Number.isFinite(p.anio) && Number.isFinite(p.valor),
  );
}

/**
 * Dominio común de las dos series (Requisito 11.4): mínimo y máximo de años y de valores.
 * `serieCiudad` puede ser null. Los puntos con año o valor no finito se ignoran.
 * Sin puntos válidos devuelve `{x:[0,0], y:[0,0]}`.
 * @param {Array<{anio:number, valor:number}>|null} serieTerritorio
 * @param {Array<{anio:number, valor:number}>|null} serieCiudad
 * @returns {{x:[number, number], y:[number, number]}}
 */
export function calcularDominio(serieTerritorio, serieCiudad) {
  const puntos = [...puntosValidos(serieTerritorio), ...puntosValidos(serieCiudad)];
  if (puntos.length === 0) return { x: [0, 0], y: [0, 0] };
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const { anio, valor } of puntos) {
    if (anio < xMin) xMin = anio;
    if (anio > xMax) xMax = anio;
    if (valor < yMin) yMin = valor;
    if (valor > yMax) yMax = valor;
  }
  return { x: [xMin, xMax], y: [yMin, yMax] };
}

/**
 * Proyecta un punto del dominio a coordenadas del viewBox. Si un eje del dominio es
 * degenerado (mínimo igual al máximo), el punto queda centrado en ese eje.
 * @param {{anio:number, valor:number}} punto
 * @param {{x:[number, number], y:[number, number]}} dominio
 * @returns {{x:number, y:number}}
 */
export function proyectar(punto, dominio) {
  const { ancho, alto, margen } = GEOMETRIA;
  const x0 = margen.izquierda, x1 = ancho - margen.derecha;
  const y0 = alto - margen.abajo, y1 = margen.arriba; // y crece hacia abajo en SVG
  const escala = (v, [a, b], p0, p1) => (b === a ? (p0 + p1) / 2 : p0 + ((v - a) / (b - a)) * (p1 - p0));
  return {
    x: redondear(escala(punto.anio, dominio.x, x0, x1)),
    y: redondear(escala(punto.valor, dominio.y, y0, y1)),
  };
}

function redondear(n) {
  return Math.round(n * 100) / 100;
}

function formatear(n) {
  return Number(n).toLocaleString("es-CO", { maximumFractionDigits: 2 });
}

function conUnidad(n, unidad) {
  return unidad ? `${formatear(n)} ${unidad}` : formatear(n);
}

/** Texto alternativo del gráfico (Requisito 11.10). */
function describir(territorio, ciudad, nombreTerritorio, nombreCiudad, unidad) {
  const tramo = (nombre, s) => {
    const a = s[0], b = s[s.length - 1];
    if (s.length === 1) return `${nombre}: ${conUnidad(a.valor, unidad)} en ${a.anio}.`;
    return `${nombre}: de ${conUnidad(a.valor, unidad)} en ${a.anio} a ${conUnidad(b.valor, unidad)} en ${b.anio}, ${s.length} años.`;
  };
  const partes = [`Serie histórica de ${nombreTerritorio} frente a ${nombreCiudad}.`];
  partes.push(territorio.length > 0 ? tramo(nombreTerritorio, territorio) : `Sin datos para ${nombreTerritorio}.`);
  partes.push(ciudad.length > 0 ? tramo(nombreCiudad, ciudad) : `No hay serie de ${nombreCiudad}.`);
  return partes.join(" ");
}

/**
 * Construye el gráfico SVG con la serie del Territorio y la de Medellín sobre una escala común
 * (Requisitos 11.3, 11.4, 11.5, 11.10, 11.11).
 * @param {object} opciones
 * @param {Array<{anio:number, valor:number}>} opciones.serieTerritorio
 * @param {Array<{anio:number, valor:number}>|null} opciones.serieCiudad Puede ser null.
 * @param {{territorio?: string, ciudad?: string}} [opciones.etiquetas] Nombres para la leyenda.
 * @param {string} [opciones.unidad]
 * @param {Document} [opciones.documento] Documento a usar (inyectable para pruebas con jsdom).
 * @returns {{svg: Element, dominio: {x:[number, number], y:[number, number]}, descripcion: string}}
 */
export function construirGrafico({ serieTerritorio, serieCiudad, etiquetas, unidad, documento } = {}) {
  const doc = documento ?? globalThis.document;
  if (!doc || typeof doc.createElementNS !== "function") {
    throw new Error("construirGrafico requiere un document con createElementNS");
  }
  const territorio = ordenar(puntosValidos(serieTerritorio));
  const ciudad = ordenar(puntosValidos(serieCiudad));
  const nombreTerritorio = textoSeguro(etiquetas?.territorio) || "Territorio";
  const nombreCiudad = textoSeguro(etiquetas?.ciudad) || ETIQUETA_CIUDAD;
  const unidadTexto = textoSeguro(unidad);
  const dominio = calcularDominio(territorio, ciudad);
  const descripcion = describir(territorio, ciudad, nombreTerritorio, nombreCiudad, unidadTexto);

  const el = (nombre, attrs = {}, texto) => {
    const nodo = doc.createElementNS(SVG_NS, nombre);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== null && v !== undefined) nodo.setAttribute(k, String(v));
    }
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
  };

  const { ancho, alto, margen } = GEOMETRIA;
  const svg = el("svg", {
    xmlns: SVG_NS,
    viewBox: `0 0 ${ancho} ${alto}`,
    class: "grafico-serie",
    role: "img",
    "aria-label": descripcion,
  });
  svg.appendChild(el("title", {}, `${nombreTerritorio} frente a ${nombreCiudad}`));
  svg.appendChild(el("desc", {}, descripcion));

  // Ejes
  const xIzq = margen.izquierda, xDer = ancho - margen.derecha;
  const yAbajo = alto - margen.abajo, yArriba = margen.arriba;
  const ejes = el("g", { class: "grafico-ejes", stroke: "#757575", "stroke-width": 1, fill: "none", "aria-hidden": "true" });
  ejes.appendChild(el("line", { x1: xIzq, y1: yAbajo, x2: xDer, y2: yAbajo }));
  ejes.appendChild(el("line", { x1: xIzq, y1: yArriba, x2: xIzq, y2: yAbajo }));
  svg.appendChild(ejes);

  const hayDatos = territorio.length > 0 || ciudad.length > 0;
  if (hayDatos) {
    const rotulos = el("g", { class: "grafico-rotulos", fill: "#212121", "font-size": 10, "aria-hidden": "true" });
    const [yMin, yMax] = dominio.y;
    rotulos.appendChild(el("text", { x: xIzq - 4, y: proyectar({ anio: dominio.x[0], valor: yMax }, dominio).y + 3, "text-anchor": "end" }, formatear(yMax)));
    if (yMin !== yMax) {
      rotulos.appendChild(el("text", { x: xIzq - 4, y: proyectar({ anio: dominio.x[0], valor: yMin }, dominio).y + 3, "text-anchor": "end" }, formatear(yMin)));
    }
    const [xMin, xMax] = dominio.x;
    const yTextoX = yAbajo + 14;
    rotulos.appendChild(el("text", { x: proyectar({ anio: xMin, valor: yMin }, dominio).x, y: yTextoX, "text-anchor": xMin === xMax ? "middle" : "start" }, String(xMin)));
    if (xMin !== xMax) {
      rotulos.appendChild(el("text", { x: proyectar({ anio: xMax, valor: yMin }, dominio).x, y: yTextoX, "text-anchor": "end" }, String(xMax)));
    }
    if (unidadTexto) {
      rotulos.appendChild(el("text", { x: 4, y: 28, class: "grafico-unidad" }, unidadTexto));
    }
    svg.appendChild(rotulos);
  }

  const dibujarSerie = (serie, clave) => {
    if (serie.length === 0) return;
    const estilo = ESTILOS[clave];
    const g = el("g", { class: `grafico-serie-${clave}`, "data-serie": clave, "aria-hidden": "true" });
    const coords = serie.map((p) => proyectar(p, dominio));
    g.appendChild(el("polyline", {
      "data-serie": clave,
      points: coords.map((c) => `${c.x},${c.y}`).join(" "),
      fill: "none",
      stroke: estilo.color,
      "stroke-width": estilo.grosor,
      "stroke-dasharray": estilo.dasharray,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    }));
    for (const c of coords) {
      g.appendChild(el("circle", { cx: c.x, cy: c.y, r: 2.5, fill: estilo.color }));
    }
    svg.appendChild(g);
  };
  dibujarSerie(ciudad, "ciudad");
  dibujarSerie(territorio, "territorio");

  // Leyenda de texto (Requisito 11.5): muestra de trazo + nombre de cada serie.
  const leyenda = el("g", { class: "grafico-leyenda", "font-size": 10, fill: "#212121" });
  const entradas = [["territorio", nombreTerritorio, territorio.length > 0]];
  entradas.push(["ciudad", ciudad.length > 0 ? nombreCiudad : `Sin serie de ${nombreCiudad}`, ciudad.length > 0]);
  let x = margen.izquierda;
  for (const [clave, texto, conMuestra] of entradas) {
    const estilo = ESTILOS[clave];
    const item = el("g", { "data-serie": clave });
    if (conMuestra) {
      item.appendChild(el("line", {
        x1: x, y1: 10, x2: x + 18, y2: 10,
        stroke: estilo.color, "stroke-width": estilo.grosor, "stroke-dasharray": estilo.dasharray,
      }));
    }
    const xTexto = conMuestra ? x + 22 : x;
    item.appendChild(el("text", { x: xTexto, y: 14 }, texto));
    leyenda.appendChild(item);
    x = xTexto + Math.min(texto.length, 24) * 5.5 + 12;
  }
  svg.appendChild(leyenda);

  return { svg, dominio, descripcion };
}

function ordenar(serie) {
  return [...serie].sort((a, b) => a.anio - b.anio);
}

function textoSeguro(v) {
  return typeof v === "string" ? v.trim() : v === null || v === undefined ? "" : String(v);
}
