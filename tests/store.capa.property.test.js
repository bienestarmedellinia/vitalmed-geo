// Feature: geoportal-bienestar-medellin, Property 5: Exactamente una capa activa
// For any secuencia de acciones seleccionarCapa sobre capas válidas, el estado tiene en todo
// momento una sola capaId, igual a la última capa seleccionada.
// **Validates: Requirements 6.5**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";

const geoVacio = { type: "FeatureCollection", features: [] };

/** Catálogo con claves únicas ("ind_<n>"), dimensión salud o social y años enteros. */
const arbCatalogo = fc
  .uniqueArray(fc.nat({ max: 50 }), { minLength: 1, maxLength: 8 })
  .chain((ns) =>
    fc.tuple(
      ...ns.map((n) =>
        fc.record({
          clave: fc.constant(`ind_${n}`),
          nombre: fc.string({ maxLength: 10 }),
          unidad: fc.constantFrom("%", "x", "tasa"),
          dimension: fc.constantFrom("salud", "social"),
          fuente: fc.constantFrom("MEData", "ECV"),
          anios: fc.uniqueArray(fc.integer({ min: 2005, max: 2024 }), { minLength: 1, maxLength: 5 }),
        }),
      ),
    ),
  );

const kbDe = (catalogo) => ({
  series: { territorios: { 1: "Popular", 10: "La Candelaria" }, catalogo, datos: {} },
  indicadores: { indice_priorizacion: { fuente: "MEData", ranking: [] } },
});

/** Acciones: selección de capa válida (por índice), id inválido, año o territorio. */
const arbAccion = fc.oneof(
  { weight: 5, arbitrary: fc.record({ tipo: fc.constant("capa"), i: fc.nat() }) },
  {
    weight: 1,
    arbitrary: fc.record({
      tipo: fc.constant("capaInvalida"),
      id: fc.constantFrom("pm25_siata", "no_existe", "", "IND_1"),
    }),
  },
  { weight: 2, arbitrary: fc.record({ tipo: fc.constant("anio"), anio: fc.integer({ min: 2000, max: 2030 }) }) },
  {
    weight: 2,
    arbitrary: fc.record({ tipo: fc.constant("territorio"), cod: fc.constantFrom("01", "10", null, "abc") }),
  },
);

test("Property 5: exactamente una capa activa, igual a la última seleccionada válida", () => {
  fc.assert(
    fc.property(arbCatalogo, fc.array(arbAccion, { maxLength: 40 }), (catalogo, acciones) => {
      const s = crearStore();
      s.iniciar(kbDe(catalogo), geoVacio);
      const validas = [ID_INDICE, ...catalogo.map((e) => e.clave)];
      let esperada = ID_INDICE;

      const comprobar = () => {
        const { capaId } = s.obtenerEstado();
        assert.equal(typeof capaId, "string");
        assert.equal(capaId, esperada);
        assert.equal(s.capaActiva()?.id, capaId);
      };
      comprobar();

      for (const a of acciones) {
        if (a.tipo === "capa") {
          const id = validas[a.i % validas.length];
          assert.equal(s.seleccionarCapa(id), true);
          esperada = id;
        } else if (a.tipo === "capaInvalida") {
          assert.equal(s.seleccionarCapa(a.id), false);
        } else if (a.tipo === "anio") {
          s.seleccionarAnio(a.anio);
        } else {
          s.seleccionarTerritorio(a.cod);
        }
        comprobar();
      }
    }),
    { numRuns: 200 },
  );
});
