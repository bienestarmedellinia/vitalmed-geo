// Leyenda de la coropleta (Requisito 10). Solo renderiza el objeto que devuelve
// classify.construirLeyenda; no calcula cortes ni colores.
// Todo el texto del KB entra como textContent (Requisito 13.11) y los colores se
// asignan con clases CSS, sin atributos style (Requisito 13.12).

// El texto de cada clase ("≤ b", "> a – b" o el valor único) llega ya formateado
// en clase.etiqueta (classify.etiquetaClase); este módulo no formatea números.

import { PALETA } from "./config.js";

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
 *   clases: Array<{color: string, desde: number, hasta: number, etiqueta: string}>,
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
    lista.append(crearItem(doc, claseColor(clase.color), String(clase.etiqueta ?? "")));
  }
  lista.append(crearItem(doc, "color-sin-dato", String(leyenda.sinDato?.etiqueta ?? "Sin dato")));
  nodos.push(lista);

  if (leyenda.fuente) nodos.push(crear(doc, "p", "leyenda-fuente", `Fuente: ${leyenda.fuente}`));

  contenedor.append(...nodos);
}
