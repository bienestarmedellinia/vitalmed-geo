import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as cfg from "../js/config.js";

const raiz = new URL("../", import.meta.url);

test("constantes con los valores del diseño", () => {
  assert.equal(cfg.KB_URL, "https://bienestarmedellinia.github.io/vitalmed/knowledge_base.json");
  assert.equal(cfg.KB_TIMEOUT_MS, 15000);
  assert.equal(cfg.ANIO_INDICE, 2022);
  assert.equal(cfg.ANIO_MEDATA, 2022);
});

test("GEOJSON_URL es relativa y el archivo existe con 21 comunas", () => {
  assert.equal(cfg.GEOJSON_URL, "data/comunas.geojson");
  assert.ok(!/^(\/|[a-z]+:)/i.test(cfg.GEOJSON_URL));
  const ruta = new URL(cfg.GEOJSON_URL, raiz);
  assert.ok(existsSync(ruta));
  const geo = JSON.parse(readFileSync(ruta, "utf8"));
  assert.equal(geo.features.length, 21);
});

test("paleta viridis de 5 colores y neutro fuera de la paleta", () => {
  assert.equal(cfg.PALETA.length, 5);
  assert.equal(new Set(cfg.PALETA).size, 5);
  for (const c of [...cfg.PALETA, cfg.COLOR_SIN_DATO]) assert.match(c, /^#[0-9a-f]{6}$/);
  assert.ok(!cfg.PALETA.includes(cfg.COLOR_SIN_DATO));
});

test("CARTO_KEY es una cadena no vacía apta para URL", () => {
  assert.equal(typeof cfg.CARTO_KEY, "string");
  assert.match(cfg.CARTO_KEY, /^[A-Za-z0-9_-]+$/);
});

for (const [nombre, estilo] of [
  ["TILES_CARTO_FONDO", "light_nolabels"],
  ["TILES_CARTO_NOMBRES", "light_only_labels"],
]) {
  test(`${nombre}: 4 teselas CARTO ${estilo} @2x, una por subdominio a-d, con ?key=`, () => {
    assert.ok(Object.isFrozen(cfg[nombre]));
    assert.deepEqual(
      [...cfg[nombre]],
      ["a", "b", "c", "d"].map(
        (s) =>
          `https://${s}.basemaps.cartocdn.com/${estilo}/{z}/{x}/{y}@2x.png?key=${cfg.CARTO_KEY}`,
      ),
    );
  });
}
test("ninguna tesela light_all y no se exporta TILES_CARTO", () => {
  assert.equal(cfg.TILES_CARTO, undefined);
  for (const url of [...cfg.TILES_CARTO_FONDO, ...cfg.TILES_CARTO_NOMBRES]) {
    assert.ok(!url.includes("light_all"), url);
  }
});
