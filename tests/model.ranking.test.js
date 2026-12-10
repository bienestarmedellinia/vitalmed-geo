// Pruebas de ejemplo de registroRanking (Requisito 8.8): campos del índice para la Ficha.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registroRanking } from "../js/model.js";

const kb = {
  indicadores: {
    indice_priorizacion: {
      ranking: [
        { comuna: 10, nombre: "La Candelaria", indice: 100, tasa_mortalidad: 1325.6, tasa_suicidio: 129.6 },
        { comuna: 1, nombre: "Popular", indice: 20.5, tasa_mortalidad: "n/d", tasa_suicidio: 40 },
      ],
    },
  },
};

test("registroRanking cruza String(comuna) con el código normalizado (8.8)", () => {
  const esperado = { indice: 100, tasa_mortalidad: 1325.6, tasa_suicidio: 129.6 };
  assert.deepEqual(registroRanking(kb, "10"), esperado);
  assert.deepEqual(registroRanking(kb, 10), esperado);
  assert.deepEqual(registroRanking(kb, "01"), { indice: 20.5, tasa_mortalidad: null, tasa_suicidio: 40 });
});

test("registroRanking devuelve null sin registro, con código inválido o sin ranking", () => {
  assert.equal(registroRanking(kb, "50"), null);
  assert.equal(registroRanking(kb, "abc"), null);
  assert.equal(registroRanking(kb, null), null);
  assert.equal(registroRanking({}, "10"), null);
});
