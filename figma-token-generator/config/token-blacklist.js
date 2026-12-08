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
  //
  // Zwei Muster, weil die Namensstruktur umgestellt wird: "gap/h-grid/*" ist
  // die alte Form (h-grid als Property, Pfad endet auf der Stufe), "h-grid/*"
  // die neue gemaess Namensstandard (h-grid als Familie, Pfad endet auf einem
  // Glossar-Property, z.B. "h-grid/full/width"). Beide stehen hier, damit die
  // Umbenennung in Figma keinen abgestimmten Stichtag braucht - solange noch
  // nicht alle Marken umgestellt sind, greifen beide. Das alte Muster kann
  // entfallen, sobald keine Marke mehr die Form "gap/h-grid/*" fuehrt.
  "gap/h-grid/*",
  "h-grid/*",
];
