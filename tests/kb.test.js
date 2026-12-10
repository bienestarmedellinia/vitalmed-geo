import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { cargarKB, validarKB, ErrorKB, SECCIONES_REQUERIDAS } from "../js/kb.js";
import { KB_URL } from "../js/config.js";

const kbValido = () => ({
  series: { territorios: {}, catalogo: [], datos: [] },
  indicadores: { indice_priorizacion: { ranking: [] } },
});

const respuesta = (cuerpo, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  text: async () => cuerpo,
});

async function rechazaCon(promesa, codigo) {
  await assert.rejects(promesa, (e) => e instanceof ErrorKB && e.codigo === codigo);
}

test("validarKB: KB completo es ok", () => {
  assert.deepEqual(validarKB(kbValido()), { ok: true, faltantes: [] });
});

test("validarKB: reporta las rutas ausentes y no lanza con valores no objeto", () => {
  const kb = kbValido();
  delete kb.series.datos;
  delete kb.indicadores.indice_priorizacion;
  assert.deepEqual(validarKB(kb).faltantes, [
    "series.datos",
    "indicadores.indice_priorizacion.ranking",
  ]);
  for (const v of [null, undefined, 42, "x", []]) {
    assert.deepEqual(validarKB(v), { ok: false, faltantes: [...SECCIONES_REQUERIDAS] });
  }
});

test("cargarKB: descarga desde KB_URL con señal de aborto y devuelve el KB", async () => {
  const fetchSim = mock.fn(async () => respuesta(JSON.stringify(kbValido())));
  const kb = await cargarKB(fetchSim);
  assert.deepEqual(kb, kbValido());
  const [url, opciones] = fetchSim.mock.calls[0].arguments;
  assert.equal(url, KB_URL);
  assert.ok(opciones.signal instanceof AbortSignal);
});

test("cargarKB: error de red y HTTP no exitoso dan 'descarga'", async () => {
  await rechazaCon(cargarKB(async () => { throw new TypeError("red"); }), "descarga");
  await rechazaCon(cargarKB(async () => respuesta("{}", { ok: false, status: 503 })), "descarga");
});

test("cargarKB: cuerpo no JSON da 'invalido'", async () => {
  await rechazaCon(cargarKB(async () => respuesta("<html>")), "invalido");
});

test("cargarKB: secciones ausentes dan 'seccion_ausente' con la lista", async () => {
  const kb = kbValido();
  delete kb.series.catalogo;
  await assert.rejects(cargarKB(async () => respuesta(JSON.stringify(kb))), (e) => {
    assert.equal(e.codigo, "seccion_ausente");
    assert.deepEqual(e.detalle, ["series.catalogo"]);
    assert.match(e.message, /series\.catalogo/);
    return true;
  });
});

test("cargarKB: 15 s sin respuesta abortan y dan 'descarga' (temporizadores falsos)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let senal;
  const fetchColgado = (_url, { signal }) => {
    senal = signal;
    return new Promise(() => {}); // ignora la señal a propósito
  };
  const promesa = cargarKB(fetchColgado);
  t.mock.timers.tick(14999);
  assert.equal(senal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(senal.aborted, true);
  await rechazaCon(promesa, "descarga");
});

test("cargarKB: no lee indicadores.pm25_siata", async () => {
  const kb = kbValido();
  Object.defineProperty(kb.indicadores, "pm25_siata", {
    enumerable: true,
    get() { throw new Error("pm25_siata leído"); },
  });
  const fetchSim = async () => ({ ok: true, status: 200, text: async () => "" });
  // Se inyecta el objeto ya interpretado sustituyendo JSON.parse solo en esta prueba.
  const parseOriginal = JSON.parse;
  JSON.parse = () => kb;
  try {
    assert.equal(await cargarKB(fetchSim), kb);
  } finally {
    JSON.parse = parseOriginal;
  }
});
