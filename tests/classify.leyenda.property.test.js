// Feature: geoportal-bienestar-medellin, Property 10: Contenido de la leyenda
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 12.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { calcularCortes, construirLeyenda } from "../js/classify.js";
import { formatearNumero } from "../js/format.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";

const RUNS = { numRuns: 200 };

// Valores con a lo sumo 2 decimales (enteros divididos entre 100), para que cortes distintos
// tengan textos distintos con formatearNumero (2 decimales).
const finito = fc.integer({ min: -100_000_000, max: 100_000_000 }).map((n) => n / 100);
const invalido = fc.constantFrom(null, undefined, NaN, Infinity, -Infinity);

// Al menos un valor válido, mezclado con nulos y no finitos; incluye casos con pocos valores distintos.
const valores = fc
  .tuple(
    fc.oneof(
      fc.array(finito, { minLength: 1, maxLength: 60 }),
      fc.array(fc.integer({ min: 0, max: 10 }), { minLength: 1, maxLength: 80 }),
      fc
        .tuple(fc.uniqueArray(finito, { minLength: 1, maxLength: 8 }), fc.integer({ min: 1, max: 40 }))
        .chain(([pool, n]) => fc.array(fc.constantFrom(...pool), { minLength: n, maxLength: n })),
    ),
    fc.array(invalido, { maxLength: 10 }),
  )
  .chain(([validos, malos]) => fc.shuffledSubarray([...validos, ...malos], {
    minLength: validos.length + malos.length,
    maxLength: validos.length + malos.length,
  }))
  .filter((arr) => arr.some((v) => typeof v === "number" && Number.isFinite(v)));

const capa = fc.record({
  nombre: fc.string({ minLength: 1, maxLength: 40 }),
  unidad: fc.string({ maxLength: 20 }),
  fuente: fc.string({ minLength: 1, maxLength: 60 }),
});
const anio = fc.integer({ min: 2000, max: 2030 });

/**
 * Separa una etiqueta en su límite incluido ("≤ b", "– b" o el valor único) y su límite
 * excluido ("> a"). Devuelve null en el campo que no aparece.
 * @param {string} etiqueta
 * @param {number} k
 */
function limites(etiqueta, k) {
  if (k === 1) return { incluido: etiqueta, excluido: null };
  let m = /^≤ (.+)$/.exec(etiqueta);
  if (m) return { incluido: m[1], excluido: null };
  m = /^> (.+) – (.+)$/.exec(etiqueta);
  if (m) return { incluido: m[2], excluido: m[1] };
  return { incluido: null, excluido: null };
}

test("Property 10: la leyenda tiene metadatos, 'Sin dato', clases contiguas que cubren mínimo y máximo, y etiquetas ≤ b / > a – b", () => {
  fc.assert(
    fc.property(capa, anio, valores, (c, a, vals) => {
      const validos = vals.filter((v) => typeof v === "number" && Number.isFinite(v));
      const min = Math.min(...validos);
      const max = Math.max(...validos);
      const cortes = calcularCortes(vals);
      const ley = construirLeyenda(c, a, cortes, PALETA, COLOR_SIN_DATO, min);
      const f = formatearNumero;

      // 10.1, 12.4: nombre, unidad, año y fuente de la capa.
      assert.equal(ley.nombre, c.nombre);
      assert.equal(ley.unidad, c.unidad);
      assert.equal(ley.anio, a);
      assert.equal(ley.fuente, c.fuente);
      // 10.4: entrada "Sin dato" con el color neutro.
      assert.deepEqual(ley.sinDato, { color: COLOR_SIN_DATO, etiqueta: "Sin dato" });

      // 10.2, 10.3, 10.5: una clase por corte, ordenadas, contiguas y cubriendo [min, max].
      const k = ley.clases.length;
      assert.equal(k, cortes.length);
      assert.ok(k >= 1 && k <= PALETA.length);
      // Igualdad numérica (===): Set normaliza -0 a 0 y Object.is los distinguiría.
      assert.ok(ley.clases[0].desde === min, `desde ${ley.clases[0].desde} ≠ mínimo ${min}`);
      assert.ok(ley.clases[k - 1].hasta === max, `hasta ${ley.clases[k - 1].hasta} ≠ máximo ${max}`);
      for (let i = 0; i < k; i++) {
        const cl = ley.clases[i];
        assert.ok(cl.desde <= cl.hasta, `clase ${i}: desde ${cl.desde} > hasta ${cl.hasta}`);
        assert.ok(PALETA.includes(cl.color), `clase ${i}: color fuera de la paleta`);
        assert.notEqual(cl.color, COLOR_SIN_DATO);
        if (i > 0) {
          assert.ok(cl.desde === ley.clases[i - 1].hasta, `clase ${i} no es contigua`);
          assert.ok(cl.hasta > ley.clases[i - 1].hasta, `clase ${i} no está ordenada`);
          assert.notEqual(cl.color, ley.clases[i - 1].color);
        }
      }
      // Todo valor válido cae dentro de algún rango de la leyenda.
      for (const v of validos) {
        assert.ok(ley.clases.some((cl) => v >= cl.desde && v <= cl.hasta), `valor ${v} sin clase`);
      }

      // 10.6 a 10.9: etiquetas con formatearNumero y raya U+2013.
      if (k === 1) {
        assert.equal(ley.clases[0].etiqueta, f(cortes[0]));
      } else {
        assert.equal(ley.clases[0].etiqueta, "≤ " + f(cortes[0]));
        for (let i = 1; i < k; i++) {
          assert.equal(ley.clases[i].etiqueta, "> " + f(cortes[i - 1]) + " \u2013 " + f(cortes[i]));
        }
      }

      // Cada corte aparece como límite incluido solo en su clase; en la siguiente, solo tras "> ".
      const partes = ley.clases.map((cl) => limites(cl.etiqueta, k));
      for (let i = 0; i < k; i++) {
        const texto = f(cortes[i]);
        const conIncluido = partes.flatMap((p, j) => (p.incluido === texto ? [j] : []));
        assert.deepEqual(conIncluido, [i], `corte ${texto} incluido en clases ${conIncluido}`);
        if (i + 1 < k) {
          assert.equal(partes[i + 1].excluido, texto, `clase ${i + 1} no excluye ${texto}`);
          assert.notEqual(partes[i + 1].incluido, texto);
        }
      }
    }),
    RUNS,
  );
});
