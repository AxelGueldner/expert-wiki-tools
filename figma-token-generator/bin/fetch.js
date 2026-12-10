#!/usr/bin/env node
/**
 * bin/fetch.js
 *
 * Holt Figma-Variablen DIREKT ueber die Figma REST API und speichert sie
 * als normalisiertes JSON ab (Eingabe fuer bin/generate.js / bin/generate-layout.js).
 *
 * Voraussetzung: Figma Enterprise-Plan (Variables REST API ist plan-
 * gebunden) + FIGMA_ACCESS_TOKEN Umgebungsvariable.
 *
 * Alternative ohne Enterprise-Plan: Variablen einmalig ueber die Figma
 * Desktop Bridge / figma-console-mcp exportieren (funktioniert planunabhaengig)
 * und die Roh-JSON-Datei direkt an bin/generate.js --in <datei> uebergeben -
 * dieses Skript (fetch.js) wird dann uebersprungen.
 *
 * Usage:
 *   FIGMA_ACCESS_TOKEN=xxx node bin/fetch.js --brand <marke>
 *   FIGMA_ACCESS_TOKEN=xxx node bin/fetch.js --brand <marke> --out ./raw/<marke>.json
 */

const fs = require("fs");
const path = require("path");
const brands = require("../config/brands");
const { fetchLocalVariables } = require("../lib/figma-rest-client");
const { normalize } = require("../lib/normalize");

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

async function main() {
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
  const token = process.env.FIGMA_ACCESS_TOKEN;
  const outPath = args.out
    ? path.resolve(process.cwd(), args.out)
    : path.resolve(__dirname, `../raw/${brandKey}.json`);

  console.log(`Hole Figma-Variablen fuer "${brandKey}" (fileKey=${brand.fileKey}) ...`);
  const raw = await fetchLocalVariables(brand.fileKey, token);
  const normalized = normalize(raw);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(normalized, null, 2), "utf8");

  console.log(
    `OK: ${normalized.variables.length} Variablen, ${normalized.collections.length} Collections -> ${outPath}`
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
