// Feature: geoportal-bienestar-medellin, Property 14: Fuentes y último año disponible
// **Validates: Requirements 12.5, 12.6**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { construirCapas, etiquetaUltimoAnio, fuentes } from "../js/model.js";
import { ANIO_MEDATA } from "../js/config.js";

const NUM_RUNS = 200;

// Claves de indicador únicas que no empiezan por "pm25" (el PM2.5 no está en el catálogo de v1).
const arbClave = fc
  .stringMatching(/^[a-z][a-z0-9_]{0,11}$/)
  .filter((c) => !/^pm25/i.test(c));

const arbAnios = fc.array(fc.integer({ min: 2000, max: 2030 }), { maxLength: 8 });

const arbEntrada = (clave) =>
  fc.record({
    clave: fc.constant(clave),
    nombre: fc.string({ maxLength: 30 }),
    unidad: fc.string({ maxLength: 15 }),
    dimension: fc.constantFrom("salud", "social"),
    fuente: fc.string({ maxLength: 40 }),
    anios: arbAnios,
  });

const arbCatalogo = fc
  .uniqueArray(arbClave, { maxLength: 15 })
  .chain((claves) => fc.tuple(...claves.map(arbEntrada)));

test("Property 14: la lista de fuentes contiene la fuente de cada entrada del catálogo", () => {
  fc.assert(
    fc.property(arbCatalogo, (catalogo) => {
      const lista = fuentes({ series: { catalogo } });
      assert.equal(lista.length, catalogo.length);
      for (const e of catalogo) {
        const f = lista.find((x) => x.clave === e.clave);
        assert.ok(f, `falta la clave ${e.clave}`);
        assert.equal(f.fuente, e.fuente);
        assert.equal(f.nombre, e.nombre);
      }
    }),
    { numRuns: NUM_RUNS }
  );
});

test("Property 14: etiquetaUltimoAnio devuelve max(anios) si y solo si max(anios) < 2022", () => {
  fc.assert(
    fc.property(arbCatalogo, (catalogo) => {
      const { grupos } = construirCapas({ series: { catalogo } });
      const capas = [...grupos.salud, ...grupos.social];
      assert.equal(capas.length, catalogo.length);
      for (const capa of capas) {
        const entrada = catalogo.find((e) => e.clave === capa.id);
        const esperado =
          entrada.anios.length === 0
            ? null
            : Math.max(...entrada.anios) < ANIO_MEDATA
              ? Math.max(...entrada.anios)
              : null;
        assert.equal(etiquetaUltimoAnio(capa), esperado);
      }
    }),
    { numRuns: NUM_RUNS }
  );
});

test("Property 14: la capa del índice (2022) no lleva etiqueta de último año", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 20 }), (fuente) => {
      const { indice } = construirCapas({
        series: { catalogo: [] },
        indicadores: { indice_priorizacion: { fuente } },
      });
      assert.equal(etiquetaUltimoAnio(indice), null);
    }),
    { numRuns: NUM_RUNS }
  );
});
