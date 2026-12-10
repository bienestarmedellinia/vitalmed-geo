import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";
import { montarFicha, TEXTOS, datosFicha, nombreTerritorio } from "../js/ui-ficha.js";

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

function preparar() {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const store = crearStore();
  store.iniciar(kbPrueba(), geoPrueba);
  const ficha = montarFicha({ store, documento });
  const $ = (s) => documento.querySelector(s);
  return { dom, documento, store, ficha, $ };
}

test("abre con nombre, código, valor del índice y campos del ranking (11.1, 11.2, 8.8)", () => {
  const { store, $ } = preparar();
  assert.equal($("#ficha").hidden, true);
  store.seleccionarTerritorio("01");
  assert.equal($("#ficha").hidden, false);
  assert.match($("#ficha-titulo").textContent, /^Popular \(geo\)/);
  assert.equal($(".ficha-codigo").textContent, "Comuna, código 1");
  assert.equal($(".ficha-valor").textContent, "77,5 índice (0 a 100)");
  const dd = [...$(".ficha-datos").querySelectorAll("dd")].map((n) => n.textContent);
  assert.deepEqual(dd, ["77,5", "300,25", "8"]);
  assert.equal($(".ficha-mensaje").textContent, TEXTOS.sinSerieCiudad);
  assert.equal($(".ficha-fuente").textContent, "Fuente: Cálculo vitalmed");
});

test("se actualiza al cambiar capa y año, con gráfico de dos series (9.2, 11.3, 11.4, 11.9)", () => {
  const { store, $ } = preparar();
  store.seleccionarTerritorio("1");
  store.seleccionarCapa("tasa_a");
  assert.equal($(".ficha-capa").textContent, "Tasa A (2022)");
  assert.equal($(".ficha-valor").textContent, "12 por 1.000");
  assert.equal($(".ficha-datos"), null);
  assert.equal($(".ficha-grafico svg").querySelectorAll("polyline").length, 2);
  assert.equal($(".ficha-mensaje"), null);
  store.seleccionarAnio(2020);
  assert.equal($(".ficha-valor").textContent, "1.234,5 por 1.000");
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

test("cierra con el botón y con Escape, y devuelve el foco (11.8, 11.10)", () => {
  const { dom, documento, store, $ } = preparar();
  const mapa = $("#mapa");
  mapa.setAttribute("tabindex", "0");
  mapa.focus();
  store.seleccionarTerritorio("1");
  assert.equal(documento.activeElement, $("#ficha-cerrar"));
  $("#ficha-cerrar").click();
  assert.equal($("#ficha").hidden, true);
  assert.equal(store.obtenerEstado().territorioSeleccionado, null);
  assert.equal(documento.activeElement, mapa);
  assert.equal($("#ficha-contenido").childNodes.length, 0);

  store.seleccionarTerritorio("1");
  documento.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal($("#ficha").hidden, true);
  assert.equal(store.obtenerEstado().territorioSeleccionado, null);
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
