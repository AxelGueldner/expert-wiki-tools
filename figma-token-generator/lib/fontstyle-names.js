/**
 * Namensableitung fuer die fontstyle-Familie.
 *
 * Eigenes Modul, weil beide Schreiber dieselbe Ableitung brauchen:
 * lib/textstyle-writer.js erzeugt daraus die Textstil-Mixins,
 * lib/css-writer.js (buildFontstyleMap()) die zugehoerigen CSS Custom
 * Properties. Die beiden Ausgaben muessen deckungsgleich sein - ein Mixin
 * referenziert per var() genau die Property, die der css-writer schreibt.
 *
 * Ein direkter require zwischen den beiden Schreibern ist nicht moeglich
 * (textstyle-writer.js laedt bereits css-writer.js, die Gegenrichtung waere
 * ein Zyklus). Statt die Funktionen zu duplizieren - zwei Kopien driften
 * auseinander, und ein Auseinanderdriften genau hier erzeugt einen stillen
 * Fehler: ein Mixin verweist per var() auf eine Property, die unter anderem
 * Namen geschrieben wurde - stehen sie hier einmal.
 *
 * Dieses Modul darf nichts aus lib/ laden, damit es zyklusfrei bleibt.
 */

/**
 * Parsed einen fontstyle/base-Primitivnamen wie
 * "fontstyle/base/<Family>/900i" (oder ohne Praefix "<Family>/900i") in
 * { family: "<Family>", weight: 900, italic: true }.
 */
function parseFontstyleBase(name) {
  const semantic = name.replace(/^fontstyle\/base\//i, "").trim();
  const m = /^([A-Za-z0-9 ]+)\/(\d+)(i)?$/.exec(semantic);
  if (!m) return null;
  return { family: m[1], weight: parseInt(m[2], 10), italic: !!m[3] };
}

/**
 * Leitet aus dem semantischen Namen eines fontstyle/map-Tokens den
 * Mixin-Namen ab: "default/title/h1" -> "title/h1" -> "title-h1".
 * Derselbe Name wird im css-writer als <mixin-name>-Segment der Custom
 * Property verwendet (--fontstyle-map-<mode>-<mixin-name>-weight).
 */
function mixinNameFromSemantic(semantic) {
  return semantic.replace(/^default\//i, "").replace(/\//g, "-");
}

module.exports = { parseFontstyleBase, mixinNameFromSemantic };
