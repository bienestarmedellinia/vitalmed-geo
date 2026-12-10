// Integración de js/main.js con jsdom, un fetch espía y un doble de maplibregl.
// Requisitos 2.4, 2.5, 4.1, 5.1, 5.4, 5.5, 5.6, 6.6, 7.4, 15.1 y 15.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { iniciarApp, formatearValor } from "../js/main.js";
import { KB_URL, GEOJSON_URL, PALETA, COLOR_SIN_DATO } from "../js/config.js";
import { ID_INDICE } from "../js/model.js";
import { MENSAJES, NOTA_PANEL_SIN_MAPA } from "../js/ui-error.js";
import { ID_FUENTE_TERRITORIOS, ID_CAPA_RELLENO } from "../js/map.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

const KB = () => ({
  meta: {},
  series: {
    territorios: { 1: "Popular", 10: "La Candelaria" },
    catalogo: [
      { clave: "mortalidad", nombre: "Tasa de mortalidad", unidad: "por 100.000", dimension: "salud",
        fuente: "MEData", anios: [2020, 2021] },
      { clave: "ecv", nombre: "Índice ECV", unidad: "%", dimension: "social", fuente: "ECV", anios: [2019] },
    ],
    datos: {
      mortalidad: {
        valores: { 1: { 2020: 10.5, 2021: 12.25 }, 10: { 2020: 20, 2021: 30 } },
        ciudad: { 2020: 15, 2021: 18 },
      },
      ecv: { valores: { 1: { 2019: 40 } }, ciudad: {} },
    },
  },
  indicadores: {
    indice_priorizacion: {
      fuente: "Cálculo propio",
      ranking: [
        { comuna: 1, nombre: "Popular", indice: 45.5, tasa_mortalidad: 1, tasa_suicidio: 2 },
        { comuna: 10, nombre: "La Candelaria", indice: 80, tasa_mortalidad: 3, tasa_suicidio: 4 },
      ],
    },
    pm25_siata: { no: "usar" },
  },
});

const GEO = () => ({
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { codigo: "01", nombre: "Popular" },
      geometry: { type: "Polygon", coordinates: [[[-75.6, 6.2], [-75.5, 6.2], [-75.5, 6.3], [-75.6, 6.2]]] } },
    { type: "Feature", properties: { codigo: "10", nombre: "La Candelaria" },
      geometry: { type: "Polygon", coordinates: [[[-75.7, 6.1], [-75.6, 6.1], [-75.6, 6.25], [-75.7, 6.1]]] } },
  ],
});

/** Doble de maplibregl que registra los mapas creados y sus llamadas. */
function crearDoble() {
  const mapas = [];
  class MapDoble {
    constructor(opciones) {
      this.opciones = opciones;
      this.handlers = [];
      this.estados = new Map();
      this.setFeatureState_n = 0;
      this.consulta = [];
      mapas.push(this);
    }
    on(evento, capaOFn, fn) {
      if (typeof capaOFn === "function") this.handlers.push({ evento, capa: null, fn: capaOFn });
      else this.handlers.push({ evento, capa: capaOFn, fn });
    }
    emitir(evento, capa = null, e = {}) {
      for (const h of this.handlers) if (h.evento === evento && h.capa === capa) h.fn(e);
    }
    addSource() {}
    addLayer() {}
    fitBounds() {}
    resize() {}
    remove() {}
    setFeatureState(ref, estado) {
      this.setFeatureState_n++;
      const clave = `${ref.source}:${ref.id}`;
      this.estados.set(clave, { ...(this.estados.get(clave) ?? {}), ...estado });
    }
    color(cod) {
      return this.estados.get(`${ID_FUENTE_TERRITORIOS}:${cod}`)?.color;
    }
    queryRenderedFeatures() { return this.consulta; }
  }
  return { maplibregl: { Map: MapDoble }, mapas };
}

/** Fetch espía. `plan(url, n)` devuelve la respuesta de la llamada n (empezando en 1). */
function crearFetch(plan) {
  const llamadas = [];
  const fetchImpl = async (url, opciones) => {
    llamadas.push({ url: String(url), opciones });
    return plan(String(url), llamadas.length);
  };
  return { fetchImpl, llamadas };
}

const okJson = (obj) => new Response(JSON.stringify(obj), { status: 200 });
const planOk = (url) => (url === KB_URL ? okJson(KB()) : okJson(GEO()));

/** jsdom con index.html y WebGL simulado (jsdom no lo implementa). */
function crearDom({ webgl = true } = {}) {
  const dom = new JSDOM(HTML);
  const w = dom.window;
  if (webgl) {
    w.WebGLRenderingContext = function WebGLRenderingContext() {};
    w.HTMLCanvasElement.prototype.getContext = () => ({});
  }
  return dom;
}

function arrancar({ plan = planOk, webgl = true, conMapLibre = true } = {}) {
  const dom = crearDom({ webgl });
  const { maplibregl, mapas } = crearDoble();
  const { fetchImpl, llamadas } = crearFetch(plan);
  const app = iniciarApp({
    ventana: dom.window,
    documento: dom.window.document,
    fetchImpl,
    maplibregl: conMapLibre ? maplibregl : undefined,
  });
  return { dom, doc: dom.window.document, app, mapas, llamadas };
}

test("descarga KB y GeoJSON en paralelo: exactamente 2 llamadas, URL exacta del KB (4.1, 15.1)", async () => {
  const pendientes = [];
  const dom = crearDom();
  const { maplibregl } = crearDoble();
  const llamadas = [];
  const fetchImpl = (url) => {
    llamadas.push(String(url));
    return new Promise((resolver) => pendientes.push({ url: String(url), resolver }));
  };
  const app = iniciarApp({ ventana: dom.window, documento: dom.window.document, fetchImpl, maplibregl });
  await new Promise((r) => setImmediate(r));
  // Ambas descargas se lanzan antes de que ninguna responda.
  assert.equal(llamadas.length, 2);
  assert.deepEqual([...llamadas].sort(), [GEOJSON_URL, KB_URL].sort());
  assert.ok(llamadas.includes("https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json"));
  assert.equal(dom.window.document.getElementById("estado-carga").hidden, false, "indicador de carga (5.7)");
  for (const p of pendientes) p.resolver(p.url === KB_URL ? okJson(KB()) : okJson(GEO()));
  assert.equal(await app.listo, true);
  assert.equal(llamadas.length, 2);
  app.destruir();
});

test("capa por defecto: índice de priorización 2022 con coropleta y leyenda (6.6)", async () => {
  const { doc, app, mapas } = arrancar();
  assert.equal(await app.listo, true);
  const estado = app.store.obtenerEstado();
  assert.equal(estado.fase, "listo");
  assert.equal(estado.capaId, ID_INDICE);
  assert.equal(estado.anio, 2022);
  assert.equal(mapas.length, 1);

  // Los colores pendientes se aplican al cargar el mapa; ningún territorio con registro es neutro.
  mapas[0].emitir("load");
  for (const cod of ["1", "10"]) {
    assert.ok(PALETA.includes(mapas[0].color(cod)), `color de ${cod}`);
    assert.notEqual(mapas[0].color(cod), COLOR_SIN_DATO);
  }
  assert.notEqual(mapas[0].color("1"), mapas[0].color("10"));

  const leyenda = doc.getElementById("leyenda");
  assert.equal(leyenda.querySelector(".leyenda-titulo").textContent, "Índice de priorización");
  assert.match(leyenda.textContent, /Año 2022/);
  assert.match(leyenda.textContent, /Sin dato/);
  assert.match(leyenda.textContent, /Cálculo propio/);
  const radio = doc.querySelector(`input[type=radio][value="${ID_INDICE}"]`);
  assert.equal(radio.checked, true);
  assert.equal(doc.getElementById("panel-anio").disabled, true);
  assert.equal(doc.getElementById("estado-carga").hidden, true);
  assert.equal(doc.getElementById("error-banner").hidden, true);
  assert.match(doc.getElementById("aviso-contenido").textContent, /MEData/, "fuentes en el aviso");
  assert.equal(doc.querySelectorAll("[style]").length, 0);
  app.destruir();
});

test("cambiar capa, año y territorio actualiza coropleta y leyenda sin descargar (7.4, 15.2)", async () => {
  const { doc, app, mapas, llamadas } = arrancar();
  await app.listo;
  const mapa = mapas[0];
  mapa.emitir("load");

  const radio = doc.querySelector('input[type=radio][value="mortalidad"]');
  radio.checked = true;
  radio.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
  assert.equal(app.store.obtenerEstado().capaId, "mortalidad");
  assert.equal(app.store.obtenerEstado().anio, 2021);
  const leyenda = doc.getElementById("leyenda");
  assert.equal(leyenda.querySelector(".leyenda-titulo").textContent, "Tasa de mortalidad");
  assert.match(leyenda.textContent, /Año 2021/);

  const n = mapa.setFeatureState_n;
  const select = doc.getElementById("panel-anio");
  select.value = "2020";
  select.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
  assert.equal(app.store.obtenerEstado().anio, 2020);
  assert.match(leyenda.textContent, /Año 2020/);
  // Un setFeatureState por territorio: el suscriptor no está duplicado.
  assert.equal(mapa.setFeatureState_n - n, 2);

  // Clic en un territorio abre la Ficha; fuera la cierra.
  mapa.consulta = [{ id: "10" }];
  mapa.emitir("click", null, { point: { x: 1, y: 1 } });
  assert.equal(app.store.obtenerEstado().territorioSeleccionado, "10");
  assert.equal(doc.getElementById("ficha").hidden, false);
  mapa.consulta = [];
  mapa.emitir("click", null, { point: { x: 1, y: 1 } });
  assert.equal(doc.getElementById("ficha").hidden, true);

  app.store.seleccionarCapa("ecv");
  // ecv sin dato para "10": color neutro.
  assert.equal(mapa.color("10"), COLOR_SIN_DATO);
  assert.equal(llamadas.length, 2, "navegar no descarga");
  app.destruir();
});

test("el selector 'Territorio' abre la misma Ficha que el clic en el mapa y recibe el foco al cerrar (11.13, 11.15, 11.17)", async () => {
  const { doc, app, mapas } = arrancar();
  assert.equal(await app.listo, true);
  const mapa = mapas[0];
  mapa.emitir("load");
  const select = doc.getElementById("panel-territorio");
  const ficha = doc.getElementById("ficha");
  const cerrar = doc.getElementById("ficha-cerrar");
  assert.deepEqual([...select.options].map((o) => o.value), ["", "10", "1"], "La Candelaria antes que Popular");

  select.focus();
  select.value = "10";
  select.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
  assert.equal(app.store.obtenerEstado().territorioSeleccionado, "10");
  assert.equal(ficha.hidden, false);
  assert.match(doc.getElementById("ficha-titulo").textContent, /^La Candelaria/);
  assert.equal(doc.activeElement, cerrar);
  const desdeSelector = ficha.innerHTML;

  cerrar.click();
  assert.equal(ficha.hidden, true);
  assert.equal(app.store.obtenerEstado().territorioSeleccionado, null);
  assert.equal(doc.activeElement, select, "el foco vuelve al selector");
  assert.equal(select.value, "");

  // El mismo territorio por clic en el mapa: misma Ficha, y el selector lo refleja.
  mapa.consulta = [{ id: "10" }];
  mapa.emitir("click", null, { point: { x: 1, y: 1 } });
  assert.equal(ficha.hidden, false);
  assert.equal(ficha.innerHTML, desdeSelector);
  assert.equal(select.value, "10");

  // Escape también devuelve el foco al selector y lo deja vacío.
  doc.dispatchEvent(new doc.defaultView.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(ficha.hidden, true);
  assert.equal(doc.activeElement, select);
  assert.equal(select.value, "");
  app.destruir();
});

test("el rótulo de hover muestra nombre y valor en es-CO con unidad, o Sin dato (7.9)", async () => {
  const { doc, app, mapas } = arrancar();
  await app.listo;
  const mapa = mapas[0];
  mapa.emitir("load");
  app.store.seleccionarCapa("mortalidad");
  mapa.emitir("mousemove", ID_CAPA_RELLENO, { features: [{ id: "1" }], point: { x: 5, y: 5 } });
  const rotulo = doc.getElementById("mapa-rotulo");
  assert.equal(rotulo.hidden, false);
  assert.equal(rotulo.querySelector(".rotulo-nombre").textContent, "Popular");
  assert.equal(rotulo.querySelector(".rotulo-valor").textContent, "12,25 por 100.000");
  app.store.seleccionarCapa("ecv");
  mapa.emitir("mousemove", ID_CAPA_RELLENO, { features: [{ id: "10" }], point: { x: 5, y: 5 } });
  assert.equal(rotulo.querySelector(".rotulo-valor").textContent, "Sin dato");
  assert.equal(formatearValor(null, "%"), "Sin dato");
  assert.equal(formatearValor(1234.5, "%"), "1.234,50 %");
  app.destruir();
});

test("fallo del KB: mensaje, sin coropleta ni mapa; Reintentar repite las 2 descargas (5.1, 5.4, 5.5)", async () => {
  let fallar = true;
  const { doc, app, mapas, llamadas } = arrancar({
    plan: (url) => {
      if (url === KB_URL && fallar) return new Response("error", { status: 500 });
      return planOk(url);
    },
  });
  assert.equal(await app.listo, false);
  assert.equal(llamadas.length, 2);
  const banner = doc.getElementById("error-banner");
  assert.equal(banner.hidden, false);
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.descarga);
  const reintentar = doc.getElementById("error-reintentar");
  assert.equal(reintentar.hidden, false);
  assert.equal(mapas.length, 0, "sin coropleta: no se crea el mapa");
  assert.equal(doc.getElementById("leyenda").childElementCount, 0);
  assert.equal(app.store.obtenerEstado().fase, "error");
  assert.equal(doc.getElementById("estado-carga").hidden, true);

  fallar = false;
  reintentar.click();
  assert.equal(await app.ultimaCarga(), true);
  assert.equal(llamadas.length, 4, "Reintentar hace exactamente otras 2 descargas");
  assert.deepEqual(llamadas.slice(2).map((l) => l.url).sort(), [GEOJSON_URL, KB_URL].sort());
  assert.equal(mapas.length, 1);
  assert.equal(banner.hidden, true);
  assert.equal(app.store.obtenerEstado().capaId, ID_INDICE);

  // Un segundo reintento (programático) reutiliza el mapa y no duplica oyentes.
  assert.equal(await app.cargar(), true);
  assert.equal(mapas.length, 1);
  mapas[0].emitir("load");
  const n = mapas[0].setFeatureState_n;
  app.store.seleccionarCapa("mortalidad");
  assert.equal(mapas[0].setFeatureState_n - n, 2);
  assert.equal(doc.querySelectorAll('input[type=radio][value="mortalidad"]').length, 1);
  app.destruir();
});

test("fallo del GeoJSON: mensaje de límites territoriales (5.6)", async () => {
  const { doc, app, mapas } = arrancar({
    plan: (url) => (url === GEOJSON_URL ? new Response("x", { status: 404 }) : planOk(url)),
  });
  assert.equal(await app.listo, false);
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.geo);
  assert.equal(mapas.length, 0);
  app.destruir();
});

test("sin WebGL: no se crea el mapa, no se descarga y el panel muestra una nota (2.4, 2.5)", async () => {
  const { doc, app, mapas, llamadas } = arrancar({ webgl: false });
  assert.equal(await app.listo, false);
  assert.equal(mapas.length, 0);
  assert.equal(llamadas.length, 0);
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.webgl);
  assert.equal(doc.getElementById("error-reintentar").hidden, true);
  assert.equal(doc.querySelector("#panel-capas .panel-nota").textContent, NOTA_PANEL_SIN_MAPA);
  assert.equal(doc.querySelectorAll("#panel-capas input").length, 0);
  // El aviso funciona aunque no haya mapa.
  doc.getElementById("aviso-abrir").click();
  assert.equal(doc.getElementById("aviso").hasAttribute("open"), true);
  app.destruir();
});

test("sin MapLibre: mensaje de biblioteca no cargada (2.3)", async () => {
  const { doc, app, mapas, llamadas } = arrancar({ conMapLibre: false });
  assert.equal(await app.listo, false);
  assert.equal(mapas.length, 0);
  assert.equal(llamadas.length, 0);
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.maplibre);
});
