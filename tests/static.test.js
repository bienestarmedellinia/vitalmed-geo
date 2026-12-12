// Pruebas estáticas (SMOKE) sobre index.html y js/*.js.
// Requisitos 1.3, 2.1, 2.2, 7.7, 7.8, 12.8, 13.1 a 13.10, 13.12 y 15.5.
//
// Los archivos de js/ se recorren dinámicamente: los módulos nuevos (por ejemplo js/main.js)
// quedan cubiertos sin tocar esta prueba.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { PALETA, COLOR_SIN_DATO, TILES_CARTO_FONDO, TILES_CARTO_NOMBRES, KB_URL } from "../js/config.js";

const raiz = new URL("../", import.meta.url);
const HTML = readFileSync(new URL("index.html", raiz), "utf8");
const doc = new JSDOM(HTML).window.document;

// ---------------------------------------------------------------------------------------------
// Tokenizador mínimo de JavaScript: separa comentarios, cadenas (incluidas las partes fijas de
// las plantillas) y literales de expresión regular del resto del código. Basta para estos
// módulos; no pretende cubrir toda la gramática.
// ---------------------------------------------------------------------------------------------
const PALABRAS_ANTES_DE_REGEX = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case",
  "do", "else", "yield", "await",
]);

/**
 * @param {string} src
 * @returns {{cadenas: {valor: string, linea: number}[], codigo: string}}
 *   `codigo` es el fuente con comentarios, cadenas y regex sustituidos por espacios
 *   (se conservan los saltos de línea para poder informar números de línea).
 */
function tokenizar(src) {
  const cadenas = [];
  let codigo = "";
  let i = 0;
  let ultimo = ""; // último token significativo, para distinguir regex de división
  const pilaPlantilla = []; // profundidad de llaves dentro de cada ${...}
  const linea = (pos) => src.slice(0, pos).split("\n").length;
  const blanco = (s) => s.replace(/[^\n]/g, " ");

  const leerPlantilla = () => {
    // i apunta justo después de "`" o de "}" que cierra un ${...}
    const inicio = i;
    let valor = "";
    while (i < src.length) {
      const c = src[i];
      if (c === "\\") { valor += src.slice(i, i + 2); i += 2; continue; }
      if (c === "`") { i++; cadenas.push({ valor, linea: linea(inicio) }); codigo += blanco(src.slice(inicio - 1, i)); ultimo = "cadena"; return; }
      if (c === "$" && src[i + 1] === "{") {
        i += 2;
        cadenas.push({ valor, linea: linea(inicio) });
        codigo += blanco(src.slice(inicio - 1, i));
        pilaPlantilla.push(0);
        ultimo = "(";
        return;
      }
      valor += c;
      i++;
    }
    throw new Error("plantilla sin cerrar");
  };

  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      const fin = src.indexOf("\n", i);
      const j = fin === -1 ? src.length : fin;
      codigo += blanco(src.slice(i, j));
      i = j;
      continue;
    }
    if (c === "/" && d === "*") {
      const j = src.indexOf("*/", i + 2) + 2;
      codigo += blanco(src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      const inicio = i;
      let valor = "";
      i++;
      while (src[i] !== c) {
        if (src[i] === "\\") { valor += src.slice(i, i + 2); i += 2; } else { valor += src[i++]; }
        if (i >= src.length) throw new Error("cadena sin cerrar");
      }
      i++;
      cadenas.push({ valor, linea: linea(inicio) });
      codigo += blanco(src.slice(inicio, i));
      ultimo = "cadena";
      continue;
    }
    if (c === "`") { i++; leerPlantilla(); continue; }
    if (c === "{" && pilaPlantilla.length) { pilaPlantilla[pilaPlantilla.length - 1]++; }
    if (c === "}" && pilaPlantilla.length) {
      if (pilaPlantilla[pilaPlantilla.length - 1] === 0) {
        pilaPlantilla.pop();
        i++;
        leerPlantilla();
        continue;
      }
      pilaPlantilla[pilaPlantilla.length - 1]--;
    }
    if (c === "/") {
      const esRegex = ultimo === "" || (/^[^\w)\]}$]$/.test(ultimo) && ultimo !== "cadena")
        || PALABRAS_ANTES_DE_REGEX.has(ultimo);
      if (esRegex) {
        const inicio = i;
        let enClase = false;
        i++;
        while (i < src.length) {
          const r = src[i];
          if (r === "\\") { i += 2; continue; }
          if (r === "[") enClase = true;
          else if (r === "]") enClase = false;
          else if (r === "/" && !enClase) break;
          else if (r === "\n") throw new Error(`regex sin cerrar en línea ${linea(inicio)}`);
          i++;
        }
        i++;
        while (/[a-z]/i.test(src[i] ?? "")) i++;
        codigo += blanco(src.slice(inicio, i));
        ultimo = "regex";
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (/[\w$]/.test(src[j] ?? "")) j++;
      ultimo = src.slice(i, j);
      codigo += ultimo;
      i = j;
      continue;
    }
    if (/\d/.test(c)) {
      let j = i;
      while (/[\w.]/.test(src[j] ?? "")) j++;
      ultimo = "0";
      codigo += src.slice(i, j);
      i = j;
      continue;
    }
    if (!/\s/.test(c)) ultimo = c;
    codigo += c;
    i++;
  }
  return { cadenas, codigo };
}

const lineaDe = (texto, indice) => texto.slice(0, indice).split("\n").length;

const archivosJs = readdirSync(new URL("js/", raiz))
  .filter((n) => n.endsWith(".js"))
  .sort()
  .map((nombre) => {
    const fuente = readFileSync(new URL(`js/${nombre}`, raiz), "utf8");
    return { nombre, fuente, ...tokenizar(fuente) };
  });

// ---------------------------------------------------------------------------------------------
// Utilidades de color
// ---------------------------------------------------------------------------------------------
function hexARgb(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((x) => x + x).join("");
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
}
function luminancia(hex) {
  const lin = hexARgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function hsl(hex) {
  const [r, g, b] = hexARgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}
/** Rojo saturado: el color que distingue un semáforo de viridis. */
const esRojo = (hex) => {
  const { h, s, l } = hsl(hex);
  return s > 0.35 && l > 0.15 && l < 0.85 && (h < 25 || h > 335);
};

// ---------------------------------------------------------------------------------------------
// index.html
// ---------------------------------------------------------------------------------------------
describe("index.html", () => {
  test("declara lang=\"es\" (15.5)", () => {
    assert.equal(doc.documentElement.getAttribute("lang"), "es");
  });

  test("MapLibre desde el CDN con versión exacta, integrity y crossorigin (2.1, 2.2)", () => {
    const recursos = [
      ...doc.querySelectorAll("script[src]"),
      ...doc.querySelectorAll("link[href]"),
    ].filter((el) => /maplibre/i.test(el.getAttribute("src") ?? el.getAttribute("href")));
    const scripts = recursos.filter((el) => el.tagName === "SCRIPT");
    const hojas = recursos.filter((el) => el.tagName === "LINK");
    assert.equal(scripts.length, 1, "un script de MapLibre");
    assert.equal(hojas.length, 1, "una hoja de estilo de MapLibre");

    const versiones = new Set();
    for (const el of recursos) {
      const url = el.getAttribute("src") ?? el.getAttribute("href");
      assert.match(url, /^https:\/\//, `${url}: debe ser https`);
      assert.doesNotMatch(url, /latest|next|[\^~*]|\.x\b/i, `${url}: sin etiquetas ni rangos`);
      const m = url.match(/maplibre-gl@(\d+\.\d+\.\d+)\//);
      assert.ok(m, `${url}: la URL debe llevar una versión exacta x.y.z`);
      versiones.add(m[1]);
      const integrity = el.getAttribute("integrity");
      assert.ok(integrity, `${url}: falta integrity`);
      for (const hash of integrity.trim().split(/\s+/)) {
        const h = hash.match(/^sha(256|384|512)-([A-Za-z0-9+/]+={0,2})$/);
        assert.ok(h, `${url}: integrity mal formado (${hash})`);
        const bytes = Buffer.from(h[2], "base64").length;
        assert.equal(bytes, Number(h[1]) / 8, `${url}: longitud del hash sha${h[1]}`);
      }
      assert.ok(el.hasAttribute("crossorigin"), `${url}: falta crossorigin`);
      assert.equal(el.getAttribute("crossorigin"), "anonymous");
    }
    assert.equal(versiones.size, 1, "script y hoja de estilo con la misma versión");
  });

  test("los únicos recursos externos son los de MapLibre (2.2, 13.3, 13.8)", () => {
    for (const el of doc.querySelectorAll("script[src], link[href], img[src]")) {
      const url = el.getAttribute("src") ?? el.getAttribute("href");
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(url)) {
        assert.match(url, /\/maplibre-gl@/, `recurso externo no esperado: ${url}`);
      }
    }
  });

  test("rutas propias relativas y existentes (1.3)", () => {
    const atributos = ["src", "href", "action", "poster", "data"];
    for (const el of doc.querySelectorAll("*")) {
      for (const a of atributos) {
        const url = el.getAttribute(a);
        if (url === null) continue;
        if (/^https:\/\/unpkg\.com\/maplibre-gl@/.test(url)) continue;
        if (url.startsWith("#")) {
          assert.ok(doc.getElementById(url.slice(1)), `ancla sin destino: ${url}`);
          continue;
        }
        assert.doesNotMatch(url, /^(\/|[a-z][a-z0-9+.-]*:)/i, `<${el.localName} ${a}="${url}">: debe ser relativa`);
        const ruta = url.split(/[?#]/)[0];
        // js/main.js lo crea la tarea 8.1; el resto debe existir ya.
        if (ruta === "js/main.js" && !existsSync(new URL(ruta, raiz))) continue;
        assert.ok(existsSync(new URL(ruta, raiz)), `no existe ${ruta}`);
      }
    }
    assert.equal(doc.querySelector("base"), null, "sin <base>, que cambiaría la resolución relativa");
  });

  test("CSP en meta: charset antes y CSP antes de cualquier link o script (13.1)", () => {
    const metas = doc.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]');
    assert.equal(metas.length, 1);
    const csp = metas[0];
    assert.equal(csp.parentElement, doc.head, "la CSP va en <head>");
    const hijos = [...doc.head.children];
    const pos = hijos.indexOf(csp);
    const charset = hijos.findIndex((el) => el.localName === "meta" && el.hasAttribute("charset"));
    assert.ok(charset !== -1 && charset < pos, "meta charset antes de la CSP");
    const primerRecurso = hijos.findIndex((el) => ["link", "script", "style"].includes(el.localName));
    assert.ok(primerRecurso === -1 || pos < primerRecurso, "CSP antes de cualquier link/script");
    assert.equal(doc.querySelectorAll("body script, body link").length, 0, "sin recursos en <body>");
  });

  describe("directivas de CSP (13.2 a 13.9)", () => {
    const contenido = doc.querySelector('meta[http-equiv="Content-Security-Policy" i]')
      ?.getAttribute("content") ?? "";
    const directivas = new Map();
    for (const parte of contenido.split(";").map((p) => p.trim()).filter(Boolean)) {
      const [nombre, ...fuentes] = parte.split(/\s+/);
      assert.ok(!directivas.has(nombre.toLowerCase()), `directiva repetida: ${nombre}`);
      directivas.set(nombre.toLowerCase(), fuentes);
    }
    const fuentesDe = (d) => {
      assert.ok(directivas.has(d), `falta la directiva ${d}`);
      return directivas.get(d);
    };
    const origenMapLibre = new URL(doc.querySelector('script[src*="maplibre-gl@"]').getAttribute("src")).origin;
    const tilesCarto = [...TILES_CARTO_FONDO, ...TILES_CARTO_NOMBRES];
    const origenesCarto = [...new Set(tilesCarto.map((t) => new URL(t.replace(/[{}]/g, "")).origin))];

    test("los orígenes CARTO salen de las 8 teselas de fondo y nombres (3.2, 3.8)", () => {
      assert.equal(TILES_CARTO_FONDO.length, 4);
      assert.equal(TILES_CARTO_NOMBRES.length, 4);
      assert.deepEqual([...origenesCarto].sort(),
        ["a", "b", "c", "d"].map((s) => `https://${s}.basemaps.cartocdn.com`));
    });
    const esCarto = (f) => /^https:\/\/(\*|[a-d])\.basemaps\.cartocdn\.com$/.test(f);
    const cubre = (fuente, origen) => {
      if (!fuente.includes("*")) return fuente === origen;
      const [esquema, resto] = fuente.split("://*.");
      const o = new URL(origen);
      return o.protocol === `${esquema}:` && o.hostname.endsWith(`.${resto}`);
    };
    const comprobarCarto = (d, fijas) => {
      const fuentes = fuentesDe(d);
      const extra = fuentes.filter((f) => !fijas.includes(f));
      for (const f of fijas) assert.ok(fuentes.includes(f), `${d} debe incluir ${f}`);
      for (const f of extra) assert.ok(esCarto(f), `${d} admite un origen no permitido: ${f}`);
      for (const o of origenesCarto) {
        assert.ok(extra.some((f) => cubre(f, o)), `${d} no cubre las teselas de ${o}`);
      }
    };

    test("default-src 'none' (13.2)", () => {
      assert.deepEqual(fuentesDe("default-src"), ["'none'"]);
    });

    test("script-src solo 'self' y el origen del CDN, sin unsafe-* (13.3, 13.4)", () => {
      const fuentes = fuentesDe("script-src");
      assert.deepEqual([...fuentes].sort(), ["'self'", origenMapLibre].sort());
      assert.ok(!fuentes.includes("'unsafe-inline'"));
      assert.ok(!fuentes.includes("'unsafe-eval'"));
      assert.ok(!directivas.has("script-src-elem") && !directivas.has("script-src-attr"));
    });

    test("connect-src: 'self', blob:, el KB y CARTO (13.5)", () => {
      assert.equal(new URL(KB_URL).origin, "https://bienestarmedellinia.github.io");
      comprobarCarto("connect-src", ["'self'", "blob:", "https://bienestarmedellinia.github.io"]);
    });

    test("img-src: 'self', data:, blob: y CARTO (13.6)", () => {
      comprobarCarto("img-src", ["'self'", "data:", "blob:"]);
    });

    test("worker-src blob: (13.7)", () => {
      assert.deepEqual(fuentesDe("worker-src"), ["blob:"]);
    });

    test("style-src solo 'self' y el origen del CDN (13.8)", () => {
      assert.deepEqual([...fuentesDe("style-src")].sort(), ["'self'", origenMapLibre].sort());
      assert.ok(!directivas.has("style-src-elem") && !directivas.has("style-src-attr"));
    });

    test("object-src, base-uri y form-action en 'none' (13.9)", () => {
      for (const d of ["object-src", "base-uri", "form-action"]) {
        assert.deepEqual(fuentesDe(d), ["'none'"], d);
      }
    });

    test("ninguna directiva admite comodines amplios ni unsafe-*", () => {
      for (const [d, fuentes] of directivas) {
        for (const f of fuentes) {
          assert.ok(!["*", "https:", "http:", "'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'"].includes(f),
            `${d} contiene ${f}`);
        }
      }
    });
  });

  test("sin <script> en línea, <style>, on*= ni style= (13.10, 13.12)", () => {
    for (const s of doc.querySelectorAll("script")) {
      assert.ok(s.hasAttribute("src"), "todo <script> debe ser externo");
      assert.equal(s.textContent.trim(), "", "un <script> con src no debe tener cuerpo");
    }
    assert.equal(doc.querySelectorAll("style").length, 0, "sin <style> en línea");
    for (const el of doc.querySelectorAll("*")) {
      for (const { name, value } of el.attributes) {
        assert.ok(!/^on/i.test(name), `<${el.localName} ${name}>: manejador en línea`);
        assert.notEqual(name.toLowerCase(), "style", `<${el.localName}>: atributo style`);
        assert.doesNotMatch(value, /^\s*javascript:/i, `<${el.localName} ${name}>: URL javascript:`);
      }
    }
    // Refuerzo sobre el texto crudo, por si el analizador corrigiera el marcado.
    assert.doesNotMatch(HTML, /<[a-z][^>]*\s(on[a-z]+|style)\s*=/i);
  });
});

// ---------------------------------------------------------------------------------------------
// Términos causales (12.8)
// Prohibidos: "causa" y sus formas verbales, "provoca" y sus formas, y "efecto(s) de".
// Permitido: "causal"/"causalidad" solo negados ("no causalidad", "no implica causalidad",
// "sin causalidad", "ni causalidad"), que es justo lo que exige el Aviso (12.1).
// ---------------------------------------------------------------------------------------------
const L = "\\p{L}";
const TERMINOS_CAUSALES = [
  new RegExp(`(?<!${L})caus(a|as|an|ar|ó|aron|ado|ada|ados|adas|ando|ante|antes)(?!${L})`, "iu"),
  new RegExp(`(?<!${L})provoc(a|as|an|ar|ó|aron|ado|ada|ados|adas|ando)(?!${L})`, "iu"),
  new RegExp(`(?<!${L})efectos?\\s+(de|del)(?!${L})`, "iu"),
];
const CAUSALIDAD = new RegExp(`(?<!${L})causal(idad|es)?(?!${L})`, "giu");
const NEGACION_PREVIA = new RegExp(`(?<!${L})(no|sin|ni)(?!${L})(\\s+${L}+){0,2}\\s*$`, "iu");

/** @returns {string[]} problemas encontrados en el texto */
function problemasCausales(texto) {
  const problemas = TERMINOS_CAUSALES.filter((re) => re.test(texto)).map((re) => `término ${re.source}`);
  for (const m of texto.matchAll(CAUSALIDAD)) {
    if (!NEGACION_PREVIA.test(texto.slice(0, m.index))) problemas.push(`"${m[0]}" sin negación`);
  }
  return problemas;
}

describe("términos causales ausentes en cadenas estáticas (12.8)", () => {
  test("el detector distingue frases prohibidas de la negación legítima", () => {
    for (const ok of ["Los datos muestran asociación, no causalidad.", "Asociación no implica causalidad",
      "Correlación sin causalidad", "No es causal", "Asociación y no causalidad"]) {
      assert.deepEqual(problemasCausales(ok), [], ok);
    }
    for (const mal of ["La pobreza causa mortalidad", "Esto provoca suicidios", "efecto de la pobreza",
      "Los efectos del desempleo", "Relación causal entre A y B", "Existe causalidad", "causó"]) {
      assert.notDeepEqual(problemasCausales(mal), [], mal);
    }
  });

  test("index.html: textos visibles y atributos", () => {
    const textos = [doc.body.textContent, doc.title];
    for (const el of doc.querySelectorAll("*")) {
      for (const { value } of el.attributes) textos.push(value);
    }
    for (const t of textos) assert.deepEqual(problemasCausales(t), [], t);
  });

  for (const archivo of archivosJs) {
    test(`js/${archivo.nombre}: cadenas literales`, () => {
      for (const { valor, linea } of archivo.cadenas) {
        assert.deepEqual(problemasCausales(valor), [], `línea ${linea}: ${JSON.stringify(valor)}`);
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------
// js/*.js: sin HTML interpretado, sin eval, sin estilos ni manejadores en línea (13.10 a 13.12)
// ---------------------------------------------------------------------------------------------
describe("js/*.js", () => {
  test("hay módulos que revisar", () => {
    assert.ok(archivosJs.length > 0);
  });

  const PROHIBIDOS = [
    [/\.\s*(innerHTML|outerHTML)\b/, "innerHTML/outerHTML"],
    [/\binsertAdjacentHTML\b/, "insertAdjacentHTML"],
    [/\bcreateContextualFragment\b/, "createContextualFragment"],
    [/\bdocument\s*\.\s*(write|writeln)\b/, "document.write"],
    [/\bDOMParser\b/, "DOMParser"],
    [/(?<![\w$.])eval\s*\(/, "eval"],
    [/\bnew\s+Function\b|(?<![\w$.])Function\s*\(/, "new Function"],
  ];
  const NOMBRES_PROHIBIDOS = /^(innerHTML|outerHTML|insertAdjacentHTML|srcdoc)$/;

  for (const archivo of archivosJs) {
    describe(`js/${archivo.nombre}`, () => {
      test("tokenización completa", () => {
        assert.ok(archivo.codigo.length === archivo.fuente.length);
      });

      test("sin innerHTML, document.write, eval ni new Function (13.10, 13.11)", () => {
        for (const [re, nombre] of PROHIBIDOS) {
          const m = archivo.codigo.match(re);
          assert.equal(m, null, `${nombre} en la línea ${m ? lineaDe(archivo.codigo, m.index) : ""}`);
        }
        // setTimeout/setInterval con una cadena equivalen a eval.
        const t = archivo.fuente.match(/\b(setTimeout|setInterval)\s*\(\s*["'`]/);
        assert.equal(t, null, `${t?.[1]} con cadena en la línea ${t ? lineaDe(archivo.fuente, t.index) : ""}`);
        // Acceso por corchetes o setAttribute con nombres peligrosos.
        for (const { valor, linea } of archivo.cadenas) {
          assert.doesNotMatch(valor, NOMBRES_PROHIBIDOS, `línea ${linea}: ${valor}`);
        }
      });

      test("sin <script>, manejadores on*= ni style= en cadenas ni setAttribute (13.10, 13.12)", () => {
        for (const { valor, linea } of archivo.cadenas) {
          assert.doesNotMatch(valor, /<\s*\/?\s*(script|style|iframe|object|embed)\b/i, `línea ${linea}`);
          assert.doesNotMatch(valor, /(^|[\s"'<])on[a-z]+\s*=/i, `línea ${linea}: manejador en línea`);
          assert.doesNotMatch(valor, /(^|[\s"'<])style\s*=/i, `línea ${linea}: atributo style`);
          assert.doesNotMatch(valor, /javascript:/i, `línea ${linea}: URL javascript:`);
        }
        // setAttribute("style", …) o setAttribute("onclick", …) con nombre literal.
        const re = /setAttribute(NS)?\s*\(/g;
        for (const m of archivo.codigo.matchAll(re)) {
          const resto = archivo.fuente.slice(m.index + m[0].length);
          const nombre = resto.match(/^\s*(?:[^,]*,\s*)?["'`]([^"'`]*)["'`]/)?.[1] ?? "";
          assert.doesNotMatch(nombre, /^(style|on[a-z]+)$/i,
            `línea ${lineaDe(archivo.fuente, m.index)}: setAttribute("${nombre}")`);
        }
        assert.equal(archivo.codigo.match(/\.\s*style\s*\.\s*cssText\b/), null, "style.cssText");
      });

      test("importaciones relativas a archivos existentes (1.3)", () => {
        // Se buscan en el fuente original, al inicio de línea, para no confundirlas con los
        // `import("./x.js")` de los comentarios JSDoc.
        const re = /^\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm;
        for (const m of archivo.fuente.matchAll(re)) {
          const ruta = m[1] ?? m[2];
          assert.match(ruta, /^\.\.?\//, `import no relativo: ${ruta}`);
          assert.ok(existsSync(new URL(ruta, new URL(`js/${archivo.nombre}`, raiz))), `no existe ${ruta}`);
        }
      });

      test("formato numérico solo en js/format.js: sin Intl.NumberFormat ni toLocaleString (16.1)", () => {
        if (archivo.nombre === "format.js") return;
        // Sobre el código tokenizado: los comentarios y las cadenas no cuentan.
        for (const [re, nombre] of [
          [/\bIntl\s*\.\s*NumberFormat\b/, "Intl.NumberFormat"],
          [/(?<![\w$])NumberFormat\b/, "NumberFormat"],
          [/\btoLocaleString\b/, "toLocaleString"],
        ]) {
          const m = archivo.codigo.match(re);
          assert.equal(m, null, `${nombre} en la línea ${m ? lineaDe(archivo.codigo, m.index) : ""}`);
        }
      });

      test("sin rutas absolutas al propio sitio (1.3)", () => {
        for (const { valor, linea } of archivo.cadenas) {
          assert.doesNotMatch(valor, /^\/(?!\/)[\w-]+(\/[\w.-]+)*\.(js|css|json|geojson|png|svg|html)$/,
            `línea ${linea}: ${valor} debe ser relativa`);
        }
      });
    });
  }
});

// ---------------------------------------------------------------------------------------------
// Paleta (7.7, 7.8)
// ---------------------------------------------------------------------------------------------
describe("paleta viridis sin semáforo (7.7, 7.8)", () => {
  const VIRIDIS_5 = ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"];

  test("PALETA es viridis de 5 clases", () => {
    assert.deepEqual([...PALETA].map((c) => c.toLowerCase()), VIRIDIS_5);
    assert.ok(Object.isFrozen(PALETA));
  });

  test("secuencial: luminancia creciente y contraste entre clases adyacentes", () => {
    for (let k = 1; k < PALETA.length; k++) {
      assert.ok(luminancia(PALETA[k]) > luminancia(PALETA[k - 1]), `${PALETA[k - 1]} → ${PALETA[k]}`);
      assert.ok(contraste(PALETA[k], PALETA[k - 1]) >= 1.5, `contraste ${PALETA[k - 1]} / ${PALETA[k]}`);
    }
  });

  test("sin rojo en la escala (no es semáforo ni divergente)", () => {
    for (const c of PALETA) assert.ok(!esRojo(c), `${c} es rojo`);
  });

  test("COLOR_SIN_DATO es neutro (gris) y fuera de la escala (7.2)", () => {
    assert.ok(hsl(COLOR_SIN_DATO).s < 0.1, `${COLOR_SIN_DATO} no es neutro`);
    assert.ok(!PALETA.includes(COLOR_SIN_DATO));
  });

  test("los colores literales de js/ son de la paleta, el neutro o grises", () => {
    const permitidos = new Set([...PALETA, COLOR_SIN_DATO].map((c) => c.toLowerCase()));
    for (const archivo of archivosJs) {
      for (const { valor, linea } of archivo.cadenas) {
        for (const [hex] of valor.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) {
          if (permitidos.has(hex.toLowerCase())) continue;
          assert.ok(hsl(hex).s < 0.15, `js/${archivo.nombre} línea ${linea}: ${hex} no es gris`);
        }
        assert.doesNotMatch(valor, /^(red|green|yellow|orange|lime|gold)$/i,
          `js/${archivo.nombre} línea ${linea}: color con nombre de semáforo`);
      }
    }
  });
});

test("la lista de capas indica que hay más contenido al hacer scroll (sombras con background-attachment)", () => {
  const css = readFileSync(new URL("css/app.css", raiz), "utf8");
  const bloque = /#panel-contenido\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(bloque, /overflow-y:\s*auto/);
  assert.match(bloque, /background-image:[^;]*linear-gradient/, "degradados de sombra");
  // Cubiertas que se mueven con el contenido (local) y sombras fijas (scroll), arriba y abajo.
  assert.match(bloque, /background-attachment:\s*local,\s*local,\s*scroll,\s*scroll/);
  assert.match(bloque, /background-position:\s*top,\s*bottom,\s*top,\s*bottom/);
  assert.match(bloque, /background-color:/, "el color del panel queda como fondo base");
});