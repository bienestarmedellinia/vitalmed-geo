import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { crearUiAviso, TEXTOS_AVISO } from "../js/ui-aviso.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** Documento de index.html. Con `sinShowModal` se quitan showModal/close para probar el respaldo. */
function nuevoDoc({ sinShowModal = false } = {}) {
  const dom = new JSDOM(HTML);
  const doc = dom.window.document;
  const dialogo = doc.getElementById("aviso");
  if (sinShowModal) {
    Object.defineProperty(dialogo, "showModal", { value: undefined });
    Object.defineProperty(dialogo, "close", { value: undefined });
  }
  return { doc, window: dom.window };
}

function kbDe(n) {
  const catalogo = Array.from({ length: n }, (_, i) => ({
    clave: `ind_${i}`,
    nombre: `Indicador ${i}`,
    unidad: "%",
    fuente: `Fuente ${i}`,
    dimension: i % 2 ? "salud" : "social",
    anios: [2020, 2022],
  }));
  catalogo.push({ clave: "pm25_siata", nombre: "PM2.5", unidad: "µg/m³", fuente: "SIATA", anios: [2022] });
  return { series: { catalogo } };
}

test("contenido: asociación, MEData 2022, PM2.5 y una fuente por indicador", () => {
  const { doc } = nuevoDoc();
  crearUiAviso({ documento: doc, kb: kbDe(31) });
  const contenido = doc.getElementById("aviso-contenido");
  const texto = contenido.textContent;
  assert.equal(contenido.querySelector(".aviso-destacado").textContent, TEXTOS_AVISO.asociacion);
  assert.match(texto, /asociación, no causalidad/);
  assert.match(texto, /MEData por comuna llegan hasta 2022/);
  assert.match(texto, /PM2\.5 no está incluido en esta versión/);
  assert.match(texto, /falta de coordenadas de las estaciones/);
  const items = [...contenido.querySelectorAll(".aviso-fuentes li")];
  assert.equal(items.length, 31);
  assert.equal(items[5].textContent, "Indicador 5: Fuente 5");
  assert.ok(!items.some((li) => li.textContent.includes("SIATA")));
  assert.equal(doc.querySelectorAll("[style]").length, 0);
});

test("sin KB: el control funciona y la lista queda pendiente; actualizarFuentes la rellena", () => {
  const { doc } = nuevoDoc();
  const aviso = crearUiAviso({ documento: doc });
  const contenido = doc.getElementById("aviso-contenido");
  assert.match(contenido.textContent, /aparecerá cuando terminen de cargar/);
  assert.equal(contenido.querySelector(".aviso-fuentes"), null);
  aviso.actualizarFuentes(kbDe(3));
  assert.equal(contenido.querySelectorAll(".aviso-fuentes li").length, 3);
});

test("texto del KB con HTML se muestra literal", () => {
  const { doc } = nuevoDoc();
  const kb = { series: { catalogo: [{ clave: "x", nombre: "<img src=x onerror=alert(1)>", fuente: "<b>F</b>", anios: [2022] }] } };
  crearUiAviso({ documento: doc, kb });
  const li = doc.querySelector(".aviso-fuentes li");
  assert.equal(li.children.length, 0);
  assert.equal(li.textContent, "<img src=x onerror=alert(1)>: <b>F</b>");
  assert.equal(doc.querySelectorAll("img").length, 0);
});

test("respaldo sin showModal: atributo open, .fondo-modal, Escape cierra y el foco vuelve", () => {
  const { doc, window } = nuevoDoc({ sinShowModal: true });
  const aviso = crearUiAviso({ documento: doc, kb: kbDe(2) });
  const abrir = doc.getElementById("aviso-abrir");
  const dialogo = doc.getElementById("aviso");
  abrir.click();
  assert.ok(dialogo.hasAttribute("open"));
  assert.equal(doc.querySelectorAll(".fondo-modal").length, 1);
  assert.equal(abrir.getAttribute("aria-expanded"), "true");
  doc.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  assert.ok(!dialogo.hasAttribute("open"));
  assert.equal(doc.querySelectorAll(".fondo-modal").length, 0);
  assert.equal(doc.activeElement, abrir);

  abrir.click();
  doc.querySelector(".fondo-modal").click();
  assert.ok(!aviso.estaAbierto());

  abrir.click();
  doc.getElementById("aviso-cerrar").click();
  assert.ok(!aviso.estaAbierto());
  assert.equal(doc.activeElement, abrir);
});

test("con showModal/close nativos: los usa y devuelve el foco al cerrar", () => {
  const { doc, window } = nuevoDoc();
  const dialogo = doc.getElementById("aviso");
  const llamadas = [];
  dialogo.showModal = () => { llamadas.push("showModal"); dialogo.setAttribute("open", ""); };
  dialogo.close = () => {
    llamadas.push("close");
    dialogo.removeAttribute("open");
    dialogo.dispatchEvent(new window.Event("close"));
  };
  crearUiAviso({ documento: doc, kb: kbDe(1) });
  const abrir = doc.getElementById("aviso-abrir");
  abrir.click();
  doc.getElementById("aviso-cerrar").click();
  assert.deepEqual(llamadas, ["showModal", "close"]);
  assert.equal(doc.querySelectorAll(".fondo-modal").length, 0);
  assert.equal(doc.activeElement, abrir);
});

test("los textos fijos no usan términos causales fuera de la negación", () => {
  const prohibidos = /\b(causa|causas|provoca|provocan)\b|efecto de/i;
  for (const texto of Object.values(TEXTOS_AVISO)) assert.doesNotMatch(texto, prohibidos);
});
