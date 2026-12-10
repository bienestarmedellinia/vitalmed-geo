// Feature: geoportal-bienestar-medellin, Property 9: Cruce del ranking con los territorios
// **Validates: Requirements 8.1, 8.4, 8.5, 8.6, 8.7**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { construirCapas, valoresPorTerritorio } from "../js/model.js";
import { calcularCortes, colorPara } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";

/** Los 21 territorios de Medellín: 16 comunas y 5 corregimientos. */
const CODIGOS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 50, 60, 70, 80, 90,
];

const indiceArb = fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true });

/**
 * Escenario: cada territorio aparece en `series.territorios` (con o sin ceros a la izquierda)
 * y, opcionalmente, en el ranking con un `indice`. El orden del ranking es aleatorio.
 */
const escenarioArb = fc
  .tuple(
    fc.array(
      fc.record({
        ceros: fc.integer({ min: 0, max: 2 }),
        indice: fc.option(indiceArb, { nil: undefined }),
      }),
      { minLength: CODIGOS.length, maxLength: CODIGOS.length },
    ),
    fc.array(fc.nat(), { minLength: CODIGOS.length, maxLength: CODIGOS.length }),
  )
  .map(([porTerritorio, pesos]) => {
    const territorios = {};
    const ranking = [];
    porTerritorio.forEach(({ ceros, indice }, i) => {
      const cod = CODIGOS[i];
      territorios["0".repeat(ceros) + String(cod)] = `Territorio ${cod}`;
      if (indice !== undefined) {
        ranking.push({ comuna: cod, nombre: `Territorio ${cod}`, indice, peso: pesos[i] });
      }
    });
    ranking.sort((a, b) => a.peso - b.peso);
    const esperado = new Map(
      porTerritorio.map(({ indice }, i) => [String(CODIGOS[i]), indice ?? null]),
    );
    return { territorios, ranking: ranking.map(({ peso, ...f }) => f), esperado };
  });

test("Property 9: el índice se asigna por String(comuna) y los ausentes quedan en null y neutros", () => {
  fc.assert(
    fc.property(escenarioArb, ({ territorios, ranking, esperado }) => {
      const kb = {
        series: { territorios, catalogo: [], datos: {} },
        indicadores: { indice_priorizacion: { fuente: "MEData", anio: 2022, ranking } },
      };
      const { indice } = construirCapas(kb);
      const valores = valoresPorTerritorio(kb, indice, 2022);

      // Un valor por cada uno de los 21 territorios, con llave = código normalizado (8.4, 8.5).
      assert.equal(valores.size, CODIGOS.length);
      assert.deepEqual(new Set(valores.keys()), new Set(esperado.keys()));

      // Presente -> su `indice`; ausente -> null (8.1, 8.6).
      for (const [cod, v] of esperado) assert.equal(valores.get(cod), v, `territorio ${cod}`);

      // Color: con registro nunca neutro y de la paleta; sin registro, neutro (8.6, 8.7).
      const cortes = calcularCortes(valores.values());
      for (const [cod, v] of valores) {
        const color = colorPara(v, cortes, PALETA, COLOR_SIN_DATO);
        if (v === null) {
          assert.equal(color, COLOR_SIN_DATO, `territorio ${cod} sin dato`);
        } else {
          assert.notEqual(color, COLOR_SIN_DATO, `territorio ${cod} con dato`);
          assert.ok(PALETA.includes(color), `territorio ${cod}: ${color}`);
        }
      }
    }),
    { numRuns: 200 },
  );
});
