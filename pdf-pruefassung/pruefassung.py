#!/usr/bin/env python3
"""
Erzeugt aus einem grossen PDF eine Pruefassung: klein genug fuer ein Repo,
gut genug, um jede daraus abgeleitete Behauptung zu ueberpruefen.

Die Textebene bleibt erhalten - gerastert wird nichts. Verkleinert werden
ausschliesslich eingebettete Rasterbilder.

Aufruf:
    python3 pruefassung.py --info  quelle.pdf
    python3 pruefassung.py quelle.pdf ziel.pdf [--maxpx 1400] [--quality 72]

Benoetigt: pikepdf, Pillow.
Wo Ghostscript verfuegbar ist, tut `gs -dPDFSETTINGS=/ebook` dasselbe und mehr;
dieses Skript existiert fuer Umgebungen ohne gs.
"""
import argparse, io, sys

try:
    import pikepdf
    from PIL import Image
except ImportError as e:
    sys.exit(f"Fehlende Abhaengigkeit: {e.name}. Installieren mit: pip install pikepdf Pillow")

MIN_PIXEL_FUER_FOTO = 50_000   # darunter: Icon/Logo, nicht anfassen


def info(pfad):
    pdf = pikepdf.open(pfad)
    print(f"Seiten: {len(pdf.pages)}")
    streams = []
    for obj in pdf.objects:
        try:
            if isinstance(obj, pikepdf.Stream) and obj.get("/Subtype") == "/Image":
                streams.append((len(obj.read_raw_bytes()), int(obj.Width), int(obj.Height),
                                str(obj.get("/Filter", "")).strip("/")))
        except Exception:
            pass
    streams.sort(reverse=True)
    gesamt = sum(s[0] for s in streams)
    print(f"Bilder: {len(streams)}, zusammen {gesamt/1048576:.1f} MB")
    if streams:
        print("Groesste:")
        for d, w, h, f in streams[:8]:
            hinweis = "  <- verlustfrei gespeichert" if "Flate" in f and w*h > MIN_PIXEL_FUER_FOTO else ""
            print(f"  {d/1048576:7.2f} MB  {w}x{h:<6} {f}{hinweis}")
    print("\nHinweis: Grosse Dateien entstehen oft nicht durch hohe Aufloesung,")
    print("sondern durch Fotos, die verlustfrei (Flate) statt als JPEG abgelegt sind.")


def normalisieren(quelle, ziel, maxpx, qualitaet):
    pdf = pikepdf.open(quelle)
    um = unveraendert = fehler = 0

    for seite in pdf.pages:
        res = seite.get("/Resources")
        if res is None or "/XObject" not in res:
            continue
        for name, obj in list(res["/XObject"].items()):
            try:
                if obj.get("/Subtype") != "/Image":
                    continue
                # Strichmasken und Ein-Bit-Bilder nie umrechnen: Linien und Icons
                # werden sonst matschig.
                if obj.get("/ImageMask") or int(obj.get("/BitsPerComponent", 8)) < 8:
                    unveraendert += 1
                    continue

                w, h = int(obj.Width), int(obj.Height)
                filt = str(obj.get("/Filter", ""))
                zu_gross = max(w, h) > maxpx
                # Entscheidender Fall: moderate Aufloesung, aber verlustfrei
                # gespeichert. Nur auf die Pixelmasse zu schauen findet das nicht.
                verlustfreies_foto = "Flate" in filt and w * h > MIN_PIXEL_FUER_FOTO
                if not (zu_gross or verlustfreies_foto):
                    unveraendert += 1
                    continue

                bild = pikepdf.PdfImage(obj).as_pil_image()
                if bild.mode not in ("RGB", "L"):
                    bild = bild.convert("RGB")
                if zu_gross:
                    f = maxpx / max(w, h)
                    bild = bild.resize((max(1, int(w*f)), max(1, int(h*f))), Image.LANCZOS)

                puffer = io.BytesIO()
                bild.save(puffer, format="JPEG", quality=qualitaet, optimize=True)

                neu = pikepdf.Stream(pdf, puffer.getvalue())
                neu.Type = pikepdf.Name("/XObject")
                neu.Subtype = pikepdf.Name("/Image")
                neu.Width, neu.Height = bild.width, bild.height
                neu.ColorSpace = pikepdf.Name("/DeviceRGB" if bild.mode == "RGB" else "/DeviceGray")
                neu.BitsPerComponent = 8
                neu.Filter = pikepdf.Name("/DCTDecode")
                # Transparenz erhalten - sonst fallen freigestellte Elemente auf Schwarz.
                if "/SMask" in obj:
                    neu.SMask = obj.SMask
                res["/XObject"][name] = pdf.make_indirect(neu)
                um += 1
            except Exception:
                fehler += 1

    pdf.save(ziel, linearize=True)
    return um, unveraendert, fehler


def main():
    p = argparse.ArgumentParser(description="PDF-Pruefassung erzeugen (Textebene bleibt erhalten).")
    p.add_argument("quelle")
    p.add_argument("ziel", nargs="?")
    p.add_argument("--info", action="store_true", help="nur analysieren, nichts schreiben")
    p.add_argument("--maxpx", type=int, default=1400, help="laengste Bildkante in Pixeln (Standard 1400)")
    p.add_argument("--quality", type=int, default=72, help="JPEG-Qualitaet (Standard 72)")
    a = p.parse_args()

    if a.info:
        info(a.quelle); return
    if not a.ziel:
        p.error("ziel fehlt (oder --info verwenden)")

    import os
    vorher = os.path.getsize(a.quelle)
    um, unv, err = normalisieren(a.quelle, a.ziel, a.maxpx, a.quality)
    nachher = os.path.getsize(a.ziel)

    print(f"  umgerechnet: {um}   unveraendert gelassen: {unv}" + (f"   Fehler: {err}" if err else ""))
    print(f"  {vorher/1048576:.1f} MB  ->  {nachher/1048576:.1f} MB  "
          f"({100*nachher/vorher:.0f} % der Ausgangsgroesse)")
    print("\n  Pruefen: Ist die Ausgabe noch gut genug, um die Aussagen zu belegen,")
    print("  die aus der Quelle abgeleitet wurden? Wenn nein: --maxpx/--quality erhoehen.")
    print("  Die Pruefassung ist ein abgeleitetes Artefakt und als solche zu kennzeichnen.")


if __name__ == "__main__":
    main()
