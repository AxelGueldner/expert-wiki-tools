#!/usr/bin/env node
/**
 * bin/generate-textstyles.js
 *
 * Erzeugt EINE gemeinsame _textstyles.generated.scss fuer ALLE in
 * config/brands.js hinterlegten Marken: ein @mixin je fontstyle/map-Token,
 * das font-text()/font-display() mit dem Default-Gewicht/-Schnitt und den
 * passenden size/map-Fontsize-/Lineheight-Custom-Properties aufruft. Wo sich
 * Font-Funktion/-Gewicht/-Schnitt zwischen Marken unterscheiden, werden
 * @container style(--project-site: ...)-Weichen ueber
 * mixins.isInSite-whitelist/-blacklist erzeugt (projektseitiges Mixin, wird
 * hier nicht mit-generiert). Siehe lib/textstyle-writer.js und
 * frontend-wiki/tokens-pipeline.md Abschnitt "Textstil-Mixins -
 * Multi-Brand-Weichen".
 *
 * Usage:
 *   node bin/generate-textstyles.js
 *   node bin/generate-textstyles.js --out ./textstyles.scss
 *   node bin/generate-textstyles.js --brand <marke>   (Einzelmarken-Debug-Ausgabe,
 *     ohne Weichen - siehe buildTextstylesFile())
 */

const fs = require("fs");
const path = require("path");
const brands = require("../config/brands");
const { normalize } = require("../lib/normalize");
const { buildTextstylesFile, buildMultibrandTextstylesFile } = require("../lib/textstyle-writer");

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

  // Einzelmarken-Debug-Pfad (Legacy-Verhalten, keine Multi-Brand-Weichen).
  if (args.brand) {
    const brandKey = args.brand;
    if (!brands[brandKey]) {
      console.error(`Unbekannte Marke "${brandKey}". Bekannt: ${brandKeys().join(", ")}`);
      process.exit(1);
    }
    const brand = brands[brandKey];
    const normalized = loadNormalized(brandKey, args.in);
    const outPath = args.out
      ? path.resolve(process.cwd(), args.out)
      : path.resolve(__dirname, `../output/brand/${brandKey}/_textstyles.debug.scss`);

    const { content, skipped, unresolvedFamily } = buildTextstylesFile(normalized, brand);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, content, "utf8");
    console.log(`geschrieben (Einzelmarken-Debug): ${outPath}`);
    if (skipped.length) {
      console.log(
        `Uebersprungen (kein passendes fontsize/lineheight-Paar oder unbekannte Fontstyle-Base): ${skipped.join(", ")}`
      );
    }
    if (unresolvedFamily.length) {
      console.warn(
        `WARNUNG - Font-Familie nicht in config/brands.js zugeordnet (font-text als Fallback): ${unresolvedFamily.join(", ")}`
      );
    }
    return;
  }

  // Produktiver Multi-Brand-Pfad: alle Marken gemeinsam einlesen.
  const keys = brandKeys();
  const brandEntries = keys.map((key) => ({
    key,
    config: brands[key],
    normalized: loadNormalized(key, args[`in-${key}`]),
  }));

  const outPath = args.out
    ? path.resolve(process.cwd(), args.out)
    : path.resolve(__dirname, brands.layout.textstylesOutFile);

  const { content, skipped, unresolvedFamily, warnings } = buildMultibrandTextstylesFile(brandEntries, {
    sourceOfTruthKey: brands.layout.sourceOfTruthBrand,
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, "utf8");
  console.log(`geschrieben (Multi-Brand, Marken: ${keys.join(", ")}): ${outPath}`);

  if (skipped.length) {
    console.log(
      `Uebersprungen (kein passendes fontsize/lineheight-Paar oder unbekannte Fontstyle-Base): ${skipped.join(", ")}`
    );
  }
  if (unresolvedFamily.length) {
    console.warn(
      `WARNUNG - Font-Familie nicht in config/brands.js zugeordnet (font-text als Fallback): ${unresolvedFamily.join(", ")}`
    );
  }
  if (warnings.length) {
    console.warn(`WARNUNG - Mixins mit Auffaelligkeiten:\n  ${warnings.join("\n  ")}`);
  }
}

main();
