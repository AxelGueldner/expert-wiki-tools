/**
 * lib/textstyle-writer.js
 *
 * Erzeugt SCSS-Mixins fuer Textstile aus fontstyle/map + den passenden
 * size/map Fontsize-/Lineheight-Tokens - Referenzimplementierung fuer die
 * in quellen/_projekt/briefs/SCSS Structure/.../modules/_textstyles.scss gezeigte
 * Vorlage. Siehe frontend-wiki/tokens-pipeline.md Abschnitt "Textstil-Mixins".
 *
 * WICHTIG - Grenzen der Automatisierung (siehe Doku):
 * - Es wird NUR "@include font-text(...)"/"@include font-display(...)"
 *   generiert (Family-Funktion als Font-FUNKTIONS-Weiche siehe unten, Weight/
 *   Style aus dem "default"-Mode als var(--fontstyle-map-default-...)-Default-
 *   Parameter - siehe css-writer.js buildFontstyleMap() und Team-Entscheidung
 *   Dezember 2026 -, Fontsize/Lineheight als var()-Referenz) - siehe
 *   Entscheidung 19.09.2026 unten (vorher: "font: font-text(...)" direkt mit
 *   der gleichnamigen FUNKTION statt dem MIXIN).
 * - Gewichts-/Schnitt-Unterschiede zwischen Marken (eine Marke setzt fuer
 *   dieselbe Titel-Ebene 700, eine andere 900) muessen seit
 *   der o.g. Umstellung NICHT mehr als Sonderfall im handgeschriebenen
 *   config/textstyle-base.scss abgebildet werden - sie kommen automatisch
 *   ueber die pro Marke generierte fontstyle.map.css. Echte, hartcodierte
 *   Ausnahmen dort (eine Marke erzwingt IMMER Gewicht 400, weil ihre
 *   Display-Schrift nur im Schnitt Regular existiert - siehe Kopfkommentar in
 *   config/textstyle-base.scss) bleiben weiterhin noetig, wenn ein Browser-
 *   Fallback (Faux-Bold) technisch verhindert werden soll, nicht nur ein
 *   anderer Design-Wert gilt.
 * - Zusaetzliche, rein gestalterische CSS-Eigenschaften pro Mixin (z.B.
 *   "text-transform: uppercase;" bei title-h1 im Beispiel, oder Brand-
 *   abhaengige Unterschiede wie "text-transform" bei h2 zwischen den
 *   Marken) sind NICHT aus Figma ableitbar und werden NICHT generiert -
 *   dafuer bleibt das handgeschriebene _textstyles.scss zustaendig (z.B.
 *   per @extend/Wrapper um das generierte Mixin, oder durch manuelles
 *   Ergaenzen).
 * - Die Helper-Funktionen selbst (`font-text()`, `font-display()`,
 *   `_font-generic()`, `font-icomoon()`) werden NICHT generiert - sie sind
 *   laut Team-Aussage bereits projektseitig vorhanden.
 *
 * Entscheidung 19.09.2026 - @include statt font: ...(): `config/textstyle-base.scss`
 * enthaelt seit dem Team-Update zusaetzlich zwei gleichnamige MIXINS
 * `font-text($weight, $style, $size, $lineHeight)`/`font-display(...)`
 * (nicht zu verwechseln mit den gleichnamigen FUNKTIONEN) - diese kapseln
 * markenspezifisches Verhalten, das nicht allein durch den uebergebenen
 * $weight-Parameter abgebildet werden kann. Beispiel: `font-display()`
 * erzwingt fuer eine Marke (via mixins.isInSite-whitelist) intern IMMER
 * Gewicht 400, unabhaengig vom uebergebenen $fontWidth - deren Display-
 * Schrift liegt nur in diesem einen Schnitt vor, ein hoeherer Weight-Wert
 * wuerde vom Browser synthetisch nachgefettet (Faux-Bold). Die generierten
 * Textstil-Mixins
 * rufen deshalb `@include font-text(...)`/`@include font-display(...)` auf
 * (die MIXINS), nicht mehr `font: font-text(...)`/`font: font-display(...)`
 * (die FUNKTIONEN direkt) - dadurch greift diese Markenlogik automatisch,
 * ohne dass der Generator selbst etwas ueber Weight-Einschraenkungen wissen
 * muss.
 */

const fs = require("fs");
const path = require("path");
const { buildIndex, cssBaseName, semanticName, orderedVarsForCollection } = require("./css-writer");
const { parseFontstyleBase, mixinNameFromSemantic } = require("./fontstyle-names");

const TEXTSTYLE_BASE_PATH = path.join(__dirname, "..", "config", "textstyle-base.scss");

function normalizeFamily(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Prueft, ob eine Marke --font-text und --font-display auf dieselbe
 * Schriftfamilie konfiguriert hat (beide Rollen verweisen auf dieselbe
 * Schrift, die Marke hat also keine eigene Display-Schrift). Fuer eine solche
 * Marke liefern font-text() und font-display() denselben CSS-Wert (siehe
 * config/textstyle-base.scss) - resolveFontFunction() wuerde hier abhaengig
 * von der zufaelligen Objekt-Reihenfolge in config/brands.js willkuerlich
 * font-text ODER font-display waehlen (Bug-Report 12.11.2026: erzeugte so
 * unnoetige isInSite-Weichen in buildMultibrandTextstylesFile(), obwohl kein
 * echter Unterschied besteht).
 */
function brandFontFunctionsAmbiguous(brandConfig) {
  const fonts = brandConfig.fonts || {};
  const text = normalizeFamily(fonts["--font-text"] || "");
  const display = normalizeFamily(fonts["--font-display"] || "");
  return !!text && text === display;
}

/**
 * Ordnet eine Font-Familie (aus fontstyle/base, z.B. "Inter")
 * einer der beiden Helper-Funktionen zu, indem sie gegen die in
 * config/brands.js hinterlegten Font-Family-Strings (--font-text /
 * --font-display) abgeglichen wird. Gibt null zurueck, wenn keine
 * Uebereinstimmung gefunden wird (z.B. neue dritte Schriftfamilie).
 */
function resolveFontFunction(family, brandConfig) {
  const target = normalizeFamily(family);
  const fonts = brandConfig.fonts || {};
  for (const [cssVar, fontName] of Object.entries(fonts)) {
    if (normalizeFamily(fontName) === target) {
      if (cssVar === "--font-display") return "font-display";
      if (cssVar === "--font-text") return "font-text";
    }
  }
  return null;
}

function findSizeMapVar(sizeMapVarsByPath, semanticRest, property) {
  return sizeMapVarsByPath.get(`article/${semanticRest}/${property}`);
}

/**
 * Extrahiert je "default/*"-Token aus fontstyle/map die fuer ein Textstil-Mixin
 * noetigen Angaben fuer EINE Marke: Font-Funktion (font-text/font-display),
 * Default-Gewicht/-Schnitt (aus dem "default"-Mode) sowie die zugehoerigen
 * size/map Fontsize-/Lineheight-CSS-Variablennamen. Wird sowohl vom
 * Einzelmarken- als auch vom Multibrand-Pfad genutzt.
 *
 * Rueckgabe: Map<mixinName, { fn, weight, italic, fontsizeCssVar,
 * lineheightCssVar, modeComments, skipped: bool, unresolvedFamily: bool }>
 */
function extractMixinData(normalized, brandConfig) {
  const index = buildIndex(normalized);
  const fontstyleMap = index.collectionsByName.get("fontstyle/map");
  const sizeMap = index.collectionsByName.get("size/map");

  const result = new Map();
  const skipped = [];
  const unresolvedFamily = [];

  if (!fontstyleMap || !sizeMap) {
    return { result, skipped, unresolvedFamily };
  }

  const sizeMapVarsByPath = new Map(
    orderedVarsForCollection(index, sizeMap).map((v) => [
      semanticName(v, "size/map"),
      v,
    ])
  );

  const defaultMode = fontstyleMap.modes.find(
    (m) => m.name.toLowerCase() === "default"
  );
  const otherModes = fontstyleMap.modes.filter((m) => m !== defaultMode);

  for (const v of orderedVarsForCollection(index, fontstyleMap)) {
    const semantic = semanticName(v, "fontstyle/map");
    if (!/^default\//i.test(semantic)) continue;
    const rest = semantic.replace(/^default\//i, "");
    const mixinName = mixinNameFromSemantic(semantic);

    const fontsizeVar = findSizeMapVar(sizeMapVarsByPath, rest, "fontsize");
    const lineheightVar = findSizeMapVar(sizeMapVarsByPath, rest, "lineheight");
    if (!fontsizeVar || !lineheightVar) {
      skipped.push(v.name);
      continue;
    }

    if (!defaultMode) continue;
    const defaultValue = v.valuesByMode[defaultMode.modeId];
    const defaultTarget =
      defaultValue && defaultValue.type === "VARIABLE_ALIAS"
        ? index.varsById.get(defaultValue.id)
        : null;
    const parsed = defaultTarget ? parseFontstyleBase(defaultTarget.name) : null;
    if (!parsed) {
      skipped.push(v.name);
      continue;
    }

    const fontFn = resolveFontFunction(parsed.family, brandConfig);
    if (!fontFn) unresolvedFamily.push(`${v.name} (${parsed.family})`);
    const fn = fontFn || "font-text";

    const fontsizeCssVar = cssBaseName(fontsizeVar, "size/map");
    const lineheightCssVar = cssBaseName(lineheightVar, "size/map");
    const defaultStyle = parsed.italic ? "italic" : "normal";

    // Kopiervorlagen fuer Call-Sites, die den Textstil punktuell auf einen
    // anderen Mode (highlight/info) umschalten wollen - referenzieren die
    // CSS Custom Properties aus fontstyle.map.css (siehe css-writer.js
    // buildFontstyleMap()) statt eines Literalwerts, damit der Kommentar fuer
    // JEDE Marke korrekt bleibt (nicht nur fuer die Marke, aus der er
    // generiert wurde). Der var()-Fallback (zweites Argument) ist der fuer
    // DIESE Marke aufgeloeste Wert - siehe Kommentar an defaultWeight/
    // defaultStyle in buildMultibrandTextstylesFile() fuer die Begruendung
    // (CSS-Sicherheitsnetz, falls die Custom Property zur Laufzeit mal fehlt).
    const modeComments = otherModes
      .map((mode) => {
        const val = v.valuesByMode[mode.modeId];
        const target =
          val && val.type === "VARIABLE_ALIAS" ? index.varsById.get(val.id) : null;
        const p = target ? parseFontstyleBase(target.name) : null;
        if (!p) return null;
        const modeSuffix = mode.name.toLowerCase();
        const pStyle = p.italic ? "italic" : "normal";
        return (
          `  // ${mode.name}: ${mixinName}(var(--fontstyle-map-${modeSuffix}-${mixinName}-weight, ${p.weight}), ` +
          `var(--fontstyle-map-${modeSuffix}-${mixinName}-style, ${pStyle}))`
        );
      })
      .filter(Boolean)
      .join("\n");

    result.set(mixinName, {
      fn,
      weight: parsed.weight,
      style: defaultStyle,
      fontsizeCssVar,
      lineheightCssVar,
      modeComments,
      unresolvedFamily: !fontFn,
      unresolvedFamilyName: parsed.family,
    });
  }

  return { result, skipped, unresolvedFamily };
}

/**
 * Baut den Inhalt von _textstyles.generated.scss fuer EINE Marke (klassischer
 * Einzelmarken-Pfad, z.B. zum Debuggen/Vergleichen einer einzelnen Marke ohne
 * die Multibrand-Weichen). Fuer den produktiven Export siehe
 * buildMultibrandTextstylesFile().
 */
function buildTextstylesFile(normalized, brandConfig) {
  const { result, skipped, unresolvedFamily } = extractMixinData(normalized, brandConfig);
  const mixins = [];

  for (const [mixinName, data] of result) {
    const fontFnComment = data.unresolvedFamily
      ? `  // WARNUNG: Font-Familie "${data.unresolvedFamilyName}" keinem --font-text/--font-display in config/brands.js zugeordnet - font-text() als Fallback verwendet.\n`
      : "";
    mixins.push(
      `${data.modeComments ? data.modeComments + "\n" : ""}${fontFnComment}@mixin ${mixinName}($fontWidth: var(--fontstyle-map-default-${mixinName}-weight, ${data.weight}), $fontStyle: var(--fontstyle-map-default-${mixinName}-style, ${data.style})) {\n` +
        `  @include ${data.fn}($fontWidth, $fontStyle, var(--${data.fontsizeCssVar}), var(--${data.lineheightCssVar}));\n` +
        `}`
    );
  }

  const content = [
    "/*",
    "  _textstyles.generated.scss (Einzelmarken-Debug-Ausgabe)",
    "",
    `  GENERIERT von tools/figma-token-generator fuer Marke "${brandConfig.label || "?"}" - nicht von Hand editieren.`,
    "  Fuer den produktiven Multi-Brand-Export mit isInSite-Weichen siehe",
    "  bin/generate-textstyles.js (ohne --brand) bzw. buildMultibrandTextstylesFile().",
    "  Oberer Teil (Helper-Funktionen font-text()/font-display()/font-icomoon()) wird 1:1 aus",
    "  config/textstyle-base.scss uebernommen - diese Datei manuell pflegen, nicht diese hier.",
    "*/",
    "",
    fs.readFileSync(TEXTSTYLE_BASE_PATH, "utf8").trimEnd(),
    "",
    ...mixins,
    "",
  ].join("\n");

  return { content, skipped, unresolvedFamily };
}

/**
 * Baut EINE gemeinsame _textstyles.generated.scss fuer ALLE Marken, mit
 * @container style(--project-site: ...)-Weichen (via mixins.isInSite-
 * whitelist/-blacklist) NUR dort, wo sich die Font-FUNKTION (font-text vs.
 * font-display) zwischen den Marken unterscheidet - reine Gewichts-/
 * Schnitt-Unterschiede innerhalb derselben Funktion loesen KEINE isInSite-
 * Weiche (mehr) aus. Das war bis 04.09.2026 noetig, weil die Mixins einen
 * einzigen Literal-Default exponierten (einheitlich von der
 * Source-of-Truth-Marke uebernommen, echte Abweichungen anderer Marken also
 * STILLSCHWEIGEND ignoriert) - seit der Custom-Property-Umstellung (siehe
 * css-writer.js buildFontstyleMap(), Team-Entscheidung Dezember 2026)
 * referenziert der Sass-Default stattdessen var(--fontstyle-map-..., <Fallback>),
 * die JEDE Marke ueber ihre eigene CSSCustomProps.css mit dem fuer SIE
 * korrekten Gewicht/Schnitt befuellt - die CSS-Kaskade loest den Unterschied
 * also automatisch, ohne Generator- oder Mixin-seitige Sonderbehandlung. Das
 * zweite var()-Argument ist ein reines CSS-Sicherheitsnetz (Team-Praxis,
 * per Hand bestaetigt Dezember 2026): faellt die Custom Property zur Laufzeit
 * aus (z.B. fehlender @import), greift der Literalwert der
 * Source-of-Truth-Marke statt eines ungueltigen Werts - identisch zum
 * Sass-Default vor dieser Umstellung. Wo alle Marken dieselbe Font-FUNKTION
 * nutzen, wird weiterhin ein einfaches, weichenfreies Mixin erzeugt (kein
 * unnoetiger @container-Overhead).
 *
 * @param {Array<{key: string, normalized: object, config: object}>} brandEntries
 *   Ein Eintrag je Marke: key = brands.js-Schluessel, normalized = normalisierte
 *   Figma-Variablendaten, config = der zugehoerige brands.js-Eintrag (inkl.
 *   `siteSlugs`).
 * @param {{ sourceOfTruthKey?: string }} [options] - `sourceOfTruthKey`
 *   (ohne Angabe: der erste Eintrag aus brandEntries) bestimmt nicht mehr
 *   den eigentlichen Gewichts-/
 *   Schnitt-DEFAULT (der kommt jetzt pro Marke aus fontstyle.map.css), wohl
 *   aber den var()-FALLBACK-Wert (zweites Argument, s.o.) sowie die Marke,
 *   aus der die Kopiervorlagen-Kommentare (modeComments) uebernommen werden.
 */
function buildMultibrandTextstylesFile(brandEntries, options = {}) {
  const sourceOfTruthKey = options.sourceOfTruthKey;
  const perBrand = brandEntries.map(({ key, normalized, config }) => ({
    key,
    config,
    ...extractMixinData(normalized, config),
  }));

  const skipped = [];
  const unresolvedFamily = [];
  const warnings = [];
  const mixinNames = new Set();
  for (const b of perBrand) {
    for (const name of b.result.keys()) mixinNames.add(name);
    for (const s of b.skipped) skipped.push(`${b.key}: ${s}`);
    for (const u of b.unresolvedFamily) unresolvedFamily.push(`${b.key}: ${u}`);
  }

  const mixins = [];

  for (const mixinName of mixinNames) {
    // Pro Marke die Daten fuer dieses Mixin einsammeln (falls eine Marke das
    // Mixin gar nicht hat - z.B. wegen fehlendem size/map-Token - wird das als
    // Luecke gemeldet und das Mixin fuer diese Marke ausgelassen/gewarnt).
    const perBrandData = perBrand.map((b) => ({
      key: b.key,
      config: b.config,
      siteSlugs: b.config.siteSlugs || [b.key],
      data: b.result.get(mixinName),
    }));

    const missing = perBrandData.filter((p) => !p.data);
    if (missing.length) {
      warnings.push(
        `${mixinName}: fehlt bei ${missing.map((m) => m.key).join(", ")} - Mixin uebersprungen, Marken-Sets ungleich (siehe Struktur-Abgleich).`
      );
      continue;
    }

    // fontsize/lineheight-CSS-Variablennamen muessen ueber alle Marken gleich
    // sein (garantiert durch den einheitlichen Token-Namensstandard) - falls
    // nicht, warnen statt falschen Code zu erzeugen.
    const varNamesConsistent = perBrandData.every(
      (p) =>
        p.data.fontsizeCssVar === perBrandData[0].data.fontsizeCssVar &&
        p.data.lineheightCssVar === perBrandData[0].data.lineheightCssVar
    );
    if (!varNamesConsistent) {
      warnings.push(
        `${mixinName}: fontsize/lineheight-CSS-Variablennamen weichen zwischen Marken ab - Mixin uebersprungen, Token-Namen zwischen Marken pruefen.`
      );
      continue;
    }
    const { fontsizeCssVar, lineheightCssVar } = perBrandData[0].data;

    // Sass-Default ($fontWidth/$fontStyle) referenziert die von
    // css-writer.js (buildFontstyleMap()) pro Marke erzeugte CSS Custom
    // Property - JEDE Marke bringt darueber ihr eigenes, korrektes
    // Gewicht/Schnitt mit (CSS-Kaskade), keine Sonderbehandlung je Marke mehr
    // noetig. Zweites var()-Argument ist ein reines CSS-Sicherheitsnetz
    // (Team-Praxis, bestaetigt per Hand-Test Dezember 2026): falls
    // fontstyle.map.css in einem Kontext mal fehlt (z.B. Build-Fehler,
    // fehlender @import), faellt der Mixin-Aufruf nicht auf einen ungueltigen
    // Wert zurueck, sondern auf den Literalwert der Source-of-Truth-Marke -
    // identisch zum Sass-Default vor dieser Umstellung. sourceEntry liefert
    // sowohl diesen Fallback-Wert als auch die Kopiervorlagen-Kommentare
    // (modeComments).
    const sourceEntry =
      perBrandData.find((p) => p.key === sourceOfTruthKey) || perBrandData[0];
    const defaultWeight = `var(--fontstyle-map-default-${mixinName}-weight, ${sourceEntry.data.weight})`;
    const defaultStyle = `var(--fontstyle-map-default-${mixinName}-style, ${sourceEntry.data.style})`;

    // Gruppieren NUR nach Font-Funktion (font-text/font-display) - Gewichts-/
    // Schnitt-Unterschiede innerhalb derselben Funktion werden ignoriert.
    // Marken mit identisch konfiguriertem --font-text/--font-display (siehe
    // brandFontFunctionsAmbiguous()) erzwingen dabei bewusst KEINE eigene
    // Gruppe/Weiche - fuer sie ist das Ergebnis ohnehin dasselbe, egal welche
    // der beiden Funktionen verwendet wird (Bug-Report 12.11.2026).
    const groups = [];
    const ambiguousEntries = [];
    for (const p of perBrandData) {
      if (brandFontFunctionsAmbiguous(p.config)) {
        ambiguousEntries.push(p);
        continue;
      }
      let group = groups.find((g) => g.fn === p.data.fn);
      if (!group) {
        group = { fn: p.data.fn, sites: [] };
        groups.push(group);
      }
      group.sites.push(...p.siteSlugs);
    }
    if (ambiguousEntries.length) {
      if (groups.length) {
        // Der groessten bereits bestehenden (echten) Gruppe zuschlagen, statt
        // eine eigene Weiche aufzumachen.
        groups.sort((a, b) => b.sites.length - a.sites.length);
        for (const p of ambiguousEntries) groups[0].sites.push(...p.siteSlugs);
      } else {
        // Randfall: ALLE Marken sind ambig (kein echter Unterschied irgendwo)
        // - dann wie zuvor nach p.data.fn gruppieren; da keine Marke
        // widerspricht, bleibt es bei genau einer Gruppe, also weiterhin kein
        // unnoetiger Split.
        for (const p of ambiguousEntries) {
          let group = groups.find((g) => g.fn === p.data.fn);
          if (!group) {
            group = { fn: p.data.fn, sites: [] };
            groups.push(group);
          }
          group.sites.push(...p.siteSlugs);
        }
      }
    }
    // Groesste Gruppe zuerst (wird zur Default-/Blacklist-Gruppe).
    groups.sort((a, b) => b.sites.length - a.sites.length);

    const anyUnresolved = perBrandData.some((p) => p.data.unresolvedFamily);
    const fontFnComment = anyUnresolved
      ? perBrandData
          .filter((p) => p.data.unresolvedFamily)
          .map(
            (p) =>
              `  // WARNUNG (${p.key}): Font-Familie "${p.data.unresolvedFamilyName}" keinem --font-text/--font-display in config/brands.js zugeordnet - font-text() als Fallback verwendet.`
          )
          .join("\n") + "\n"
      : "";

    const modeComments = sourceEntry.data.modeComments;

    if (groups.length === 1) {
      // Keine Funktions-Unterschiede - schlichtes Mixin ohne Weichen.
      // @include statt "font: ...()" - siehe Datei-Kopfkommentar (19.09.2026):
      // markenspezifisches Verhalten (z.B. ein fuer eine Marke erzwungenes
      // Gewicht 400 bei font-display) steckt im Mixin selbst.
      mixins.push(
        `${modeComments ? modeComments + "\n" : ""}${fontFnComment}@mixin ${mixinName}($fontWidth: ${defaultWeight}, $fontStyle: ${defaultStyle}) {\n` +
          `  @include ${groups[0].fn}($fontWidth, $fontStyle, var(--${fontsizeCssVar}), var(--${lineheightCssVar}));\n` +
          `}`
      );
      continue;
    }

    // Mehrere Funktions-Gruppen -> Weichen via mixins.isInSite-whitelist/-blacklist.
    // $fontWidth/$fontStyle werden in JEDEM Zweig unveraendert durchgereicht -
    // ein Aufrufer-Override wirkt also identisch in allen Marken-Zweigen.
    const baseGroup = groups[0];
    const otherGroups = groups.slice(1);
    const otherSitesFlat = otherGroups.flatMap((g) => g.sites);

    // Sass-Leerzeichen-Liste (space-separated list), wie vom Team bestaetigt:
    // `isInSite-whitelist(<site-a> <site-b>)` statt Komma-Liste -
    // bei genau einem Standort ist das ohnehin identisch zum bare Identifier.
    const siteList = (sites) => sites.join(" ");

    const branches = [];
    branches.push(
      `  @include mixins.isInSite-blacklist(${siteList(otherSitesFlat)}) {\n` +
        `    @include ${baseGroup.fn}($fontWidth, $fontStyle, var(--${fontsizeCssVar}), var(--${lineheightCssVar}));\n` +
        `  }`
    );
    for (const g of otherGroups) {
      branches.push(
        `  @include mixins.isInSite-whitelist(${siteList(g.sites)}) {\n` +
          `    @include ${g.fn}($fontWidth, $fontStyle, var(--${fontsizeCssVar}), var(--${lineheightCssVar}));\n` +
          `  }`
      );
    }

    mixins.push(
      `${modeComments ? modeComments + "\n" : ""}${fontFnComment}@mixin ${mixinName}($fontWidth: ${defaultWeight}, $fontStyle: ${defaultStyle}) {\n` +
        branches.join("\n") +
        `\n}`
    );
  }

  const brandLabels = perBrand.map((b) => b.config.label || b.key).join(", ");
  const content = [
    "/*",
    "  _textstyles.generated.scss",
    "",
    `  GENERIERT von tools/figma-token-generator fuer ALLE Marken (${brandLabels}) -`,
    "  nicht von Hand editieren. Enthaelt @container style(--project-site: ...)-Weichen",
    "  (via mixins.isInSite-whitelist/-blacklist, projektseitig in modules/mixins.scss",
    "  definiert) NUR dort, wo sich die Font-FUNKTION (font-text/font-display)",
    "  zwischen den Marken unterscheidet. Gewicht/Schnitt ($fontWidth/$fontStyle)",
    "  sind PRO MARKE korrekt: der Sass-Default referenziert",
    "  var(--fontstyle-map-default-<mixin>-weight/-style, <Fallback>) aus der",
    "  jeweiligen Marken-CSSCustomProps.css (siehe css-writer.js",
    "  buildFontstyleMap()) - Unterschiede loesen sich ueber die CSS-Kaskade auf,",
    "  ohne eigene isInSite-Weiche. Das zweite var()-Argument ist ein reines",
    "  CSS-Sicherheitsnetz (Literalwert der Source-of-Truth-Marke, greift nur bei",
    "  fehlender Custom Property). Siehe frontend-wiki/tokens-pipeline.md",
    "  Abschnitt 'Textstil-Mixins - Multi-Brand-Weichen'.",
    "",
    "  Oberer Teil (Helper-Funktionen font-text()/font-display()/font-icomoon()) wird 1:1 aus",
    "  config/textstyle-base.scss uebernommen - diese Datei manuell pflegen, nicht diese hier.",
    "  Zusaetzliche CSS-Eigenschaften (z.B. text-transform) gehoeren ins handgeschriebene",
    "  _textstyles.scss.",
    "*/",
    "",
    fs.readFileSync(TEXTSTYLE_BASE_PATH, "utf8").trimEnd(),
    "",
    ...mixins,
    "",
  ].join("\n");

  return { content, skipped, unresolvedFamily, warnings };
}

module.exports = {
  buildTextstylesFile,
  buildMultibrandTextstylesFile,
  parseFontstyleBase,
  resolveFontFunction,
};
