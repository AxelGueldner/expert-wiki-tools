/**
 * config/brands.js
 *
 * Ein Eintrag pro Portal/Marke. `fileKey` ist die Figma-File-ID (aus der URL:
 * figma.com/design/<fileKey>/...). `fonts` ist NICHT aus Figma ableitbar (die
 * fontstyle/*-Collection benennt nur Schriftschnitte, keine Font-Family-Strings)
 * und wird deshalb manuell gepflegt - siehe frontend-wiki/tokens-pipeline.md
 * Abschnitt "Fontstyle".
 *
 * `outDir` ist relativ zu diesem Tool-Verzeichnis, wenn ihr das Tool ins
 * Projekt kopiert: einfach auf den echten Pfad eures brand/<marke>/-Ordners
 * anpassen (z.B. "../../src/scss/brand/hol").
 */

module.exports = {
  hol: {
    label: "Home of Laessig / Saalbach Hinterglemm",
    fileKey: "OTDs1vdnsqEQNMRVftolRE", // HOL - Library (Basisfile)
    outDir: "../output/brand/hol",
    // Zwei Frontend-Sites teilen sich diese eine Figma-Library (identisches CD) -
    // beide project-site-Werte werden bei Multi-Brand-Weichen als EINE Gruppe behandelt.
    siteSlugs: ["home-of-laessig", "saalbach"],
    fonts: {
      "--font-text": "Open Sans",
      "--font-display": "Brandon Grotesque",
    },
  },
  fieberbrunn: {
    label: "Fieberbrunn",
    fileKey: "hpSBgB7E1joIr1aUnlf6B2", // Fieberbrunn - Library
    outDir: "../output/brand/fieberbrunn",
    siteSlugs: ["fieberbrunn"],
    fonts: {
      "--font-text": "Open Sans",
      "--font-display": "Brandon Grotesque",
    },
  },
  "saalfelden-leogang": {
    label: "Saalfelden Leogang",
    fileKey: "R3DphVN8WT00lNdYKFcTbx", // Saalfelden - Library
    outDir: "../output/brand/saalfelden-leogang",
    siteSlugs: ["saalfelden-leogang"],
    fonts: {
      "--font-text": "Roboto Condensed",
      "--font-display": "Fjalla One",
    },
  },
  "mtb-world-series": {
    label: "MTB World Series",
    fileKey: "zjDKGxIDDpSPikThGQf8if", // MTB World Series
    outDir: "../output/brand/mtb-world-series",
    siteSlugs: ["mtb-world-series"],
    // fontstyle/map nutzt in dieser Library durchgaengig Inter (900 Black fuer
    // H1/H2, 700 Bold fuer H3-H6, 400 Regular fuer Fliesstext) - siehe
    // design-wiki/mtb-world-series/design-rules.md. Ungenutzte Fjalla-One-/
    // Roboto-Condensed-Basis-Tokens (Leftover aus SaLe-Vorlage) ignoriert.
    fonts: {
      "--font-text": "Inter",
      "--font-display": "Inter",
    },
  },
  "epic-bikepark-leogang": {
    label: "Epic Bikepark Leogang",
    fileKey: "10M3rCwRnPDDiQGly2CZrr", // Epic Bikepark Leogang
    outDir: "../output/brand/epic-bikepark-leogang",
    siteSlugs: ["epic-bikepark-leogang"],
    // fontstyle/map nutzt Montserrat (800 Extra Bold fuer Titel, 500 Medium
    // fuer Fliesstext) statt des CD-vorgeschriebenen Avenir - siehe
    // design-wiki/epic-bikepark-leogang/design-rules.md (Design-Entscheidung,
    // noch nicht offiziell mit dem Team bestaetigt).
    fonts: {
      "--font-text": "Montserrat",
      "--font-display": "Montserrat",
    },
  },
  jazzsaalfelden: {
    label: "Jazz Saalfelden",
    fileKey: "pqADYBpgn15j1VGCQQ9ylw", // Jazz Saalfelden
    outDir: "../output/brand/jazzsaalfelden",
    siteSlugs: ["jazzsaalfelden"],
    fonts: {
      "--font-text": "Martel",
      "--font-display": "Nicotine",
    },
  },
  "stadtmarketing-saalfelden": {
    label: "Stadtmarketing Saalfelden",
    fileKey: "x4QaKv1OmLaRqoLemcYYMN", // Stadtmarketing Saalfelden
    outDir: "../output/brand/stadtmarketing-saalfelden",
    siteSlugs: ["stadtmarketing-saalfelden"],
    fonts: {
      "--font-text": "Ubuntu",
      "--font-display": "Ubuntu",
    },
  },

};

/**
 * Layout-Layer (Ebene 2) - liegt gemaess der Vorlage unter layout/styles/,
 * NICHT unter brand/<marke>/ (siehe quellen/_projekt/briefs/SCSS Structure/layout/).
 * Als Quelle fuer die Token-*Namen* wird die Basisfile-Marke unten verwendet
 * (source of truth fuer Struktur/Namen, siehe Token-Namensstandard SS1.6).
 *
 * `textstylesOutFile` liegt ebenfalls unter layout/styles/modules/ (analog
 * zur Vorlage `_textstyles.scss`) und wird von bin/generate-textstyles.js in
 * EINEM Lauf fuer ALLE Marken gemeinsam erzeugt (siehe
 * lib/textstyle-writer.js buildMultibrandTextstylesFile()). Wo sich
 * Font-Funktion/-Gewicht/-Schnitt zwischen Marken unterscheiden, werden
 * @container style(--project-site: ...)-Weichen ueber das projektseitige
 * Mixin `mixins.isInSite-whitelist/-blacklist` erzeugt (siehe
 * frontend-wiki/tokens-pipeline.md, Abschnitt "Textstil-Mixins -
 * Multi-Brand-Weichen"). Die dafuer noetigen project-site-Werte stehen je
 * Marke oben unter `siteSlugs`.
 */
module.exports.layout = {
  sourceOfTruthBrand: "hol",
  outFile: "../output/layout/styles/CSSCustomProps.scss",
  textstylesOutFile: "../output/layout/styles/modules/_textstyles.generated.scss",
  // Nur die @mixin colorMode-highlight()-Definition (Token-Liste generiert,
  // siehe lib/layout-writer.js buildColorModeHighlightFile()) - wird NICHT
  // automatisch in modules/_mixins.scss eingefuegt (die restlichen Mixins
  // dort bleiben handgeschrieben), sondern separat abgelegt und muss manuell
  // hineinkopiert werden. Siehe frontend-wiki/scss-mixin-library.md.
  colorModeHighlightOutFile: "../output/layout/styles/modules/_colorMode-highlight.generated.scss",
};
