// Pruebas de ejemplo por requisito (tarea 7.8).
// Cada prueba nombra el requisito que verifica. Usa jsdom sobre index.html y dobles
// de `fetch`; no usa red ni depende de js/main.js.
// Requisitos: 4.1, 5.4, 5.5, 5.6, 5.7, 6.6, 8.2, 8.3, 12.1, 12.2, 12.7, 14.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

import { cargarKB, ErrorKB, SECCIONES_REQUERIDAS } from "../js/kb.js";
import { cargarGeo, ErrorGeo } from "../js/geo.js";
import { crearStore } from "../js/store.js";
import { ID_INDICE, valoresPorTerritorio } from "../js/model.js";
import { crearPanel } from "../js/ui-panel.js";
import { montarFicha } from "../js/ui-ficha.js";
import { crearUiError, mensajeDeError } from "../js/ui-error.js";
import { crearUiAviso } from "../js/ui-aviso.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** URL exacta del KB según el Requisito 4.1 (literal, no la constante de config.js). */
const URL_KB = "https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json";

/** Textos exactos de la sección Error Handling de design.md (sin el punto final). */
const DISENO = Object.freeze({
  descarga: "No se pudieron cargar los datos del KB",
  invalido: "Los datos recibidos son inválidos",
  seccion: (x) => `Falta la sección ${x} en los datos`,
  geo: "No se pudieron cargar los límites territoriales",
  maplibre: "No se pudo cargar la biblioteca del mapa",
  webgl: "El mapa requiere WebGL, que este navegador o dispositivo no admite",
});

/** Igual al texto del diseño, admitiendo solo un punto final como diferencia. */
function igualAlDiseno(real, esperado) {
  assert.equal(String(real).replace(/\.$/, ""), esperado);
}

// ---------- Dobles y datos de prueba ----------

const kbEjemplo = () => ({
  meta: {},
  series: {
    territorios: { 1: "Popular", 10: "La Candelaria", 50: "Palmitas" },
    catalogo: [
      { clave: "mortalidad", nombre: "Tasa de mortalidad", unidad: "por 100.000", tema: "t",
        dimension: "salud", fuente: "MEData", anios: [2020, 2021, 2022] },
      { clave: "ecv", nombre: "Índice ECV", unidad: "puntos", tema: "t",
        dimension: "social", fuente: "Encuesta de Calidad de Vida", anios: [2018, 2019] },
    ],
    datos: {
      mortalidad: {
        valores: { 1: { 2020: 5, 2021: 6, 2022: 7 }, 10: { 2022: 9 } },
        ciudad: { 2020: 4, 2021: 5, 2022: 6 },
      },
      ecv: { valores: { 1: { 2018: 40, 2019: 41 } }, ciudad: { 2019: 50 } },
    },
    correlaciones: [],
  },
  indicadores: {
    indice_priorizacion: {
      fuente: "MEData",
      ranking: [
        { comuna: 10, nombre: "La Candelaria", indice: 80, n_mortalidad: 1, n_suicidio: 1,
          tasa_mortalidad: 3.5, tasa_suicidio: 1.2 },
        { comuna: 1, nombre: "Popular", indice: 55, n_mortalidad: 1, n_suicidio: 1,
          tasa_mortalidad: 2.1, tasa_suicidio: 0.4 },
      ],
    },
    pm25_siata: { estaciones: [] },
  },
});

const geoEjemplo = () => ({
  type: "FeatureCollection",
  features: ["01", "10", "50"].map((codigo) => ({
    type: "Feature",
    properties: { codigo, nombre: `T${codigo}`, cod: String(Number(codigo)) },
    geometry: { type: "Polygon", coordinates: [[[-75.6, 6.2], [-75.5, 6.2], [-75.5, 6.3], [-75.6, 6.2]]] },
  })),
});

/** Respuesta mínima compatible con lo que leen kb.js (`text`) y geo.js (`json`). */
const respuesta = (cuerpo, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  text: async () => cuerpo,
  json: async () => JSON.parse(cuerpo),
});

/** Doble de `fetch` que registra cada llamada. */
function fetchDoble(responder) {
  const llamadas = [];
  const fn = async (url, opciones) => {
    llamadas.push({ url, opciones });
    return responder(url, opciones);
  };
  fn.llamadas = llamadas;
  return fn;
}

/** Documento de index.html con matchMedia simulado (pantalla ancha). */
function nuevoDom() {
  const dom = new JSDOM(HTML);
  const ventana = dom.window;
  ventana.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  return { ventana, doc: ventana.document };
}

const esperarTareas = () => new Promise((r) => setTimeout(r, 0));

// ---------- 4.1: URL exacta del KB ----------

test("4.1: cargarKB llama a fetch una vez con la URL exacta del KB publicado", async () => {
  const fetchSim = fetchDoble(() => respuesta(JSON.stringify(kbEjemplo())));
  await cargarKB(fetchSim);
  assert.equal(fetchSim.llamadas.length, 1);
  assert.equal(fetchSim.llamadas[0].url, URL_KB);
});

test("4.1: sin argumentos, cargarKB usa el fetch global con la URL exacta", async () => {
  const original = globalThis.fetch;
  const fetchSim = fetchDoble(() => respuesta(JSON.stringify(kbEjemplo())));
  globalThis.fetch = fetchSim;
  try {
    await cargarKB();
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(fetchSim.llamadas.map((l) => l.url), [URL_KB]);
});

// ---------- Mensajes de error con los textos del diseño (5.1, 5.2, 5.3, 5.6, 2.3, 2.4) ----------

test("Error Handling: el banner muestra los textos exactos del diseño para cada error", () => {
  const { doc } = nuevoDom();
  const ui = crearUiError({ documento: doc, onReintentar: () => {} });
  const texto = () => doc.getElementById("error-mensaje").textContent;

  ui.mostrarError(new ErrorKB("descarga"));
  igualAlDiseno(texto(), DISENO.descarga);
  ui.mostrarError(new ErrorKB("invalido"));
  igualAlDiseno(texto(), DISENO.invalido);
  for (const seccion of SECCIONES_REQUERIDAS) {
    ui.mostrarError(new ErrorKB("seccion_ausente", [seccion]));
    igualAlDiseno(texto(), DISENO.seccion(seccion));
  }
  ui.mostrarError(new ErrorGeo("descarga"));
  igualAlDiseno(texto(), DISENO.geo);
  ui.mostrarError("maplibre");
  igualAlDiseno(texto(), DISENO.maplibre);
  ui.mostrarError("webgl");
  igualAlDiseno(texto(), DISENO.webgl);
});

test("Error Handling: los fallos reales de cargarKB producen el texto del diseño", async () => {
  const casos = [
    [async () => { throw new TypeError("red"); }, DISENO.descarga],
    [async () => respuesta("{}", { ok: false, status: 404 }), DISENO.descarga],
    [async () => respuesta("<html>no json</html>"), DISENO.invalido],
    [async () => respuesta(JSON.stringify({ series: { territorios: {}, catalogo: [], datos: {} } })),
      DISENO.seccion("indicadores.indice_priorizacion.ranking")],
  ];
  for (const [fetchSim, esperado] of casos) {
    const error = await cargarKB(fetchSim).then(() => null, (e) => e);
    assert.ok(error instanceof ErrorKB);
    igualAlDiseno(mensajeDeError(error), esperado);
  }
});

// ---------- 5.4: Reintentar ----------

test("5.4: ante cualquier fallo del KB o del GeoJSON se ofrece Reintentar, que repite ambas cargas", async () => {
  const { doc } = nuevoDom();
  const fetchKB = fetchDoble(() => respuesta("", { ok: false, status: 503 }));
  const fetchGeo = fetchDoble(() => respuesta(JSON.stringify(geoEjemplo())));
  let ui;
  const cargarTodo = async () => {
    try {
      await Promise.all([cargarKB(fetchKB), cargarGeo(fetchGeo)]);
    } catch (e) {
      ui.mostrarError(e);
    }
  };
  ui = crearUiError({ documento: doc, onReintentar: cargarTodo });
  const boton = doc.getElementById("error-reintentar");

  for (const error of [
    new ErrorKB("descarga"),
    new ErrorKB("invalido"),
    new ErrorKB("seccion_ausente", ["series.datos"]),
    new ErrorGeo("descarga"),
  ]) {
    ui.mostrarError(error);
    assert.equal(doc.getElementById("error-banner").hidden, false);
    assert.equal(boton.hidden, false, `sin Reintentar para ${error.name}/${error.codigo}`);
    assert.equal(boton.textContent.trim(), "Reintentar");
  }

  await cargarTodo();
  assert.equal(fetchKB.llamadas.length, 1);
  assert.equal(fetchGeo.llamadas.length, 1);
  boton.click();
  await esperarTareas();
  await esperarTareas();
  assert.equal(fetchKB.llamadas.length, 2, "Reintentar debe volver a descargar el KB");
  assert.equal(fetchGeo.llamadas.length, 2, "Reintentar debe volver a descargar el GeoJSON");
  assert.equal(fetchKB.llamadas[1].url, URL_KB);
  igualAlDiseno(doc.getElementById("error-mensaje").textContent, DISENO.descarga);
});

// ---------- 5.5: sin KB no hay coropleta ni valores ----------

test("5.5: si el KB no carga, no hay capa activa, ni controles de capa, ni Ficha con valores", async () => {
  const { doc, ventana } = nuevoDom();
  const store = crearStore();
  crearPanel({ store, documento: doc, ventana });
  montarFicha({ store, documento: doc });

  const error = await cargarKB(async () => respuesta("", { ok: false, status: 500 })).then(() => null, (e) => e);
  assert.ok(error instanceof ErrorKB);
  store.establecerFase("error");

  const estado = store.obtenerEstado();
  assert.equal(estado.fase, "error");
  assert.equal(estado.kb, null);
  assert.equal(estado.capaId, null);
  assert.equal(estado.anio, null);
  assert.equal(store.capaActiva(), null);
  assert.deepEqual(store.aniosSelector(), []);
  assert.equal(store.seleccionarCapa(ID_INDICE), false);
  assert.equal(store.seleccionarTerritorio("1"), false);

  assert.equal(doc.querySelectorAll("#panel-contenido input, #panel-contenido select").length, 0);
  assert.match(doc.querySelector("#panel-contenido .panel-nota").textContent, /no se pudieron cargar los datos/);
  assert.equal(doc.getElementById("ficha").hidden, true);
  assert.equal(doc.getElementById("ficha-contenido").children.length, 0);
  assert.equal(doc.getElementById("leyenda").children.length, 0);
});

test("5.5: tras cargar, un fallo posterior (Reintentar fallido) descarta capa y valores", () => {
  const { doc, ventana } = nuevoDom();
  const store = crearStore();
  crearPanel({ store, documento: doc, ventana });
  montarFicha({ store, documento: doc });
  store.iniciar(kbEjemplo(), geoEjemplo());
  store.seleccionarTerritorio("10");
  assert.equal(doc.getElementById("ficha").hidden, false);

  store.establecerFase("error");
  assert.equal(store.obtenerEstado().capaId, null);
  assert.equal(doc.getElementById("ficha").hidden, true);
  assert.equal(doc.querySelectorAll("#panel-contenido input").length, 0);
});

// ---------- 5.6: GeoJSON ----------

test("5.6: si el GeoJSON no carga (red, HTTP o contenido inválido) se muestra el mensaje de límites", async () => {
  const { doc } = nuevoDom();
  const ui = crearUiError({ documento: doc, onReintentar: () => {} });
  const casos = [
    async () => { throw new TypeError("red"); },
    async () => respuesta("", { ok: false, status: 404 }),
    async () => respuesta("no es json"),
    async () => respuesta(JSON.stringify({ type: "Feature" })),
  ];
  for (const fetchSim of casos) {
    const error = await cargarGeo(fetchSim).then(() => null, (e) => e);
    assert.ok(error instanceof ErrorGeo);
    ui.mostrarError(error);
    assert.equal(doc.getElementById("error-banner").hidden, false);
    igualAlDiseno(doc.getElementById("error-mensaje").textContent, DISENO.geo);
  }
});

// ---------- 5.7: indicador de carga ----------

test("5.7: mientras se espera el KB se ve el indicador de carga y se oculta al terminar", async () => {
  const { doc } = nuevoDom();
  const carga = doc.getElementById("estado-carga");
  // Estado inicial de la página: visible y anunciado a tecnologías de asistencia.
  assert.equal(carga.hidden, false);
  assert.equal(carga.getAttribute("role"), "status");
  assert.match(carga.textContent, /Cargando/);

  const ui = crearUiError({ documento: doc, onReintentar: () => {} });
  let entregar;
  const fetchPendiente = () => new Promise((r) => { entregar = r; });
  ui.mostrarCarga();
  const promesa = cargarKB(fetchPendiente, { timeoutMs: 60000 });
  await esperarTareas();
  assert.equal(carga.hidden, false, "debe verse mientras la descarga está pendiente");
  assert.equal(doc.getElementById("error-banner").hidden, true);

  entregar(respuesta(JSON.stringify(kbEjemplo())));
  await promesa;
  ui.ocultarCarga();
  assert.equal(carga.hidden, true);

  ui.mostrarCarga();
  ui.mostrarError(new ErrorKB("descarga"));
  assert.equal(carga.hidden, true, "el error oculta el indicador de carga");
});

// ---------- 6.6: capa por defecto ----------

test("6.6: al cargar el KB la capa activa es el índice de priorización con año 2022", () => {
  const { doc, ventana } = nuevoDom();
  const store = crearStore();
  crearPanel({ store, documento: doc, ventana });
  const kb = kbEjemplo();
  store.iniciar(kb, geoEjemplo());

  const estado = store.obtenerEstado();
  assert.equal(estado.fase, "listo");
  assert.equal(estado.capaId, ID_INDICE);
  assert.equal(estado.anio, 2022);
  assert.equal(store.capaActiva().tipo, "indice");

  const marcados = [...doc.querySelectorAll('input[name="capa"]:checked')];
  assert.equal(marcados.length, 1);
  assert.equal(marcados[0].value, ID_INDICE);

  // La coropleta por defecto usa el `indice` del ranking.
  const valores = valoresPorTerritorio(kb, store.capaActiva(), estado.anio);
  assert.equal(valores.get("10"), 80);
  assert.equal(valores.get("1"), 55);
  assert.equal(valores.get("50"), null);
});

// ---------- 8.2 y 8.3: año fijo del índice ----------

test("8.2: al volver al índice desde un indicador el año activo pasa a 2022", () => {
  const store = crearStore();
  store.iniciar(kbEjemplo(), geoEjemplo());
  store.seleccionarCapa("ecv");
  assert.equal(store.obtenerEstado().anio, 2019);
  store.seleccionarCapa("mortalidad");
  store.seleccionarAnio(2020);
  assert.equal(store.obtenerEstado().anio, 2020);
  assert.equal(store.seleccionarCapa(ID_INDICE), true);
  assert.equal(store.obtenerEstado().anio, 2022);
});

test("8.3: con el índice activo el selector de año está deshabilitado y muestra solo 2022", () => {
  const { doc, ventana } = nuevoDom();
  const store = crearStore();
  crearPanel({ store, documento: doc, ventana });
  store.iniciar(kbEjemplo(), geoEjemplo());
  const select = doc.getElementById("panel-anio");

  const comprobarBloqueado = () => {
    assert.equal(select.disabled, true);
    assert.equal(select.value, "2022");
    assert.deepEqual([...select.options].map((o) => o.value), ["2022"]);
  };
  comprobarBloqueado();

  // Un cambio forzado no altera el año del índice.
  assert.equal(store.seleccionarAnio(2021), false);
  assert.equal(store.obtenerEstado().anio, 2022);

  // Al pasar a un indicador se habilita; al volver al índice queda otra vez bloqueado en 2022.
  const radioEcv = doc.querySelector('input[value="ecv"]');
  radioEcv.checked = true;
  radioEcv.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  assert.equal(select.disabled, false);
  assert.equal(select.value, "2019");
  const radioIndice = doc.querySelector(`input[value="${ID_INDICE}"]`);
  radioIndice.checked = true;
  radioIndice.dispatchEvent(new ventana.Event("change", { bubbles: true }));
  comprobarBloqueado();
});

// ---------- 12.1, 12.2, 12.7, 14.3: transparencia ----------

function textoAviso() {
  const { doc } = nuevoDom();
  crearUiAviso({ documento: doc, kb: kbEjemplo() });
  return { doc, texto: doc.getElementById("aviso-contenido").textContent };
}

test("12.1: el aviso declara que los datos muestran asociación y no causalidad", () => {
  const { texto } = textoAviso();
  assert.match(texto, /Los datos muestran asociación, no causalidad/);
});

test("12.2: el aviso declara que los datos de MEData por comuna llegan hasta 2022", () => {
  const { texto } = textoAviso();
  assert.match(texto, /datos de MEData por comuna llegan hasta 2022/);
});

test("12.7: el aviso declara que el PM2.5 no está incluido en esta versión", () => {
  const { texto } = textoAviso();
  assert.match(texto, /PM2\.5 no está incluido en esta versión/);
});

test("14.3: el aviso indica que el PM2.5 queda para una versión posterior por falta de coordenadas de estaciones", () => {
  const { texto } = textoAviso();
  assert.match(texto, /versión posterior/);
  assert.match(texto, /falta de coordenadas de las estaciones/);
});

test("12.1, 12.2, 12.7, 14.3: los textos de transparencia están disponibles sin KB cargado", () => {
  const { doc } = nuevoDom();
  crearUiAviso({ documento: doc, kb: null });
  const texto = doc.getElementById("aviso-contenido").textContent;
  assert.match(texto, /asociación, no causalidad/);
  assert.match(texto, /hasta 2022/);
  assert.match(texto, /PM2\.5 no está incluido/);
  assert.match(texto, /falta de coordenadas/);
});
