// Feature: geoportal-bienestar-medellin, Property 13: El texto del KB nunca se interpreta como HTML
// **Validates: Requirements 13.11**
//
// Para cualquier texto del KB con marcado HTML (nombre, unidad, fuente, nombre de territorio),
// el panel, la leyenda, la Ficha, el aviso y el gráfico:
//   1. muestran el texto literal en textContent,
//   2. generan exactamente la misma estructura de elementos que con un texto neutro
//      (no se crean img, script ni ningún otro elemento a partir de la cadena),
//   3. no dejan atributos on* en el documento.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { JSDOM } from "jsdom";
import { crearStore } from "../js/store.js";
import { crearPanel } from "../js/ui-panel.js";
import { renderizarLeyenda } from "../js/ui-legend.js";
import { construirLeyenda } from "../js/classify.js";
import { PALETA, COLOR_SIN_DATO } from "../js/config.js";
import { montarFicha } from "../js/ui-ficha.js";
import { construirContenido, crearUiAviso } from "../js/ui-aviso.js";
import { construirGrafico } from "../js/chart.js";

const NUM_RUNS = 100;
const HTML_INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const NEUTRO = "Texto neutro";

/** Fragmentos de marcado que un renderizador inseguro convertiría en nodos o atributos. */
const FRAGMENTOS = [
  "<img src=x onerror=alert(1)>",
  "<script>alert(1)</script>",
  "<script>",
  "&lt;b&gt;escapado&lt;/b&gt;",
  "&amp; &quot; &#39;",
  "\"'><svg onload=alert(1)>",
  "<b>negrita</b>",
  "</li><li onclick=alert(1)>x",
  "<iframe src=javascript:alert(1)></iframe>",
  "<!-- comentario -->",
  "<a href=\"javascript:alert(1)\">enlace</a>",
];

/** Texto arbitrario del KB que siempre contiene al menos un fragmento de marcado. */
const textoKb = fc
  .tuple(
    fc.string({ maxLength: 12 }),
    fc.constantFrom(...FRAGMENTOS),
    fc.string({ maxLength: 12 }),
    fc.option(fc.constantFrom(...FRAGMENTOS), { nil: "" }),
  )
  .map(([a, f, b, g]) => a + f + b + g);

const textosKb = fc.record({
  nombre: textoKb,
  unidad: textoKb,
  fuente: textoKb,
  territorio: textoKb,
});

/** Lista de etiquetas de todos los descendientes: la "forma" del DOM generado. */
function firma(raiz) {
  return [...raiz.querySelectorAll("*")].map((e) => e.tagName).join(",");
}

/** Atributos on* en cualquier elemento del documento. */
function atributosOn(doc) {
  const hallados = [];
  for (const e of doc.querySelectorAll("*")) {
    for (const a of e.attributes) if (/^on/i.test(a.name)) hallados.push(`${e.tagName}[${a.name}]`);
  }
  return hallados;
}

function sinMarcadoInyectado(doc, raiz) {
  assert.deepEqual(atributosOn(doc), []);
  assert.equal(raiz.querySelector("img, script, iframe, a, b, li li"), null);
}

function kbCon({ nombre, unidad, fuente, territorio }) {
  return {
    series: {
      territorios: { 1: territorio },
      catalogo: [
        { clave: "ind_a", nombre, unidad, dimension: "salud", fuente, anios: [2018, 2020, 2022] },
        { clave: "ind_b", nombre, unidad, dimension: "social", fuente, anios: [2019] },
      ],
      datos: {
        ind_a: { valores: { "01": { 2018: 5, 2020: 7.5, 2022: 9 } }, ciudad: { 2018: 6, 2022: 8 } },
        ind_b: { valores: { "01": { 2019: 1 } } },
      },
    },
    indicadores: { indice_priorizacion: { fuente, ranking: [{ comuna: 1, indice: 50 }] } },
  };
}

const neutros = { nombre: NEUTRO, unidad: NEUTRO, fuente: NEUTRO, territorio: NEUTRO };

// ---------- Panel ----------

function renderPanel(textos) {
  const ventana = new JSDOM(HTML_INDEX).window;
  ventana.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  const store = crearStore();
  store.iniciar(kbCon(textos), { type: "FeatureCollection", features: [] });
  crearPanel({ store, documento: ventana.document, ventana });
  return { doc: ventana.document, raiz: ventana.document.getElementById("panel-contenido") };
}

test("Property 13: el panel inserta el nombre del KB como texto literal", () => {
  const base = firma(renderPanel(neutros).raiz);
  fc.assert(
    fc.property(textosKb, (textos) => {
      const { doc, raiz } = renderPanel(textos);
      // La primera opción es el índice de priorización, con nombre fijo; se miran las del KB.
      const nombres = ["ind_a", "ind_b"].map(
        (id) => raiz.querySelector(`input[value="${id}"]`).closest("label").querySelector(".capa-nombre").textContent,
      );
      assert.deepEqual(nombres, [textos.nombre, textos.nombre]);
      assert.equal(firma(raiz), base);
      sinMarcadoInyectado(doc, raiz);
    }),
    { numRuns: NUM_RUNS },
  );
});

// ---------- Leyenda ----------

function renderLeyenda({ nombre, unidad, fuente }) {
  const { document } = new JSDOM('<!doctype html><section id="leyenda"></section>').window;
  const contenedor = document.getElementById("leyenda");
  const leyenda = construirLeyenda({ nombre, unidad, fuente }, 2022, [10, 20, 30], PALETA, COLOR_SIN_DATO, 1);
  renderizarLeyenda(contenedor, leyenda, { documento: document });
  return { doc: document, raiz: contenedor };
}

test("Property 13: la leyenda inserta nombre, unidad y fuente como texto literal", () => {
  const base = firma(renderLeyenda(neutros).raiz);
  fc.assert(
    fc.property(textosKb, (textos) => {
      const { doc, raiz } = renderLeyenda(textos);
      assert.equal(raiz.querySelector(".leyenda-titulo").textContent, textos.nombre);
      assert.equal(raiz.querySelector(".leyenda-subtitulo").textContent, `${textos.unidad} · Año 2022`);
      assert.equal(raiz.querySelector(".leyenda-fuente").textContent, `Fuente: ${textos.fuente}`);
      assert.equal(firma(raiz), base);
      sinMarcadoInyectado(doc, raiz);
    }),
    { numRuns: NUM_RUNS },
  );
});

// ---------- Ficha ----------

function renderFicha(textos) {
  const doc = new JSDOM(HTML_INDEX).window.document;
  const store = crearStore();
  // El GeoJSON no trae nombre: el título sale de series.territorios del KB.
  const geo = { type: "FeatureCollection", features: [{ type: "Feature", geometry: null, properties: { codigo: "01", cod: "1" } }] };
  store.iniciar(kbCon(textos), geo);
  montarFicha({ store, documento: doc });
  store.seleccionarCapa("ind_a");
  store.seleccionarTerritorio("1");
  return { doc, raiz: doc.getElementById("ficha") };
}

test("Property 13: la Ficha inserta territorio, nombre, unidad y fuente como texto literal", () => {
  const base = firma(renderFicha(neutros).raiz);
  fc.assert(
    fc.property(textosKb, (textos) => {
      const { doc, raiz } = renderFicha(textos);
      // La Ficha y el gráfico recortan espacios en los extremos (trim) antes de mostrar.
      const t = (s) => s.trim();
      assert.equal(raiz.hidden, false);
      const titulo = doc.getElementById("ficha-titulo");
      assert.equal(titulo.firstChild.nodeType, 3); // nodo de texto, no elemento
      assert.equal(titulo.firstChild.data, t(textos.territorio));
      assert.equal(raiz.querySelector(".ficha-capa").textContent, `${t(textos.nombre)} (2022)`);
      assert.equal(raiz.querySelector(".ficha-unidad").textContent, t(textos.unidad));
      assert.equal(raiz.querySelector(".ficha-fuente").textContent, `Fuente: ${t(textos.fuente)}`);
      const svg = raiz.querySelector(".ficha-grafico svg");
      assert.ok(svg.querySelector("title").textContent.includes(t(textos.territorio)));
      assert.equal(firma(raiz), base);
      sinMarcadoInyectado(doc, raiz);
    }),
    { numRuns: NUM_RUNS },
  );
});

// ---------- Aviso ----------

function renderAviso(textos) {
  const doc = new JSDOM(HTML_INDEX).window.document;
  crearUiAviso({ documento: doc, kb: kbCon(textos) });
  return { doc, raiz: doc.getElementById("aviso-contenido") };
}

test("Property 13: el aviso lista nombre y fuente como texto literal (crearUiAviso y construirContenido)", () => {
  const base = firma(renderAviso(neutros).raiz);
  fc.assert(
    fc.property(textosKb, (textos) => {
      const { doc, raiz } = renderAviso(textos);
      const items = [...raiz.querySelectorAll(".aviso-fuentes > li")].map((li) => li.textContent);
      assert.deepEqual(items, [`${textos.nombre}: ${textos.fuente}`, `${textos.nombre}: ${textos.fuente}`]);
      assert.equal(firma(raiz), base);
      sinMarcadoInyectado(doc, raiz);

      // construirContenido directo, fuera del diálogo.
      const contenedor = doc.createElement("div");
      contenedor.append(construirContenido(doc, kbCon(textos)));
      assert.equal(firma(contenedor), base);
      assert.ok(contenedor.textContent.includes(`${textos.nombre}: ${textos.fuente}`));
      sinMarcadoInyectado(doc, contenedor);
    }),
    { numRuns: NUM_RUNS },
  );
});

// ---------- Gráfico ----------

function renderGrafico({ territorio, unidad }) {
  const doc = new JSDOM("<!doctype html><html><body></body></html>").window.document;
  const { svg } = construirGrafico({
    serieTerritorio: [{ anio: 2018, valor: 1 }, { anio: 2022, valor: 3 }],
    serieCiudad: [{ anio: 2018, valor: 2 }, { anio: 2022, valor: 4 }],
    etiquetas: { territorio, ciudad: "Medellín" },
    unidad,
    documento: doc,
  });
  doc.body.append(svg);
  return { doc, raiz: svg };
}

test("Property 13: el gráfico inserta el nombre del territorio y la unidad como texto literal", () => {
  const base = firma(renderGrafico(neutros).raiz);
  fc.assert(
    fc.property(textosKb, (textos) => {
      const { doc, raiz } = renderGrafico(textos);
      const territorio = textos.territorio.trim();
      const unidad = textos.unidad.trim();
      assert.equal(raiz.querySelector("title").textContent, `${territorio} frente a Medellín`);
      assert.equal(raiz.querySelector(".grafico-unidad").textContent, unidad);
      assert.ok(raiz.querySelector("desc").textContent.includes(territorio));
      const textosLeyenda = [...raiz.querySelectorAll(".grafico-leyenda text")].map((n) => n.textContent);
      assert.deepEqual(textosLeyenda, [territorio, "Medellín"]);
      assert.equal(firma(raiz), base);
      sinMarcadoInyectado(doc, raiz);
    }),
    { numRuns: NUM_RUNS },
  );
});
