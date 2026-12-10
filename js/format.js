/**
 * Formato numérico único de la interfaz (requisito 16).
 *
 * Solo formatea valores. Los años y los códigos de Territorio no pasan por
 * este módulo: se muestran con String(anio) y String(cod) (16.4, 16.5).
 */

/** Texto para valores nulos o no finitos (16.6). */
export const SIN_DATO = "Sin dato";

/**
 * es-CO con exactamente 2 decimales (16.2). signDisplay "negative" muestra
 * "0,00" sin signo para los negativos que redondean a cero (16.3).
 */
export const FORMATO_NUMERO = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "negative",
});

/**
 * Número finito -> "1.234,50". Cualquier otro valor -> `vacio`.
 * @param {unknown} valor
 * @param {string} [vacio=""]
 * @returns {string}
 */
export function formatearNumero(valor, vacio = "") {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return vacio;
  return FORMATO_NUMERO.format(valor);
}

/**
 * Valor con su unidad ("12,25 por 100.000"), o `vacio` si no es un número
 * finito. La unidad se recorta y solo se agrega si no queda vacía.
 * @param {unknown} valor
 * @param {unknown} unidad
 * @param {string} [vacio=SIN_DATO]
 * @returns {string}
 */
export function formatearValor(valor, unidad, vacio = SIN_DATO) {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return vacio;
  const texto = FORMATO_NUMERO.format(valor);
  const u = typeof unidad === "string" ? unidad.trim() : "";
  return u ? `${texto} ${u}` : texto;
}
