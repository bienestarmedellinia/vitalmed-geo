import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  crearMapa,
  crearEstilo,
  coloresPorTerritorio,
  ID_FUENTE_TERRITORIOS,
  ID_FUENTE_FONDO,
  ID_FUENTE_NOMBRES,
  ID_CAPA_FONDO,
  ID_CAPA_NOMBRES,
  ID_CAPA_RELLENO,
  ID_CAPA_CONTORNO,
  PADDING_ENCUADRE,
  ANCHO_MAPA_MOVIL,
  calcularPaddingEncuadre,
  medirReserva,
} from "../js/map.js";
import { TILES_CARTO_FONDO, TILES_CARTO_NOMBRES, PALETA, COLOR_SIN_DATO } from "../js/config.js";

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
      this.consultas = [];
      // Orden de capas como lo mantiene MapLibre: arranca con las capas del estilo.
      this.orden = opciones.style.layers.map((c) => c.id);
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
    addLayer(capa, antesDe) {
      this.capas.push(capa);
      this.antesDe = [...(this.antesDe ?? []), antesDe];
      const pos = antesDe === undefined ? -1 : this.orden.indexOf(antesDe);
      if (antesDe !== undefined && pos === -1) throw new Error(`no existe la capa ${antesDe}`);
      if (pos === -1) this.orden.push(capa.id);
      else this.orden.splice(pos, 0, capa.id);
    }
    fitBounds(b, o) { this.llamadas.fitBounds.push([b, o]); }
    resize() { this.llamadas.resize++; }
    remove() { this.llamadas.remove++; }
    setFeatureState(ref, estado) {
      this.llamadas.setFeatureState++;
      const clave = `${ref.source}:${ref.id}`;
      this.estados.set(clave, { ...(this.estados.get(clave) ?? {}), ...estado });
    }
    queryRenderedFeatures(punto, opciones) {
      this.consultas.push([punto, opciones]);
      return this.resultadoConsulta;
    }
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

test("el estilo tiene el fondo CARTO con atribución, tileSize 256 y sus 4 URLs (3.2, 3.5)", () => {
  const estilo = crearEstilo();
  assert.deepEqual(Object.keys(estilo.sources).sort(), [ID_FUENTE_FONDO, ID_FUENTE_NOMBRES].sort());
  assert.equal(ID_FUENTE_FONDO, "carto-fondo");
  const fuente = estilo.sources["carto-fondo"];
  assert.equal(fuente.type, "raster");
  assert.deepEqual(fuente.tiles, [...TILES_CARTO_FONDO]);
  assert.equal(fuente.tiles.length, 4);
  assert.notEqual(fuente.tiles, TILES_CARTO_FONDO, "copia, no el arreglo congelado");
  assert.equal(fuente.tileSize, 256);
  assert.match(fuente.attribution, /OpenStreetMap/);
  assert.match(fuente.attribution, /CARTO/);
  assert.equal(estilo.glyphs, undefined);
});

test("el estilo tiene los nombres CARTO sin atribución repetida, tileSize 256 y sus 4 URLs (3.5, 3.8)", () => {
  const estilo = crearEstilo();
  assert.equal(ID_FUENTE_NOMBRES, "carto-nombres");
  const fuente = estilo.sources["carto-nombres"];
  assert.equal(fuente.type, "raster");
  assert.deepEqual(fuente.tiles, [...TILES_CARTO_NOMBRES]);
  assert.equal(fuente.tiles.length, 4);
  assert.equal(fuente.tileSize, 256);
  assert.equal("attribution" in fuente, false);
});

test("el estilo declara mapa-base y luego mapa-nombres, solo raster y sin symbol (3.2, 3.7)", () => {
  const { layers } = crearEstilo();
  assert.equal(ID_CAPA_FONDO, "mapa-base");
  assert.equal(ID_CAPA_NOMBRES, "mapa-nombres");
  assert.deepEqual(layers.map((c) => [c.id, c.type, c.source]), [
    [ID_CAPA_FONDO, "raster", ID_FUENTE_FONDO],
    [ID_CAPA_NOMBRES, "raster", ID_FUENTE_NOMBRES],
  ]);
});

test("fill y line se insertan antes de mapa-nombres; orden final fondo, relleno, contorno, nombres (3.7)", async () => {
  const { r, mapa } = montar();
  mapa.emitir("load", null);
  await r.listo;
  assert.deepEqual(mapa.antesDe, [ID_CAPA_NOMBRES, ID_CAPA_NOMBRES]);
  assert.deepEqual(mapa.orden,
    ["mapa-base", "territorios-relleno", "territorios-contorno", "mapa-nombres"]);
});

test("hover y clic solo sobre la capa de relleno; la capa de nombres no recibe eventos (3.9)", () => {
  const { mapa } = montar();
  const conCapa = mapa.handlers.filter((h) => h.capa !== null);
  assert.deepEqual(conCapa.map((h) => [h.evento, h.capa]).sort(),
    [["mouseleave", ID_CAPA_RELLENO], ["mousemove", ID_CAPA_RELLENO]]);
  assert.ok(!mapa.handlers.some((h) => h.capa === ID_CAPA_NOMBRES || h.capa === ID_CAPA_FONDO));
  mapa.resultadoConsulta = [{ id: "1" }];
  mapa.emitir("click", null, { point: { x: 3, y: 4 } });
  assert.equal(mapa.consultas.length, 1);
  assert.deepEqual(mapa.consultas[0], [{ x: 3, y: 4 }, { layers: [ID_CAPA_RELLENO] }]);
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
  // Sin anchos medibles (jsdom no tiene layout) el margen es uniforme.
  const P = PADDING_ENCUADRE;
  assert.deepEqual(mapa.llamadas.fitBounds[0][1].padding, { top: P, bottom: P, left: P, right: P });
});
test("el encuadre deja libre el ancho del panel (izquierda) y de la Ficha (derecha)", async () => {
  const dom = new JSDOM('<div id="mapa"></div>');
  const contenedor = dom.window.document.getElementById("mapa");
  Object.defineProperty(contenedor, "clientWidth", { value: 1400 });
  const { maplibregl, registro } = crearDoble();
  const r = crearMapa({
    maplibregl, contenedor, geo, ventana: dom.window,
    medirReserva: () => ({ anchoPanel: 320, anchoFicha: 368 }),
  });
  const esperado = { top: PADDING_ENCUADRE, bottom: PADDING_ENCUADRE, left: PADDING_ENCUADRE + 320, right: PADDING_ENCUADRE + 368 };
  const mapa = registro.mapas[0];
  assert.deepEqual(mapa.opciones.fitBoundsOptions.padding, esperado, "encuadre inicial del constructor");
  mapa.emitir("load", null);
  await r.listo;
  assert.deepEqual(mapa.llamadas.fitBounds[0][1].padding, esperado, "fitBounds al cargar");
});
test("calcularPaddingEncuadre: reserva lados en pantalla ancha y vuelve al margen base en móvil o si no cabe", () => {
  const P = PADDING_ENCUADRE;
  const base = { top: P, bottom: P, left: P, right: P };
  assert.deepEqual(calcularPaddingEncuadre({ anchoMapa: 1400, anchoPanel: 320, anchoFicha: 368 }),
    { top: P, bottom: P, left: P + 320, right: P + 368 });
  assert.deepEqual(calcularPaddingEncuadre({ anchoMapa: ANCHO_MAPA_MOVIL - 1, anchoPanel: 320, anchoFicha: 368 }), base);
  assert.deepEqual(calcularPaddingEncuadre({ anchoMapa: 800, anchoPanel: 320, anchoFicha: 368 }), base, "no cabe");
  assert.deepEqual(calcularPaddingEncuadre({ anchoMapa: 1400 }), base, "sin reserva");
  assert.deepEqual(calcularPaddingEncuadre({ anchoMapa: 1400, anchoPanel: -5, anchoFicha: 0 }), base, "negativos se ignoran");
});
test("medirReserva lee --ancho-panel y --ancho-ficha del CSS; con el panel plegado no reserva el panel", () => {
  const dom = new JSDOM(`<html><head><style>:root{--ancho-panel:20rem;--ancho-ficha:300px}</style></head>
    <body><button id="panel-alternar" aria-expanded="true"></button></body></html>`);
  const doc = dom.window.document;
  assert.deepEqual(medirReserva(doc, dom.window), { anchoPanel: 320, anchoFicha: 300 });
  doc.getElementById("panel-alternar").setAttribute("aria-expanded", "false");
  assert.deepEqual(medirReserva(doc, dom.window), { anchoPanel: 0, anchoFicha: 300 });
  assert.deepEqual(medirReserva(new JSDOM("<p></p>").window.document), { anchoPanel: 0, anchoFicha: 0 }, "sin variables");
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
