import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { calcularDominio, construirGrafico, proyectar, ESTILOS } from "../js/chart.js";

const documento = new JSDOM("<!doctype html><html><body></body></html>").window.document;

const territorio = [
  { anio: 2018, valor: 10 },
  { anio: 2020, valor: 30 },
  { anio: 2022, valor: 20 },
];
const ciudad = [
  { anio: 2016, valor: 15 },
  { anio: 2022, valor: 40 },
];

test("calcularDominio cubre años y valores de ambas series (11.4)", () => {
  assert.deepEqual(calcularDominio(territorio, ciudad), { x: [2016, 2022], y: [10, 40] });
});

test("calcularDominio acepta serieCiudad null e ignora valores no finitos", () => {
  assert.deepEqual(
    calcularDominio([...territorio, { anio: 2023, valor: NaN }], null),
    { x: [2018, 2022], y: [10, 30] },
  );
  assert.deepEqual(calcularDominio([], null), { x: [0, 0], y: [0, 0] });
});

test("dos polilíneas sobre la misma escala, distintas por color y trazo (11.4, 11.5)", () => {
  const { svg, dominio } = construirGrafico({
    serieTerritorio: territorio,
    serieCiudad: ciudad,
    etiquetas: { territorio: "Comuna 1 Popular" },
    unidad: "%",
    documento,
  });
  const lineas = svg.querySelectorAll("polyline");
  assert.equal(lineas.length, 2);
  const t = svg.querySelector('polyline[data-serie="territorio"]');
  const c = svg.querySelector('polyline[data-serie="ciudad"]');
  const esperado = (s) => s.map((p) => proyectar(p, dominio)).map((q) => `${q.x},${q.y}`).join(" ");
  assert.equal(t.getAttribute("points"), esperado(territorio));
  assert.equal(c.getAttribute("points"), esperado(ciudad));
  assert.notEqual(t.getAttribute("stroke"), c.getAttribute("stroke"));
  assert.equal(t.hasAttribute("stroke-dasharray"), false);
  assert.equal(c.getAttribute("stroke-dasharray"), ESTILOS.ciudad.dasharray);
  const leyenda = svg.querySelector(".grafico-leyenda").textContent;
  assert.match(leyenda, /Comuna 1 Popular/);
  assert.match(leyenda, /Medellín/);
});

test("title, desc y aria-label con la descripción; sin style ni HTML (11.10, CSP)", () => {
  const { svg, descripcion } = construirGrafico({
    serieTerritorio: territorio,
    serieCiudad: ciudad,
    etiquetas: { territorio: "Comuna 1" },
    documento,
  });
  assert.equal(svg.namespaceURI, "http://www.w3.org/2000/svg");
  assert.equal(svg.getAttribute("role"), "img");
  assert.equal(svg.querySelector("desc").textContent, descripcion);
  assert.equal(svg.getAttribute("aria-label"), descripcion);
  assert.match(svg.querySelector("title").textContent, /Comuna 1 frente a Medellín/);
  assert.equal(svg.querySelectorAll("[style]").length + (svg.hasAttribute("style") ? 1 : 0), 0);
});

test("sin serie de ciudad: una sola polilínea y aviso en leyenda y descripción (11.6)", () => {
  const { svg, descripcion } = construirGrafico({
    serieTerritorio: territorio,
    serieCiudad: null,
    etiquetas: { territorio: "Comuna 2" },
    documento,
  });
  assert.equal(svg.querySelectorAll("polyline").length, 1);
  assert.match(svg.querySelector(".grafico-leyenda").textContent, /Sin serie de Medellín/);
  assert.match(descripcion, /No hay serie de Medellín/);
});

test("el texto del KB se inserta literal, sin crear elementos", () => {
  const malicioso = '<img src=x onerror="alert(1)">';
  const { svg } = construirGrafico({
    serieTerritorio: territorio,
    serieCiudad: ciudad,
    etiquetas: { territorio: malicioso },
    unidad: malicioso,
    documento,
  });
  assert.equal(svg.querySelectorAll("img").length, 0);
  assert.ok(svg.querySelector(".grafico-leyenda").textContent.includes(malicioso));
});

test("rótulos: eje de valores con 2 decimales es-CO y eje de años sin formato (16.1, 16.4)", () => {
  const { svg, descripcion } = construirGrafico({
    serieTerritorio: [{ anio: 2018, valor: 1234.5 }, { anio: 2022, valor: 8 }],
    serieCiudad: null,
    etiquetas: { territorio: "Comuna 1" },
    unidad: "%",
    documento,
  });
  const rotulos = [...svg.querySelectorAll(".grafico-rotulos text:not(.grafico-unidad)")].map((n) => n.textContent);
  assert.deepEqual(rotulos, ["1.234,50", "8,00", "2018", "2022"]);
  assert.match(descripcion, /de 1\.234,50 % en 2018 a 8,00 % en 2022/);
});

test("serie de un solo punto y dominio degenerado no producen NaN", () => {
  const { svg } = construirGrafico({
    serieTerritorio: [{ anio: 2022, valor: 5 }],
    serieCiudad: null,
    documento,
  });
  const puntos = svg.querySelector("polyline").getAttribute("points");
  assert.doesNotMatch(puntos, /NaN/);
});
