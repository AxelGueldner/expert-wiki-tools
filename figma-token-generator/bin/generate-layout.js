#!/usr/bin/env node
/**
 * bin/generate-layout.js
 *
 * Erzeugt den markenunabhaengigen Layout-Layer (Ebene 2):
 *   1. layout/styles/CSSCustomProps.scss (Merge-Layer, siehe buildLayoutFile())
 *   2. layout/styles/modules/_colorMode-highlight.generated.scss (NUR die
 *      @mixin colorMode-highlight()-Definition mit der aktuellen color/map-
 *      Token-Liste - siehe buildColorModeHighlightFile(). Muss manuell in
 *      modules/_mixins.scss eingefuegt werden, wird nicht automatisch dort
 *      hineingeschrieben, da diese Datei sonst handgepflegt ist.)
 *
 * WICHTIG (Bug-Report 12.11.2026): Liest die Token-JSON ALLER in
 * config/brands.js hinterlegten Marken ein, nicht mehr nur der Source-of-
 * Truth-Marke (siehe config/brands.js -> layout). Grund: einzelne Marken
 * fuehren zusaetzliche, nur dort existierende color/map-Tokens (z.B. die
 * zweifarbige Headline `default/h1` in nur einer Marke) - mit nur einer
 * Marke als Quelle wurden diese zuvor stillschweigend aus dem Layout-Layer
 * ausgeschlossen (size/map bleibt weiterhin bei der Source-of-Truth-Marke,
 * siehe buildMergedColorMapIndex() in lib/layout-writer.js fuer den Grund).
 *
 * Usage:
 *   node bin/generate-layout.js
 *   node bin/generate-layout.js --out ./CSSCustomProps.scss
 *   node bin/generate-layout.js --in-<marke-a> ./raw/<marke-a>.json --in-<marke-b> ./raw/<marke-b>.json ...
 */

const fs = require("fs");
const path = require("path");
const brands = require("../config/brands");
const blacklist = require("../config/token-blacklist");
const { normalize } = require("../lib/normalize");
const { buildLayoutFile, buildColorModeHighlightFile } = require("../lib/layout-writer");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      args[key] = value;
    }
  }
  return args;
}

function brandKeys() {
  return Object.keys(brands).filter((k) => k !== "layout");
}

function loadNormalized(brandKey, inArg) {
  const inPath = inArg
    ? path.resolve(process.cwd(), inArg)
    : path.resolve(__dirname, `../raw/${brandKey}.json`);
  if (!fs.existsSync(inPath)) {
    console.error(
      `Eingabedatei nicht gefunden: ${inPath}\n` +
        "Zuerst bin/fetch.js bzw. den manuellen figma-console-mcp-Export ausfuehren."
    );
    process.exit(1);
  }
  return normalize(JSON.parse(fs.readFileSync(inPath, "utf8")));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const sourceOfTruthKey = brands.layout.sourceOfTruthBrand;

  const keys = brandKeys();
  const brandEntries = keys.map((key) => ({
    key,
    normalized: loadNormalized(key, args[`in-${key}`]),
  }));

  const outPath = args.out
    ? path.resolve(process.cwd(), args.out)
    : path.resolve(__dirname, brands.layout.outFile);
  const colorModeHighlightOutPath = args.colorModeHighlightOut
    ? path.resolve(process.cwd(), args.colorModeHighlightOut)
    : path.resolve(__dirname, brands.layout.colorModeHighlightOutFile);

  const content = buildLayoutFile(brandEntries, sourceOfTruthKey, { blacklist });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, "utf8");
  console.log(`geschrieben: ${outPath}`);
  console.log(
    "Hinweis: benoetigt mod.easy-clampMe / mod.mixins-size-map-dimension / " +
      "mod.mixins-size-map-typo im Projekt unter modules/modules (siehe " +
      "frontend-wiki/tokens-pipeline.md). color/map: light/dark via native " +
      "light-dark(), highlight via mixins.colorMode-highlight() (siehe unten)."
  );

  const colorModeHighlightContent = buildColorModeHighlightFile(brandEntries, sourceOfTruthKey, { blacklist });
  fs.mkdirSync(path.dirname(colorModeHighlightOutPath), { recursive: true });
  fs.writeFileSync(colorModeHighlightOutPath, colorModeHighlightContent, "utf8");
  console.log(`geschrieben: ${colorModeHighlightOutPath}`);
  console.log(
    "Hinweis: enthaelt NUR die @mixin colorMode-highlight()-Definition (Token-Liste " +
      "aus color/map generiert) - manuell in modules/_mixins.scss einfuegen/ersetzen, " +
      "scopeHelper() und die uebrigen Mixins dort bleiben unangetastet."
  );
}

main();
