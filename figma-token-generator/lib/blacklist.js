/**
 * lib/blacklist.js
 *
 * Prueft Token-Pfade (semantisch, ohne Collection-Praefix) gegen eine Liste
 * von Glob-artigen Mustern ("*" = beliebige Zeichenfolge). Siehe
 * config/token-blacklist.js fuer die aktuell konfigurierten Muster und
 * frontend-wiki/tokens-pipeline.md fuer die Begruendung.
 */

function patternToRegex(pattern) {
  const escaped = pattern
    .trim()
    .replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&") // alles ausser "*" escapen
    .replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}

function isBlacklisted(semanticPath, patterns) {
  if (!patterns || !patterns.length) return false;
  return patterns.some((p) => patternToRegex(p).test(semanticPath));
}

module.exports = { isBlacklisted, patternToRegex };
