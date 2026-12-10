// Feature: geoportal-bienestar-medellin, Property 6: El año resultante de seleccionar una capa
// **Validates: Requirements 8.2, 9.1, 9.3, 9.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { crearStore } from "../js/store.js";
import { ID_INDICE } from "../js/model.js";

const ANIO_INDICE = 2022;

// Años con repetidos y en cualquier orden; siempre al menos uno.
const anios = fc.array(fc.integer({ min: 2005, max: 2024 }), { minLength: 1, maxLength: 8 });

// Catálogo de indicadores con claves únicas (no PM2.5) y dimensión salud o social.
const catalogo = fc
  .uniqueArray(fc.string({ minLength: 1, maxLength: 6 }).map((s) => `k_${s}`), {
    minLength: 1,
    maxLength: 6,
  })
  .chain((claves) =>
    fc.tuple(
      ...claves.map((clave) =>
        fc.record({
          clave: fc.constant(clave),
          nombre: fc.constant(clave),
          unidad: fc.constant("u"),
          fuente: fc.constant("F"),
          dimension: fc.constantFrom("salud", "social"),
          anios,
        }),
      ),
    ),
  );

// Secuencia de acciones: seleccionar una capa (índice de la lista o el índice de priorización)
// o intentar fijar un año cualquiera, esté o no en los años de la capa activa.
const accion = fc.oneof(
  fc.record({ tipo: fc.constant("capa"), pos: fc.nat(), indice: fc.boolean() }),
  fc.record({ tipo: fc.constant("anio"), anio: fc.integer({ min: 2000, max: 2030 }) }),
);

const caso = fc.record({ catalogo, acciones: fc.array(accion, { minLength: 1, maxLength: 20 }) });

function armarKB(cat) {
  return {
    series: { territorios: { 1: "Popular" }, catalogo: cat, datos: {} },
    indicadores: { indice_priorizacion: { fuente: "MEData", anio: 2022, ranking: [] } },
  };
}

// Oráculo independiente: años únicos ascendentes de la entrada del catálogo.
const aniosEsperados = (entrada) => [...new Set(entrada.anios)].sort((a, b) => a - b);

test("Property 6: el año tras seleccionar capa es el último disponible (2022 para el índice)", () => {
  fc.assert(
    fc.property(caso, ({ catalogo: cat, acciones }) => {
      const s = crearStore();
      s.iniciar(armarKB(cat), { type: "FeatureCollection", features: [] });

      for (const a of acciones) {
        if (a.tipo === "anio") {
          s.seleccionarAnio(a.anio);
          if (s.obtenerEstado().capaId === ID_INDICE) {
            // Con el índice activo el año sigue bloqueado en 2022 (8.2).
            assert.equal(s.obtenerEstado().anio, ANIO_INDICE);
          }
          continue;
        }

        const anioPrevio = s.obtenerEstado().anio;
        if (a.indice) {
          assert.equal(s.seleccionarCapa(ID_INDICE), true);
          assert.equal(s.obtenerEstado().capaId, ID_INDICE);
          assert.equal(s.obtenerEstado().anio, ANIO_INDICE, `año previo ${anioPrevio}`);
          assert.deepEqual(s.aniosSelector(), [ANIO_INDICE]);
          assert.equal(s.anioBloqueado(), true);
        } else {
          const entrada = cat[a.pos % cat.length];
          const esperados = aniosEsperados(entrada);
          assert.equal(s.seleccionarCapa(entrada.clave), true);
          assert.equal(s.obtenerEstado().capaId, entrada.clave);
          // max(anios), sin importar el año activo previo (9.3, 9.4).
          assert.equal(s.obtenerEstado().anio, Math.max(...entrada.anios), `año previo ${anioPrevio}`);
          // El selector ofrece exactamente los años de la capa (9.1).
          assert.deepEqual(s.aniosSelector(), esperados);
          assert.equal(s.anioBloqueado(), false);
        }
      }
    }),
    { numRuns: 200 },
  );
});
