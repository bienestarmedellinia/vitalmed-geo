// Feature: geoportal-bienestar-medellin, Property 10: Contenido de la leyenda
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 12.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { calcularCortes, construirLeyenda } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";

const RUNS = { numRuns: 200 };

const finito = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });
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

test("Property 10: la leyenda tiene metadatos, 'Sin dato' y clases contiguas que cubren mínimo y máximo", () => {
  fc.assert(
    fc.property(capa, anio, valores, (c, a, vals) => {
      const validos = vals.filter((v) => typeof v === "number" && Number.isFinite(v));
      const min = Math.min(...validos);
      const max = Math.max(...validos);
      const cortes = calcularCortes(vals);
      const ley = construirLeyenda(c, a, cortes, PALETA, COLOR_SIN_DATO, min);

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
    }),
    RUNS,
  );
});
