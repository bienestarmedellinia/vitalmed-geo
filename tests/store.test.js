import { test } from "node:test";
import assert from "node:assert/strict";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";

const kbEjemplo = () => ({
  series: {
    territorios: { 1: "Popular", 10: "La Candelaria" },
    catalogo: [
      { clave: "mortalidad", nombre: "mortalidad", unidad: "x", dimension: "salud",
        fuente: "MEData", anios: [2012, 2021, 2022] },
      { clave: "ecv", nombre: "ecv", unidad: "%", dimension: "social",
        fuente: "ECV", anios: [2018, 2019] },
    ],
    datos: {},
  },
  indicadores: { indice_priorizacion: { fuente: "MEData", ranking: [] } },
});
const geoEjemplo = { type: "FeatureCollection", features: [] };

function storeListo() {
  const s = crearStore();
  s.iniciar(kbEjemplo(), geoEjemplo);
  return s;
}

test("antes de iniciar está en fase cargando y sin capa activa", () => {
  const s = crearStore();
  assert.equal(s.obtenerEstado().fase, "cargando");
  assert.equal(s.obtenerEstado().capaId, null);
  assert.equal(s.seleccionarCapa("mortalidad"), false);
});

test("la capa por defecto es el índice de priorización 2022 con año bloqueado (6.6, 8.2, 8.3)", () => {
  const s = storeListo();
  const e = s.obtenerEstado();
  assert.equal(e.fase, "listo");
  assert.equal(e.capaId, ID_INDICE);
  assert.equal(e.anio, 2022);
  assert.equal(s.anioBloqueado(), true);
  assert.deepEqual(s.aniosSelector(), [2022]);
});

test("con el índice activo se ignora el cambio de año (8.3)", () => {
  const s = storeListo();
  assert.equal(s.seleccionarAnio(2021), false);
  assert.equal(s.obtenerEstado().anio, 2022);
});

test("seleccionar un indicador fija su último año aunque el año previo no esté en anios (9.3, 9.4)", () => {
  const s = storeListo();
  s.seleccionarCapa("mortalidad");
  s.seleccionarAnio(2012);
  assert.equal(s.seleccionarCapa("ecv"), true);
  assert.equal(s.obtenerEstado().capaId, "ecv");
  assert.equal(s.obtenerEstado().anio, 2019);
  assert.equal(s.anioBloqueado(), false);
  assert.deepEqual(s.aniosSelector(), [2018, 2019]);
});

test("volver al índice fija el año en 2022", () => {
  const s = storeListo();
  s.seleccionarCapa("ecv");
  s.seleccionarCapa(ID_INDICE);
  assert.equal(s.obtenerEstado().anio, 2022);
});

test("seleccionarAnio acepta solo años de la capa activa (9.2)", () => {
  const s = storeListo();
  s.seleccionarCapa("mortalidad");
  assert.equal(s.seleccionarAnio(2021), true);
  assert.equal(s.obtenerEstado().anio, 2021);
  assert.equal(s.seleccionarAnio(2015), false);
  assert.equal(s.obtenerEstado().anio, 2021);
});

test("una capa desconocida o de PM2.5 no cambia la capa activa (6.5)", () => {
  const s = storeListo();
  assert.equal(s.seleccionarCapa("pm25_siata"), false);
  assert.equal(s.seleccionarCapa("no_existe"), false);
  assert.equal(s.obtenerEstado().capaId, ID_INDICE);
});

test("el territorio se normaliza y se conserva al cambiar de capa (11.9)", () => {
  const s = storeListo();
  assert.equal(s.seleccionarTerritorio("01"), true);
  assert.equal(s.obtenerEstado().territorioSeleccionado, "1");
  s.seleccionarCapa("mortalidad");
  assert.equal(s.obtenerEstado().territorioSeleccionado, "1");
  s.seleccionarTerritorio(null);
  assert.equal(s.obtenerEstado().territorioSeleccionado, null);
});

test("los suscriptores se notifican de forma síncrona y pueden darse de baja", () => {
  const s = storeListo();
  const vistos = [];
  const baja = s.suscribir((e) => vistos.push(e.capaId));
  s.seleccionarCapa("ecv");
  assert.deepEqual(vistos, ["ecv"]);
  baja();
  s.seleccionarCapa("mortalidad");
  assert.deepEqual(vistos, ["ecv"]);
});

test("el estado expuesto es inmutable", () => {
  const s = storeListo();
  assert.throws(() => { "use strict"; s.obtenerEstado().capaId = "x"; }, TypeError);
});

test("las acciones no llaman a fetch (15.2)", () => {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = () => { llamadas++; return Promise.reject(new Error("sin red")); };
  try {
    const s = storeListo();
    s.seleccionarCapa("mortalidad");
    s.seleccionarAnio(2021);
    s.seleccionarTerritorio("10");
    s.seleccionarCapa(ID_INDICE);
    s.seleccionarTerritorio(null);
    assert.equal(llamadas, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("la fase error descarta datos y selección (5.5)", () => {
  const s = storeListo();
  s.establecerFase("error");
  const e = s.obtenerEstado();
  assert.equal(e.fase, "error");
  assert.equal(e.kb, null);
  assert.equal(e.capaId, null);
  assert.equal(s.seleccionarCapa("ecv"), false);
});
