// Feature: geoportal-bienestar-medellin, Property 18: Opciones del selector de territorio
// **Validates: Requirements 11.12**
//
// Para cualquier `series.territorios` con códigos válidos (con o sin ceros a la izquierda),
// claves inválidas y nombres arbitrarios (acentos, mayúsculas, espacios, repetidos),
// `opcionesTerritorio(kb, geo)`:
//   1. devuelve cada código normalizado exactamente una vez (y ninguno inválido),
//   2. con el nombre que da `nombreTerritorio(geo, kb, cod)`,
//   3. ordenado: a.nombre.localeCompare(b.nombre, "es") < 0, o = 0 con Number(a.cod) < Number(b.cod).
// El `select#panel-territorio` renderizado por `crearPanel` tiene primero la opción `value=""`
// y después esas opciones en el mismo orden, con el nombre como texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { crearPanel, opcionesTerritorio } from "../js/ui-panel.js";
import { nombreTerritorio } from "../js/ui-ficha.js";

const NUM_RUNS = 150;

const HTML = `<!DOCTYPE html><html lang="es"><body>
  <nav id="panel-capas" class="panel" aria-label="Capas">
    <button id="panel-alternar" type="button" aria-expanded="true" aria-controls="panel-contenido">Capas</button>
    <div id="panel-contenido"></div>
  </nav></body></html>`;

/** Nombres que fuerzan empates, acentos, mayúsculas y espacios. */
const NOMBRES = [
  "Popular", "popular", "POPULAR", " Popular ", "Santa Cruz", "Manrique", "Aranjuez",
  "Castilla", "Doce de Octubre", "Robledo", "Villa Hermosa", "Buenos Aires", "La Candelaria",
  "Laureles", "Estadio", "La América", "San Javier", "El Poblado", "Guayabal", "Belén", "Belen",
  "Ángel", "angel", "Ñame", "nube", "Palmitas", "San Antonio de Prado", "Altavista",
  "Santa Elena", "Ébano", "Zona", "", "   ",
];

const arbNombre = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(...NOMBRES) },
  { weight: 1, arbitrary: fc.string({ maxLength: 12 }) },
);

/** Clave válida: dígitos con ceros y espacios opcionales alrededor. */
const arbClaveValida = fc
  .record({
    n: fc.oneof(fc.integer({ min: 0, max: 20 }), fc.constantFrom(50, 60, 70, 80, 90)),
    ceros: fc.integer({ min: 0, max: 2 }),
    espacios: fc.boolean(),
  })
  .map(({ n, ceros, espacios }) => {
    const base = "0".repeat(ceros) + String(n);
    return espacios ? ` ${base} ` : base;
  });

const arbClaveInvalida = fc.constantFrom("abc", "-1", "1.5", "x1", "", " ", "1e2", "١");

const arbTerritorios = fc
  .array(
    fc.tuple(fc.oneof({ weight: 5, arbitrary: arbClaveValida }, { weight: 1, arbitrary: arbClaveInvalida }), arbNombre),
    { maxLength: 25 },
  )
  .map((pares) => Object.fromEntries(pares));

/** GeoJSON con nombres para algunos códigos (pueden ser vacíos y caer al KB). */
const arbGeo = fc
  .array(
    fc.record({ n: fc.integer({ min: 0, max: 20 }), nombre: fc.option(arbNombre, { nil: undefined }), conCod: fc.boolean() }),
    { maxLength: 8 },
  )
  .map((fs) => ({
    type: "FeatureCollection",
    features: fs.map(({ n, nombre, conCod }) => ({
      type: "Feature",
      geometry: null,
      properties: conCod
        ? { cod: String(n), codigo: String(n).padStart(2, "0"), nombre }
        : { codigo: String(n).padStart(2, "0"), nombre },
    })),
  }));

function kbCon(territorios) {
  return {
    series: {
      territorios,
      catalogo: [
        { clave: "mortalidad", nombre: "Mortalidad", unidad: "x", dimension: "salud", fuente: "MEData", anios: [2021, 2022] },
      ],
      datos: {},
    },
    indicadores: { indice_priorizacion: { fuente: "MEData", ranking: [] } },
  };
}

/** Códigos normalizados esperados, calculados de forma independiente al módulo. */
function codigosEsperados(territorios) {
  const s = new Set();
  for (const k of Object.keys(territorios)) {
    const t = k.trim();
    if (/^[0-9]+$/.test(t)) s.add(String(Number(t)));
  }
  return s;
}

function comprobarOpciones(opciones, kb, geo) {
  const esperados = codigosEsperados(kb.series.territorios);
  const cods = opciones.map((o) => o.cod);
  assert.equal(new Set(cods).size, cods.length, "códigos repetidos");
  assert.deepEqual(new Set(cods), esperados, "conjunto de códigos");
  for (const o of opciones) {
    assert.equal(o.nombre, nombreTerritorio(geo, kb, o.cod), `nombre de ${o.cod}`);
  }
  for (let i = 1; i < opciones.length; i++) {
    const a = opciones[i - 1];
    const b = opciones[i];
    const c = a.nombre.localeCompare(b.nombre, "es");
    assert.ok(c < 0 || (c === 0 && Number(a.cod) < Number(b.cod)), `orden entre ${JSON.stringify(a)} y ${JSON.stringify(b)}`);
  }
}

test("Property 18: opciones del selector de territorio y su select renderizado", () => {
  fc.assert(
    fc.property(arbTerritorios, arbGeo, (territorios, geo) => {
      const kb = kbCon(territorios);
      const opciones = opcionesTerritorio(kb, geo);
      comprobarOpciones(opciones, kb, geo);

      const dom = new JSDOM(HTML);
      const ventana = dom.window;
      ventana.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
      const store = crearStore();
      store.iniciar(kb, geo);
      const panel = crearPanel({ store, documento: ventana.document, ventana });
      try {
        const select = ventana.document.getElementById("panel-territorio");
        assert.ok(select, "falta el select de territorio");
        assert.equal(panel.selectorTerritorio(), select);
        const opts = [...select.options];
        assert.equal(opts.length, opciones.length + 1);
        assert.equal(opts[0].value, "", "la primera opción debe ser la vacía");
        assert.deepEqual(
          opts.slice(1).map((o) => [o.value, o.textContent]),
          opciones.map((o) => [o.cod, o.nombre]),
        );
        assert.equal(select.value, "");
      } finally {
        panel.destruir();
        ventana.close();
      }
    }),
    { numRuns: NUM_RUNS },
  );
});

test("Property 18: sin series.territorios devuelve []", () => {
  fc.assert(
    fc.property(fc.constantFrom(null, undefined, {}, { series: {} }, { series: { territorios: null } }), arbGeo, (kb, geo) => {
      assert.deepEqual(opcionesTerritorio(kb, geo), []);
    }),
    { numRuns: NUM_RUNS },
  );
});
