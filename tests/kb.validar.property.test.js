// Feature: geoportal-bienestar-medellin, Property 2: La validación del KB informa exactamente lo que falta
// **Validates: Requirements 4.4, 5.3**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { validarKB, SECCIONES_REQUERIDAS } from "../js/kb.js";

// Valor presente en una sección requerida: cualquier cosa salvo null/undefined.
const valorPresente = fc.anything().filter((v) => v !== null && v !== undefined);

// Claves adicionales que no chocan con las rutas requeridas.
const extras = fc.dictionary(
  fc.string({ maxLength: 8 }).map((s) => `x_${s}`),
  fc.anything(),
  { maxKeys: 4 },
);

// KB completo con contenido arbitrario en las secciones y claves extra en cada nivel.
const kbCompleto = fc
  .record({
    territorios: valorPresente,
    catalogo: valorPresente,
    datos: valorPresente,
    ranking: valorPresente,
    extraRaiz: extras,
    extraSeries: extras,
    extraIndicadores: extras,
    extraIndice: extras,
  })
  .map((r) => ({
    ...r.extraRaiz,
    series: { ...r.extraSeries, territorios: r.territorios, catalogo: r.catalogo, datos: r.datos },
    indicadores: {
      ...r.extraIndicadores,
      indice_priorizacion: { ...r.extraIndice, ranking: r.ranking },
    },
  }));

// Subconjunto de secciones a quitar y la forma de quitarlas.
const quitadas = fc.subarray([...SECCIONES_REQUERIDAS]);
const modoQuitar = fc.constantFrom("delete", "null", "undefined");

function quitar(kb, ruta, modo) {
  const claves = ruta.split(".");
  const hoja = claves.pop();
  const padre = claves.reduce((o, k) => o[k], kb);
  if (modo === "delete") delete padre[hoja];
  else padre[hoja] = modo === "null" ? null : undefined;
}

test("Property 2: validarKB informa exactamente las secciones quitadas", () => {
  fc.assert(
    fc.property(kbCompleto, quitadas, fc.array(modoQuitar, { minLength: 4, maxLength: 4 }),
      (kb, rutas, modos) => {
        rutas.forEach((ruta, i) => quitar(kb, ruta, modos[i]));
        const esperado = SECCIONES_REQUERIDAS.filter((r) => rutas.includes(r));
        const resultado = validarKB(kb);
        assert.deepEqual(resultado.faltantes, esperado);
        assert.equal(resultado.ok, rutas.length === 0);
      }),
    { numRuns: 200 },
  );
});
