// Leyenda de la coropleta (Requisito 10). Solo renderiza el objeto que devuelve
// classify.construirLeyenda; no calcula cortes ni colores.
// Todo el texto del KB entra como textContent (Requisito 13.11) y los colores se
// asignan con clases CSS, sin atributos style (Requisito 13.12).

import { PALETA } from "./config.js";

const formato = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

/**
 * Formatea un número en es-CO. Devuelve "" si no es un número finito.
 * @param {number} valor
 * @returns {string}
 */
export function formatearNumero(valor) {
  return typeof valor === "number" && Number.isFinite(valor) ? formato.format(valor) : "";
}

/**
 * Clase CSS de la muestra para un color de la paleta: `color-N`, donde N es la
 * posición del color en PALETA (no el número de clase). null si no está en PALETA.
 * @param {string} color
 * @param {readonly string[]} [paleta]
 * @returns {string|null}
 */
export function claseColor(color, paleta = PALETA) {
  if (typeof color !== "string") return null;
  const i = paleta.findIndex((c) => c.toLowerCase() === color.toLowerCase());
  return i >= 0 ? `color-${i}` : null;
}

/**
 * Texto del rango de una clase: "desde – hasta", o un solo valor si coinciden.
 * @param {{desde: number, hasta: number}} clase
 * @returns {string}
 */
export function textoRango({ desde, hasta }) {
  const a = formatearNumero(desde);
  const b = formatearNumero(hasta);
  if (a === "" || a === b) return b;
  if (b === "") return a;
  return `${a} – ${b}`;
}

function crear(doc, etiqueta, clase, texto) {
  const el = doc.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function crearItem(doc, claseMuestra, texto) {
  const li = crear(doc, "li", "leyenda-item");
  const muestra = crear(doc, "span", claseMuestra ? `leyenda-muestra ${claseMuestra}` : "leyenda-muestra");
  muestra.setAttribute("aria-hidden", "true");
  li.append(muestra, crear(doc, "span", "leyenda-rango", texto));
  return li;
}

/**
 * Renderiza la leyenda dentro del contenedor (section#leyenda), reemplazando su
 * contenido. Con `leyenda` nula deja el contenedor vacío, que la CSS oculta.
 *
 * @param {Element} contenedor
 * @param {{nombre: string, unidad: string, anio: number|null, fuente: string,
 *   clases: Array<{color: string, desde: number, hasta: number}>,
 *   sinDato: {color: string, etiqueta: string}} | null} leyenda
 * @param {{documento?: Document}} [opciones] documento inyectable para jsdom.
 */
export function renderizarLeyenda(contenedor, leyenda, { documento } = {}) {
  const doc = documento ?? contenedor?.ownerDocument ?? globalThis.document;
  contenedor.replaceChildren();
  if (!leyenda) return;

  const nodos = [crear(doc, "h2", "leyenda-titulo", String(leyenda.nombre ?? ""))];

  const partes = [];
  if (leyenda.unidad) partes.push(String(leyenda.unidad));
  if (leyenda.anio !== null && leyenda.anio !== undefined && leyenda.anio !== "") {
    partes.push(`Año ${leyenda.anio}`);
  }
  if (partes.length > 0) nodos.push(crear(doc, "p", "leyenda-subtitulo", partes.join(" · ")));

  const lista = crear(doc, "ul", "leyenda-lista");
  for (const clase of leyenda.clases ?? []) {
    lista.append(crearItem(doc, claseColor(clase.color), textoRango(clase)));
  }
  lista.append(crearItem(doc, "color-sin-dato", String(leyenda.sinDato?.etiqueta ?? "Sin dato")));
  nodos.push(lista);

  if (leyenda.fuente) nodos.push(crear(doc, "p", "leyenda-fuente", `Fuente: ${leyenda.fuente}`));

  contenedor.append(...nodos);
}
