/**
 * lib/css-writer.js
 *
 * Erzeugt den Inhalt der fuenf Brand-CSS-Dateien (Ebene 1) aus den
 * normalisierten Figma-Variablen. Regeln: siehe
 * frontend-wiki/tokens-pipeline.md Abschnitt "Ebene 1 - Brand-Layer".
 *
 * fontstyle/base wird weiterhin NICHT direkt exportiert (reine Primitive,
 * siehe buildFontstyleMap() unten). fontstyle/map
 * wird seit der Custom-Property-Umstellung (siehe buildFontstyleMap()) PRO
 * MARKE als eigene Teildatei exportiert - vorher wurde die gesamte
 * fontstyle/*-Familie bewusst uebersprungen, siehe Abschnitt "Fontstyle" in
 * derselben Doku (jetzt ueberholt, Doku entsprechend aktualisiert).
 */

const { isBlacklisted } = require("./blacklist");
const { parseFontstyleBase, mixinNameFromSemantic } = require("./fontstyle-names");

function kebab(figmaPath) {
  return figmaPath.trim().toLowerCase().replace(/\//g, "-");
}

/**
 * Liefert den semantischen Pfad einer Variable OHNE Collection-Praefix
 * (z.B. "size/map/gap/h-grid/full" -> "gap/h-grid/full"). Wird u.a. fuer den
 * Blacklist-Abgleich benutzt (config/token-blacklist.js), da Blacklist-Muster
 * unabhaengig davon funktionieren sollen, ob eine Figma-Gruppe fuer die
 * Collection existiert oder nicht.
 */
function semanticName(variable, collectionName) {
  const name = variable.name.trim();
  const prefix = `${collectionName}/`;
  if (name.toLowerCase().startsWith(prefix.toLowerCase())) {
    return name.slice(prefix.length);
  }
  return name;
}

/**
 * Figma-Variablennamen enthalten den Collection-Praefix, WENN im Figma-Team
 * eine Top-Level-Gruppe angelegt wurde, deren Name der Collection entspricht
 * (z.B. eine Gruppe "color/base", unter der alle Variablen liegen - macht die
 * Zuordnung beim Zuweisen von Variablen in Figma eindeutiger, da Figma selbst
 * den Collection-Namen nicht anzeigt). Historisch war das nur bei color/base
 * der Fall (Name z.B. "color/base/light/primary/default"), Stand 24.08.2026
 * wurde das auf alle vier Collections nachgezogen.
 *
 * Um in beiden Faellen (Praefix im Namen vorhanden ODER nicht) nicht
 * doppelte Bezeichner wie "--size-map-size-map-..." zu erzeugen, wird hier
 * geprueft, ob der kebab-Name bereits mit dem kebab-Collection-Praefix
 * beginnt - nur dann wird NICHT erneut vorangestellt.
 */
function cssBaseName(variable, collectionName) {
  const kebabName = kebab(variable.name);
  const prefix = collectionName.replace(/\//g, "-").toLowerCase(); // "color/map" -> "color-map"
  if (kebabName === prefix || kebabName.startsWith(`${prefix}-`)) {
    return kebabName; // Praefix bereits im Namen enthalten (Figma-Gruppe vorhanden)
  }
  return `${prefix}-${kebabName}`;
}

function colorToRgb(value) {
  const r = Math.round((value.r ?? 0) * 255);
  const g = Math.round((value.g ?? 0) * 255);
  const b = Math.round((value.b ?? 0) * 255);
  const a = value.a ?? 1;
  return a < 1 ? `rgba(${r}, ${g}, ${b}, ${a})` : `rgb(${r}, ${g}, ${b})`;
}

function isAlias(value) {
  return value && typeof value === "object" && value.type === "VARIABLE_ALIAS";
}

/**
 * size/base enthaelt neben den zwei echten Basiswerten (dimension/base,
 * typo/base) sehr viele Faktor-Tokens nach dem Muster "<family>/<a>/<b>"
 * (z.B. "dimension/0/6", "typo/10/1"). Deren in Figma gespeicherter Wert
 * ist bereits der fertig multiplizierte Pixelwert (z.B. 30) - NICHT der
 * Faktor selbst (hier: 6). Diese Faktor-Tokens werden bewusst NICHT als
 * eigene CSS Custom Properties exportiert (siehe Team-Vorgabe 24.08.2026):
 * es soll im Frontend nur mit den zwei Basiswerten gerechnet werden, die
 * SCSS-Mixins (size-map-dimension/size-map-typo) multiplizieren den hier
 * berechneten Faktor zur Laufzeit mit dem jeweiligen Basiswert.
 *
 * Faktor-Formel (siehe frontend-wiki/coding-styleguide.md): der Tokenname
 * kodiert den Faktor direkt als Summe der beiden Pfadsegmente,
 * z.B. "dimension/0/6" -> Faktor 6, "typo/10/1" -> Faktor 11.
 */
function sizeBaseFactor(tokenName) {
  // Faellt der Name in eine "size/base"-Gruppe (siehe cssBaseName), zuerst
  // den Collection-Praefix abstreifen, bevor gegen das Faktor-Muster geprueft wird.
  const stripped = tokenName.trim().replace(/^size\/base\//i, "");
  const m = /^(dimension|typo)\/(\d+)\/(\d+)$/i.exec(stripped);
  if (!m) return null;
  return parseInt(m[2], 10) + parseInt(m[3], 10);
}

function isSizeBaseValueToken(tokenName) {
  return sizeBaseFactor(tokenName) !== null;
}

/**
 * Loest eine Variable (fuer einen gegebenen Mode-Namen, z.B. "sd"/"ld", oder
 * null bei einmodigen Collections wie size/base/color/base) rekursiv bis zu
 * einem LITERALEN Zahlenwert auf - wandert dabei durch beliebig viele
 * VARIABLE_ALIAS-Ebenen (z.B. size/map -> size/base-Faktor-Token). Anders als
 * resolveAliasRef() (die eine CSS-Referenz-STRING erzeugt) gibt diese
 * Funktion die tatsaechliche Zahl zurueck - noetig fuer die
 * Lineheight-Verhaeltnis-Berechnung (siehe unten), die zur Generierungszeit
 * rechnen muss, nicht erst zur Laufzeit im Browser.
 */
function resolveNumericValue(variable, modeName, index, depth = 0) {
  if (!variable || depth > 10) return null;
  const collection = index.collectionsById.get(variable.variableCollectionId);
  let modeId;
  if (modeName === null || !collection) {
    modeId = Object.keys(variable.valuesByMode)[0];
  } else {
    const mode = collection.modes.find(
      (m) => m.name.toLowerCase() === modeName.toLowerCase()
    );
    modeId = mode ? mode.modeId : collection.modes[0]?.modeId;
  }
  const value = variable.valuesByMode[modeId];
  if (value === undefined) return null;
  if (typeof value === "number") return value;
  if (isAlias(value)) {
    const target = index.varsById.get(value.id);
    if (!target) return null;
    const targetCollection = index.collectionsById.get(target.variableCollectionId);
    const targetHasSameMode =
      targetCollection &&
      targetCollection.modes.some(
        (m) => m.name.toLowerCase() === String(modeName).toLowerCase()
      );
    return resolveNumericValue(
      target,
      targetHasSameMode ? modeName : null,
      index,
      depth + 1
    );
  }
  return null;
}

/**
 * Sucht zu einem Lineheight-Token (semantischer Pfad OHNE "/lineheight",
 * z.B. "article/copy/default/listitem") das naechstgelegene fontsize-
 * Geschwistertoken - erst exakt, dann Segment fuer Segment nach oben
 * wandernd. Deckt damit auch Faelle wie Listenelemente ab, die kein eigenes
 * Fontsize-Token haben, sondern die Fontsize der uebergeordneten Copy-
 * Familie mitverwenden (siehe die Token-Dokumentation des Projekts,
 * Abschnitt "Listenelemente").
 */
function findFontsizeAncestor(basePath, sizeMapVarsByPath) {
  const segments = basePath.split("/");
  for (let i = segments.length; i > 0; i -= 1) {
    const candidate = `${segments.slice(0, i).join("/")}/fontsize`;
    if (sizeMapVarsByPath.has(candidate)) {
      return sizeMapVarsByPath.get(candidate);
    }
  }
  return null;
}

function formatRatio(n) {
  return parseFloat(n.toFixed(2)).toString();
}

/**
 * Verfolgt die Alias-Kette einer Lineheight-Variable fuer einen bestimmten
 * Mode (z.B. "sd") und prueft, ob sie irgendwann auf ein echtes
 * size/base-Faktor-Token trifft (dimension/<a>/<b>, typo/<a>/<b>), BEVOR ein
 * literaler Wert erreicht wird. Wichtig bei Ketten wie
 * `teaser/400/title/lineheight` -> Alias auf `article/title/h3/lineheight`
 * (selbst ein literaler Wert, kein Faktor-Token) - hier darf NICHT
 * faelschlich "faktor-aliasiert" erkannt werden, sonst wird spaeter auf eine
 * CSS-Variable verwiesen, die es (wegen der Ratio-Kollabierung des Ziels)
 * gar nicht mehr gibt.
 */
function lineheightResolvesViaFactor(variable, modeName, index, depth = 0) {
  if (!variable || depth > 10) return false;
  const collection = index.collectionsById.get(variable.variableCollectionId);
  if (!collection) return false;
  const mode = collection.modes.find(
    (m) => m.name.toLowerCase() === String(modeName).toLowerCase()
  );
  const modeId = mode ? mode.modeId : collection.modes[0]?.modeId;
  const val = variable.valuesByMode[modeId];
  if (val === undefined || !isAlias(val)) return false; // literal erreicht, kein Faktor-Token in der Kette
  const target = index.varsById.get(val.id);
  if (!target) return false;
  const targetCollection = index.collectionsById.get(target.variableCollectionId);
  if (
    targetCollection &&
    targetCollection.name === "size/base" &&
    sizeBaseFactor(target.name) !== null
  ) {
    return true;
  }
  return lineheightResolvesViaFactor(target, modeName, index, depth + 1);
}

/**
 * Prueft, ob eine Lineheight-Variable in JEDEM Mode letztlich auf ein echtes
 * size/base-Faktor-Token zurueckgeht (siehe lineheightResolvesViaFactor).
 * Falls ja: echter, pro Mode EIGENSTAENDIG gepflegter Groessenwert (wie bei
 * `button/400|600/lineheight` entdeckt, Bug-Report 03.09.2026) - sd/ld
 * duerfen sich unterscheiden, ist KEINE Rundungsdrift. Nur wenn die
 * Lineheight-Kette stattdessen in einer LITERALEN Zahl endet (direkt oder
 * ueber Aliase auf andere, ebenfalls literal-basierte Lineheight-Tokens wie
 * `teaser/400/title/lineheight` -> `article/title/h3/lineheight`), gilt die
 * Master-Ratio-Vereinfachung (siehe buildSizeMap).
 */
function lineheightIsFactorAliased(variable, collection, index) {
  if (!collection || !collection.modes.length) return false;
  return collection.modes.every((m) =>
    lineheightResolvesViaFactor(variable, m.name, index)
  );
}

function buildIndex({ variables, collections }) {
  const varsById = new Map(variables.map((v) => [v.id, v]));
  const collectionsById = new Map(collections.map((c) => [c.id, c]));
  const collectionsByName = new Map(collections.map((c) => [c.name, c]));
  return { varsById, collectionsById, collectionsByName };
}

/**
 * Liefert die Variablen einer Collection in der Reihenfolge, in der sie im
 * Figma-Panel angezeigt werden (collection.variableIds - inkl. manueller
 * Drag&Drop-Sortierung durch die Designer:innen). Faellt auf die
 * Einfuegereihenfolge der Rohdaten zurueck, falls variableIds fehlt (aeltere
 * Exporte).
 */
function orderedVarsForCollection(index, collection) {
  if (collection.variableIds && collection.variableIds.length) {
    return collection.variableIds
      .map((id) => index.varsById.get(id))
      .filter(Boolean);
  }
  return [...index.varsById.values()].filter(
    (v) => v.variableCollectionId === collection.id
  );
}

/**
 * Loest eine VARIABLE_ALIAS auf die generierte CSS-Custom-Property-
 * Referenz des Zielwerts auf. Bei Ziel-Variablen aus einer *-Layer-
 * Collection (color/map, size/map) wird der Mode-Suffix des aktuellen
 * Kontexts uebernommen (siehe frontend-wiki/tokens-pipeline.md).
 *
 * Sonderfall: Zeigt der Alias auf ein size/base-Faktor-Token
 * (dimension/<a>/<b>, typo/<a>/<b>), wird NICHT auf eine CSS-Variable
 * verwiesen (die existiert nicht mehr), sondern direkt der aus dem
 * Tokennamen berechnete Faktor als Rohzahl eingesetzt.
 */
function resolveAliasRef(aliasValue, index, currentModeSuffix) {
  const target = index.varsById.get(aliasValue.id);
  if (!target) {
    return `/* UNRESOLVED ALIAS -> ${aliasValue.id} */ initial`;
  }
  const targetCollection = index.collectionsById.get(target.variableCollectionId);
  if (targetCollection && targetCollection.name === "size/base") {
    const factor = sizeBaseFactor(target.name);
    if (factor !== null) {
      return `${factor} /* Faktor aus ${target.name}, siehe frontend-wiki/coding-styleguide.md */`;
    }
  }
  const isMapCollection = targetCollection && targetCollection.name.endsWith("/map");
  const baseName = cssBaseName(target, targetCollection ? targetCollection.name : "");
  return isMapCollection
    ? `var(--${baseName}-${currentModeSuffix})`
    : `var(--${baseName})`;
}

function fileHeader(title, description) {
  return [
    "/*",
    `  ${title}`,
    "",
    `  ${description}`,
    "",
    "  GENERIERT von tools/figma-token-generator - nicht von Hand editieren.",
    "  Quelle: Figma Variables (siehe frontend-wiki/tokens-pipeline.md)",
    "*/",
  ].join("\n");
}

function buildColorBase(index, blacklist) {
  const collection = index.collectionsByName.get("color/base");
  const lines = [];
  const excluded = [];
  if (collection) {
    const modeId = collection.modes[0]?.modeId;
    const vars = orderedVarsForCollection(index, collection);
    for (const v of vars) {
      if (isBlacklisted(semanticName(v, "color/base"), blacklist)) {
        excluded.push(v.name);
        continue;
      }
      const value = v.valuesByMode[modeId];
      if (value === undefined) continue;
      const cssValue = isAlias(value)
        ? resolveAliasRef(value, index, null)
        : colorToRgb(value);
      lines.push(`  --${cssBaseName(v, "color/base")}: ${cssValue};`);
    }
  }
  const content = [
    fileHeader("color.base", "Primitive Farbwerte je Marke, flach (ein Wert je Token)."),
    ":root {",
    ...lines,
    "}",
    "",
  ].join("\n");
  return { content, excluded };
}

function buildColorMap(index, blacklist) {
  const collection = index.collectionsByName.get("color/map");
  const lines = [];
  const skipped = [];
  const excluded = [];
  if (collection) {
    const vars = orderedVarsForCollection(index, collection);
    for (const v of vars) {
      if (isBlacklisted(semanticName(v, "color/map"), blacklist)) {
        excluded.push(v.name);
        continue;
      }
      for (const mode of collection.modes) {
        const suffix = mode.name.toLowerCase();
        const value = v.valuesByMode[mode.modeId];
        if (value === undefined) {
          skipped.push(`${v.name} (${mode.name})`);
          continue;
        }
        const cssValue = isAlias(value)
          ? resolveAliasRef(value, index, suffix)
          : colorToRgb(value);
        lines.push(`  --${cssBaseName(v, "color/map")}-${suffix}: ${cssValue};`);
      }
      lines.push("");
    }
  }
  const body = [
    fileHeader(
      "color.map",
      "Semantische Farbrollen, pro Mode (light/dark/highlight) eine eigene Property. " +
        "Wird erst im Layout-Layer (CSSCustomProps.scss) ueber mixins.colorMode() zusammengefuehrt."
    ),
    ":root {",
    ...lines,
    "}",
    "",
  ].join("\n");
  return { content: body, skipped, excluded };
}

function buildSizeBase(index, blacklist) {
  const collection = index.collectionsByName.get("size/base");
  const lines = [];
  const excluded = [];
  if (collection) {
    const modeId = collection.modes[0]?.modeId;
    const vars = orderedVarsForCollection(index, collection).filter(
      (v) => !isSizeBaseValueToken(v.name) // Faktor-Tokens (dimension|typo)/<a>/<b> NICHT exportieren
    );
    for (const v of vars) {
      if (isBlacklisted(semanticName(v, "size/base"), blacklist)) {
        excluded.push(v.name);
        continue;
      }
      const value = v.valuesByMode[modeId];
      if (value === undefined) continue;
      const cssValue = isAlias(value) ? resolveAliasRef(value, index, null) : value;
      lines.push(`  --${cssBaseName(v, "size/base")}: ${cssValue};`);
    }
  }
  const content = [
    fileHeader(
      "size.base",
      "NUR die beiden Basiswerte (dimension/base, typo/base). Alle Faktor-Tokens " +
        "(dimension/<a>/<b>, typo/<a>/<b>) werden bewusst nicht exportiert - ihr Faktor " +
        "wird direkt in size.map.css eingesetzt und dort mit diesen Basiswerten verrechnet."
    ),
    ":root {",
    ...lines,
    "}",
    "",
  ].join("\n");
  return { content, excluded };
}

function buildSizeMap(index, blacklist) {
  const collection = index.collectionsByName.get("size/map");
  const lines = [];
  const skipped = [];
  const excluded = [];
  const ratioWarnings = []; // Lineheight-Tokens ohne auffindbare/berechenbare Fontsize
  if (collection) {
    const allVars = orderedVarsForCollection(index, collection);
    const sizeMapVarsByPath = new Map(
      allVars.map((v) => [semanticName(v, "size/map"), v])
    );
    for (const v of allVars) {
      if (isBlacklisted(semanticName(v, "size/map"), blacklist)) {
        excluded.push(v.name);
      }
    }
    const vars = allVars.filter(
      (v) => !isBlacklisted(semanticName(v, "size/map"), blacklist)
    );
    for (const v of vars) {
      const semantic = semanticName(v, "size/map");
      const isLineheight = /\/lineheight$/i.test(semantic);
      const isFactorAliasedLineheight =
        isLineheight && lineheightIsFactorAliased(v, collection, index);

      if (isLineheight && !isFactorAliasedLineheight) {
        // Lineheight ist hier eine LITERALE Zahl in Figma (kein Alias auf ein
        // eigenstaendiges Faktor-Token) - wird bewusst NICHT zwischen sd/ld
        // interpoliert (siehe Team-Entscheidung 03.09.2026): Fontsize ist
        // bereits fluid per clamp(), eine zusaetzlich unterschiedliche
        // sd/ld-Lineheight fuehrt (a) nur zu Rundungsdrift durch die
        // ganzzahligen Figma-Rohwerte (z.B. 1.92 vs. 1.93 fuer denselben
        // eigentlichen Textstil) und (b) im schlimmsten Fall zu einem
        // UNGUELTIGEN clamp() (sd-Wert > ld-Wert). Der sd-Wert gilt als
        // Master; das Ergebnis wird als EIN Token OHNE sd/ld-Suffix abgelegt.
        //
        // Ist die Lineheight dagegen selbst ein Alias auf ein Faktor-Token
        // (z.B. bei button/400|600 entdeckt, Bug-Report 03.09.2026), ist das
        // KEINE Rundungsdrift, sondern ein bewusst pro Breakpoint gepflegter
        // eigener Wert - dieser Fall faellt unten in den normalen
        // per-Mode-Zweig (wie Fontsize behandelt, mit eigenem sd/ld).
        const sdModeName =
          collection.modes.find((m) => m.name.toLowerCase() === "sd")?.name ??
          collection.modes[0]?.name ??
          null;
        const fontsizeVar = findFontsizeAncestor(
          semantic.replace(/\/lineheight$/i, ""),
          sizeMapVarsByPath
        );
        const sdValue = v.valuesByMode[collection.modes.find((m) => m.name === sdModeName)?.modeId];

        let cssValue;
        if (fontsizeVar && sdValue !== undefined) {
          const lhPx = resolveNumericValue(v, sdModeName, index);
          const fsPx = resolveNumericValue(fontsizeVar, sdModeName, index);
          if (lhPx !== null && fsPx !== null && fsPx !== 0) {
            const ratio = formatRatio(lhPx / fsPx);
            cssValue = `${ratio} /* Verhaeltnis ${lhPx}px / ${fsPx}px (${fontsizeVar.name}, Mode "${sdModeName}" als Master), siehe frontend-wiki/tokens-pipeline.md */`;
          }
        }
        if (cssValue === undefined) {
          ratioWarnings.push(v.name);
          cssValue = sdValue !== undefined
            ? (isAlias(sdValue) ? resolveAliasRef(sdValue, index, sdModeName?.toLowerCase()) : sdValue)
            : "initial /* UNRESOLVED - kein sd-Wert gefunden */";
        }
        lines.push(`  --${cssBaseName(v, "size/map")}: ${cssValue};`);
        lines.push("");
        continue;
      }

      for (const mode of collection.modes) {
        const suffix = mode.name.toLowerCase();
        const value = v.valuesByMode[mode.modeId];
        if (value === undefined) {
          skipped.push(`${v.name} (${mode.name})`);
          continue;
        }
        const cssValue = isAlias(value) ? resolveAliasRef(value, index, suffix) : value;
        lines.push(`  --${cssBaseName(v, "size/map")}-${suffix}: ${cssValue};`);
      }
      lines.push("");
    }
  }
  const body = [
    fileHeader(
      "size.map",
      "Semantische Groessen. Gap-/Padding-/Fontsize-Werte sind unitless Rohwerte " +
        "(Faktor bzw. px, siehe size.base.css) und liegen pro Mode (sd/ld) als eigene " +
        "Property vor - werden erst im Layout-Layer ueber mixins.easy-clampMe()/" +
        "size-map-dimension()/size-map-typo() fluid zusammengefuehrt. Lineheight-Werte " +
        "sind dagegen EIN einzelnes, unitless VERHAELTNIS relativ zur zugehoerigen " +
        "Fontsize (z.B. 1.19 = 119%, aus dem sd-Wert als Master berechnet) - OHNE " +
        "sd/ld-Unterscheidung, da Lineheight bei fluider Fontsize stabil bleiben soll " +
        "(Team-Entscheidung 03.09.2026, siehe frontend-wiki/tokens-pipeline.md)."
    ),
    ":root {",
    ...lines,
    "}",
    "",
  ].join("\n");
  return { content: body, skipped, excluded, ratioWarnings };
}

/**
 * fontstyle/map -> CSS Custom Properties (Gewicht/Schnitt je Textstil-Mixin
 * und Mode, z.B. default/highlight/info) - analog zu color.map.css/
 * size.map.css. Macht die bislang nur intern (als Sass-Literal von der
 * Source-of-Truth-Marke) verwendeten Gewichts-/Schnitt-Werte pro MARKE als
 * eigene Custom Property verfuegbar.
 *
 * Hintergrund (Team-Entscheidung, siehe frontend-wiki/tokens-pipeline.md
 * Abschnitt "Fontstyle - Custom Properties"): die generierten Textstil-Mixins
 * (lib/textstyle-writer.js) referenzieren als Sass-Default fuer
 * $fontWidth/$fontStyle nun var(--fontstyle-map-...) statt eines einzigen,
 * markenunabhaengigen Literalwerts - echte Gewichts-/Schnitt-Unterschiede
 * zwischen Marken loesen sich dadurch automatisch ueber die normale
 * CSS-Kaskade (jede Marke bringt ihre eigene CSSCustomProps.css mit), ohne
 * dass der Generator dafuer mixin-seitig verzweigen (isInSite-...) oder von
 * Hand gepflegte Sonderfaelle in config/textstyle-base.scss kennen muesste.
 * Reine Font-FUNKTIONS-Unterschiede (font-text vs. font-display) loesen
 * weiterhin eine echte isInSite-Weiche aus, siehe buildMultibrandTextstylesFile().
 *
 * Property-Namensschema: --fontstyle-map-<figma-mode>-<mixin-name>-weight /
 * -style, z.B. "--fontstyle-map-default-title-h1-weight: 700;". <mixin-name>
 * entspricht 1:1 dem in textstyle-writer.js erzeugten Mixin-Namen.
 *
 * Wie extractMixinData() in textstyle-writer.js wird nur die "default/"-
 * Gruppe verarbeitet (einzige bislang in Figma gepflegte Gruppe fuer
 * fontstyle/map).
 *
 * WICHTIG: bewusst OHNE Blacklist-Filterung (anders als color/base|map,
 * size/base|map). extractMixinData() in textstyle-writer.js kennt fuer
 * fontstyle/map keine Blacklist - die dort erzeugten Mixins referenzieren
 * also IMMER alle "default/*"-Tokens. Wuerde hier zusaetzlich gefiltert,
 * koennte ein (bislang nicht existierendes, aber theoretisch moegliches)
 * Blacklist-Muster eine Custom Property ausschliessen, auf die ein Mixin
 * trotzdem per var(...) verweist - ein stiller, schwer auffindbarer Bug. Die
 * beiden Ausgaben muessen 1:1 deckungsgleich bleiben, `blacklist` wird daher
 * nur aus API-Konsistenzgruenden mit den Schwester-Funktionen entgegengenommen,
 * aber hier nicht angewendet.
 */
function buildFontstyleMap(index, _blacklist) {
  const collection = index.collectionsByName.get("fontstyle/map");
  const lines = [];
  const skipped = [];
  const excluded = [];
  if (collection) {
    const vars = orderedVarsForCollection(index, collection);
    for (const v of vars) {
      const semantic = semanticName(v, "fontstyle/map");
      if (!/^default\//i.test(semantic)) continue; // siehe extractMixinData() in textstyle-writer.js
      const mixinName = mixinNameFromSemantic(semantic);
      for (const mode of collection.modes) {
        const suffix = mode.name.toLowerCase();
        const value = v.valuesByMode[mode.modeId];
        const target = isAlias(value) ? index.varsById.get(value.id) : null;
        const parsed = target ? parseFontstyleBase(target.name) : null;
        if (!parsed) {
          skipped.push(`${v.name} (${mode.name})`);
          continue;
        }
        lines.push(`  --fontstyle-map-${suffix}-${mixinName}-weight: ${parsed.weight};`);
        lines.push(`  --fontstyle-map-${suffix}-${mixinName}-style: ${parsed.italic ? "italic" : "normal"};`);
      }
      lines.push("");
    }
  }
  const content = [
    fileHeader(
      "fontstyle.map",
      "Gewicht/Schnitt je Textstil-Mixin und Mode (default/highlight/info) - wird von " +
        "den generierten Textstil-Mixins (lib/textstyle-writer.js) als Sass-Default fuer " +
        "$fontWidth/$fontStyle referenziert (var(...)) statt eines markenunabhaengigen " +
        "Literalwerts, siehe frontend-wiki/tokens-pipeline.md."
    ),
    ":root {",
    ...lines,
    "}",
    "",
  ].join("\n");
  return { content, skipped, excluded };
}

function buildRootFile(brandConfig) {
  const fontLines = Object.entries(brandConfig.fonts || {}).map(
    ([prop, value]) => `  ${prop}: "${value}";`
  );
  return [
    fileHeader(
      "CSSCustomProps",
      `Marken-Root fuer ${brandConfig.label || "(unbenannte Marke)"}. Fasst die fuenf Teildateien zusammen.`
    ),
    '@import "CSSCustomProps/color.base.css";',
    '@import "CSSCustomProps/color.map.css";',
    '@import "CSSCustomProps/size.base.css";',
    '@import "CSSCustomProps/size.map.css";',
    '@import "CSSCustomProps/fontstyle.map.css";',
    "",
    ":root {",
    "  /* fonts - NICHT aus Figma generiert, siehe config/brands.js */",
    ...fontLines,
    "}",
    "",
  ].join("\n");
}

/**
 * Baut alle vier Teildateien + die Root-Datei fuer eine Marke.
 * `blacklist` (Array von Glob-Mustern, siehe config/token-blacklist.js)
 * schliesst passende Tokens komplett von der Generierung aus (z.B. rein
 * organisatorische Figma-Gruppen ohne Frontend-Entsprechung wie
 * "gap/h-grid/*"). Gibt zusaetzlich Listen uebersprungener Fontstyle-
 * Collections (nur noch fontstyle/base, siehe oben), ausgeschlossener
 * Blacklist-Tokens und unvollstaendiger Mode-Werte zurueck (fuer die Konsole).
 */
function buildBrandFiles(normalized, brandConfig, options = {}) {
  const blacklist = options.blacklist || [];
  const index = buildIndex(normalized);
  const colorBase = buildColorBase(index, blacklist);
  const colorMap = buildColorMap(index, blacklist);
  const sizeBase = buildSizeBase(index, blacklist);
  const sizeMap = buildSizeMap(index, blacklist);
  const fontstyleMap = buildFontstyleMap(index, blacklist);

  const fontstyleCollections = normalized.collections
    .filter((c) => c.name.startsWith("fontstyle/") && c.name !== "fontstyle/map")
    .map((c) => c.name);

  return {
    files: {
      "CSSCustomProps.css": buildRootFile(brandConfig),
      "CSSCustomProps/color.base.css": colorBase.content,
      "CSSCustomProps/color.map.css": colorMap.content,
      "CSSCustomProps/size.base.css": sizeBase.content,
      "CSSCustomProps/size.map.css": sizeMap.content,
      "CSSCustomProps/fontstyle.map.css": fontstyleMap.content,
    },
    warnings: {
      skippedFontstyleCollections: fontstyleCollections,
      excludedByBlacklist: [
        ...colorBase.excluded,
        ...colorMap.excluded,
        ...sizeBase.excluded,
        ...sizeMap.excluded,
        ...fontstyleMap.excluded,
      ],
      incompleteColorMapValues: colorMap.skipped,
      incompleteSizeMapValues: sizeMap.skipped,
      incompleteFontstyleMapValues: fontstyleMap.skipped,
      unresolvedLineheightRatios: sizeMap.ratioWarnings,
    },
  };
}

module.exports = {
  kebab,
  cssBaseName,
  semanticName,
  colorToRgb,
  isAlias,
  sizeBaseFactor,
  isSizeBaseValueToken,
  resolveNumericValue,
  findFontsizeAncestor,
  formatRatio,
  lineheightIsFactorAliased,
  buildIndex,
  orderedVarsForCollection,
  buildBrandFiles,
};
