/**
 * lib/classify.js
 *
 * Ordnet ein size/map-Token seiner Multiplikator-Familie zu
 * (siehe frontend-wiki/token-naming-standard.md SS2.2 und
 * frontend-wiki/tokens-pipeline.md "Zwei Mixin-Typen je nach Token-Familie").
 *
 * dimension -> mixins.size-map-dimension(...)
 * typo      -> mixins.size-map-typo(...)
 * ratio     -> KEINE Multiplikation - der Wert ist bereits ein unitless
 *              Verhaeltnis (Lineheight relativ zur zugehoerigen Fontsize,
 *              siehe css-writer.js "Lineheight-Verhaeltnis-Berechnung").
 */

const RATIO_MARKERS = ["lineheight"];
const TYPO_MARKERS = ["fontsize", "/typo/"];
const DIMENSION_MARKERS = ["gap", "padding", "margin", "width", "/dimension/"];

function classifySizeToken(path) {
  const lower = `/${path.toLowerCase()}/`;
  if (RATIO_MARKERS.some((m) => lower.includes(`/${m}`) || lower.includes(m))) {
    return "ratio";
  }
  if (TYPO_MARKERS.some((m) => lower.includes(`/${m}`) || lower.includes(m))) {
    return "typo";
  }
  if (DIMENSION_MARKERS.some((m) => lower.includes(m))) {
    return "dimension";
  }
  // Unbekannt: konservativ auf dimension fallen lassen, aber markieren -
  // im generierten SCSS wird ein Kommentar-Hinweis ausgegeben, damit das
  // manuell nachgeprueft werden kann.
  return "dimension:unklassifiziert";
}

module.exports = { classifySizeToken };
