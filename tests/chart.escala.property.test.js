// Feature: geoportal-bienestar-medellin, Property 12: Escala común del gráfico
// **Validates: Requirements 11.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { JSDOM } from "jsdom";
import { calcularDominio, construirGrafico, proyectar, GEOMETRIA } from "../js/chart.js";

const RUNS = { numRuns: 200 };
const documento = new JSDOM("<!doctype html><html><body></body></html>").window.document;

const valor = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });
const punto = fc.record({ anio: fc.integer({ min: 1990, max: 2035 }), valor });
// Una serie tiene a lo sumo un valor por año.
const serie = (minLength) => fc.uniqueArray(punto, { minLength, maxLength: 15, selector: (p) => p.anio });
const serieCiudad = fc.oneof(fc.constant(null), serie(0));
// Puntos inválidos que deben ignorarse al calcular el dominio.
const invalido = fc.oneof(
  fc.record({ anio: fc.integer({ min: 1990, max: 2035 }), valor: fc.constantFrom(NaN, Infinity, -Infinity) }),
  fc.record({ anio: fc.constantFrom(NaN, Infinity), valor }),
);

const ordenar = (s) => [...s].sort((a, b) => a.anio - b.anio);
const puntosEsperados = (s, dominio) =>
  ordenar(s).map((p) => proyectar(p, dominio)).map((q) => `${q.x},${q.y}`).join(" ");

test("Property 12: el dominio contiene todos los años y valores de ambas series y sus extremos se alcanzan", () => {
  fc.assert(
    fc.property(serie(1), serieCiudad, fc.array(invalido, { maxLength: 3 }), (t, c, basura) => {
      const { x, y } = calcularDominio([...t, ...basura], c);
      const todos = [...t, ...(c ?? [])];
      for (const p of todos) {
        assert.ok(x[0] <= p.anio && p.anio <= x[1], `año ${p.anio} fuera de [${x}]`);
        assert.ok(y[0] <= p.valor && p.valor <= y[1], `valor ${p.valor} fuera de [${y}]`);
      }
      // El dominio es el mínimo que los contiene (no se infla con puntos inválidos).
      assert.ok(todos.some((p) => p.anio === x[0]) && todos.some((p) => p.anio === x[1]));
      assert.ok(todos.some((p) => p.valor === y[0]) && todos.some((p) => p.valor === y[1]));
    }),
    RUNS,
  );
});

test("Property 12: el SVG dibuja las dos polilíneas con el único dominio común", () => {
  const { ancho, alto, margen } = GEOMETRIA;
  const eps = 1e-6;
  fc.assert(
    fc.property(serie(1), serieCiudad, (t, c) => {
      const { svg, dominio } = construirGrafico({ serieTerritorio: t, serieCiudad: c, documento });
      assert.deepEqual(dominio, calcularDominio(t, c));

      const pt = svg.querySelector('polyline[data-serie="territorio"]');
      assert.ok(pt, "falta la polilínea del territorio");
      assert.equal(pt.getAttribute("points"), puntosEsperados(t, dominio));

      const pc = svg.querySelector('polyline[data-serie="ciudad"]');
      if (c && c.length > 0) {
        assert.ok(pc, "falta la polilínea de la ciudad");
        assert.equal(pc.getAttribute("points"), puntosEsperados(c, dominio));
      } else {
        assert.equal(pc, null);
      }

      // Todas las coordenadas de ambas series caen dentro del área de trazado.
      for (const linea of svg.querySelectorAll("polyline")) {
        for (const par of linea.getAttribute("points").split(" ")) {
          const [px, py] = par.split(",").map(Number);
          assert.ok(px >= margen.izquierda - eps && px <= ancho - margen.derecha + eps, `x=${px}`);
          assert.ok(py >= margen.arriba - eps && py <= alto - margen.abajo + eps, `y=${py}`);
        }
      }
    }),
    RUNS,
  );
});
