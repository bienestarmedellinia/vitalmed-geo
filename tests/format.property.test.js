// Feature: geoportal-bienestar-medellin, Property 17: Formato numérico con exactamente 2 decimales
// **Validates: Requirements 16.2, 16.3, 16.6, 10.9**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { formatearNumero, formatearValor, SIN_DATO } from "../js/format.js";

const RUNS = { numRuns: 300 };
const PATRON = /^-?\d{1,3}(\.\d{3})*,\d{2}$/;

// Números finitos con |x| ≤ 1e9: dobles arbitrarios, valores con pocos decimales y
// valores cercanos a cero (para el caso "0,00" sin signo).
const finito = fc.oneof(
  fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  fc.integer({ min: -1e11, max: 1e11 }).map((n) => n / 100),
  fc.double({ min: -0.01, max: 0.01, noNaN: true }),
  fc.constantFrom(0, -0, 0.004, -0.004, 0.005, -0.005, 999.995, 1000, -1234.5, 1e9, -1e9),
);

const noFinito = fc.oneof(
  fc.constantFrom(null, undefined, NaN, Infinity, -Infinity),
  fc.string(),
  fc.constantFrom("12,5", "1.000", "0", true, false),
  fc.constant({}),
  fc.constant([1]),
);

function aNumero(texto) {
  return Number(texto.replace(/\./g, "").replace(",", "."));
}

test("Property 17: número finito -> patrón es-CO con exactamente 2 decimales y redondeo ≤ 0,005", () => {
  fc.assert(
    fc.property(finito, (x) => {
      const texto = formatearNumero(x);
      assert.match(texto, PATRON, `formato inválido para ${x}: "${texto}"`);
      const y = aNumero(texto);
      const tolerancia = 0.005 + Math.max(1, Math.abs(x)) * 1e-12;
      assert.ok(Math.abs(y - x) <= tolerancia, `${x} -> "${texto}" (${y})`);
      if (y === 0) assert.equal(texto, "0,00", `cero con signo para ${x}`);
    }),
    RUNS,
  );
});

test("Property 17: valor no finito -> `vacio` en formatearNumero y \"Sin dato\" en formatearValor", () => {
  fc.assert(
    fc.property(noFinito, fc.string(), fc.string(), (v, vacio, unidad) => {
      assert.equal(formatearNumero(v, vacio), vacio);
      assert.equal(formatearNumero(v), "");
      assert.equal(formatearValor(v, unidad), SIN_DATO);
      assert.equal(SIN_DATO, "Sin dato");
    }),
    RUNS,
  );
});
