// Feature: geoportal-bienestar-medellin, Property 8: Asignación de color
// **Validates: Requirements 7.1, 7.2, 8.6, 8.7**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { calcularCortes, clasePara, colorPara } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";

const RUNS = { numRuns: 200 };

const finito = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });

// Conjuntos de valores con pocos o muchos valores distintos (de 1 a 5+ clases).
const valores = fc.oneof(
  fc.array(finito, { minLength: 1, maxLength: 60 }),
  fc
    .tuple(fc.uniqueArray(finito, { minLength: 1, maxLength: 6 }), fc.integer({ min: 1, max: 40 }))
    .chain(([pool, n]) => fc.array(fc.constantFrom(...pool), { minLength: n, maxLength: n })),
  fc.array(fc.integer({ min: 0, max: 10 }), { minLength: 1, maxLength: 80 }),
);

// Valores sin dato: nulo, ausente o no finito.
const sinDato = fc.constantFrom(null, undefined, NaN, Infinity, -Infinity);

// Cualquier valor a colorear: de los datos o arbitrario (incluso fuera del rango).
const consulta = (vals) => fc.oneof(fc.constantFrom(...vals), finito);

/** Posiciones esperadas en la paleta para k clases. */
function indicesEsperados(k, m) {
  if (k === 1) return [Math.floor((m - 1) / 2)];
  if (k >= m) return Array.from({ length: m }, (_, i) => i);
  return Array.from({ length: k }, (_, i) => Math.round((i * (m - 1)) / (k - 1)));
}

test("Property 8: el color neutro no pertenece a la paleta", () => {
  assert.ok(!PALETA.includes(COLOR_SIN_DATO));
});

test("Property 8: un valor válido recibe un color de la paleta", () => {
  fc.assert(
    fc.property(
      valores.chain((vals) => fc.tuple(fc.constant(vals), consulta(vals))),
      ([vals, v]) => {
        const cortes = calcularCortes(vals);
        const color = colorPara(v, cortes, PALETA, COLOR_SIN_DATO);
        assert.ok(PALETA.includes(color), `color ${color} fuera de la paleta`);
        assert.notEqual(color, COLOR_SIN_DATO);
      },
    ),
    RUNS,
  );
});

test("Property 8: un valor nulo, ausente o no finito recibe el color neutro", () => {
  fc.assert(
    fc.property(valores, sinDato, (vals, v) => {
      const cortes = calcularCortes(vals);
      assert.equal(colorPara(v, cortes, PALETA, COLOR_SIN_DATO), COLOR_SIN_DATO);
    }),
    RUNS,
  );
});

test("Property 8: sin cortes (capa sin datos) todo valor recibe el color neutro", () => {
  fc.assert(
    fc.property(fc.oneof(finito, sinDato), fc.array(sinDato, { maxLength: 10 }), (v, vals) => {
      const cortes = calcularCortes(vals);
      assert.deepEqual(cortes, []);
      assert.equal(colorPara(v, cortes, PALETA, COLOR_SIN_DATO), COLOR_SIN_DATO);
    }),
    RUNS,
  );
});

test("Property 8: valores iguales reciben el mismo color", () => {
  fc.assert(
    fc.property(
      valores.chain((vals) => fc.tuple(fc.constant(vals), consulta(vals))),
      ([vals, v]) => {
        const cortes = calcularCortes(vals);
        const a = colorPara(v, cortes, PALETA, COLOR_SIN_DATO);
        const b = colorPara(Number(String(v)), [...cortes], PALETA, COLOR_SIN_DATO);
        assert.equal(a, b);
        // Todas las apariciones de un mismo valor en los datos comparten color.
        const colores = new Map();
        for (const x of vals) {
          const c = colorPara(x, cortes, PALETA, COLOR_SIN_DATO);
          if (colores.has(x)) assert.equal(colores.get(x), c);
          else colores.set(x, c);
        }
      },
    ),
    RUNS,
  );
});

test("Property 8: cada clase usa el color equidistante de la paleta (1 clase → PALETA[2])", () => {
  fc.assert(
    fc.property(valores, (vals) => {
      const cortes = calcularCortes(vals);
      const k = cortes.length;
      const esperados = indicesEsperados(k, PALETA.length);
      if (k === 1) assert.equal(esperados[0], 2);
      for (const x of vals) {
        const i = clasePara(x, cortes);
        assert.equal(colorPara(x, cortes, PALETA, COLOR_SIN_DATO), PALETA[esperados[i]]);
      }
      // Clases distintas reciben colores distintos.
      const usados = cortes.map((c) => colorPara(c, cortes, PALETA, COLOR_SIN_DATO));
      assert.equal(new Set(usados).size, k);
    }),
    RUNS,
  );
});
