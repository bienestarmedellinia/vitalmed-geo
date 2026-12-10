// Feature: geoportal-bienestar-medellin, Property 19: El selector de territorio refleja la Ficha
// **Validates: Requirements 11.13, 11.14, 11.15, 11.16**
//
// Sobre index.html montado con jsdom, con crearStore, crearPanel y montarFicha cableados como en
// js/main.js, para cualquier secuencia de acciones (elegir una opción del selector, elegir la
// opción vacía, seleccionarTerritorio(cod) como el clic en el mapa, seleccionarTerritorio(null)
// como el clic fuera, cerrar con #ficha-cerrar, Escape, cambiar capa o año, y colapsar o
// expandir el panel con #panel-alternar), después de cada acción:
//   1. select.value === (territorioSeleccionado ?? ""),
//   2. la Ficha está visible si y solo si territorioSeleccionado !== null (⇔ select.value !== ""),
//      y muestra el Territorio select.value,
//   3. tras cerrar una Ficha abierta con el botón o con Escape, el foco está en el selector,
//      o en #panel-alternar si el panel está colapsado (aria-expanded="false").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";
import { crearPanel } from "../js/ui-panel.js";
import { montarFicha, nombreTerritorio } from "../js/ui-ficha.js";

const NUM_RUNS = 150;
const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** 16 comunas y 5 corregimientos, como en el KB real. */
const TERRITORIOS = {
  "1": "Popular", "2": "Santa Cruz", "3": "Manrique", "4": "Aranjuez", "5": "Castilla",
  "6": "Doce de Octubre", "7": "Robledo", "8": "Villa Hermosa", "9": "Buenos Aires",
  "10": "La Candelaria", "11": "Laureles - Estadio", "12": "La América", "13": "San Javier",
  "14": "El Poblado", "15": "Guayabal", "16": "Belén", "50": "Palmitas",
  "60": "San Cristóbal", "70": "Altavista", "80": "San Antonio de Prado", "90": "Santa Elena",
};
const CODIGOS = Object.keys(TERRITORIOS);

function kbPrueba() {
  const valores = {};
  for (const c of CODIGOS) valores[c.padStart(2, "0")] = { "2020": Number(c) + 0.5, "2021": Number(c) * 2 };
  return {
    series: {
      territorios: { ...TERRITORIOS },
      catalogo: [
        { clave: "tasa_a", nombre: "Tasa A", unidad: "por 1.000", tema: "t", dimension: "salud", fuente: "MEData", anios: [2020, 2021, 2022] },
        { clave: "social_b", nombre: "Social B", unidad: "%", tema: "t", dimension: "social", fuente: "ECV", anios: [2018, 2019] },
      ],
      datos: {
        tasa_a: { valores, ciudad: { "2020": 9, "2021": 10 } },
        social_b: { valores: { "1": { "2018": 40 } } },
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

/** GeoJSON con nombre propio para algunos territorios (el resto cae al KB). */
const geoPrueba = {
  type: "FeatureCollection",
  features: CODIGOS.map((c, i) => ({
    type: "Feature",
    geometry: null,
    properties: { codigo: c.padStart(2, "0"), cod: c, nombre: i % 3 === 0 ? `${TERRITORIOS[c]} (geo)` : "" },
  })),
};

const CAPAS = [ID_INDICE, "tasa_a", "social_b", "desconocida"];
const ANIOS = [2018, 2019, 2020, 2021, 2022, 1999];

/** Código como lo entrega el mapa (normalizado o con cero a la izquierda). */
const arbCodMapa = fc
  .tuple(fc.constantFrom(...CODIGOS), fc.boolean())
  .map(([c, cero]) => (cero ? c.padStart(2, "0") : c));

const arbAccion = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(...CODIGOS).map((cod) => ({ tipo: "elegirOpcion", cod })) },
  { weight: 2, arbitrary: fc.constant({ tipo: "opcionVacia" }) },
  { weight: 4, arbitrary: arbCodMapa.map((cod) => ({ tipo: "clicMapa", cod })) },
  { weight: 2, arbitrary: fc.constant({ tipo: "clicFuera" }) },
  { weight: 3, arbitrary: fc.constant({ tipo: "botonCerrar" }) },
  { weight: 3, arbitrary: fc.constant({ tipo: "escape" }) },
  { weight: 2, arbitrary: fc.constantFrom(...CAPAS).map((id) => ({ tipo: "capa", id })) },
  { weight: 2, arbitrary: fc.constantFrom(...ANIOS).map((anio) => ({ tipo: "anio", anio })) },
  { weight: 1, arbitrary: fc.constant({ tipo: "anioSelect" }) },
  { weight: 2, arbitrary: fc.constant({ tipo: "alternarPanel" }) },
);

function montar() {
  const dom = new JSDOM(HTML);
  const ventana = dom.window;
  ventana.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  const documento = ventana.document;
  const store = crearStore();
  const kb = kbPrueba();
  store.iniciar(kb, geoPrueba);
  const panel = crearPanel({ store, documento, ventana });
  const ficha = montarFicha({
    store,
    documento,
    focoAlCerrar: () => panel.selectorTerritorio() ?? panel.botonAlternar(),
  });
  return { dom, ventana, documento, store, panel, ficha, kb };
}

function ejecutar(ctx, accion) {
  const { ventana, documento, store } = ctx;
  const select = documento.getElementById("panel-territorio");
  const cambiar = (el, valor) => {
    el.value = valor;
    el.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  };
  switch (accion.tipo) {
    case "elegirOpcion":
      select.focus();
      cambiar(select, accion.cod);
      break;
    case "opcionVacia":
      select.focus();
      cambiar(select, "");
      break;
    case "clicMapa":
      store.seleccionarTerritorio(accion.cod);
      break;
    case "clicFuera":
      store.seleccionarTerritorio(null);
      break;
    case "botonCerrar":
      documento.getElementById("ficha-cerrar").click();
      break;
    case "escape": {
      const destino = documento.activeElement ?? documento;
      destino.dispatchEvent(new ventana.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      break;
    }
    case "capa":
      store.seleccionarCapa(accion.id);
      break;
    case "anio":
      store.seleccionarAnio(accion.anio);
      break;
    case "anioSelect": {
      const anio = documento.getElementById("panel-anio");
      const opts = [...anio.options].map((o) => o.value);
      if (!anio.disabled && opts.length > 0) cambiar(anio, opts[0]);
      break;
    }
    case "alternarPanel":
      documento.getElementById("panel-alternar").click();
      break;
    default:
      throw new Error(`acción desconocida ${accion.tipo}`);
  }
}

function comprobar(ctx, accion, abiertaAntes, i) {
  const { documento, store, kb } = ctx;
  const select = documento.getElementById("panel-territorio");
  const seccion = documento.getElementById("ficha");
  const boton = documento.getElementById("panel-alternar");
  const { territorioSeleccionado } = store.obtenerEstado();
  const donde = `paso ${i} (${JSON.stringify(accion)})`;

  assert.equal(select.value, territorioSeleccionado ?? "", `select.value tras ${donde}`);
  assert.equal(!seccion.hidden, territorioSeleccionado !== null, `visibilidad de la Ficha tras ${donde}`);
  assert.equal(!seccion.hidden, select.value !== "", `Ficha abierta ⇔ select.value !== "" tras ${donde}`);
  if (!seccion.hidden) {
    const titulo = documento.getElementById("ficha-titulo").textContent;
    const nombre = nombreTerritorio(ctx.store.obtenerEstado().geo, kb, select.value);
    assert.ok(titulo.startsWith(nombre), `la Ficha muestra "${titulo}", se esperaba ${nombre} tras ${donde}`);
    assert.match(documento.querySelector(".ficha-codigo").textContent, new RegExp(`código ${select.value}$`));
  }

  if (abiertaAntes && (accion.tipo === "botonCerrar" || accion.tipo === "escape")) {
    const colapsado = boton.getAttribute("aria-expanded") === "false";
    const esperado = colapsado ? boton : select;
    assert.equal(
      documento.activeElement,
      esperado,
      `foco tras ${donde}: ${documento.activeElement?.id || documento.activeElement?.tagName}, se esperaba #${esperado.id}`,
    );
  }
}

test("Property 19: el selector de territorio refleja la Ficha", () => {
  fc.assert(
    fc.property(fc.array(arbAccion, { minLength: 1, maxLength: 30 }), (acciones) => {
      const ctx = montar();
      try {
        const select = ctx.documento.getElementById("panel-territorio");
        assert.ok(select, "falta el select de territorio");
        assert.equal(ctx.panel.selectorTerritorio(), select);
        comprobar(ctx, { tipo: "inicio" }, false, 0);
        acciones.forEach((accion, i) => {
          const abiertaAntes = !ctx.documento.getElementById("ficha").hidden;
          ejecutar(ctx, accion);
          comprobar(ctx, accion, abiertaAntes, i + 1);
        });
      } finally {
        ctx.ficha.destruir();
        ctx.panel.destruir();
        ctx.ventana.close();
      }
    }),
    { numRuns: NUM_RUNS },
  );
});
