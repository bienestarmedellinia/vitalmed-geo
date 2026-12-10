// Feature: geoportal-bienestar-medellin, Property 7: Clases por cuantiles
// **Validates: Requirements 7.3, 7.5, 7.6**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { calcularCortes, clasePara } from "../js/classify.js";

const RUNS = { numRuns: 200 };

const finito = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });

// Mezcla arreglos con muchos repetidos (pocos valores distintos) y arreglos dispersos.
const finitos = fc.oneof(
  fc.array(finito, { minLength: 1, maxLength: 60 }),
  fc
    .tuple(fc.uniqueArray(finito, { minLength: 1, maxLength: 8 }), fc.integer({ min: 1, max: 60 }))
    .chain(([pool, n]) => fc.array(fc.constantFrom(...pool), { minLength: n, maxLength: n })),
  fc.array(fc.integer({ min: 0, max: 10 }), { minLength: 1, maxLength: 80 }),
);

// Valores inválidos que deben ignorarse.
const invalido = fc.constantFrom(null, undefined, NaN, Infinity, -Infinity);

// Arreglo con al menos un finito, intercalado con inválidos.
const entrada = fc
  .tuple(finitos, fc.array(invalido, { maxLength: 10 }), fc.integer())
  .map(([vals, ruido, semilla]) => {
    const todo = [...vals];
    ruido.forEach((r, i) => todo.splice(Math.abs(semilla + i) % (todo.length + 1), 0, r));
    return { todo, vals };
  });

function comprobar({ todo, vals }) {
  const cortes = calcularCortes(todo);
  const distintos = [...new Set(vals)].sort((a, b) => a - b);
  const d = distintos.length;
  const max = distintos[d - 1];
  const conjunto = new Set(vals);

  // Número de clases.
  if (d <= 5) {
    assert.deepEqual(cortes, distintos, "d ≤ 5: un corte por valor distinto");
  } else {
    assert.ok(cortes.length >= 2 && cortes.length <= 5, `d > 5: entre 2 y 5 clases, hay ${cortes.length}`);
  }

  // Cada corte es un valor del arreglo, estrictamente crecientes, último = máximo.
  for (const c of cortes) assert.ok(conjunto.has(c), `corte ${c} no está en el arreglo`);
  for (let i = 1; i < cortes.length; i++) assert.ok(cortes[i - 1] < cortes[i], "cortes no crecientes");
  assert.equal(cortes[cortes.length - 1], max, "el último corte debe ser el máximo");

  // Ninguna clase vacía.
  const clases = vals.map((x) => clasePara(x, cortes));
  for (const k of clases) assert.ok(k >= 0 && k < cortes.length, `clase fuera de rango: ${k}`);
  for (let i = 0; i < cortes.length; i++) assert.ok(clases.includes(i), `clase ${i} vacía`);

  // Monotonía: a ≤ b ⇒ clasePara(a) ≤ clasePara(b).
  const orden = [...vals].sort((a, b) => a - b);
  for (let i = 1; i < orden.length; i++) {
    assert.ok(clasePara(orden[i - 1], cortes) <= clasePara(orden[i], cortes), "clasePara no es monótona");
  }
}

test("Property 7: clases por cuantiles (cortes, clases no vacías y monotonía)", () => {
  fc.assert(fc.property(entrada, comprobar), RUNS);
});

test("Property 7: monotonía de clasePara para valores arbitrarios", () => {
  fc.assert(
    fc.property(finitos, finito, finito, (vals, x, y) => {
      const cortes = calcularCortes(vals);
      const [a, b] = x <= y ? [x, y] : [y, x];
      assert.ok(clasePara(a, cortes) <= clasePara(b, cortes));
    }),
    RUNS,
  );
});
