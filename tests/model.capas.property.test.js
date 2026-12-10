// Feature: geoportal-bienestar-medellin, Property 4: Las capas salen del catálogo y excluyen el PM2.5
// **Validates: Requirements 4.2, 4.6, 6.1, 6.3, 14.1, 14.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { construirCapas, ID_INDICE } from "../js/model.js";

// Pool pequeño para forzar claves repetidas, más claves de PM2.5 en distintas grafías.
const clave = fc.oneof(
  fc.constantFrom("mortalidad", "ecv_t44", "suicidio", "a", "b"),
  fc.constantFrom("pm25", "pm25_siata", "PM25_media", "Pm25x"),
  fc.string({ maxLength: 6 }).map((s) => `k_${s}`),
);

const entrada = fc.record({
  clave,
  nombre: fc.string({ maxLength: 12 }),
  unidad: fc.string({ maxLength: 8 }),
  fuente: fc.string({ maxLength: 12 }),
  tema: fc.string({ maxLength: 6 }),
  dimension: fc.constantFrom("salud", "social", "ambiente", "otra"),
  anios: fc.array(fc.integer({ min: 2005, max: 2024 }), { maxLength: 6 }),
});

const pm25Siata = fc.record({
  fuente: fc.constant("SIATA"),
  estaciones: fc.array(
    fc.record({ id: fc.integer({ min: 1, max: 99 }), pm25: fc.double({ min: 0, max: 200, noNaN: true }) }),
    { maxLength: 4 },
  ),
});

const caso = fc.record({
  catalogo: fc.array(entrada, { maxLength: 15 }),
  fuenteIndice: fc.string({ maxLength: 12 }),
  pm25: fc.option(pm25Siata, { nil: undefined }),
});

function armarKB({ catalogo, fuenteIndice, pm25 }) {
  const indicadores = { indice_priorizacion: { fuente: fuenteIndice, anio: 2022, ranking: [] } };
  if (pm25 !== undefined) indicadores.pm25_siata = pm25;
  return { series: { territorios: {}, catalogo, datos: {} }, indicadores };
}

// Oráculo independiente: primera aparición de cada clave no PM2.5, luego solo salud/social.
function esperadas(catalogo) {
  const vistas = new Set();
  const salida = [];
  for (const e of catalogo) {
    if (/^pm25/i.test(e.clave) || vistas.has(e.clave)) continue;
    vistas.add(e.clave);
    if (e.dimension === "salud" || e.dimension === "social") salida.push(e);
  }
  return salida;
}

test("Property 4: las capas salen del catálogo y excluyen el PM2.5", () => {
  fc.assert(
    fc.property(caso, (c) => {
      const kb = armarKB(c);
      const { indice, grupos } = construirCapas(kb);

      // Cada grupo contiene solo su dimensión.
      for (const dim of ["salud", "social"]) {
        for (const capa of grupos[dim]) {
          assert.equal(capa.dimension, dim);
          assert.equal(capa.tipo, "indicador");
        }
      }

      // La unión es exactamente el catálogo filtrado, sin duplicados ni pérdidas.
      const union = [...grupos.salud, ...grupos.social];
      const ids = union.map((x) => x.id);
      assert.equal(new Set(ids).size, ids.length);
      const esp = esperadas(c.catalogo);
      assert.deepEqual([...ids].sort(), esp.map((e) => e.clave).sort());

      // nombre, unidad y fuente idénticos a los del catálogo (primera aparición).
      const porClave = new Map(esp.map((e) => [e.clave, e]));
      for (const capa of union) {
        const e = porClave.get(capa.id);
        assert.equal(capa.nombre, e.nombre);
        assert.equal(capa.unidad, e.unidad);
        assert.equal(capa.fuente, e.fuente);
      }

      // Ninguna capa referencia PM2.5.
      for (const capa of [indice, ...union]) {
        assert.ok(!/^pm25/i.test(capa.id), `capa PM2.5: ${capa.id}`);
        assert.notEqual(capa.id, "pm25_siata");
      }
      assert.equal(indice.id, ID_INDICE);
      assert.equal(indice.tipo, "indice");

      // La presencia o ausencia de indicadores.pm25_siata no cambia el resultado.
      const sinPm25 = construirCapas(armarKB({ ...c, pm25: undefined }));
      const conPm25 = construirCapas(
        armarKB({ ...c, pm25: { fuente: "SIATA", estaciones: [{ id: 1, pm25: 35 }] } }),
      );
      assert.deepEqual(conPm25, sinPm25);
      assert.deepEqual({ indice, grupos }, sinPm25);
    }),
    { numRuns: 200 },
  );
});
