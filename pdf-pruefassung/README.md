# pdf-pruefassung

Erzeugt aus einem großen PDF eine **Prüffassung**: klein genug, um sie neben den Synthesen zu versionieren, gut genug, um jede daraus abgeleitete Behauptung zu überprüfen.

## Wozu

Rohquellen im `quellen/briefs/` eines Wikis sind oft hochauflösende Exporte — dreistellige Megabyte sind keine Seltenheit. Sie zu löschen wäre falsch: Synthesen sind Interpretationen, und die Herkunftsangabe „Quelle" in einer `design-rules.md` ist nur so lange überprüfbar, wie die Quelle existiert. Ein Ingest wird außerdem besser, wenn das System besser wird — ohne Original kann man nicht nachziehen.

Die Prüffassung löst den Zielkonflikt: Sie bleibt lesbar und zitierbar, ist aber repo-tauglich. **Sie ist kein Archiv.** Die Originaldatei in Originalauflösung bleibt beim Auftraggeber.

## Verwendung

```bash
# Erst ansehen, woher die Größe kommt
python3 pruefassung.py --info quelle.pdf

# Dann umrechnen
python3 pruefassung.py quelle.pdf prueffassung.pdf

# Mit anderen Vorgaben
python3 pruefassung.py quelle.pdf ziel.pdf --maxpx 1800 --quality 80
```

Benötigt `pikepdf` und `Pillow`.

## Was es tut — und was nicht

**Die Textebene bleibt erhalten.** Gerastert wird nichts; Text und Vektorgrafik werden weiterhin scharf gezeichnet. Verkleinert werden ausschließlich eingebettete Rasterbilder.

**Unangetastet bleiben:**

- Strichmasken (`/ImageMask`) und Ein-Bit-Bilder — sonst werden Linien, Icons und Piktogramme matschig
- Bilder unter 50.000 Pixeln Fläche — das sind Logos und Icons, keine Fotos
- Transparenzmasken (`/SMask`) werden mitgenommen, sonst fallen freigestellte Elemente auf eine schwarze Fläche

## Zwei Fallstricke

**Nur auf die Auflösung zu schauen, reicht nicht.** Der häufigste Grund für riesige PDFs ist nicht die Pixelzahl, sondern dass Fotos **verlustfrei** (FlateDecode) statt als JPEG abgelegt sind. Ein Foto mit 1500 × 1100 px kostet so drei bis vier Megabyte statt zweihundert Kilobyte. Ein erster Durchgang, der nur zu große Bilder umrechnet, lässt genau diese liegen und wirkt wirkungslos. `--info` macht den Fall sichtbar.

**Ergebnis gegenlesen, nicht nur die Dateigröße prüfen.** Entscheidend ist, ob die Prüffassung noch trägt: Sind Do-/Don't-Beispiele weiterhin beurteilbar, sind Farbflächen und Freiraumskizzen erkennbar? Wenn nicht, `--maxpx` und `--quality` erhöhen. Ein typischer Lauf eines bildlastigen Markenhandbuchs liegt bei etwa 7 % der Ausgangsgröße.

## Pflicht zur Kennzeichnung

Die Prüffassung ist ein **abgeleitetes Artefakt**. Sie darf das Original nicht stillschweigend unter gleichem Namen ersetzen — sonst hält sie später jemand für das, was der Auftraggeber geliefert hat. Im Frontmatter der zugehörigen Synthese gehören Originalgröße, Datum der Umrechnung und die verwendeten Parameter vermerkt.

## Alternative

Wo **Ghostscript** verfügbar ist, leistet `gs -dPDFSETTINGS=/ebook` dasselbe und mehr. Dieses Skript existiert für Umgebungen ohne `gs` und bringt mit `--info` eine Diagnose mit, die Ghostscript nicht hat.
