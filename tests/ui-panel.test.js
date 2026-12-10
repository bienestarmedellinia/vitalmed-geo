import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";
import { crearPanel } from "../js/ui-panel.js";

const HTML = `<!DOCTYPE html><html lang="es"><body>
  <nav id="panel-capas" class="panel" aria-label="Capas">
    <button id="panel-alternar" class="panel__alternar" type="button" aria-expanded="true" aria-controls="panel-contenido">Capas</button>
    <div id="panel-contenido" class="panel__contenido"></div>
  </nav></body></html>`;

const kbEjemplo = () => ({
  series: {
    territorios: { 1: "Popular" },
    catalogo: [
      { clave: "mortalidad", nombre: "Mortalidad", unidad: "x", dimension: "salud",
        fuente: "MEData", anios: [2012, 2021, 2022] },
      { clave: "ecv", nombre: "<img src=x onerror=alert(1)>", unidad: "%", dimension: "social",
        fuente: "ECV", anios: [2018, 2019] },
    ],
    datos: {},
  },
  indicadores: { indice_priorizacion: { fuente: "MEData", ranking: [] } },
});

function montar({ estrecha = false, iniciar = true } = {}) {
  const dom = new JSDOM(HTML);
  const ventana = dom.window;
  ventana.matchMedia = (q) => ({
    matches: estrecha && q === "(max-width: 767.98px)",
    media: q,
    addEventListener() {},
    removeEventListener() {},
  });
  const store = crearStore();
  if (iniciar) store.iniciar(kbEjemplo(), { type: "FeatureCollection", features: [] });
  const panel = crearPanel({ store, documento: ventana.document, ventana });
  return { dom, doc: ventana.document, ventana, store, panel };
}

test("crea los grupos Índice, Salud y Social con radios de nombre común (6.1, 6.2, 6.9)", () => {
  const { doc } = montar();
  const leyendas = [...doc.querySelectorAll("#panel-contenido fieldset > legend")].map((l) => l.textContent);
  assert.deepEqual(leyendas, ["Índice de priorización", "Salud", "Social"]);
  const radios = [...doc.querySelectorAll('input[type="radio"]')];
  assert.equal(radios.length, 3);
  assert.ok(radios.every((r) => r.name === "capa"));
  assert.deepEqual(radios.map((r) => r.value), [ID_INDICE, "mortalidad", "ecv"]);
});

test("el índice queda activo con el selector deshabilitado en 2022 (6.6, 8.3)", () => {
  const { doc } = montar();
  const activo = doc.querySelector('input[name="capa"]:checked');
  assert.equal(activo.value, ID_INDICE);
  assert.ok(activo.closest("label").classList.contains("activa"));
  const select = doc.getElementById("panel-anio");
  assert.equal(select.disabled, true);
  assert.equal(select.value, "2022");
  assert.equal(doc.querySelector('label[for="panel-anio"]').textContent, "Año");
});

test("elegir un indicador activa la capa y ofrece sus años (6.4, 9.1, 9.2)", () => {
  const { doc, ventana, store } = montar();
  const radio = doc.querySelector('input[value="mortalidad"]');
  radio.checked = true;
  radio.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  assert.equal(store.obtenerEstado().capaId, "mortalidad");
  const select = doc.getElementById("panel-anio");
  assert.equal(select.disabled, false);
  assert.deepEqual([...select.options].map((o) => o.value), ["2012", "2021", "2022"]);
  assert.equal(select.value, "2022");
  select.value = "2012";
  select.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  assert.equal(store.obtenerEstado().anio, 2012);
  // El radio sigue siendo el mismo nodo: no se reconstruye el panel (se conserva el foco).
  assert.equal(doc.querySelector('input[value="mortalidad"]'), radio);
});

test("muestra 'hasta AAAA' solo si el último año es anterior a 2022 (12.6)", () => {
  const { doc } = montar();
  const hastas = [...doc.querySelectorAll(".capa-hasta")].map((s) => s.textContent);
  assert.deepEqual(hastas, ["hasta 2019"]);
  assert.equal(doc.querySelector('input[value="ecv"]').closest("label").querySelector(".capa-hasta").textContent, "hasta 2019");
});

test("el texto del KB se inserta como texto, sin crear elementos (13.11)", () => {
  const { doc } = montar();
  assert.equal(doc.querySelector("#panel-contenido img"), null);
  const nombres = [...doc.querySelectorAll(".capa-nombre")].map((s) => s.textContent);
  assert.ok(nombres.includes("<img src=x onerror=alert(1)>"));
  assert.equal(doc.querySelector("#panel-contenido [style]"), null);
});

test("el botón oculta y muestra el contenido (6.7)", () => {
  const { doc } = montar();
  const boton = doc.getElementById("panel-alternar");
  const nav = doc.getElementById("panel-capas");
  assert.equal(boton.getAttribute("aria-expanded"), "true");
  boton.click();
  assert.equal(boton.getAttribute("aria-expanded"), "false");
  assert.ok(nav.classList.contains("colapsado"));
  boton.click();
  assert.equal(boton.getAttribute("aria-expanded"), "true");
  assert.ok(!nav.classList.contains("colapsado"));
});

test("bajo 768 px inicia colapsado (6.8)", () => {
  const { doc } = montar({ estrecha: true });
  assert.equal(doc.getElementById("panel-alternar").getAttribute("aria-expanded"), "false");
  assert.ok(doc.getElementById("panel-capas").classList.contains("colapsado"));
});

test("sin datos muestra una nota y, con mostrarNota, queda sin controles (2.5, 5.5)", () => {
  const { doc, store, panel } = montar({ iniciar: false });
  assert.equal(doc.querySelector("#panel-contenido .panel-nota").textContent, "Cargando capas…");
  panel.mostrarNota("El mapa requiere WebGL");
  store.iniciar(kbEjemplo(), { type: "FeatureCollection", features: [] });
  assert.equal(doc.querySelectorAll("#panel-contenido input, #panel-contenido select").length, 0);
  assert.equal(doc.querySelector("#panel-contenido .panel-nota").textContent, "El mapa requiere WebGL");
});

// ---------- Selector de territorio (6.10, 11.12 a 11.16) ----------

/** Los 21 territorios de Medellín: 16 comunas y 5 corregimientos, como en `series.territorios`. */
const TERRITORIOS_21 = {
  1: "Popular", 2: "Santa Cruz", 3: "Manrique", 4: "Aranjuez", 5: "Castilla",
  6: "Doce de Octubre", 7: "Robledo", 8: "Villa Hermosa", 9: "Buenos Aires", 10: "La Candelaria",
  11: "Laureles Estadio", 12: "La América", 13: "San Javier", 14: "El Poblado", 15: "Guayabal",
  16: "Belén", 50: "Palmitas", 60: "San Cristóbal", 70: "Altavista", 80: "San Antonio de Prado",
  90: "Santa Elena",
};

/** Orden esperado con localeCompare(…, "es"), escrito a mano. */
const ORDEN_21 = [
  ["70", "Altavista"], ["4", "Aranjuez"], ["16", "Belén"], ["9", "Buenos Aires"],
  ["5", "Castilla"], ["6", "Doce de Octubre"], ["14", "El Poblado"], ["15", "Guayabal"],
  ["12", "La América"], ["10", "La Candelaria"], ["11", "Laureles Estadio"], ["3", "Manrique"],
  ["50", "Palmitas"], ["1", "Popular"], ["7", "Robledo"], ["80", "San Antonio de Prado"],
  ["60", "San Cristóbal"], ["13", "San Javier"], ["2", "Santa Cruz"], ["90", "Santa Elena"],
  ["8", "Villa Hermosa"],
];

function montar21() {
  const dom = new JSDOM(HTML);
  const ventana = dom.window;
  ventana.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  const kb = kbEjemplo();
  kb.series.territorios = { ...TERRITORIOS_21 };
  const store = crearStore();
  store.iniciar(kb, { type: "FeatureCollection", features: [] });
  const panel = crearPanel({ store, documento: ventana.document, ventana });
  const select = ventana.document.getElementById("panel-territorio");
  const cambiar = (valor) => {
    select.value = valor;
    select.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  };
  return { doc: ventana.document, ventana, store, panel, select, cambiar };
}

test("select #panel-territorio con label visible 'Territorio', opción vacía y 21 territorios ordenados (6.10, 11.12)", () => {
  const { doc, panel, select } = montar21();
  assert.ok(select instanceof doc.defaultView.HTMLSelectElement);
  assert.ok(doc.getElementById("panel-contenido").contains(select), "dentro del panel de capas");
  const etiqueta = doc.querySelector('label[for="panel-territorio"]');
  assert.ok(etiqueta, "label asociado");
  assert.equal(etiqueta.textContent, "Territorio");
  assert.equal(etiqueta.hidden, false);
  assert.deepEqual([...select.labels], [etiqueta]);
  const opciones = [...select.options];
  assert.equal(opciones.length, 22);
  assert.equal(opciones[0].value, "");
  assert.equal(opciones[0].textContent, "Elegir territorio");
  assert.deepEqual(opciones.slice(1).map((o) => [o.value, o.textContent]), ORDEN_21);
  assert.equal(select.value, "", "inicia en la opción vacía (11.16)");
  assert.equal(select.selectedIndex, 0);
  assert.equal(panel.selectorTerritorio(), select);
  assert.equal(panel.botonAlternar(), doc.getElementById("panel-alternar"));
  assert.equal(doc.querySelector("#panel-contenido [style]"), null);
});

test("elegir un territorio llama a seleccionarTerritorio y la opción vacía lo quita (11.13, 11.14)", () => {
  const { store, select, cambiar } = montar21();
  const llamadas = [];
  const original = store.seleccionarTerritorio.bind(store);
  store.seleccionarTerritorio = (cod) => {
    llamadas.push(cod);
    return original(cod);
  };
  cambiar("10");
  assert.equal(store.obtenerEstado().territorioSeleccionado, "10");
  assert.equal(select.value, "10");
  cambiar("");
  assert.equal(store.obtenerEstado().territorioSeleccionado, null);
  assert.equal(select.value, "");
  assert.deepEqual(llamadas, ["10", null]);
});

test("el select refleja la Ficha abierta desde el mapa y vuelve a vacío al cerrar (11.15, 11.16)", () => {
  const { store, select } = montar21();
  const opciones = [...select.options];
  // Un clic en el mapa llama a store.seleccionarTerritorio(cod).
  store.seleccionarTerritorio("50");
  assert.equal(select.value, "50");
  store.seleccionarTerritorio("1");
  assert.equal(select.value, "1");
  // Cambiar capa o año no cambia el territorio ni recrea las opciones (se conserva el foco).
  store.seleccionarCapa("mortalidad");
  store.seleccionarAnio(2012);
  assert.equal(select.value, "1");
  assert.deepEqual([...select.options], opciones);
  store.seleccionarTerritorio(null);
  assert.equal(select.value, "");
});

test("mostrarNota elimina el selector y selectorTerritorio() devuelve null (2.5)", () => {
  const { doc, panel, store } = montar21();
  assert.ok(panel.selectorTerritorio());
  panel.mostrarNota("El mapa requiere WebGL");
  assert.equal(doc.getElementById("panel-territorio"), null);
  assert.equal(doc.querySelector('label[for="panel-territorio"]'), null);
  assert.equal(panel.selectorTerritorio(), null);
  assert.equal(panel.botonAlternar(), doc.getElementById("panel-alternar"));
  store.seleccionarTerritorio("1");
  assert.equal(doc.getElementById("panel-territorio"), null);
});

test("sin KB no hay selector de territorio", () => {
  const { doc, panel } = montar({ iniciar: false });
  assert.equal(doc.getElementById("panel-territorio"), null);
  assert.equal(panel.selectorTerritorio(), null);
  assert.equal(panel.botonAlternar(), doc.getElementById("panel-alternar"));
});
