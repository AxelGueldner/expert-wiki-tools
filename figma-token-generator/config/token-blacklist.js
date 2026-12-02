/**
 * config/token-blacklist.js
 *
 * Token-Pfad-Muster, die NICHT als CSS Custom Properties exportiert werden
 * sollen - unabhaengig von Marke, da rein organisatorische Figma-Gruppen
 * ohne Entsprechung im Frontend (siehe frontend-wiki/tokens-pipeline.md,
 * Abschnitt "Blacklist").
 *
 * Muster werden gegen den SEMANTISCHEN Pfad geprueft (Figma-Name OHNE den
 * Collection-Praefix, z.B. "gap/h-grid/full" statt "size/map/gap/h-grid/full").
 * "*" ist ein Wildcard fuer "eine beliebige Zeichenfolge" (auch ueber "/"
 * hinweg) - ein Muster wie "gap/h-grid/*" trifft also jedes Token UNTER der
 * h-grid-Gruppe, aber nicht die Gruppe "h-grid" selbst als exaktes Token.
 */

module.exports = [
  // h-grid ist eine reine Figma-Positionierungshilfe fuer die horizontalen
  // Grid-Spaltenbreiten - im Frontend wird das Grid direkt ueber das
  // CSS-Gridsystem umgesetzt, nicht ueber eigene Tokens je Spaltenbreite.
  "gap/h-grid/*",
];
