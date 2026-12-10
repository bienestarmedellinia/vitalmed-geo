import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { construirLeyenda } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";
import { renderizarLeyenda, claseColor, textoRango, formatearNumero } from "../js/ui-legend.js";

function nuevoContenedor() {
  const { document } = new JSDOM('<!doctype html><section id="leyenda"></section>').window;
  return { documento: document, contenedor: document.getElementById("leyenda") };
}

const capa = { nombre: "Tasa de mortalidad", unidad: "por 100.000 hab.", fuente: "MEData" };

test("muestra nombre, unidad, año, rangos, Sin dato y fuente (10.1, 10.2, 10.3, 10.5, 12.4)", () => {
  const { documento, contenedor } = nuevoContenedor();
  const leyenda = construirLeyenda(capa, 2022, [10, 20.5, 1500], PALETA, COLOR_SIN_DATO, 2);
  renderizarLeyenda(contenedor, leyenda, { documento });

  assert.equal(contenedor.querySelector(".leyenda-titulo").textContent, "Tasa de mortalidad");
  assert.equal(contenedor.querySelector(".leyenda-subtitulo").textContent, "por 100.000 hab. · Año 2022");
  assert.equal(contenedor.querySelector(".leyenda-fuente").textContent, "Fuente: MEData");

  const items = [...contenedor.querySelectorAll(".leyenda-lista > .leyenda-item")];
  assert.equal(items.length, 4);
  const f = (n) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n);
  assert.deepEqual(
    items.map((li) => li.textContent),
    [`${f(2)} – ${f(10)}`, `${f(10)} – ${f(20.5)}`, `${f(20.5)} – ${f(1500)}`, "Sin dato"],
  );
  // Clases de color según la posición en PALETA, sin atributos style.
  leyenda.clases.forEach((c, i) => {
    const muestra = items[i].querySelector(".leyenda-muestra");
    assert.ok(muestra.classList.contains(`color-${PALETA.indexOf(c.color)}`));
  });
  assert.ok(items[3].querySelector(".leyenda-muestra").classList.contains("color-sin-dato"));
  assert.equal(contenedor.querySelectorAll("[style]").length, 0);
});

test("se actualiza al cambiar capa o año y queda vacía con leyenda nula (10.4)", () => {
  const { documento, contenedor } = nuevoContenedor();
  renderizarLeyenda(contenedor, construirLeyenda(capa, 2020, [1, 2], PALETA, COLOR_SIN_DATO, 0), { documento });
  const otra = { nombre: "Índice", unidad: "", fuente: "KB" };
  renderizarLeyenda(contenedor, construirLeyenda(otra, 2022, [5], PALETA, COLOR_SIN_DATO, 5), { documento });
  assert.equal(contenedor.querySelectorAll(".leyenda-titulo").length, 1);
  assert.equal(contenedor.querySelector(".leyenda-titulo").textContent, "Índice");
  assert.equal(contenedor.querySelector(".leyenda-subtitulo").textContent, "Año 2022");
  assert.equal(contenedor.querySelectorAll(".leyenda-item").length, 2);
  renderizarLeyenda(contenedor, null, { documento });
  assert.equal(contenedor.childNodes.length, 0);
});

test("el texto del KB se inserta como texto, no como HTML (13.11)", () => {
  const { documento, contenedor } = nuevoContenedor();
  const maliciosa = { nombre: "<img src=x onerror=alert(1)>", unidad: "<b>u</b>", fuente: "<script>x</script>" };
  renderizarLeyenda(contenedor, construirLeyenda(maliciosa, 2022, [1], PALETA, COLOR_SIN_DATO, 1), { documento });
  assert.equal(contenedor.querySelectorAll("img, b, script").length, 0);
  assert.equal(contenedor.querySelector(".leyenda-titulo").textContent, maliciosa.nombre);
});

test("auxiliares: claseColor, textoRango y formatearNumero", () => {
  assert.equal(claseColor(PALETA[4].toUpperCase()), "color-4");
  assert.equal(claseColor("#123456"), null);
  assert.equal(textoRango({ desde: 3, hasta: 3 }), formatearNumero(3));
  assert.equal(formatearNumero(NaN), "");
});
