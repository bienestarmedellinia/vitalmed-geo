// Feature: geoportal-bienestar-medellin, Property 3: Clasificación de los fallos de carga
// **Validates: Requirements 5.1, 5.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { cargarKB, ErrorKB } from "../js/kb.js";
import { KB_TIMEOUT_MS } from "../js/config.js";

/** Cede el turno para que se resuelvan las promesas pendientes (setImmediate no está simulado). */
const vaciarMicrotareas = () => new Promise((r) => setImmediate(r));

/** Promesa que nunca se resuelve, aunque se aborte la señal. */
const nunca = () => new Promise(() => {});

/** KB válido: si se recibe con un estado de error, el fallo solo puede venir del estado. */
const KB_VALIDO = JSON.stringify({
  series: { territorios: [], catalogo: [], datos: [] },
  indicadores: { indice_priorizacion: { ranking: [] } },
});

const estadoExitoso = fc.integer({ min: 200, max: 299 });
const estadoNoExitoso = fc.oneof(
  fc.integer({ min: 100, max: 199 }),
  fc.integer({ min: 300, max: 599 }),
);

/** Valor arbitrario con el que fallan fetch o text(). */
const causa = fc.oneof(
  fc.string().map((m) => new TypeError(m)),
  fc.string().map((m) => new DOMException(m, "AbortError")),
  fc.anything(),
);

const esJsonValido = (s) => {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
};

const cuerpoInvalido = fc.oneof(
  fc.string(),
  fc.string().map((s) => "{" + s),
  fc.json().map((s) => s + "}"),
  fc.constantFrom("", "<html></html>", "undefined", "NaN", "{'a':1}", "[1,]"),
).filter((s) => !esJsonValido(s));

const respuesta = (status, text) => ({ ok: status >= 200 && status <= 299, status, text });

/** Escenarios: cada uno trae el fetch simulado, el código esperado y si depende del plazo. */
const escenario = fc.oneof(
  causa.map((c) => ({
    tipo: "red",
    esperado: "descarga",
    fetch: () => Promise.reject(c),
  })),
  estadoNoExitoso.map((status) => ({
    tipo: "http",
    esperado: "descarga",
    fetch: () => Promise.resolve(respuesta(status, () => Promise.resolve(KB_VALIDO))),
  })),
  fc.constant({ tipo: "timeout-respuesta", esperado: "descarga", plazo: true, fetch: nunca }),
  estadoExitoso.map((status) => ({
    tipo: "timeout-cuerpo",
    esperado: "descarga",
    plazo: true,
    fetch: () => Promise.resolve(respuesta(status, nunca)),
  })),
  fc.tuple(estadoExitoso, causa).map(([status, c]) => ({
    tipo: "cuerpo",
    esperado: "descarga",
    fetch: () => Promise.resolve(respuesta(status, () => Promise.reject(c))),
  })),
  fc.tuple(estadoExitoso, cuerpoInvalido).map(([status, cuerpo]) => ({
    tipo: "invalido",
    esperado: "invalido",
    cuerpo,
    fetch: () => Promise.resolve(respuesta(status, () => Promise.resolve(cuerpo))),
  })),
);

test("Property 3: cargarKB clasifica los fallos de descarga como 'descarga' y el JSON inválido como 'invalido'", async (t) => {
  await fc.assert(
    fc.asyncProperty(escenario, async (esc) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      try {
        let resultado = null;
        const promesa = cargarKB(esc.fetch).then(
          (kb) => (resultado = { ok: true, kb }),
          (error) => (resultado = { ok: false, error }),
        );

        if (esc.plazo) {
          // Justo antes de 15 s no debe haber fallado todavía.
          await vaciarMicrotareas();
          t.mock.timers.tick(KB_TIMEOUT_MS - 1);
          await vaciarMicrotareas();
          assert.equal(resultado, null, "cargarKB falló antes del plazo de 15 s");
          t.mock.timers.tick(1);
        }

        await promesa;
        assert.equal(resultado.ok, false, `cargarKB no falló en el escenario ${esc.tipo}`);
        assert.ok(resultado.error instanceof ErrorKB, "el error no es un ErrorKB");
        assert.equal(resultado.error.codigo, esc.esperado);
      } finally {
        t.mock.timers.reset();
      }
    }),
    { numRuns: 300 },
  );
});
