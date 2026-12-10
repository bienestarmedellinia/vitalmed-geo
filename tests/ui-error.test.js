import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  crearUiError, mensajeDeError, comprobarEntorno, detectarWebGL, MENSAJES, NOTA_PANEL_SIN_MAPA,
} from "../js/ui-error.js";
import { ErrorKB } from "../js/kb.js";
import { ErrorGeo } from "../js/geo.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const nuevoDoc = () => new JSDOM(HTML).window.document;
const sinStyle = (doc) => assert.equal(doc.querySelectorAll("[style]").length, 0);

test("mensajeDeError: textos del diseño por tipo de error", () => {
  assert.equal(mensajeDeError(new ErrorKB("descarga")), MENSAJES.descarga);
  assert.equal(mensajeDeError(new ErrorKB("invalido")), MENSAJES.invalido);
  assert.equal(
    mensajeDeError(new ErrorKB("seccion_ausente", ["series.datos"])),
    "Falta la sección series.datos en los datos.",
  );
  assert.match(
    mensajeDeError(new ErrorKB("seccion_ausente", ["series.datos", "series.catalogo"])),
    /series\.datos, series\.catalogo/,
  );
  assert.equal(mensajeDeError(new ErrorGeo("descarga")), MENSAJES.geo);
  assert.equal(mensajeDeError("maplibre"), MENSAJES.maplibre);
  assert.equal(mensajeDeError("webgl"), MENSAJES.webgl);
});

test("comprobarEntorno: falta MapLibre, falta WebGL y todo disponible", () => {
  const canvasCon = (ctx) => ({ document: { createElement: () => ({ getContext: () => ctx }) } });
  assert.deepEqual(comprobarEntorno({}), { ok: false, codigo: "maplibre" });
  const sinGl = { maplibregl: {}, WebGLRenderingContext: function () {}, ...canvasCon(null) };
  assert.deepEqual(comprobarEntorno(sinGl), { ok: false, codigo: "webgl" });
  const conGl = { maplibregl: {}, WebGLRenderingContext: function () {}, ...canvasCon({}) };
  assert.deepEqual(comprobarEntorno(conGl), { ok: true, codigo: null });
  // jsdom no implementa WebGL: la detección no debe lanzar.
  assert.equal(detectarWebGL(new JSDOM("").window), false);
});

test("error de KB: banner visible, carga oculta y Reintentar llama a la recarga", async () => {
  const doc = nuevoDoc();
  let llamadas = 0;
  let liberar;
  const ui = crearUiError({
    documento: doc,
    onReintentar: () => { llamadas++; return new Promise((r) => { liberar = r; }); },
  });
  ui.mostrarCarga();
  assert.equal(doc.getElementById("estado-carga").hidden, false);
  ui.mostrarError(new ErrorKB("descarga"));
  assert.equal(doc.getElementById("estado-carga").hidden, true);
  assert.equal(doc.getElementById("error-banner").hidden, false);
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.descarga);
  const boton = doc.getElementById("error-reintentar");
  assert.equal(boton.hidden, false);
  boton.click();
  boton.click(); // ignorado mientras la recarga está en curso
  assert.equal(llamadas, 1);
  assert.equal(boton.disabled, true);
  liberar();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(boton.disabled, false);
  ui.mostrarCarga();
  assert.equal(doc.getElementById("error-banner").hidden, true);
  sinStyle(doc);
});

test("sin WebGL: mensaje, #mapa.sin-mapa, panel sin controles y con nota", () => {
  const doc = nuevoDoc();
  doc.getElementById("panel-contenido").append(doc.createElement("input"));
  const ui = crearUiError({ documento: doc, onReintentar: () => {} });
  ui.marcarSinMapa("webgl");
  ui.marcarSinMapa("webgl"); // idempotente
  assert.equal(doc.getElementById("error-mensaje").textContent, MENSAJES.webgl);
  assert.equal(doc.getElementById("error-reintentar").hidden, true);
  assert.ok(doc.getElementById("mapa").classList.contains("sin-mapa"));
  assert.equal(doc.getElementById("panel-contenido").hidden, true);
  assert.equal(doc.getElementById("panel-contenido").children.length, 0);
  assert.equal(doc.getElementById("panel-alternar").hidden, true);
  const notas = doc.querySelectorAll("#panel-capas .panel-nota");
  assert.equal(notas.length, 1);
  assert.equal(notas[0].textContent, NOTA_PANEL_SIN_MAPA);
  assert.equal(doc.getElementById("estado-carga").hidden, true);
  sinStyle(doc);
});
