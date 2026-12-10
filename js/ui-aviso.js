// Aviso metodológico: control siempre visible y diálogo "Acerca de los datos".
// Requisitos 12.1, 12.2, 12.3, 12.5, 12.7, 13.11 y 14.3.
// Todo el texto se asigna con `textContent`; no se usan `innerHTML` ni atributos `style`.
import { fuentes } from "./model.js";

/** Textos fijos del aviso (sección Components de design.md, "Aviso"). */
export const TEXTOS_AVISO = Object.freeze({
  asociacion:
    "Los datos muestran asociación, no causalidad. Que dos indicadores varíen juntos en una comuna no significa que uno determine al otro.",
  medata:
    "Los datos de MEData por comuna llegan hasta 2022. Algunos indicadores terminan antes; en ese caso el panel indica el último año disponible.",
  pm25:
    "El PM2.5 no está incluido en esta versión. Queda para una versión posterior por falta de coordenadas de las estaciones de medición.",
  tituloFuentes: "Fuentes de los indicadores",
  sinFuentes: "La lista de fuentes aparecerá cuando terminen de cargar los datos.",
});

/** "N indicadores, según el catálogo de los datos." */
function introFuentes(n) {
  return `${n} ${n === 1 ? "indicador" : "indicadores"}, según el catálogo de los datos.`;
}

/** Texto de un elemento de la lista: "nombre: fuente" (o la clave si falta el nombre). */
export function textoFuente({ clave, nombre, fuente }) {
  const etiqueta = nombre !== undefined && nombre !== null && String(nombre) !== "" ? nombre : clave;
  return `${String(etiqueta ?? "")}: ${String(fuente ?? "")}`;
}

/**
 * Construye el contenido del diálogo como nodos del DOM.
 * @param {Document} documento
 * @param {object|null} kb  KB validado; si es `null`, la lista de fuentes queda pendiente.
 * @returns {DocumentFragment}
 */
export function construirContenido(documento, kb) {
  const frag = documento.createDocumentFragment();
  const parrafo = (texto, clase) => {
    const p = documento.createElement("p");
    if (clase) p.className = clase;
    p.textContent = texto;
    return p;
  };

  frag.append(
    parrafo(TEXTOS_AVISO.asociacion, "aviso-destacado"),
    parrafo(TEXTOS_AVISO.medata),
    parrafo(TEXTOS_AVISO.pm25),
  );

  const titulo = documento.createElement("h3");
  titulo.textContent = TEXTOS_AVISO.tituloFuentes;
  frag.append(titulo);

  let lista = [];
  if (kb) {
    try {
      lista = fuentes(kb);
    } catch {
      lista = [];
    }
  }
  if (lista.length === 0) {
    frag.append(parrafo(TEXTOS_AVISO.sinFuentes));
    return frag;
  }
  frag.append(parrafo(introFuentes(lista.length)));
  const ul = documento.createElement("ul");
  ul.className = "aviso-fuentes";
  for (const entrada of lista) {
    const li = documento.createElement("li");
    li.textContent = textoFuente(entrada);
    if (entrada.clave !== undefined) li.dataset.clave = String(entrada.clave);
    ul.append(li);
  }
  frag.append(ul);
  return frag;
}

/**
 * Controlador del aviso metodológico.
 * El botón #aviso-abrir está en index.html y es visible siempre, sin seleccionar capa (12.3).
 * @param {{ documento?: Document, kb?: object|null }} [opciones]
 */
export function crearUiAviso({ documento = globalThis.document, kb = null } = {}) {
  const botonAbrir = documento.getElementById("aviso-abrir");
  const dialogo = documento.getElementById("aviso");
  const botonCerrar = documento.getElementById("aviso-cerrar");
  const contenido = documento.getElementById("aviso-contenido");
  const nativo = typeof dialogo?.showModal === "function" && typeof dialogo?.close === "function";
  let fondo = null;

  function actualizarFuentes(nuevoKb) {
    contenido?.replaceChildren(construirContenido(documento, nuevoKb ?? null));
  }

  function estaAbierto() {
    return Boolean(dialogo?.hasAttribute("open"));
  }

  function devolverFoco() {
    botonAbrir?.focus();
  }

  function alPulsarTecla(evento) {
    if (evento.key === "Escape" && estaAbierto()) {
      evento.preventDefault();
      cerrar();
    }
  }

  function abrir() {
    if (!dialogo || estaAbierto()) return;
    if (nativo) {
      dialogo.showModal();
    } else {
      // Respaldo sin <dialog>.showModal(): atributo `open` y fondo con la clase .fondo-modal.
      fondo = documento.createElement("div");
      fondo.className = "fondo-modal";
      fondo.addEventListener("click", cerrar);
      documento.body?.append(fondo);
      dialogo.setAttribute("open", "");
      documento.addEventListener("keydown", alPulsarTecla);
      botonCerrar?.focus();
    }
    botonAbrir?.setAttribute("aria-expanded", "true");
  }

  /** Limpieza común al cerrar, ya sea con el botón, con Escape o con `close()`. */
  function alCerrarse() {
    botonAbrir?.setAttribute("aria-expanded", "false");
    devolverFoco();
  }

  function cerrar() {
    if (!dialogo || !estaAbierto()) return;
    if (nativo) {
      dialogo.close(); // dispara "close", que llama a alCerrarse
      return;
    }
    dialogo.removeAttribute("open");
    fondo?.remove();
    fondo = null;
    documento.removeEventListener("keydown", alPulsarTecla);
    alCerrarse();
  }

  botonAbrir?.setAttribute("aria-expanded", "false");
  botonAbrir?.addEventListener("click", abrir);
  botonCerrar?.addEventListener("click", cerrar);
  if (nativo) dialogo.addEventListener("close", alCerrarse);
  actualizarFuentes(kb);

  function destruir() {
    if (estaAbierto()) cerrar();
    botonAbrir?.removeEventListener("click", abrir);
    botonCerrar?.removeEventListener("click", cerrar);
    if (nativo) dialogo.removeEventListener("close", alCerrarse);
  }

  return { abrir, cerrar, estaAbierto, actualizarFuentes, destruir };
}
