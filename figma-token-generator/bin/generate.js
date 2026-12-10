#!/usr/bin/env node
/**
 * bin/generate.js
 *
 * Liest die normalisierte Token-JSON (aus bin/fetch.js ODER manuell per
 * figma-console-mcp exportiert) und schreibt die vier Brand-CSS-Dateien
 * + Root-Datei NEU (volle Neugenerierung, kein Merge - siehe
 * frontend-wiki/tokens-pipeline.md "Generator-Konzept").
 *
 * Usage:
 *   node bin/generate.js --brand <marke>
 *   node bin/generate.js --brand <marke> --in ./raw/<marke>.json --out ../brand/<marke>
 */

const fs = require("fs");
const path = require("path");
const brands = require("../config/brands");
const blacklist = require("../config/token-blacklist");
const { normalize } = require("../lib/normalize");
const { buildBrandFiles } = require("../lib/css-writer");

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

function main() {
  const args = parseArgs(process.argv.slice(2));
  const brandKey = args.brand;
  if (!brandKey || !brands[brandKey]) {
    console.error(
      `Bitte --brand angeben. Bekannt: ${Object.keys(brands)
        .filter((k) => k !== "layout")
        .join(", ")}`
    );
    process.exit(1);
  }

  const brand = brands[brandKey];
  // Defaults sind relativ zu diesem Tool (__dirname), explizit vom Nutzer
  // angegebene --in/--out Pfade werden relativ zum aktuellen Arbeitsverzeichnis
  // (process.cwd()) aufgeloest - das ist das erwartbare CLI-Verhalten.
  const inPath = args.in
    ? path.resolve(process.cwd(), args.in)
    : path.resolve(__dirname, `../raw/${brandKey}.json`);
  const outDir = args.out
    ? path.resolve(process.cwd(), args.out)
    : path.resolve(__dirname, brand.outDir);

  if (!fs.existsSync(inPath)) {
    console.error(
      `Eingabedatei nicht gefunden: ${inPath}\n` +
        `Entweder zuerst 'npm run fetch -- --brand ${brandKey}' ausfuehren (Enterprise-Plan ` +
        "REST API), oder eine ueber figma-console-mcp exportierte JSON-Datei " +
        "unter diesem Pfad ablegen bzw. --in <pfad> angeben."
    );
    process.exit(1);
  }

  const normalized = normalize(JSON.parse(fs.readFileSync(inPath, "utf8")));
  const { files, warnings } = buildBrandFiles(normalized, brand, { blacklist });

  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(outDir, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, "utf8");
    console.log(`geschrieben: ${fullPath}`);
  }

  if (warnings.skippedFontstyleCollections.length) {
    console.log(
      `Uebersprungen (fontstyle, siehe tokens-pipeline.md): ${warnings.skippedFontstyleCollections.join(", ")}`
    );
  }
  if (warnings.excludedByBlacklist.length) {
    console.log(
      `Uebersprungen (Blacklist, siehe config/token-blacklist.js): ${warnings.excludedByBlacklist.join(", ")}`
    );
  }
  if (warnings.incompleteColorMapValues.length) {
    console.warn(
      `WARNUNG - fehlende color/map Werte: ${warnings.incompleteColorMapValues.join(", ")}`
    );
  }
  if (warnings.incompleteSizeMapValues.length) {
    console.warn(
      `WARNUNG - fehlende size/map Werte: ${warnings.incompleteSizeMapValues.join(", ")}`
    );
  }
  if (warnings.incompleteFontstyleMapValues && warnings.incompleteFontstyleMapValues.length) {
    console.warn(
      `WARNUNG - fehlende fontstyle/map Werte (Gewicht/Schnitt): ${warnings.incompleteFontstyleMapValues.join(", ")}`
    );
  }
  if (warnings.unresolvedLineheightRatios.length) {
    console.warn(
      `WARNUNG - Lineheight-Verhaeltnis nicht berechenbar (kein passendes Fontsize-Token gefunden), Rohwert unveraendert uebernommen: ${warnings.unresolvedLineheightRatios.join(", ")}`
    );
  }
}

main();
