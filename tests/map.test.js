import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  crearMapa,
  crearEstilo,
  coloresPorTerritorio,
  ID_FUENTE_TERRITORIOS,
  ID_CAPA_RELLENO,
  ID_CAPA_CONTORNO,
  PADDING_ENCUADRE,
} from "../js/map.js";
import { TILES_CARTO, PALETA, COLOR_SIN_DATO } from "../js/config.js";

/** Doble mínimo de maplibregl que registra las llamadas. */
function crearDoble() {
  const registro = { mapas: [] };
  class MapDoble {
    constructor(opciones) {
      this.opciones = opciones;
      this.handlers = [];
      this.fuentes = {};
      this.capas = [];
      this.estados = new Map();
      this.llamadas = { fitBounds: [], resize: 0, remove: 0, setFeatureState: 0 };
      this.resultadoConsulta = [];
      registro.mapas.push(this);
    }
    on(evento, capaOFn, fn) {
      if (typeof capaOFn === "function") this.handlers.push({ evento, capa: null, fn: capaOFn });
      else this.handlers.push({ evento, capa: capaOFn, fn });
    }
    emitir(evento, capa, e = {}) {
      for (const h of this.handlers) if (h.evento === evento && h.capa === capa) h.fn(e);
    }
    addSource(id, def) { this.fuentes[id] = def; }
    addLayer(capa) { this.capas.push(capa); }
    fitBounds(b, o) { this.llamadas.fitBounds.push([b, o]); }
    resize() { this.llamadas.resize++; }
    remove() { this.llamadas.remove++; }
    setFeatureState(ref, estado) {
      this.llamadas.setFeatureState++;
      const clave = `${ref.source}:${ref.id}`;
      this.estados.set(clave, { ...(this.estados.get(clave) ?? {}), ...estado });
    }
    queryRenderedFeatures() { return this.resultadoConsulta; }
  }
  return { maplibregl: { Map: MapDoble }, registro };
}

const geo = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { codigo: "01", cod: "1" },
      geometry: { type: "Polygon", coordinates: [[[-75.6, 6.2], [-75.5, 6.2], [-75.5, 6.3], [-75.6, 6.2]]] } },
    { type: "Feature", properties: { codigo: "10", cod: "10" },
      geometry: { type: "Polygon", coordinates: [[[-75.7, 6.1], [-75.6, 6.1], [-75.6, 6.25], [-75.7, 6.1]]] } },
  ],
};

function montar(extra = {}) {
  const dom = new JSDOM('<div id="mapa" class="mapa"></div><div id="mapa-rotulo" hidden></div>');
  const doc = dom.window.document;
  const { maplibregl, registro } = crearDoble();
  const clics = [];
  const r = crearMapa({
    maplibregl,
    contenedor: doc.getElementById("mapa"),
    rotulo: doc.getElementById("mapa-rotulo"),
    geo,
    alClicTerritorio: (cod) => clics.push(cod),
    textoRotulo: (cod) => ({ nombre: `<b>T${cod}</b>`, valor: "12,5 %" }),
    ventana: dom.window,
    ...extra,
  });
  return { dom, doc, r, mapa: registro.mapas[0], clics };
}

test("el estilo usa las 4 URLs CARTO, tileSize 256 y la atribución (3.2, 3.5)", () => {
  const fuente = crearEstilo().sources.carto;
  assert.equal(fuente.type, "raster");
  assert.deepEqual(fuente.tiles, [...TILES_CARTO]);
  assert.equal(fuente.tiles.length, 4);
  assert.equal(fuente.tileSize, 256);
  assert.match(fuente.attribution, /OpenStreetMap/);
  assert.match(fuente.attribution, /CARTO/);
  assert.equal(crearEstilo().glyphs, undefined);
});

test("al cargar añade la fuente con promoteId, las capas fill y line, y encuadra (3.3)", async () => {
  const { r, mapa } = montar();
  mapa.emitir("load", null);
  await r.listo;
  assert.equal(mapa.fuentes[ID_FUENTE_TERRITORIOS].promoteId, "cod");
  assert.equal(mapa.fuentes[ID_FUENTE_TERRITORIOS].data, geo);
  assert.deepEqual(mapa.capas.map((c) => [c.id, c.type]),
    [[ID_CAPA_RELLENO, "fill"], [ID_CAPA_CONTORNO, "line"]]);
  assert.deepEqual(mapa.capas[0].paint["fill-color"],
    ["coalesce", ["feature-state", "color"], COLOR_SIN_DATO]);
  assert.deepEqual(mapa.llamadas.fitBounds[0][0], [-75.7, 6.1, -75.5, 6.3]);
  assert.equal(mapa.llamadas.fitBounds[0][1].padding, PADDING_ENCUADRE);
});

test("los colores pedidos antes de load se aplican al cargar; ausentes van al neutro (7.1, 7.2, 7.4)", async () => {
  const { r, mapa } = montar();
  r.aplicarColores(new Map([["1", PALETA[0]]]));
  assert.equal(mapa.llamadas.setFeatureState, 0);
  mapa.emitir("load", null);
  await r.listo;
  assert.equal(mapa.estados.get("territorios:1").color, PALETA[0]);
  assert.equal(mapa.estados.get("territorios:10").color, COLOR_SIN_DATO);
  r.aplicarColores(new Map([["10", PALETA[4]]]));
  assert.equal(mapa.estados.get("territorios:10").color, PALETA[4]);
  assert.equal(mapa.estados.get("territorios:1").color, COLOR_SIN_DATO);
});

test("coloresPorTerritorio: valores iguales comparten una sola clase y null es neutro (7.6)", () => {
  const colores = coloresPorTerritorio(new Map([["1", 5], ["2", 5], ["3", null]]));
  assert.equal(colores.get("1"), colores.get("2"));
  assert.ok(PALETA.includes(colores.get("1")));
  assert.equal(colores.get("3"), COLOR_SIN_DATO);
});

test("hover resalta, muestra el rótulo como texto y lo oculta al salir (7.9)", async () => {
  const { r, mapa, doc } = montar();
  mapa.emitir("load", null);
  await r.listo;
  const rotulo = doc.getElementById("mapa-rotulo");
  mapa.emitir("mousemove", ID_CAPA_RELLENO, { features: [{ id: "10" }], point: { x: 40, y: 50 } });
  assert.equal(mapa.estados.get("territorios:10").hover, true);
  assert.equal(rotulo.hidden, false);
  assert.equal(rotulo.querySelector(".rotulo-nombre").textContent, "<b>T10</b>");
  assert.equal(rotulo.querySelector("b"), null);
  assert.equal(rotulo.querySelector(".rotulo-valor").textContent, "12,5 %");
  assert.match(rotulo.style.transform, /translate\(54px, 64px\)/);
  assert.ok(doc.getElementById("mapa").classList.contains("sobre-territorio"));

  mapa.emitir("mousemove", ID_CAPA_RELLENO, { features: [{ id: "1" }], point: { x: 1, y: 1 } });
  assert.equal(mapa.estados.get("territorios:10").hover, false);
  assert.equal(mapa.estados.get("territorios:1").hover, true);

  mapa.emitir("mouseleave", ID_CAPA_RELLENO, {});
  assert.equal(mapa.estados.get("territorios:1").hover, false);
  assert.equal(rotulo.hidden, true);
  assert.ok(!doc.getElementById("mapa").classList.contains("sobre-territorio"));
});

test("clic en territorio informa su código; clic fuera informa null (11.1, 11.8)", () => {
  const { mapa, clics } = montar();
  mapa.resultadoConsulta = [{ id: "16" }];
  mapa.emitir("click", null, { point: { x: 0, y: 0 } });
  mapa.resultadoConsulta = [];
  mapa.emitir("click", null, { point: { x: 0, y: 0 } });
  assert.deepEqual(clics, ["16", null]);
});

test("resize de la ventana redimensiona el mapa y destruir quita el oyente (3.4)", () => {
  const { r, mapa, dom } = montar();
  dom.window.dispatchEvent(new dom.window.Event("resize"));
  assert.equal(mapa.llamadas.resize, 1);
  r.destruir();
  dom.window.dispatchEvent(new dom.window.Event("resize"));
  assert.equal(mapa.llamadas.resize, 1);
  assert.equal(mapa.llamadas.remove, 1);
});

test("sin MapLibre lanza TypeError", () => {
  assert.throws(() => crearMapa({ maplibregl: undefined, contenedor: null, geo }), TypeError);
});
