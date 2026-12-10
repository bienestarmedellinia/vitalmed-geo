import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularCortes, clasePara, colorPara, construirLeyenda, etiquetaClase } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";

test("ignora nulos, NaN e infinitos; sin valores válidos no hay cortes", () => {
  assert.deepEqual(calcularCortes([null, undefined, NaN, Infinity, -Infinity]), []);
  assert.deepEqual(calcularCortes([]), []);
  assert.deepEqual(calcularCortes([3, null, 1, NaN, 2]), [1, 2, 3]);
});

test("todos iguales: una sola clase (7.6)", () => {
  const cortes = calcularCortes([7, 7, 7, 7]);
  assert.deepEqual(cortes, [7]);
  assert.equal(colorPara(7, cortes, PALETA, COLOR_SIN_DATO), PALETA[2]);
});

test("d ≤ 5: una clase por valor distinto con colores equidistantes (7.5)", () => {
  const cortes = calcularCortes([5, 1, 3, 1, 5]);
  assert.deepEqual(cortes, [1, 3, 5]);
  assert.deepEqual(
    [1, 3, 5].map((v) => colorPara(v, cortes, PALETA, COLOR_SIN_DATO)),
    [PALETA[0], PALETA[2], PALETA[4]],
  );
});

test("d > 5: cuantiles de rango más cercano más el máximo (7.3)", () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  // n = 10: v[1], v[3], v[5], v[7] y el máximo.
  assert.deepEqual(calcularCortes(v), [2, 4, 6, 8, 10]);
  assert.equal(clasePara(1, [2, 4, 6, 8, 10]), 0);
  assert.equal(clasePara(2, [2, 4, 6, 8, 10]), 0);
  assert.equal(clasePara(3, [2, 4, 6, 8, 10]), 1);
  assert.equal(clasePara(10, [2, 4, 6, 8, 10]), 4);
});

test("d > 5 con empates: cortes deduplicados y sin clases vacías", () => {
  const v = [1, 2, 3, 4, 5, 6, ...Array(20).fill(9)];
  const cortes = calcularCortes(v);
  assert.ok(cortes.length >= 2 && cortes.length <= 5);
  for (let i = 1; i < cortes.length; i++) assert.ok(cortes[i] > cortes[i - 1]);
  for (const c of cortes) assert.ok(v.includes(c));
  const conteo = new Array(cortes.length).fill(0);
  for (const x of v) conteo[clasePara(x, cortes)]++;
  assert.ok(conteo.every((c) => c > 0));
});

test("si queda un solo corte se agrega el penúltimo valor distinto", () => {
  const v = [1, 2, 3, 4, 5, 6, ...Array(100).fill(9)];
  assert.deepEqual(calcularCortes(v), [6, 9]);
});

test("colorPara: neutro para nulo o ausente, fuera de la paleta (7.2)", () => {
  const cortes = [1, 2];
  for (const v of [null, undefined, NaN]) {
    assert.equal(colorPara(v, cortes, PALETA, COLOR_SIN_DATO), COLOR_SIN_DATO);
  }
  assert.equal(colorPara(5, [], PALETA, COLOR_SIN_DATO), COLOR_SIN_DATO);
  assert.ok(!PALETA.includes(COLOR_SIN_DATO));
});

test("construirLeyenda: nombre, unidad, año, fuente, rangos contiguos y Sin dato (10.1-10.3, 10.5)", () => {
  const capa = { nombre: "Tasa X", unidad: "por 100.000", fuente: "MEData" };
  const leyenda = construirLeyenda(capa, 2021, [2, 4, 6], PALETA, COLOR_SIN_DATO, 0.5);
  assert.equal(leyenda.nombre, "Tasa X");
  assert.equal(leyenda.unidad, "por 100.000");
  assert.equal(leyenda.anio, 2021);
  assert.equal(leyenda.fuente, "MEData");
  assert.deepEqual(leyenda.clases, [
    { color: PALETA[0], desde: 0.5, hasta: 2, etiqueta: "≤ 2,00" },
    { color: PALETA[2], desde: 2, hasta: 4, etiqueta: "> 2,00 – 4,00" },
    { color: PALETA[4], desde: 4, hasta: 6, etiqueta: "> 4,00 – 6,00" },
  ]);
  assert.deepEqual(leyenda.sinDato, { color: COLOR_SIN_DATO, etiqueta: "Sin dato" });
});

test("construirLeyenda con una sola clase: etiqueta con el valor único (10.7)", () => {
  const capa = { nombre: "Índice", unidad: "", fuente: "KB" };
  const leyenda = construirLeyenda(capa, 2022, [5], PALETA, COLOR_SIN_DATO, 5);
  assert.deepEqual(leyenda.clases, [{ color: PALETA[2], desde: 5, hasta: 5, etiqueta: "5,00" }]);
  assert.deepEqual(leyenda.sinDato, { color: COLOR_SIN_DATO, etiqueta: "Sin dato" });
});

test("etiquetaClase: '≤ b', '> a – b', valor único y fuera de rango (10.6-10.9)", () => {
  const tres = [2, 4, 6];
  assert.equal(etiquetaClase(0, tres), "≤ 2,00");
  assert.equal(etiquetaClase(1, tres), "> 2,00 – 4,00");
  assert.equal(etiquetaClase(2, tres), "> 4,00 – 6,00");
  assert.equal(etiquetaClase(0, [10, 1234.567]), "≤ 10,00");
  assert.equal(etiquetaClase(1, [10, 1234.567]), "> 10,00 – 1.234,57");
  assert.equal(etiquetaClase(0, [5]), "5,00");
  assert.equal(etiquetaClase(0, [-0.001]), "0,00");
  for (const i of [-1, 3, 1.5, NaN]) assert.equal(etiquetaClase(i, tres), "");
  assert.equal(etiquetaClase(1, [5]), "");
  assert.equal(etiquetaClase(0, []), "");
  assert.equal(etiquetaClase(0, null), "");
});
