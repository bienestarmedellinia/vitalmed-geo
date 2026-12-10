// Feature: geoportal-bienestar-medellin, Property 1: Normalización de códigos
// **Validates: Requirements 4.5, 8.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { normalizarCodigo } from "../js/geo.js";

test("Property 1: normalizarCodigo quita ceros a la izquierda y es idempotente", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 90 }), fc.nat({ max: 6 }), (n, ceros) => {
      const esperado = String(n);
      const rellenado = "0".repeat(ceros) + esperado;

      assert.equal(normalizarCodigo(rellenado), esperado);
      assert.equal(normalizarCodigo(n), esperado);

      const una = normalizarCodigo(rellenado);
      assert.equal(normalizarCodigo(una), una);
    }),
    { numRuns: 200 }
  );
});
