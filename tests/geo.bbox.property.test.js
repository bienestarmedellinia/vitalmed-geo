// Feature: geoportal-bienestar-medellin, Property 15: El encuadre cubre todo el territorio
// **Validates: Requirements 3.3**
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { calcularBbox } from "../js/geo.js";

const posicion = fc.tuple(
  fc.double({ min: -180, max: 180, noNaN: true }),
  fc.double({ min: -90, max: 90, noNaN: true }),
);

// Anillo cerrado de GeoJSON: al menos 3 vértices distintos más el cierre.
const anillo = fc
  .array(posicion, { minLength: 3, maxLength: 8 })
  .map((ps) => [...ps, ps[0]]);

const poligono = fc.array(anillo, { minLength: 1, maxLength: 3 });

const geometria = fc.oneof(
  poligono.map((coordinates) => ({ type: "Polygon", coordinates })),
  fc
    .array(poligono, { minLength: 1, maxLength: 3 })
    .map((coordinates) => ({ type: "MultiPolygon", coordinates })),
);

const coleccion = fc
  .array(geometria, { minLength: 1, maxLength: 6 })
  .map((geoms) => ({
    type: "FeatureCollection",
    features: geoms.map((geometry, i) => ({
      type: "Feature",
      properties: { codigo: String(i + 1) },
      geometry,
    })),
  }));

function todasLasPosiciones(col) {
  const salida = [];
  for (const { geometry } of col.features) {
    const poligonos = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const p of poligonos) for (const a of p) salida.push(...a);
  }
  return salida;
}

test("Property 15: el encuadre contiene todas las coordenadas y sus límites son alcanzados", () => {
  fc.assert(
    fc.property(coleccion, (col) => {
      const [minLon, minLat, maxLon, maxLat] = calcularBbox(col);
      const ps = todasLasPosiciones(col);

      assert.ok(minLon <= maxLon && minLat <= maxLat, "rectángulo mal formado");
      for (const [lon, lat] of ps) {
        assert.ok(lon >= minLon && lon <= maxLon, `lon ${lon} fuera de [${minLon}, ${maxLon}]`);
        assert.ok(lat >= minLat && lat <= maxLat, `lat ${lat} fuera de [${minLat}, ${maxLat}]`);
      }
      // `===` y no Object.is: 0 y -0 son el mismo límite geográfico.
      assert.ok(ps.some(([lon]) => lon === minLon), "minLon no alcanzado");
      assert.ok(ps.some(([lon]) => lon === maxLon), "maxLon no alcanzado");
      assert.ok(ps.some(([, lat]) => lat === minLat), "minLat no alcanzado");
      assert.ok(ps.some(([, lat]) => lat === maxLat), "maxLat no alcanzado");
    }),
    { numRuns: 200 },
  );
});
