# Real Cash – Gestaltung

Modus: **Operate**. Die App wird für eine Aufgabe geöffnet: kurz nachsehen, ob genug Geld auf dem Konto ist, und den Plan pflegen. Die Gestaltung steht hinter dieser Aufgabe zurück.

## Welt: Pegelstand

Ein Pegel am Seeufer: eine Messlatte mit Strichen, der Wasserstand und eine rote Hochwassermarke. Übertragen auf das Konto:

- **Wasserstand** ist der geplante Kontostand heute.
- **Die rote Marke** ist der Mindestbestand. Darunter wird eine Zahlung der nächsten zwölf Monate nicht gedeckt.
- **Das dunkle Band** unten zeigt das Minimum für die Monatsausgaben.

Aus der Welt werden nur Farbe, Schrift, Dichte und eine Signatur übernommen. Bedienelemente bleiben Standard.

## Signatur

1. **Pegel auf „Heute“**: eine senkrechte Messlatte mit Wasser, roter Marke und Band, neben der einen Zahl „heute mindestens“.
2. **Jahreskurve im Kalender**: die Kurve als Wasserlinie mit Füllung bis zur Nulllinie, dazu Markierungen für Heute und den Tiefpunkt.

Sonst gibt es keine Dekoration.

## Farben

Die Farben sind als Tokens in `app.css` unter `:root` hinterlegt.

| Token | Dunkel (Standard) | Hell | Rolle |
|---|---|---|---|
| `--grund` | #0B1D24 | #EDF2F1 | Hintergrund |
| `--flaeche` | #11272F | #FFFFFF | Karten, Leisten |
| `--flaeche-2` | #183541 | #F3F7F6 | Felder, gedrückte Segmente |
| `--linie` | #25444F | #D3DEDD | Trennlinien |
| `--text` | #E8F1F1 | #0E2329 | Text |
| `--text-2` | #A3BBC0 | #48636A | Nebentext |
| `--akzent` | #5CC8CE | #0D6B77 | Aktion, Wasserlinie |
| `--wasser` | #1C5263 | #BFDFE3 | Wasserfüllung |
| `--marke` | #F2645F | #C42F2A | nur Mindestbestand und echte Warnungen |
| `--pos` | #7FD8B2 | #17704D | Zugänge |
| `--schaetz` | #F2C94C | #7A5600 | geschätzte Werte (gelb) |

Die Standardansicht ist dunkel: Die App wird meist abends auf dem Sofa angesehen. Wählbar sind außerdem „Hell“ und „Wie System“.

## Schrift

- **Barlow** (OFL, liegt selbst gehostet in `fonts/`) in den Schnitten 400, 500 und 600. Die Schrift hat die Anmutung von DIN-Beschilderung und passt damit zur Messlatte.
- Zahlen werden immer mit `font-variant-numeric: tabular-nums` gesetzt.
- Stufen: 13 / 15 / 17 / 22 / 40 px. Die große Zahl erscheint nur einmal pro Ansicht.

## Bedienung

- Alles Bedienbare liegt unten in Daumenreichweite:
  - eine Navigationsleiste mit 5 Bereichen: Heute · Plan · Kalender · Vermögen · Mehr;
  - darüber eine Werkzeugleiste für Plan und Kalender;
  - der Plus-Knopf rechts unten.
- Oben steht nur ein Titel, der nicht bedienbar ist.
- Blätter (Formulare) kommen von unten. Der Titel steht oben, die Aktionen Abbrechen und Sichern unten.
- Wischen wechselt den Bereich, außer am Bildschirmrand, auf Diagrammen und in Feldern.
- Details sind eingeklappt. Pro Bereich ist ein Ding sofort sichtbar.

## Bewegung

- Bewegung nur bei Blatt öffnen/schließen und Bereichswechsel: 200 ms, ease-out.
- Bei `prefers-reduced-motion` gibt es keine Bewegung.

## Nicht

- keine Emoji oder Unicode-Zeichen als Icons (eigene SVG, Strichstärke 1,75);
- kein Verlaufstext, keine Glas-Effekte, keine farbigen Seitenstreifen an Karten;
- keine Eyebrow-Labels über Überschriften;
- Rot nur für die Marke und echte Warnungen.
