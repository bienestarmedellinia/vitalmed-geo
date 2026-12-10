// Feature: geoportal-bienestar-medellin, Property 16: Navegar no vuelve a descargar
// **Validates: Requirements 15.1, 15.2**
// La carga inicial (KB y GeoJSON) ocurre fuera del store. Aquí se verifica que, tras recibir
// los datos ya descargados, ninguna acción de navegación añade llamadas a fetch.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";

const RUNS = { numRuns: 200 };

const geoEjemplo = { type: "FeatureCollection", features: [] };

// Claves de indicador válidas y distintas del índice y de PM2.5.
const clave = fc
  .stringMatching(/^[a-z][a-z0-9_]{0,11}$/)
  .filter((c) => c !== ID_INDICE && !c.startsWith("pm25"));

const indicador = fc.record({
  clave,
  dimension: fc.constantFrom("salud", "social"),
  anios: fc.uniqueArray(fc.integer({ min: 2005, max: 2024 }), { minLength: 1, maxLength: 6 }),
});

// KB con la forma de tests/store.test.js y un catálogo aleatorio.
const kb = fc.uniqueArray(indicador, { minLength: 1, maxLength: 5, selector: (i) => i.clave }).map((cat) => ({
  series: {
    territorios: { 1: "Popular", 10: "La Candelaria", 60: "San Cristóbal" },
    catalogo: cat.map((i) => ({
      clave: i.clave,
      nombre: i.clave,
      unidad: "x",
      dimension: i.dimension,
      fuente: "MEData",
      anios: [...i.anios].sort((a, b) => a - b),
    })),
    datos: {},
  },
  indicadores: { indice_priorizacion: { fuente: "MEData", ranking: [] } },
}));

// Secuencia de acciones con entradas válidas e inválidas.
const accionesPara = (k) => {
  const ids = [ID_INDICE, "pm25_siata", "no_existe", ...k.series.catalogo.map((c) => c.clave)];
  const anios = k.series.catalogo.flatMap((c) => c.anios);
  const accion = fc.oneof(
    fc.record({ tipo: fc.constant("capa"), valor: fc.constantFrom(...ids) }),
    fc.record({
      tipo: fc.constant("anio"),
      valor: fc.oneof(fc.constantFrom(...anios), fc.integer({ min: 1990, max: 2040 }), fc.constantFrom("2022", "x")),
    }),
    fc.record({
      tipo: fc.constant("territorio"),
      valor: fc.oneof(fc.constantFrom(null, "01", "10", 60, "90", "abc", ""), fc.integer({ min: -5, max: 100 })),
    }),
  );
  return fc.array(accion, { minLength: 0, maxLength: 40 });
};

const escenario = kb.chain((k) => fc.tuple(fc.constant(k), accionesPara(k)));

function aplicar(s, { tipo, valor }) {
  if (tipo === "capa") s.seleccionarCapa(valor);
  else if (tipo === "anio") s.seleccionarAnio(valor);
  else s.seleccionarTerritorio(valor);
}

test("Property 16: ninguna secuencia de acciones de navegación llama a fetch", () => {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = () => {
    llamadas++;
    return Promise.reject(new Error("sin red"));
  };
  try {
    fc.assert(
      fc.property(escenario, ([k, acciones]) => {
        llamadas = 0;
        const s = crearStore();
        s.iniciar(k, geoEjemplo);
        assert.equal(llamadas, 0, "iniciar no debe descargar");
        for (const a of acciones) {
          aplicar(s, a);
          // Las consultas derivadas que usa la interfaz tampoco descargan.
          s.capaActiva();
          s.aniosSelector();
          s.anioBloqueado();
        }
        assert.equal(llamadas, 0);
        assert.equal(s.obtenerEstado().fase, "listo");
      }),
      RUNS,
    );
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(globalThis.fetch, original);
});
