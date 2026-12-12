import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";
import { montarFicha, TEXTOS, datosFicha, nombreTerritorio } from "../js/ui-ficha.js";
import { crearPanel } from "../js/ui-panel.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

function kbPrueba() {
  return {
    series: {
      territorios: { "1": "Popular", "50": "Palmitas" },
      catalogo: [
        { clave: "tasa_a", nombre: "Tasa A", unidad: "por 1.000", tema: "t", dimension: "salud", fuente: "MEData", anios: [2020, 2021, 2022] },
        { clave: "sin_ciudad", nombre: "Sin ciudad", unidad: "%", tema: "t", dimension: "social", fuente: "ECV", anios: [2018, 2019] },
      ],
      datos: {
        tasa_a: { valores: { "01": { "2020": 1234.5, "2021": 10, "2022": 12 } }, ciudad: { "2020": 9, "2022": 11 } },
        sin_ciudad: { valores: { "1": { "2018": 40, "2019": 42 } } },
      },
    },
    indicadores: {
      indice_priorizacion: {
        fuente: "Cálculo vitalmed",
        ranking: [{ comuna: 1, nombre: "Popular", indice: 77.5, tasa_mortalidad: 300.25, tasa_suicidio: 8 }],
      },
    },
  };
}

const geoPrueba = {
  type: "FeatureCollection",
  features: [{ type: "Feature", geometry: null, properties: { codigo: "01", nombre: "Popular (geo)", cod: "1" } }],
};

/**
 * @param {object} [opciones]
 * @param {(documento: Document) => any} [opciones.foco] crea el valor de `focoAlCerrar`
 *   (elemento o función) sobre el documento antes de montar la Ficha.
 */
function preparar({ foco } = {}) {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const store = crearStore();
  store.iniciar(kbPrueba(), geoPrueba);
  const focoAlCerrar = foco ? foco(documento) : undefined;
  const ficha = montarFicha({ store, documento, focoAlCerrar });
  const $ = (s) => documento.querySelector(s);
  return { dom, documento, store, ficha, $, focoAlCerrar };
}

/** Un `select` visible dentro de #panel-contenido, como el selector "Territorio". */
function selectorEnPanel(documento) {
  const select = documento.createElement("select");
  select.id = "selector-prueba";
  for (const v of ["", "1", "50"]) {
    const o = documento.createElement("option");
    o.value = v;
    o.textContent = v || "Elegir territorio";
    select.append(o);
  }
  documento.getElementById("panel-contenido").append(select);
  return select;
}

const escape = (dom, documento) =>
  documento.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

test("abre con nombre, código, valor del índice y campos del ranking (11.1, 11.2, 8.8)", () => {
  const { store, $ } = preparar();
  assert.equal($("#ficha").hidden, true);
  store.seleccionarTerritorio("01");
  assert.equal($("#ficha").hidden, false);
  assert.match($("#ficha-titulo").textContent, /^Popular \(geo\)/);
  assert.equal($(".ficha-codigo").textContent, "Comuna, código 1");
  assert.equal($(".ficha-valor").textContent, "77,50 índice (0 a 100)");
  const dd = [...$(".ficha-datos").querySelectorAll("dd")].map((n) => n.textContent);
  assert.deepEqual(dd, ["77,50", "300,25", "8,00"]);
  // El índice solo tiene 2022: sin gráfico y solo el aviso de un año (no el de Medellín).
  assert.equal($(".ficha-grafico"), null);
  assert.equal($(".ficha-mensaje").textContent, TEXTOS.unSoloAnio(2022));
  assert.equal($(".ficha-fuente").textContent, "Fuente: Cálculo vitalmed");
});

test("se actualiza al cambiar capa y año, con gráfico de dos series (9.2, 11.3, 11.4, 11.9)", () => {
  const { store, $ } = preparar();
  store.seleccionarTerritorio("1");
  store.seleccionarCapa("tasa_a");
  assert.equal($(".ficha-capa").textContent, "Tasa A (2022)");
  assert.equal($(".ficha-valor").textContent, "12,00 por 1.000");
  assert.equal($(".ficha-datos"), null);
  assert.equal($(".ficha-grafico svg").querySelectorAll("polyline").length, 2);
  assert.equal($(".ficha-mensaje"), null);
  store.seleccionarAnio(2020);
  assert.equal($(".ficha-valor").textContent, "1.234,50 por 1.000");
  assert.equal($(".ficha-fuente").textContent, "Fuente: MEData");
});

test("sin serie de Medellín y sin datos del territorio (11.6, 11.7)", () => {
  const { store, $ } = preparar();
  store.seleccionarCapa("sin_ciudad");
  store.seleccionarTerritorio("1");
  assert.equal($(".ficha-grafico svg").querySelectorAll("polyline").length, 1);
  assert.equal($(".ficha-mensaje").textContent, TEXTOS.sinSerieCiudad);
  store.seleccionarTerritorio("50");
  assert.match($("#ficha-titulo").textContent, /^Palmitas/);
  assert.equal($(".ficha-codigo").textContent, "Corregimiento, código 50");
  assert.equal($(".ficha-valor").textContent, "Sin dato");
  assert.equal($(".ficha-grafico"), null);
  assert.equal($(".ficha-mensaje").textContent, TEXTOS.sinDatos);
});

test("con un solo año de datos no se dibuja el gráfico y queda solo el aviso", () => {
  const { store, $ } = preparar();
  store.seleccionarCapa("sin_ciudad");
  store.seleccionarTerritorio("1");
  assert.ok($(".ficha-grafico"), "con dos años sí hay gráfico");
  // El territorio 1 pasa a tener solo 2019.
  const kb = kbPrueba();
  kb.series.datos.sin_ciudad.valores["1"] = { "2019": 42 };
  store.iniciar(kb, geoPrueba);
  store.seleccionarCapa("sin_ciudad");
  store.seleccionarTerritorio("1");
  assert.equal($(".ficha-grafico"), null);
  assert.equal($(".ficha-grafico svg"), null);
  const mensajes = [...$("#ficha-contenido").querySelectorAll(".ficha-mensaje")].map((n) => n.textContent);
  assert.deepEqual(mensajes, [TEXTOS.unSoloAnio(2019)], "solo el aviso, sin el de Medellín");
  assert.match(mensajes[0], /2019/);
  assert.equal($(".ficha-valor").textContent, "42,00 %");
  assert.equal($(".ficha-fuente").textContent, "Fuente: ECV");
});
test("cierra con el botón y con Escape, y devuelve el foco a focoAlCerrar (11.8, 11.10, 11.17)", () => {
  const { dom, documento, store, $, focoAlCerrar: selector } = preparar({ foco: selectorEnPanel });
  const mapa = $("#mapa");
  mapa.setAttribute("tabindex", "0");
  mapa.focus();
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  $("#ficha-cerrar").click();
  assert.equal($("#ficha").hidden, true);
  assert.equal(store.obtenerEstado().territorioSeleccionado, null);
  assert.equal(documento.activeElement, selector, "el botón de cierre lleva el foco al selector");
  assert.notEqual(documento.activeElement, mapa);
  assert.equal($("#ficha-contenido").childNodes.length, 0);

  mapa.focus();
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  escape(dom, documento);
  assert.equal($("#ficha").hidden, true);
  assert.equal(store.obtenerEstado().territorioSeleccionado, null);
  assert.equal(documento.activeElement, selector, "Escape lleva el foco al selector");
  assert.equal($("#ficha-contenido").childNodes.length, 0);
});

test("focoAlCerrar como función se resuelve al cerrar (11.17)", () => {
  let destino = null;
  const { dom, documento, store, $ } = preparar({ foco: () => () => destino });
  // Creado después de montar la Ficha, como el selector que aparece al cargar el KB.
  destino = selectorEnPanel(documento);
  store.seleccionarTerritorio("50");
  escape(dom, documento);
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, destino);
});

test("sin focoAlCerrar, cerrar con el botón vuelve al elemento que tenía el foco", () => {
  const { documento, store, $ } = preparar();
  const mapa = $("#mapa");
  mapa.setAttribute("tabindex", "0");
  mapa.focus();
  store.seleccionarTerritorio("1");
  $("#ficha-cerrar").click();
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, mapa);
});

test("cerrar por clic en el mapa no mueve el foco si estaba fuera de la Ficha (11.19)", () => {
  const { documento, store, $, focoAlCerrar: selector } = preparar({ foco: selectorEnPanel });
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  const otro = $("#aviso-abrir");
  otro.focus();
  assert.equal(documento.activeElement, otro);
  // Un clic fuera de los territorios llama a seleccionarTerritorio(null), sin motivo de cierre.
  store.seleccionarTerritorio(null);
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, otro, "el foco se queda donde estaba");
  assert.notEqual(documento.activeElement, selector);
});

test("cerrar sin motivo con el foco dentro de la Ficha lo saca de ella (11.19)", () => {
  const { documento, store, $ } = preparar({ foco: selectorEnPanel });
  const mapa = $("#mapa");
  mapa.setAttribute("tabindex", "0");
  mapa.focus();
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  store.seleccionarTerritorio(null);
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, mapa, "vuelve al elemento que tenía el foco al abrir");
  assert.equal($("#ficha").contains(documento.activeElement), false);
});

test("con el panel colapsado, Escape y el botón llevan el foco a #panel-alternar (11.17, 11.18)", () => {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const store = crearStore();
  store.iniciar(kbPrueba(), geoPrueba);
  const panel = crearPanel({ store, documento, ventana: dom.window });
  montarFicha({ store, documento, focoAlCerrar: () => panel.selectorTerritorio() ?? panel.botonAlternar() });
  const $ = (s) => documento.querySelector(s);
  const alternar = $("#panel-alternar");
  const selector = $("#panel-territorio");
  assert.ok(selector, "el panel crea el selector de territorio");

  alternar.click();
  assert.equal(alternar.getAttribute("aria-expanded"), "false");
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  escape(dom, documento);
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, alternar, "Escape con el panel colapsado");

  store.seleccionarTerritorio("50");
  $("#ficha-cerrar").click();
  assert.equal($("#ficha").hidden, true);
  assert.equal(documento.activeElement, alternar, "botón de cierre con el panel colapsado");

  // Desplegado otra vez, el destino vuelve a ser el selector.
  alternar.click();
  assert.equal(alternar.getAttribute("aria-expanded"), "true");
  store.seleccionarTerritorio("1");
  escape(dom, documento);
  assert.equal(documento.activeElement, selector);
  assert.equal(selector.value, "");
  panel.destruir();
});

test("el texto del KB se inserta como texto, no como HTML (13.11)", () => {
  const kb = kbPrueba();
  const malicioso = '<img src=x onerror="alert(1)">';
  kb.series.catalogo[0].nombre = malicioso;
  kb.series.catalogo[0].fuente = malicioso;
  kb.series.territorios["50"] = malicioso;
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const store = crearStore();
  store.iniciar(kb, null);
  montarFicha({ store, documento });
  store.seleccionarCapa("tasa_a");
  store.seleccionarTerritorio("50");
  const ficha = documento.getElementById("ficha");
  assert.equal(ficha.querySelector("img"), null);
  assert.ok(documento.getElementById("ficha-titulo").textContent.startsWith(malicioso));
  assert.equal(ficha.querySelector(".ficha-fuente").textContent, "Fuente: " + malicioso);
});

test("datosFicha y nombreTerritorio", () => {
  const kb = kbPrueba();
  assert.equal(nombreTerritorio(null, kb, "1"), "Popular");
  assert.equal(nombreTerritorio(null, kb, "2"), "Territorio 2");
  const capa = { id: ID_INDICE, tipo: "indice", nombre: "Índice", unidad: "u", fuente: "f", anios: [2022] };
  const d = datosFicha({ kb, geo: null, capa, anio: 2022, cod: "50" });
  assert.equal(d.sinDatos, true);
  assert.equal(d.ranking, null);
  assert.equal(d.valor, null);
});
