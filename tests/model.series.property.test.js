// Feature: geoportal-bienestar-medellin, Property 11: Series de la Ficha
// **Validates: Requirements 11.2, 11.3, 8.8**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  construirCapas,
  valoresPorTerritorio,
  serieTerritorio,
  serieCiudad,
} from "../js/model.js";

/** Los 21 territorios de Medellín: 16 comunas y 5 corregimientos. */
const CODIGOS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 50, 60, 70, 80, 90,
];
const CLAVE = "ind_x";

const numeroArb = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });
/** Valor de un año: numérico (cuenta como dato) o basura que no debe aparecer en la serie. */
const celdaArb = fc.oneof(
  { weight: 4, arbitrary: numeroArb },
  { weight: 1, arbitrary: fc.constantFrom(null, "12", "", Number.NaN) },
);
/** `{ "2012": v, ... }` con años desordenados (el orden de inserción es aleatorio). */
const porAnioArb = fc.dictionary(
  fc.integer({ min: 2005, max: 2023 }).map(String),
  celdaArb,
  { maxKeys: 12 },
);

/** Serie esperada: años con valor numérico finito, ascendentes. */
function esperada(porAnio) {
  return Object.entries(porAnio ?? {})
    .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
    .map(([a, v]) => ({ anio: Number(a), valor: v }))
    .sort((x, y) => x.anio - y.anio);
}

const escenarioArb = fc.record({
  // Territorios con valores (o sin entrada en `valores`).
  valores: fc.array(fc.option(porAnioArb, { nil: undefined }), {
    minLength: CODIGOS.length,
    maxLength: CODIGOS.length,
  }),
  ciudad: fc.option(porAnioArb, { nil: undefined }),
  indices: fc.array(
    fc.option(fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }), {
      nil: undefined,
    }),
    { minLength: CODIGOS.length, maxLength: CODIGOS.length },
  ),
  pos: fc.nat({ max: CODIGOS.length - 1 }),
  codComoNumero: fc.boolean(),
  anioActivo: fc.integer({ min: 2005, max: 2023 }),
});

function construirKb({ valores, ciudad, indices }) {
  const territorios = {};
  const vals = {};
  const ranking = [];
  CODIGOS.forEach((cod, i) => {
    territorios[String(cod)] = `Territorio ${cod}`;
    if (valores[i] !== undefined) vals[String(cod)] = valores[i];
    if (indices[i] !== undefined) {
      ranking.push({
        comuna: cod,
        nombre: `Territorio ${cod}`,
        indice: indices[i],
        tasa_mortalidad: 100 + i,
        tasa_suicidio: 10 + i,
      });
    }
  });
  const datos = { [CLAVE]: { valores: vals } };
  if (ciudad !== undefined) datos[CLAVE].ciudad = ciudad;
  return {
    series: {
      territorios,
      catalogo: [
        { clave: CLAVE, nombre: "Indicador X", unidad: "%", dimension: "salud",
          fuente: "MEData", anios: [2005, 2023] },
      ],
      datos,
    },
    indicadores: { indice_priorizacion: { fuente: "MEData", anio: 2022, ranking } },
  };
}

test("Property 11: serieTerritorio, serieCiudad y el valor del año activo para un indicador", () => {
  fc.assert(
    fc.property(escenarioArb, (esc) => {
      const kb = construirKb(esc);
      const capa = construirCapas(kb).grupos.salud[0];
      const cod = CODIGOS[esc.pos];
      const consulta = esc.codComoNumero ? cod : String(cod);

      // 11.3: exactamente los años con valor del territorio, en orden ascendente.
      const serie = serieTerritorio(kb, capa, consulta);
      assert.deepEqual(serie, esperada(esc.valores[esc.pos]));

      // 11.4/11.6: exactamente los años de `ciudad`; null si no hay ninguno.
      const ciudadEsperada = esperada(esc.ciudad);
      assert.deepEqual(serieCiudad(kb, capa), ciudadEsperada.length > 0 ? ciudadEsperada : null);

      // 11.2: el valor mostrado para el año activo es el de la serie en ese año.
      const punto = serie.find((p) => p.anio === esc.anioActivo);
      const valor = valoresPorTerritorio(kb, capa, esc.anioActivo).get(String(cod));
      assert.equal(valor, punto ? punto.valor : null);
    }),
    { numRuns: 200 },
  );
});

test("Property 11: el índice tiene un único punto 2022 y nunca serie de ciudad (8.8)", () => {
  fc.assert(
    fc.property(escenarioArb, (esc) => {
      const kb = construirKb(esc);
      const { indice } = construirCapas(kb);
      const cod = CODIGOS[esc.pos];
      const consulta = esc.codComoNumero ? cod : String(cod);
      const idx = esc.indices[esc.pos];

      const serie = serieTerritorio(kb, indice, consulta);
      assert.deepEqual(serie, idx === undefined ? [] : [{ anio: 2022, valor: idx }]);
      assert.equal(serieCiudad(kb, indice), null);

      // El valor mostrado en 2022 coincide con el `indice` del ranking.
      assert.equal(valoresPorTerritorio(kb, indice, 2022).get(String(cod)), idx ?? null);
    }),
    { numRuns: 200 },
  );
});
