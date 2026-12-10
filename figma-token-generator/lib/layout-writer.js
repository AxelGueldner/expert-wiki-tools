/**
 * lib/layout-writer.js
 *
 * Erzeugt layout/styles/CSSCustomProps.scss (Ebene 2, markenunabhaengig).
 * Fasst die pro-Mode gesplitteten Custom Properties aus Ebene 1 ueber die
 * bereits im Projekt vorhandenen SCSS-Mixins zu einer finalen Laufzeit-
 * Property zusammen. Siehe frontend-wiki/tokens-pipeline.md "Ebene 2".
 *
 * Voraussetzung (vom Projekt bereitgestellt, hier nur aufgerufen):
 *   mod.easy-clampMe(minValue, maxValue)
 *   mod.mixins-size-map-dimension(rawValue)
 *   mod.mixins-size-map-typo(rawValue)
 *
 * color/map (light/dark/highlight) wird NICHT mehr ueber ein reines
 * CSS if()-Mixin zusammengefuehrt (Entscheidung 03.09.2026) UND NICHT mehr
 * ueber ein Data-Attribut ueberschrieben (verworfen 19.09.2026 - ueberschrieb
 * light-dark()-Werte dauerhaft, verschachtelte Komponenten hatten keinen
 * Zugriff mehr auf die echten Light-/Dark-Werte). Stattdessen:
 *   - light/dark ueber die native CSS-Funktion light-dark() in :root
 *     (buildColorMapBlock())
 *   - ein globaler --localColorScheme-Guard in :root (buildColorMapBlock())
 *   - highlight wird erst zur Laufzeit ueber das handgeschriebene,
 *     scope-begrenzte Mixin mixins.colorMode-highlight($from, $to) aktiviert
 *     (@scope/@container style()-basiert). Die dafuer noetige, vollstaendige
 *     Liste aller color/map-Tokens wird hier generiert (buildColorModeHighlightMixin())
 *     und als separate Datei ausgegeben - der Mixin-KOERPER selbst
 *     (scopeHelper, @container-Guard-Logik) bleibt handgeschrieben in
 *     modules/_mixins.scss, nur die Token-Liste darin wird bei Bedarf durch
 *     die generierte Fassung ersetzt. Siehe frontend-wiki/scss-mixin-library.md.
 */

const { cssBaseName, semanticName, buildIndex, orderedVarsForCollection, lineheightIsFactorAliased } = require("./css-writer");
const { classifySizeToken } = require("./classify");
const { isBlacklisted } = require("./blacklist");

/**
 * color/map: light/dark ueber light-dark() in :root, plus der globale
 * --localColorScheme-Guard, den mixins.colorMode-highlight() zur Laufzeit
 * abfragt (siehe scss-mixin-library.md). Highlight selbst wird HIER nicht
 * mehr erzeugt (siehe buildColorModeHighlightMixin()).
 *
 * WICHTIG (Bug-Report 12.11.2026): `index` muss hier der ueber
 * buildMergedColorMapIndex() erzeugte, MARKENUEBERGREIFENDE Index sein, NICHT
 * nur der Index der Source-of-Truth-Marke - einzelne Marken fuehren
 * zusaetzliche, nur dort existierende color/map-Tokens (z.B. eine zweifarbige
 * Headline `default/h1`, die es nur in einer Marke gibt). Mit nur einer Marke als
 * Quelle wurden solche Tokens zuvor stillschweigend aus dieser Datei (und
 * aus buildColorModeHighlightMixin()) ausgeschlossen, obwohl der Brand-Layer
 * (Ebene 1, siehe css-writer.js) sie pro Marke korrekt erzeugt hatte - die
 * dafuer noetige finale, zur Laufzeit genutzte CSS Custom Property existierte
 * dadurch nie.
 */
function buildColorMapBlock(index, blacklist) {
  const collection = index.collectionsByName.get("color/map");
  if (!collection) return "";
  const vars = orderedVarsForCollection(index, collection).filter(
    (v) => !isBlacklisted(semanticName(v, "color/map"), blacklist)
  );
  const lightMode = collection.modes.find((m) => m.name.toLowerCase() === "light");
  const darkMode = collection.modes.find((m) => m.name.toLowerCase() === "dark");

  const rootLines = [];
  for (const v of vars) {
    const name = cssBaseName(v, "color/map");
    if (lightMode && darkMode) {
      rootLines.push(
        `  --${name}: light-dark(var(--${name}-${lightMode.name.toLowerCase()}), var(--${name}-${darkMode.name.toLowerCase()}));`
      );
    } else {
      rootLines.push(`  /* TODO: light/dark-Mode fuer "${v.name}" nicht gefunden */`);
    }
  }

  return [
    "/* color.map - light/dark via light-dark(); highlight siehe mixins.colorMode-highlight() in modules/_mixins.scss */",
    ":root {",
    ...rootLines,
    "}",
    "",
    "// Fallback-Guard fuer mixins.colorMode-highlight() - siehe frontend-wiki/scss-mixin-library.md",
    ":root {",
    "  --localColorScheme: false;",
    "}",
    "",
  ].join("\n");
}

/**
 * Erzeugt den Koerper von @mixin colorMode-highlight($from, $to) - konkret
 * die Liste aller color/map-Custom-Properties, die beim Aktivieren des
 * Highlight-Colormode auf ihren -highlight-Wert umgebogen werden. Diese
 * Liste war bisher handgepflegt (siehe scss-mixin-library.md, "Offener
 * Punkt") und musste bei jedem neuen color/map-Token manuell nachgezogen
 * werden - wird jetzt aus den tatsaechlichen Tokens generiert.
 *
 * Gibt NUR die Mixin-Definition zurueck (nicht die ganze _mixins.scss-Datei)
 * - scopeHelper() und der @container-Guard bleiben handgeschrieben, siehe
 * Kommentar oben in dieser Datei.
 */
function buildColorModeHighlightMixin(index, blacklist) {
  const collection = index.collectionsByName.get("color/map");
  if (!collection) return "";
  const vars = orderedVarsForCollection(index, collection).filter(
    (v) => !isBlacklisted(semanticName(v, "color/map"), blacklist)
  );
  const highlightMode = collection.modes.find((m) => m.name.toLowerCase() === "highlight");
  if (!highlightMode) return "";

  const overrideLines = vars.map((v) => {
    const name = cssBaseName(v, "color/map");
    return `        --${name}: var(--${name}-${highlightMode.name.toLowerCase()});`;
  });

  return [
    "/*",
    "  GENERIERT von tools/figma-token-generator - nicht von Hand editieren.",
    "  Enthaelt NUR die @mixin colorMode-highlight()-Definition, abgeleitet aus",
    "  den aktuellen color/map-Tokens. scopeHelper() und alle uebrigen Mixins",
    "  bleiben handgeschrieben in modules/_mixins.scss - dieser Block muss dort",
    "  manuell eingefuegt/ersetzt werden (siehe frontend-wiki/scss-mixin-library.md).",
    "*/",
    "",
    "@mixin colorMode-highlight($from: false, $to: false) {",
    "  @include scopeHelper($from, $to) {",
    "    @container style(--localColorScheme: false) {",
    "      * {",
    "        --localColorScheme: true;",
    "",
    ...overrideLines,
    "      }",
    "    }",
    "  }",
    "}",
    "",
  ].join("\n");
}

function buildSizeMapBlock(index, blacklist) {
  const collection = index.collectionsByName.get("size/map");
  if (!collection) return "";
  const lines = ["/* size.map */", ":root {"];
  const vars = orderedVarsForCollection(index, collection).filter(
    (v) => !isBlacklisted(semanticName(v, "size/map"), blacklist)
  );
  const sdMode = collection.modes.find((m) => m.name.toLowerCase() === "sd");
  const ldMode = collection.modes.find((m) => m.name.toLowerCase() === "ld");
  const sdSuffix = sdMode?.name.toLowerCase() ?? "sd";
  const ldSuffix = ldMode?.name.toLowerCase() ?? "ld";

  for (const v of vars) {
    const name = cssBaseName(v, "size/map");
    const semantic = semanticName(v, "size/map");
    const isLineheight = /\/lineheight$/i.test(semantic);
    // Faktor-aliasierte Lineheight-Tokens (z.B. button/400|600, siehe
    // Bug-Report 03.09.2026) sind KEINE Rundungsdrift, sondern echte,
    // eigenstaendig gepflegte sd/ld-Werte - werden wie ein normaler
    // typo-Wert behandelt (eigener Merge-Block, nicht uebersprungen).
    const isFactorAliasedLineheight = isLineheight && lineheightIsFactorAliased(v, collection, index);
    const family = isFactorAliasedLineheight ? "typo" : classifySizeToken(v.name);

    if (family === "ratio") {
      // Literal-basierte Lineheight-Tokens liegen bereits im Brand-Layer als
      // EIN finaler, unitless Wert vor (kein sd/ld-Suffix, siehe
      // css-writer.js) - hier gibt es nichts mehr zusammenzufuehren, die
      // Property "--<name>" existiert schon direkt aus size.map.css.
      continue;
    }

    const mixinName = family === "typo" ? "size-map-typo" : "size-map-dimension";
    const note = family.includes("unklassifiziert")
      ? `  /* TODO: Familie (dimension vs. typo) fuer "${v.name}" manuell pruefen */\n`
      : "";
    lines.push(
      `${note}  --${name}: #{mod.easy-clampMe(\n` +
        `    mod.mixins-${mixinName}( var(--${name}-${sdSuffix}) ),\n` +
        `    mod.mixins-${mixinName}( var(--${name}-${ldSuffix}) )\n` +
        `  )};`
    );
  }
  lines.push("}", "");
  return lines.join("\n");
}

/**
 * Vereinigungsmenge aller `color/map`-Tokens ueber ALLE Marken hinweg (nicht
 * nur die Source-of-Truth-Marke) - reine NAMEN + Modes, keine Werte noetig:
 * buildColorMapBlock()/buildColorModeHighlightMixin() referenzieren pro
 * Token ohnehin nur var(--name-<mode>) - die echten Werte stammen aus dem
 * Brand-Layer (Ebene 1) jeder einzelnen Marke. Siehe Kommentar an
 * buildColorMapBlock() fuer den Bug-Hintergrund (12.11.2026).
 *
 * Reihenfolge: zuerst die Source-of-Truth-Marke (bestimmt weiterhin die
 * Grundreihenfolge und liefert die Mode-Liste, z.B. light/dark/highlight -
 * projektweite Konvention, siehe Token-Namensstandard), danach je weitere
 * Marke in brandEntries-Reihenfolge nur deren dort ZUSAETZLICHE (noch nicht
 * gesehene) Tokens.
 *
 * NICHT fuer size/map verwendet: die dortige ratio-vs-typo-Klassifizierung
 * (siehe classifySizeToken()/lineheightIsFactorAliased() in buildSizeMapBlock())
 * braucht echte Werte-Resolution ueber den vollstaendigen, pro Marke
 * eigenstaendigen Index - ein reiner Namens-Merge waere dafuer nicht
 * ausreichend. size/map bleibt deshalb bewusst bei der Source-of-Truth-Marke.
 *
 * @param {Array<{key: string, normalized: object}>} brandEntries
 * @param {string} sourceOfTruthKey
 */
function buildMergedColorMapIndex(brandEntries, sourceOfTruthKey) {
  const sourceEntry =
    brandEntries.find((b) => b.key === sourceOfTruthKey) || brandEntries[0];
  const orderedEntries = [sourceEntry, ...brandEntries.filter((b) => b !== sourceEntry)];

  let modes = [];
  const seenSemantic = new Set();
  const variableIds = [];
  const varsById = new Map();

  for (const entry of orderedEntries) {
    const brandIndex = buildIndex(entry.normalized);
    const collection = brandIndex.collectionsByName.get("color/map");
    if (!collection) continue;
    if (!modes.length) modes = collection.modes;
    for (const v of orderedVarsForCollection(brandIndex, collection)) {
      const semantic = semanticName(v, "color/map");
      if (seenSemantic.has(semantic)) continue;
      seenSemantic.add(semantic);
      const key = `${entry.key}::${v.id}`;
      varsById.set(key, v);
      variableIds.push(key);
    }
  }

  const mergedCollection = { name: "color/map", modes, variableIds };
  return {
    varsById,
    collectionsById: new Map(),
    collectionsByName: new Map([["color/map", mergedCollection]]),
  };
}

function buildLayoutFile(brandEntries, sourceOfTruthKey, options = {}) {
  const blacklist = options.blacklist || [];
  const sourceEntry =
    brandEntries.find((b) => b.key === sourceOfTruthKey) || brandEntries[0];
  const sourceIndex = buildIndex(sourceEntry.normalized);
  const colorMapIndex = buildMergedColorMapIndex(brandEntries, sourceOfTruthKey);
  return [
    '@use "modules/modules" as mod;',
    "",
    "/*",
    "  GENERIERT von tools/figma-token-generator - nicht von Hand editieren.",
    "  Markenunabhaengig: fasst die pro-Mode Custom Properties aus dem",
    "  Brand-Layer zu einer finalen Laufzeit-Property zusammen.",
    "  color/map: Token-NAMEN als Vereinigungsmenge ueber ALLE Marken (nicht nur",
    "  die Source-of-Truth-Marke, siehe buildMergedColorMapIndex() - Bug-Report",
    "  12.11.2026). size/map weiterhin nur aus der Source-of-Truth-Marke",
    "  (Werte-Resolution noetig, siehe buildSizeMapBlock()).",
    "  Siehe frontend-wiki/tokens-pipeline.md Abschnitt 'Ebene 2 - Layout-Layer'.",
    "*/",
    "",
    buildColorMapBlock(colorMapIndex, blacklist),
    buildSizeMapBlock(sourceIndex, blacklist),
  ].join("\n");
}

function buildColorModeHighlightFile(brandEntries, sourceOfTruthKey, options = {}) {
  const blacklist = options.blacklist || [];
  const colorMapIndex = buildMergedColorMapIndex(brandEntries, sourceOfTruthKey);
  return buildColorModeHighlightMixin(colorMapIndex, blacklist);
}

module.exports = { buildLayoutFile, buildColorModeHighlightFile, buildMergedColorMapIndex };
