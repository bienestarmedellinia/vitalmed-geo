// Panel de capas: grupos Índice, Salud y Social, botón de ocultar o mostrar, selector de año,
// selector de territorio y etiqueta "hasta AAAA" (Requisitos 6.1 a 6.4, 6.7 a 6.10, 8.3, 9.1,
// 9.5, 11.12 a 11.16, 12.6).
// Todo texto del KB se inserta con `textContent` y los valores con propiedades del DOM;
// no se usa innerHTML ni atributos `style` (Requisitos 13.11 y 13.12).
// `documento` y `ventana` son inyectables para probar con jsdom.
import { store as storeGlobal } from "./store.js";
import { construirCapas, etiquetaUltimoAnio } from "./model.js";
import { normalizarCodigo } from "./geo.js";
import { nombreTerritorio } from "./ui-ficha.js";

/** Consulta de pantallas estrechas: coincide con el `@media` de css/app.css (Requisito 6.8). */
export const CONSULTA_ESTRECHA = "(max-width: 767.98px)";

/** Nombre común de los radios: un solo grupo navegable con flechas (Requisito 6.9). */
const NOMBRE_RADIO = "capa";
const ID_SELECT_ANIO = "panel-anio";
const ID_SELECT_TERRITORIO = "panel-territorio";
const ETIQUETA_TERRITORIO = "Territorio";
const OPCION_VACIA_TERRITORIO = "Elegir territorio";

function codigoSeguro(c) {
  try {
    return normalizarCodigo(c);
  } catch {
    return null;
  }
}

/**
 * Opciones del selector de territorio (Requisito 11.12): un elemento por código válido de
 * `series.territorios` (normalizado, sin repetir), con el nombre de `nombreTerritorio`,
 * ordenadas por nombre en español y, a igual nombre, por código numérico.
 * @param {object|null} kb
 * @param {object|null} geo
 * @returns {Array<{ cod: string, nombre: string }>}
 */
export function opcionesTerritorio(kb, geo) {
  const territorios = kb?.series?.territorios;
  if (!territorios || typeof territorios !== "object") return [];
  const codigos = new Set();
  for (const c of Object.keys(territorios)) {
    const cod = codigoSeguro(c);
    if (cod !== null) codigos.add(cod);
  }
  return [...codigos]
    .map((cod) => ({ cod, nombre: nombreTerritorio(geo, kb, cod) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || Number(a.cod) - Number(b.cod));
}

const NOTA_CARGANDO = "Cargando capas…";
const NOTA_ERROR = "Las capas no están disponibles porque no se pudieron cargar los datos.";
const NOTA_GRUPO_VACIO = "No hay indicadores en este grupo.";

/**
 * Crea el panel de capas sobre los contenedores de index.html y lo conecta con el estado.
 * @param {Object} [opciones]
 * @param {ReturnType<import("./store.js").crearStore>} [opciones.store]
 * @param {Document} [opciones.documento]
 * @param {Window} [opciones.ventana]
 * @returns {{
 *   renderizar: () => void,
 *   alternar: (expandir?: boolean) => boolean,
 *   expandido: () => boolean,
 *   mostrarNota: (texto: string) => void,
 *   destruir: () => void,
 *   selectorTerritorio: () => HTMLSelectElement|null,
 *   botonAlternar: () => HTMLButtonElement,
 * }}
 */
export function crearPanel({
  store = storeGlobal,
  documento = globalThis.document,
  ventana = globalThis.window,
} = {}) {
  const panel = documento.getElementById("panel-capas");
  const boton = documento.getElementById("panel-alternar");
  const contenido = documento.getElementById("panel-contenido");
  if (!panel || !boton || !contenido) {
    throw new Error("Faltan los contenedores del panel de capas en la página");
  }

  /** Estado interno de lo ya construido, para no recrear nodos (y no perder el foco). */
  let kbConstruido = null;
  let notaFija = false;
  let notaActual = null;
  /** @type {HTMLInputElement[]} */
  let radios = [];
  /** @type {HTMLSelectElement|null} */
  let selectAnio = null;
  let clavesAnios = "";
  /** @type {HTMLSelectElement|null} */
  let selectTerritorio = null;
  let clavesTerritorio = "";
  let geoConstruido = null;

  // ---------- Mostrar u ocultar (6.7, 6.8) ----------

  function expandido() {
    return boton.getAttribute("aria-expanded") !== "false";
  }

  /** Expande o colapsa el contenido. Sin argumento, invierte el estado. Devuelve el nuevo estado. */
  function alternar(expandir = !expandido()) {
    const abrir = Boolean(expandir);
    boton.setAttribute("aria-expanded", abrir ? "true" : "false");
    panel.classList.toggle("colapsado", !abrir);
    return abrir;
  }

  const alClicBoton = () => alternar();
  boton.addEventListener("click", alClicBoton);

  const consulta =
    typeof ventana?.matchMedia === "function" ? ventana.matchMedia(CONSULTA_ESTRECHA) : null;
  // Bajo 768 px inicia colapsado; si no, desplegado.
  alternar(!(consulta?.matches ?? false));
  const alCambiarAncho = (evento) => alternar(!evento.matches);
  if (consulta && typeof consulta.addEventListener === "function") {
    consulta.addEventListener("change", alCambiarAncho);
  }

  // ---------- Construcción ----------

  function crear(etiqueta, clase, texto) {
    const el = documento.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function limpiar() {
    contenido.replaceChildren();
    radios = [];
    selectAnio = null;
    clavesAnios = "";
    selectTerritorio = null;
    clavesTerritorio = "";
    geoConstruido = null;
    kbConstruido = null;
    notaActual = null;
  }

  function ponerNota(texto) {
    if (notaActual === texto && kbConstruido === null) return;
    limpiar();
    contenido.append(crear("p", "panel-nota", texto));
    notaActual = texto;
  }

  const alCambiarRadio = (evento) => {
    const radio = evento.target;
    if (radio?.checked) store.seleccionarCapa(radio.value);
  };

  const alCambiarAnio = (evento) => {
    store.seleccionarAnio(Number(evento.target.value));
  };

  /** Misma acción que el clic en el mapa; la opción vacía cierra la Ficha (11.13, 11.14). */
  const alCambiarTerritorio = (evento) => {
    const valor = evento.target.value;
    store.seleccionarTerritorio(valor === "" ? null : valor);
  };

  /** Opción de capa: radio + nombre + "hasta AAAA" si termina antes de 2022 (12.6). */
  function opcionCapa(capa) {
    const etiqueta = crear("label", "capa-opcion");
    const radio = documento.createElement("input");
    radio.type = "radio";
    radio.name = NOMBRE_RADIO;
    radio.value = capa.id;
    radio.id = `capa-${radios.length}`;
    radio.addEventListener("change", alCambiarRadio);
    radios.push(radio);
    etiqueta.append(radio, crear("span", "capa-nombre", String(capa.nombre ?? "")));
    const hasta = etiquetaUltimoAnio(capa);
    if (hasta !== null) etiqueta.append(crear("span", "capa-hasta", `hasta ${hasta}`));
    return etiqueta;
  }

  function grupo(titulo, capas) {
    const fieldset = documento.createElement("fieldset");
    fieldset.append(crear("legend", undefined, titulo));
    if (capas.length === 0) fieldset.append(crear("p", "panel-nota", NOTA_GRUPO_VACIO));
    for (const capa of capas) fieldset.append(opcionCapa(capa));
    return fieldset;
  }

  function construir(kb) {
    limpiar();
    const { indice, grupos } = construirCapas(kb);

    const selector = crear("div", "selector-anio");
    const etiquetaAnio = crear("label", undefined, "Año");
    etiquetaAnio.htmlFor = ID_SELECT_ANIO;
    selectAnio = documento.createElement("select");
    selectAnio.id = ID_SELECT_ANIO;
    selectAnio.addEventListener("change", alCambiarAnio);
    selector.append(etiquetaAnio, selectAnio);

    const selectorTerr = crear("div", "selector-territorio");
    const etiquetaTerr = crear("label", undefined, ETIQUETA_TERRITORIO);
    etiquetaTerr.htmlFor = ID_SELECT_TERRITORIO;
    selectTerritorio = documento.createElement("select");
    selectTerritorio.id = ID_SELECT_TERRITORIO;
    selectTerritorio.addEventListener("change", alCambiarTerritorio);
    selectorTerr.append(etiquetaTerr, selectTerritorio);

    contenido.append(
      selector,
      selectorTerr,
      grupo("Índice de priorización", [indice]),
      grupo("Salud", grupos.salud),
      grupo("Social", grupos.social),
    );
    kbConstruido = kb;
  }

  // ---------- Actualización ----------

  function actualizarRadios(capaId) {
    for (const radio of radios) {
      const activo = radio.value === capaId;
      radio.checked = activo;
      radio.closest("label")?.classList.toggle("activa", activo);
    }
  }

  /** Opciones = años de la capa activa (9.1); deshabilitado con 2022 para el índice (8.3). */
  function actualizarAnio(anio) {
    if (selectAnio === null) return;
    const anios = store.aniosSelector();
    const claves = anios.join(",");
    if (claves !== clavesAnios) {
      selectAnio.replaceChildren(
        ...anios.map((a) => {
          const opcion = documento.createElement("option");
          opcion.value = String(a);
          opcion.textContent = String(a);
          return opcion;
        }),
      );
      clavesAnios = claves;
    }
    if (anio !== null && anio !== undefined) selectAnio.value = String(anio);
    selectAnio.disabled = store.anioBloqueado();
  }

  /**
   * Opciones del selector de territorio (11.12) y valor = territorio de la Ficha (11.15, 11.16).
   * Las opciones solo se recalculan si cambia el KB o el GeoJSON, y solo se reemplazan si
   * cambian, para no perder el foco del `select`.
   */
  function actualizarTerritorio(estado) {
    if (selectTerritorio === null) return;
    if (estado.geo !== geoConstruido || clavesTerritorio === "") {
      const opciones = opcionesTerritorio(estado.kb, estado.geo);
      const claves = JSON.stringify(opciones.map((o) => [o.cod, o.nombre]));
      if (claves !== clavesTerritorio) {
        const vacia = documento.createElement("option");
        vacia.value = "";
        vacia.textContent = OPCION_VACIA_TERRITORIO;
        selectTerritorio.replaceChildren(
          vacia,
          ...opciones.map((o) => {
            const opcion = documento.createElement("option");
            opcion.value = o.cod;
            opcion.textContent = o.nombre;
            return opcion;
          }),
        );
        clavesTerritorio = claves;
      }
      geoConstruido = estado.geo;
    }
    selectTerritorio.value = estado.territorioSeleccionado ?? "";
  }

  function renderizar() {
    if (notaFija) return;
    const estado = store.obtenerEstado();
    if (estado.fase !== "listo" || estado.kb === null) {
      ponerNota(estado.fase === "error" ? NOTA_ERROR : NOTA_CARGANDO);
      return;
    }
    if (estado.kb !== kbConstruido) construir(estado.kb);
    actualizarRadios(estado.capaId);
    actualizarAnio(estado.anio);
    actualizarTerritorio(estado);
  }

  /**
   * Sustituye el contenido por una nota fija y deja el panel sin controles
   * (por ejemplo, sin WebGL: Requisito 2.5). Las siguientes notificaciones no lo redibujan.
   */
  function mostrarNota(texto) {
    notaFija = true;
    limpiar();
    contenido.append(crear("p", "panel-nota", String(texto ?? "")));
  }

  const darDeBaja = store.suscribir(renderizar);
  renderizar();

  function destruir() {
    darDeBaja();
    boton.removeEventListener("click", alClicBoton);
    if (consulta && typeof consulta.removeEventListener === "function") {
      consulta.removeEventListener("change", alCambiarAncho);
    }
  }

  /** Selector de territorio, o null si aún no hay KB o el panel muestra una nota. */
  const selectorTerritorio = () => selectTerritorio;
  /** Botón de mostrar u ocultar el panel (destino del foco si el selector no es visible). */
  const botonAlternar = () => boton;

  return {
    renderizar,
    alternar,
    expandido,
    mostrarNota,
    destruir,
    selectorTerritorio,
    botonAlternar,
  };
}
