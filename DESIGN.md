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

Seit Version 3.2 arbeitet die App mit **Schwarztönen statt Türkis**: Tinte auf Schwarz, leicht warm gebrochen, damit sie nicht blaustichig wirkt. Farbe kommt nur noch dort vor, wo sie etwas bedeutet:

- **Rot** steht für die Marke und echte Warnungen.
- **Grün** steht für Zugänge.
- **Gelb** steht für geschätzte Werte.

Aktionen (Plus-Knopf, „Sichern“, aktive Navigation) sind gebrochenes Weiß auf Schwarz bzw. im hellen Thema Schwarz auf Weiß.

Die Farben sind als Tokens in `app.css` unter `:root` hinterlegt.

| Token | Dunkel (Standard) | Hell | Rolle |
|---|---|---|---|
| `--grund` | #0B0B0B | #F1F0ED | Hintergrund |
| `--flaeche` | #151515 | #FFFFFF | Karten, Leisten |
| `--flaeche-2` | #1F1F1F | #F6F5F2 | Felder, Kacheln |
| `--linie` | #2E2E2E | #DCDAD5 | Trennlinien |
| `--text` | #F2F1EE | #111111 | Text |
| `--text-2` | #C4C2BD | #45433F | Nebentext |
| `--akzent` | #F2F1EE | #111111 | Aktion, Wasserlinie, Fokus |
| `--wasser` | #444240 | #D4D2CD | Wasserfüllung (Graphit) |
| `--band` | #6B6863 | #8E8B85 | Band Monatsausgaben |
| `--marke` | #F2645F | #C42F2A | nur Mindestbestand und echte Warnungen |
| `--pos` | #86D39A | #1D7A3D | Zugänge |
| `--schaetz` | #F2C94C | #7A5600 | geschätzte Werte (gelb) |

Geprüfte Kontraste:
- Text und Nebentext auf allen Flächen mindestens 8:1 (Wasserfüllung: Nebentext mindestens 5:1).
- Marke auf Wasser mindestens 3,2:1.

Der Punkt „Laut Plan heute“ in der Legende hat zusätzlich einen feinen Rand, damit er nicht nur über die Füllfarbe erkennbar ist.

Die Standardansicht ist dunkel: Die App wird meist abends auf dem Sofa angesehen. Wählbar sind außerdem „Hell“ und „Wie System“. Das Logo bleibt in seiner Form und übernimmt die Aktionsfarbe. Die App-Icons auf dem Homescreen bleiben unverändert.

## Schrift

- **Barlow** (OFL, liegt selbst gehostet in `fonts/`) in den Schnitten 400, 500 und 600. Die Schrift hat die Anmutung von DIN-Beschilderung und passt damit zur Messlatte.
- Zahlen werden immer mit `font-variant-numeric: tabular-nums` gesetzt.
- Stufen: 13 / 15 / 17 / 22 / 40 px, nur die Diagrammbeschriftung 11 px. Die große Zahl erscheint nur einmal pro Ansicht.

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

## Verbund

Kalender und Startseite kennzeichnen Personen mit Farben (Peter blau, Jana grün, Kinder gelb, Familie violett, Geburtstag pink); Regel im Kalender-Repo, `DESIGN.md`. Diese Farben gelten nur dort. In Real Cash bleibt Grün = Zugang, Gelb = geschätzt, Rot = Marke/Warnung.
