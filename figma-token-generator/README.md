# figma-token-generator

Generiert CSS Custom Properties (Brand-Layer + Layout-Layer) aus Figma
Design-Tokens. Vollstaendige Architektur-Spezifikation:
`frontend-wiki/tokens-pipeline.md` im Projekt-Wiki (dieses Tool ist die
Referenzimplementierung dazu).

**Kopieren:** Dieser gesamte Ordner ist so gebaut, dass er 1:1 in ein
Frontend-Repo kopiert werden kann (keine externen npm-Dependencies, nur
Node.js >= 18 Bordmittel: `fetch`, `fs`, `path`). Nach dem Kopieren:
`config/brands.js` auf die echten Output-Pfade (`outDir`, `layout.outFile`)
im Zielprojekt anpassen.

## Zwei Wege, an die Figma-Daten zu kommen

### A) Direkt per Figma REST API (`bin/fetch.js`)

Erfordert einen **Figma Enterprise-Plan** (die Variables REST API
`GET /v1/files/:file_key/variables/local` ist planbeschraenkt) und ein
Personal Access Token mit `file_variables:read`-Scope:

```bash
export FIGMA_ACCESS_TOKEN=figd_xxx
npm run fetch -- --brand <marke-a>
npm run generate -- --brand <marke-a>
npm run generate:layout
npm run fetch -- --brand <marke-b>
npm run generate -- --brand <marke-b>
npm run fetch -- --brand <marke-c>
npm run generate -- --brand <marke-c>
npm run generate:textstyles
```

`generate:textstyles` (ohne `--brand`) liest **immer alle** in `config/brands.js`
hinterlegten Marken gemeinsam ein und erzeugt EINE gemeinsame Ausgabedatei mit
Multi-Brand-Weichen (siehe unten) — dafuer muessen vorher alle
`raw/<brand>.json` vorliegen (Brand-CSS pro Marke unabhaengig davon einzeln
generierbar).

### B) Ueber die Figma Desktop Bridge / figma-console-mcp (planunabhaengig)

Falls kein Enterprise-Plan vorliegt: Variablen ueber `figma_get_variables`
(figma-console-mcp) als JSON exportieren, unter `raw/<brand>.json` ablegen
und `bin/fetch.js` ueberspringen:

```bash
# je Marke eine raw/<brand>.json manuell mit dem MCP-Export befuellen, dann:
npm run generate -- --brand <marke-a> --in ./raw/<marke-a>.json
npm run generate -- --brand <marke-b> --in ./raw/<marke-b>.json
npm run generate -- --brand <marke-c> --in ./raw/<marke-c>.json
npm run generate:layout -- --in ./raw/<marke-a>.json
npm run generate:textstyles
```

`lib/normalize.js` akzeptiert beide Rohformate (native Figma-REST-Antwort
und figma-console-mcp-Export) transparent.

## Was wird generiert?

| Datei | Inhalt |
|---|---|
| `<outDir>/CSSCustomProps.css` | Root: `@import` der fuenf Teildateien + Font-Family-Zuordnung (aus `config/brands.js`, nicht aus Figma) |
| `<outDir>/CSSCustomProps/color.base.css` | `color/base` — flach, RGB |
| `<outDir>/CSSCustomProps/color.map.css` | `color/map` — pro Mode (`light`/`dark`/`highlight`) eine Property |
| `<outDir>/CSSCustomProps/size.base.css` | `size/base` — Basiswerte (`dimension/base`, `typo/base`) |
| `<outDir>/CSSCustomProps/fontstyle.map.css` | `fontstyle/map` — Gewicht/Schnitt je Textstil-Mixin und Mode (`default`/`highlight`/`info`); wird von den generierten Textstil-Mixins als Sass-Default referenziert (siehe unten) |
| `<outDir>/CSSCustomProps/size.map.css` | `size/map` — Gap/Padding/Fontsize pro Mode (`sd`/`ld`) eine Property; Lineheight dagegen EIN einzelner Wert ohne sd/ld-Suffix (siehe unten) |
| `<layout.outFile>` | Markenunabhaengiger Merge-Layer. `color/map`: `light`/`dark` via native `light-dark()` in `:root` + der `--localColorScheme: false;`-Guard (fuer das Highlight-Mixin, siehe naechste Zeile); `size/map` ruft fuer Gap/Padding/Fontsize `mod.easy-clampMe()` + `mod.mixins-size-map-dimension()`/`mod.mixins-size-map-typo()` auf; Lineheight wird NICHT gemerged (bereits final aus dem Brand-Layer) |
| `<layout.colorModeHighlightOutFile>` | NUR die `@mixin colorMode-highlight()`-Definition (Token-Liste aus `color/map` generiert) — muss manuell in `modules/_mixins.scss` eingefuegt/ersetzt werden, siehe unten |
| `<layout.textstylesOutFile>` | `bin/generate-textstyles.js` — generische Basis (`config/textstyle-base.scss`, 1:1 uebernommen) + ein `@mixin` je `fontstyle/map`-Token (siehe unten) |

`fontstyle/base` wird **nicht** als eigene Datei generiert (reine Primitive,
wird nur aufgeloest) — siehe Abschnitt "Fontstyle" in
`frontend-wiki/tokens-pipeline.md`. `fontstyle/map` wird seit der
Custom-Property-Umstellung pro Marke als `fontstyle.map.css` exportiert.

## Textstil-Mixins (`bin/generate-textstyles.js`)

Erzeugt aus `config/textstyle-base.scss` (generische Helper-Funktionen **+ zwei gleichnamige Mixins** `font-text()`/`font-display()`, 1:1 unveraendert uebernommen — hier manuell pflegen) + einem `@mixin` je `fontstyle/map`-Token (z.B. `default/copy/default`) — standardmaessig fuer **alle Marken gemeinsam in einer Datei** (siehe "Multi-Brand-Weichen" unten):

```scss
@use "imx-easy-mixins/scss" as easy;
@use "mixins" as mixins;

@function _font-generic($weight, $style, $size, $lineHeight, $fontFamily) { ... }
@function font-text($weight, $style, $size, $lineHeight) { ... }
@function font-display($weight, $style, $size, $lineHeight) { ... }
@function font-icomoon($size, $lineHeight) { ... }

// Mixins (NICHT die gleichnamigen Funktionen oben!) - kapseln markenspezifisches
// Verhalten, das der Generator selbst nicht kennen muss (siehe unten):
@mixin font-text($weight, $style, $size, $lineHeight) {
  font: font-text($weight, $style, $size, $lineHeight);
}
@mixin font-display($weight, $style, $size, $lineHeight) {
  @include mixins.isInSite-blacklist(<site-x>) {
    font: font-display($weight, $style, $size, $lineHeight);
  }
  @include mixins.isInSite-whitelist(<site-x>) {
    font: font-display(400, normal, $size, $lineHeight); // Display-Schrift dieser Marke liegt nur in 400 vor - kein Faux-Bold
  }
}

// highlight: copy-default(var(--fontstyle-map-highlight-copy-default-weight, 500), var(--fontstyle-map-highlight-copy-default-style, normal))
// info: copy-default(var(--fontstyle-map-info-copy-default-weight, 400), var(--fontstyle-map-info-copy-default-style, italic))
@mixin copy-default($fontWidth: var(--fontstyle-map-default-copy-default-weight, 400), $fontStyle: var(--fontstyle-map-default-copy-default-style, normal)) {
  @include font-text($fontWidth, $fontStyle, var(--size-map-article-copy-default-fontsize), var(--size-map-article-copy-default-lineheight));
}
```

**Ableitungsregeln:**
- Der obere Teil (Helper-Funktionen + Mixins) kommt unveraendert aus `config/textstyle-base.scss` — diese Datei manuell pflegen (z.B. bei neuen Helper-Funktionen oder weiterer Marken-Logik), nicht die generierte Ausgabedatei.
- Mixin-Name = `fontstyle/map`-Pfad ohne `default/`-Praefix, `/` durch `-` ersetzt (`title/h1` -> `title-h1`).
- `$fontWidth`/`$fontStyle`-Defaults = `var(--fontstyle-map-default-<mixin>-weight|-style, <Fallback>)` aus der marken-eigenen `fontstyle.map.css`. Der Fallback ist Gewicht/Schnitt des `default`-Mode-Werts der Source-of-Truth-Marke (aufgeloest bis zur `fontstyle/base`-Primitive, z.B. `<Family>/900` -> Weight 900, kein Italic) und greift nur, wenn die Custom Property zur Laufzeit fehlt.
- `font-text()` vs. `font-display()` wird automatisch gewaehlt, indem die Font-Familie der Primitive gegen `config/brands.js` -> `fonts` **je Marke** abgeglichen wird.
- **Aufruf per `@include`, nicht `font: ...()`** (Entscheidung 19.09.2026, siehe unten): Die generierten Textstil-Mixins rufen die gleichnamigen **Mixins** aus `config/textstyle-base.scss` auf (`@include font-display(...)`), nicht direkt die Funktionen. Dadurch greift markenspezifisches Verhalten (z.B. ein fuer eine Marke erzwungenes Gewicht 400 bei `font-display`) automatisch, ohne dass der Generator selbst etwas davon wissen muss.
- Fontsize/Lineheight-Custom-Properties werden ueber die Namenskonvention `article/<gleicher-pfad>/fontsize|lineheight` in `size/map` gesucht (z.B. `default/title/h1` -> `article/title/h1/fontsize`). Fehlt das Paar bei EINER Marke, wird das Mixin fuer ALLE Marken uebersprungen und auf der Konsole gemeldet (Marken-Sets sollten nach einem Struktur-Abgleich deckungsgleich sein).
- Kommentarzeilen ueber jedem Mixin zeigen die Aufruf-Parameter fuer die uebrigen Modes (`highlight`, `info`) als Kopiervorlage fuer Call-Sites, die den Textstil ueberschreiben wollen.

**Bewusste Grenzen:** Nur die `@include font-text(...)`/`@include font-display(...)`-Zeile wird generiert. Zusaetzliche CSS-Eigenschaften wie `text-transform: uppercase;` (siehe `title-h1` im Vorlagenbeispiel — inkl. Faelle, wo sich das zwischen Marken unterscheidet, z.B. `text-transform` bei `title-h2`) sind nicht aus Figma ableitbar und bleiben Aufgabe des handgeschriebenen `_textstyles.scss`.

### Multi-Brand-Weichen (`@container style(--project-site: ...)`)

Da alle Portale auf einer gemeinsamen Codebasis laufen, muss `_textstyles.generated.scss` **alle Marken in einer Datei** abbilden. Nutzen alle Marken dieselbe Font-**Funktion** (`font-text` vs. `font-display` — Gewicht/Schnitt spielen dabei bewusst keine Rolle, siehe Gruppierungslogik unten), wird ein schlichtes Mixin ohne Weiche auf dieser Ebene erzeugt (z.B. `copy-default`: alle Marken `font-text()`; `title-h1`: alle Marken `font-display()`, auch wenn das Gewicht bei einzelnen Marken abweicht — das loest sich ueber die marken-eigene `fontstyle.map.css`, siehe Gruppierungslogik unten). Unterscheidet sich die Funktion selbst zwischen Marken, wird pro Mixin zusaetzlich eine Weiche ueber das **projektseitige** (nicht generierte) Mixin `mixins.isInSite-whitelist`/`-blacklist` erzeugt, das auf `@container style(--project-site: <slug>)` prueft:

```scss
@mixin title-h3($fontWidth: var(--fontstyle-map-default-title-h3-weight, 700), $fontStyle: var(--fontstyle-map-default-title-h3-style, normal)) {
  @include mixins.isInSite-blacklist(<site-x>) {
    @include font-display($fontWidth, $fontStyle, var(--size-map-article-title-h3-fontsize), var(--size-map-article-title-h3-lineheight));
  }
  @include mixins.isInSite-whitelist(<site-x>) {
    @include font-text($fontWidth, $fontStyle, var(--size-map-article-title-h3-fontsize), var(--size-map-article-title-h3-lineheight));
  }
}
```

**Gruppierungslogik (vereinfacht, Entscheidung 04.09.2026):** Marken werden pro Mixin NUR nach der Font-**Funktion** (`font-text` vs. `font-display`) gruppiert — reine Gewichts-/Schnitt-Unterschiede innerhalb derselben Funktion lösen **keine** Weiche aus (z.B. `title-h1`: mehrere Marken nutzen `font-display` mit Gewicht 900, eine weitere ebenfalls `font-display`, aber mit Gewicht 400 — da die Funktion identisch ist, entsteht ein schlichtes Mixin ohne `@container`, `$fontWidth`/`$fontStyle` werden wie gewohnt durchgereicht. Der Sass-Default ist seit der Custom-Property-Umstellung keine markenuebergreifende Literalkonstante mehr, sondern `var(--fontstyle-map-default-<mixin>-weight|-style, <Fallback>)` — jede Marke bringt ihren eigenen Wert ueber ihre `fontstyle.map.css` mit, die CSS-Kaskade loest den Unterschied auf. Fuehrt ein `fontstyle/map`-Token in einem Mode auf keine aufloesbare `fontstyle/base`-Primitive, wird es uebersprungen und auf der Konsole als `WARNUNG - fehlende fontstyle/map Werte` gemeldet). Die **größte** Funktions-Gruppe wird zur Default-/`isInSite-blacklist`-Gruppe, jede kleinere Gruppe bekommt einen eigenen `isInSite-whitelist`-Block — in **allen** Zweigen wird `$fontWidth`/`$fontStyle` unverändert durchgereicht (kein Literalwert-Sonderfall mehr).

`--project-site`-Werte je Marke stehen in `config/brands.js` unter `siteSlugs` (ein Array, weil mehrere Frontend-Sites dasselbe CD teilen koennen, aber eigene `--project-site`-Werte haben — sie werden dann als EINE Gruppe behandelt). Mehrere Standorte innerhalb einer Gruppe werden als Sass-Leerzeichenliste an `isInSite-whitelist`/`-blacklist` übergeben (`isInSite-whitelist(<site-x> <site-y>)`, nicht komma-getrennt). Das Mixin `isInSite-whitelist`/`-blacklist` selbst wird **nicht** generiert — es muss projektseitig unter `modules/mixins.scss` vorhanden sein (siehe Abschnitt "Voraussetzungen im Zielprojekt").

**Einzelmarken-Debug-Ausgabe:** `node bin/generate-textstyles.js --brand <marke>` erzeugt weiterhin eine Ausgabe **ohne** Weichen fuer nur eine Marke (`output/brand/<marke>/_textstyles.debug.scss`) — nuetzlich zum schnellen Vergleich, was eine einzelne Marke fuer sich isoliert ergeben wuerde, aber **nicht** die produktive Datei.

## Lineheight — EIN Verhältnis (SD als Master), kein sd/ld-Clamp

Figma kann Lineheight-Variablen nur als absolute Zahl speichern — konzeptionell handelt es sich aber immer um einen Prozentsatz/em-Faktor relativ zur zugehoerigen Fontsize (z.B. `article/title/h3` sd: Fontsize 26px, Lineheight 31px = 119 % bzw. `1.19`). Der Generator rechnet das automatisch zurueck und behandelt Lineheight bewusst **anders** als alle anderen `size/map`-Tokens:

- Zu jedem `.../lineheight`-Token wird das passende `.../fontsize`-Token gesucht — erst exakt gleicher Pfad, sonst Segment fuer Segment nach oben wandernd (deckt z.B. Listenelemente ohne eigenes Fontsize-Token ab, die die Fontsize der uebergeordneten Copy-Familie mitverwenden).
- Das Verhaeltnis wird **nur einmal berechnet**, aus dem `sd`-Wert als Master (Entscheidung 03.09.2026) — **nicht** getrennt fuer `sd` und `ld`. Grund: Die Fontsize ist bereits fluid per `clamp()`, eine zusaetzlich unterschiedliche sd/ld-Lineheight wuerde (a) nur zu Rundungsdrift durch die ganzzahligen Figma-Rohwerte fuehren (z.B. `1.92` vs. `1.93` fuer denselben eigentlichen Textstil, ohne inhaltliche Bedeutung) und (b) im ungluecklichen Fall zu einem **ungueltigen `clamp()`** fuehren, wenn der sd-Wert zufaellig groesser als der ld-Wert waere (`clamp(18px, ..., 15px)` — CSS-seitig fehlerhaft).
- Ausgabe daher als **ein einzelnes Token ohne `-sd`/`-ld`-Suffix**, z.B. `--size-map-article-title-h3-lineheight: 1.19;` (statt zwei getrennten Properties). Der Layout-Layer fasst dieses Token **nicht** zusammen (kein `easy-clampMe()`) — es ist bereits final, direkt aus dem Brand-Layer nutzbar.
- Falls kein passendes Fontsize-Token gefunden wird, bleibt der `sd`-Rohwert unveraendert (Konsolenwarnung `Lineheight-Verhaeltnis nicht berechenbar`) statt eines falschen Werts.

## Highlight-Colormode (`@mixin colorMode-highlight`)

`bin/generate-layout.js` schreibt neben `CSSCustomProps.scss` zusaetzlich `layout.colorModeHighlightOutFile` — eine kleine, eigenstaendige Datei, die **nur** die `@mixin colorMode-highlight($from, $to)`-Definition enthaelt:

```scss
@mixin colorMode-highlight($from: false, $to: false) {
  @include scopeHelper($from, $to) {
    @container style(--localColorScheme: false) {
      * {
        --localColorScheme: true;

        --color-map-default-title: var(--color-map-default-title-highlight);
        --color-map-default-text: var(--color-map-default-text-highlight);
        /* ... eine Zeile je color/map-Token ... */
      }
    }
  }
}
```

**Hintergrund:** Der urspruenglich dokumentierte Ansatz — `highlight` per `[data-color-scheme=highlight]`-Attribut-Selektor zu ueberschreiben — wurde verworfen (19.09.2026): Der Selektor ueberschrieb die per `light-dark()` zugewiesenen Werte dauerhaft ab diesem Punkt im DOM, wodurch tiefer verschachtelte Komponenten keinen Zugriff mehr auf die echten Light-/Dark-Werte hatten. Die neue, produktive Loesung ist dieses Mixin: `@scope`/`@container style()`-basiert (`scopeHelper()`, handgeschrieben), mit einem `--localColorScheme`-Guard gegen doppelte Anwendung bei Verschachtelung.

**Was wird generiert, was bleibt handgeschrieben?** NUR die Token-Liste innerhalb des Mixins ist generiert (das war zuvor eine manuell zu pflegende Liste, die bei jedem neuen `color/map`-Token vergessen werden konnte). `scopeHelper()` und die `@container`-Guard-Logik selbst sind unveraendert handgeschrieben in `modules/_mixins.scss`. Die generierte Datei wird **nicht automatisch** in `modules/_mixins.scss` eingefuegt — sie muss manuell dort hineinkopiert/das bestehende Mixin ersetzt werden, damit Aenderungen an `_mixins.scss` (z.B. an `scopeHelper()`) nicht versehentlich ueberschrieben werden. Vollstaendig dokumentiert in [frontend-wiki/scss-mixin-library.md](../../Home%20of%20L%C3%A4ssig%20-%20Wiki%202.0/frontend-wiki/scss-mixin-library.md).

## Blacklist — Tokens ohne Frontend-Entsprechung

`config/token-blacklist.js` enthält Glob-Muster (`*` = beliebige Zeichenfolge)
für Token-Pfade, die **nie** als CSS Custom Property exportiert werden sollen —
z.B. `gap/h-grid/*`, weil `h-grid` eine reine Figma-Positionierungshilfe für
die horizontalen Grid-Spaltenbreiten ist und im Frontend direkt über das
CSS-Gridsystem umgesetzt wird. Die Muster gelten fuer alle vier Collections
und werden gegen den *semantischen* Pfad geprüft (ohne Collection-Präfix,
z.B. `gap/h-grid/full`). Betroffene Tokens werden übersprungen und auf der
Konsole gemeldet (`Uebersprungen (Blacklist, ...)`), sowohl in den
Brand-CSS-Dateien als auch im Layout-Layer.

## Voraussetzungen im Zielprojekt

Die generierten Dateien rufen SCSS-Mixins auf, die **nicht** Teil dieses
Tools sind und im Projekt bereits unter `modules/modules` (siehe `@use`-Zeile
in `CSSCustomProps.scss`) vorhanden sein muessen:

- `mod.easy-clampMe(min, max)`
- `mod.mixins-size-map-dimension(rawValue)`
- `mod.mixins-size-map-typo(rawValue)`

`color/map` (light/dark/highlight) benoetigt kein Mixin fuer `light`/`dark`
(native `light-dark()`). Fuer `highlight` wird `mixins.colorMode-highlight()`
benoetigt (siehe Abschnitt oben) — dessen Koerper (`scopeHelper()`,
`@container`-Guard) muss im Projekt vorhanden sein, nur die Token-Liste
darin wird generiert.

## Generator-Prinzip

Volle Neugenerierung bei jedem Lauf, kein inkrementelles Merging — die
Ausgabedateien sind reine Build-Artefakte und sollten in `.gitignore` bzw.
im Build-Schritt landen, nicht von Hand editiert werden.

## Status / offene Punkte

- Enterprise-Plan-Verfuegbarkeit fuer Weg A ungeklaert — bis dahin Weg B nutzen.
- Multi-Brand-Weichen fuer Textstile sind seit 04.09.2026 automatisiert (siehe
  Abschnitt "Multi-Brand-Weichen") — offen bleibt nur der Sonderfall, dass sich
  Default-Gewicht/-Schnitt UND Font-Funktion gleichzeitig unterscheiden
  (Literalwerte statt Aufrufer-Override, siehe `// HINWEIS`-Kommentar im
  generierten Code); vom Team pruefen, ob das je Fall akzeptabel ist.
