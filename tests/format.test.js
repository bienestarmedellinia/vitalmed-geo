import { test } from "node:test";
import assert from "node:assert/strict";
import { SIN_DATO, FORMATO_NUMERO, formatearNumero, formatearValor } from "../js/format.js";

test("FORMATO_NUMERO usa es-CO con exactamente 2 decimales y signDisplay negative", () => {
  const o = FORMATO_NUMERO.resolvedOptions();
  assert.equal(o.minimumFractionDigits, 2);
  assert.equal(o.maximumFractionDigits, 2);
  assert.equal(o.signDisplay, "negative");
});

test("formatearNumero: 2 decimales, coma decimal y punto de miles (16.2)", () => {
  assert.equal(formatearNumero(77.5), "77,50");
  assert.equal(formatearNumero(300.25), "300,25");
  assert.equal(formatearNumero(1234.5), "1.234,50");
  assert.equal(formatearNumero(5), "5,00");
  assert.equal(formatearNumero(-1.5), "-1,50");
  assert.equal(formatearNumero(12.254), "12,25");
  assert.equal(formatearNumero(8), "8,00");
});

test("formatearNumero: negativos que redondean a cero salen '0,00' (16.3)", () => {
  assert.equal(formatearNumero(-0.001), "0,00");
  assert.equal(formatearNumero(-0), "0,00");
  assert.equal(formatearNumero(0), "0,00");
});

test("formatearNumero: no finitos y no números devuelven `vacio`", () => {
  for (const v of [null, undefined, NaN, Infinity, -Infinity, "12", {}]) {
    assert.equal(formatearNumero(v), "");
    assert.equal(formatearNumero(v, SIN_DATO), "Sin dato");
  }
});

test("formatearValor: agrega la unidad recortada o 'Sin dato' (16.6)", () => {
  assert.equal(formatearValor(12.25, "por 100.000"), "12,25 por 100.000");
  assert.equal(formatearValor(12.25, "  % "), "12,25 %");
  assert.equal(formatearValor(12.25, ""), "12,25");
  assert.equal(formatearValor(12.25, null), "12,25");
  assert.equal(formatearValor(null, "%"), SIN_DATO);
  assert.equal(formatearValor(NaN, "%"), "Sin dato");
  assert.equal(formatearValor(undefined, "%", "—"), "—");
});
