import { test } from "node:test";
import assert from "node:assert/strict";
import {
  construirCapas,
  valoresPorTerritorio,
  serieTerritorio,
  serieCiudad,
  anioPorDefecto,
  aniosDisponibles,
  etiquetaUltimoAnio,
  fuentes,
  ID_INDICE,
} from "../js/model.js";

// KB reducido con la misma forma que el publicado por vitalmed.
const kbEjemplo = () => ({
  series: {
    territorios: { 1: "Popular", 10: "La Candelaria", 50: "Palmitas" },
    catalogo: [
      { clave: "mortalidad", nombre: "mortalidad general", unidad: "defunciones por 100.000 hab.",
        tema: "mortalidad", dimension: "salud", fuente: "MEData - Secretaría de Salud", anios: [2021, 2012, 2022] },
      { clave: "ecv_t44", nombre: "indicador ECV", unidad: "%", tema: "x",
        dimension: "social", fuente: "Encuesta de Calidad de Vida", anios: [2018, 2019] },
    ],
    datos: {
      mortalidad: {
        valores: { 1: { 2022: 525, 2012: 405.6, 2021: 643.1 }, 10: { 2022: 1325.6 } },
        ciudad: { 2012: 500, 2022: 600 },
      },
      ecv_t44: { valores: { 50: { 2019: 3.5 } } },
    },
  },
  indicadores: {
    indice_priorizacion: {
      fuente: "MEData - Secretaría de Salud de Medellín",
      anio: 2022,
      ranking: [
        { comuna: 10, nombre: "La Candelaria", indice: 100, tasa_mortalidad: 1325.6, tasa_suicidio: 129.6 },
        { comuna: 1, nombre: "Popular", indice: 20.5, tasa_mortalidad: 525, tasa_suicidio: 40 },
      ],
    },
    pm25_siata: { estaciones: [{ id: 1, pm25: 20 }] },
  },
});

test("construirCapas: agrupa el catálogo por dimensión y copia nombre, unidad y fuente", () => {
  const { indice, grupos } = construirCapas(kbEjemplo());
  assert.deepEqual(grupos.salud.map((c) => c.id), ["mortalidad"]);
  assert.deepEqual(grupos.social.map((c) => c.id), ["ecv_t44"]);
  const m = grupos.salud[0];
  assert.equal(m.tipo, "indicador");
  assert.equal(m.nombre, "mortalidad general");
  assert.equal(m.unidad, "defunciones por 100.000 hab.");
  assert.equal(m.fuente, "MEData - Secretaría de Salud");
  assert.deepEqual(m.anios, [2012, 2021, 2022]);
  assert.equal(indice.id, ID_INDICE);
  assert.equal(indice.tipo, "indice");
  assert.equal(indice.unidad, "índice (0 a 100)");
  assert.equal(indice.fuente, "MEData - Secretaría de Salud de Medellín");
  assert.deepEqual(indice.anios, [2022]);
});

test("construirCapas: no crea capas de PM2.5", () => {
  const kb = kbEjemplo();
  kb.series.catalogo.push({ clave: "pm25_siata", nombre: "PM2.5", unidad: "µg/m³",
    dimension: "salud", fuente: "SIATA", anios: [2022] });
  const { grupos } = construirCapas(kb);
  const ids = [...grupos.salud, ...grupos.social].map((c) => c.id);
  assert.ok(!ids.some((id) => /pm25/i.test(id)));
});

test("valoresPorTerritorio: índice cruza String(comuna) y deja null a los ausentes", () => {
  const kb = kbEjemplo();
  const { indice } = construirCapas(kb);
  const v = valoresPorTerritorio(kb, indice, 2022);
  assert.deepEqual([...v], [["1", 20.5], ["10", 100], ["50", null]]);
});

test("valoresPorTerritorio: indicador lee valores[cod][anio]", () => {
  const kb = kbEjemplo();
  const capa = construirCapas(kb).grupos.salud[0];
  assert.deepEqual([...valoresPorTerritorio(kb, capa, 2022)], [["1", 525], ["10", 1325.6], ["50", null]]);
  assert.deepEqual([...valoresPorTerritorio(kb, capa, 2012)], [["1", 405.6], ["10", null], ["50", null]]);
});

test("valoresPorTerritorio: acepta códigos con ceros a la izquierda en el KB", () => {
  const kb = kbEjemplo();
  kb.series.territorios = { "01": "Popular" };
  kb.series.datos.mortalidad.valores = { "01": { 2022: 7 } };
  const capa = construirCapas(kb).grupos.salud[0];
  assert.deepEqual([...valoresPorTerritorio(kb, capa, 2022)], [["1", 7]]);
});

test("serieTerritorio y serieCiudad: ascendentes; vacía o null cuando no hay datos", () => {
  const kb = kbEjemplo();
  const { indice, grupos } = construirCapas(kb);
  const m = grupos.salud[0];
  assert.deepEqual(serieTerritorio(kb, m, "1"), [
    { anio: 2012, valor: 405.6 }, { anio: 2021, valor: 643.1 }, { anio: 2022, valor: 525 },
  ]);
  assert.deepEqual(serieTerritorio(kb, m, "50"), []);
  assert.deepEqual(serieCiudad(kb, m), [{ anio: 2012, valor: 500 }, { anio: 2022, valor: 600 }]);
  assert.equal(serieCiudad(kb, grupos.social[0]), null);
  assert.deepEqual(serieTerritorio(kb, indice, 10), [{ anio: 2022, valor: 100 }]);
  assert.equal(serieCiudad(kb, indice), null);
});

test("años: por defecto el último; 2022 fijo para el índice; etiqueta solo si termina antes de 2022", () => {
  const { indice, grupos } = construirCapas(kbEjemplo());
  const [m] = grupos.salud;
  const [e] = grupos.social;
  assert.equal(anioPorDefecto(indice), 2022);
  assert.deepEqual(aniosDisponibles(indice), [2022]);
  assert.equal(anioPorDefecto(m), 2022);
  assert.deepEqual(aniosDisponibles(m), [2012, 2021, 2022]);
  assert.equal(anioPorDefecto(e), 2019);
  assert.equal(etiquetaUltimoAnio(m), null);
  assert.equal(etiquetaUltimoAnio(e), 2019);
  assert.equal(etiquetaUltimoAnio(indice), null);
});

test("fuentes: una entrada por indicador del catálogo, sin kb.fuentes ni PM2.5", () => {
  const kb = kbEjemplo();
  kb.fuentes = { siata: { nombre: "Calidad del aire", variable: "PM2.5" } };
  assert.deepEqual(fuentes(kb), [
    { clave: "mortalidad", nombre: "mortalidad general", fuente: "MEData - Secretaría de Salud" },
    { clave: "ecv_t44", nombre: "indicador ECV", fuente: "Encuesta de Calidad de Vida" },
  ]);
});
