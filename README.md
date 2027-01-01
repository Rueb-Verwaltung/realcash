# Finanzen (bis 01/2027 „Real Cash“)

Die App heißt seit C257 „Finanzen“. Unverändert „Real Cash“ heißen Adresse (`/realcash/`), Ordner, Dateien und die Rechengröße (frei verfügbarer Betrag im Monat).

Haushaltsplanung als Web-App für das Handy, abgeleitet aus der Excel „Real Cash“.

- **Heute:** wie viel heute mindestens auf dem Konto sein muss (Pegel), Real Cash pro Monat, nächste Zahlungen, Hinweise, Auswertung
- **Plan:** alle Zu- und Abgänge mit Suche, Filtern und Eingabemaske
- **Kalender:** Kontostand im Jahresverlauf je Konto, jahresübergreifend automatisch berechnet (nie unter 0 € in den nächsten fünf Jahren), Mindestbestand für jeden Tag, Rücklage für Jahresausgaben, echter Kontostand zum Vergleich
- **Vermögen:** Immobilien, Kredite, Bausparverträge, Depots; Werte als belegt oder geschätzt markiert
- **Mehr:** Planung, Darstellung, Excel-Export, Selbstauskunft, Sicherung

## Aufbau

| Datei | Inhalt |
|---|---|
| `kern.js` | alle Berechnungen (ohne Oberfläche) |
| `speicher.js` | Anmeldung bei Microsoft, Lesen/Schreiben im OneDrive, tägliche Sicherung vor dem ersten Speichern |
| `export.js` | Excel im Aufbau der ursprünglichen Tabelle |
| `selbstauskunft.js` | Selbstauskunft für Bank oder Vermieter |
| `ui.js`, `app.css` | Oberfläche; Gestaltung siehe `DESIGN.md` |

## Datenschutz

Dieses Repository enthält **nur Programmcode, keine Finanzdaten**.
Die Daten liegen als JSON-Datei im eigenen OneDrive und werden nach der Microsoft-Anmeldung
direkt vom Handy aus gelesen und geschrieben (Microsoft Graph). Kein anderer Server ist beteiligt.

Ohne eingetragene `clientId` in `config.js` läuft die App im Demo-Modus mit Beispieldaten.

## Einrichtung (einmalig)

1. **App bei Microsoft registrieren** – <https://entra.microsoft.com> → Anwendungen → App-Registrierungen → Neue Registrierung
   - Name: `Real Cash`
   - Unterstützte Kontotypen: *Nur Konten in diesem Organisationsverzeichnis*
   - Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**, Adresse der App, z. B. `https://<name>.github.io/realcash/`
   - Nach dem Anlegen: **Anwendungs-ID (Client)** und **Verzeichnis-ID (Mandant)** in `config.js` eintragen
   - API-Berechtigungen: Microsoft Graph → Delegiert → `Files.ReadWrite` (ist `User.Read` schon da, kann es bleiben)
2. **GitHub Pages** – Repository → Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`
3. **Daten** – die Datei `realcash-daten.json` in den OneDrive-Ordner `Real Cash App` legen
   (oder in der App über „Datei importieren“ hochladen). Der Speicherort lässt sich in den Einstellungen ändern.
4. **Auf dem iPhone** – Seite in Safari öffnen → Teilen → **Zum Home-Bildschirm**.

## Verbund (ab 3.4, Datei `verbund.js`)

- **Tagesansicht:** täglich und nach jedem Speichern schreibt Real Cash `Rüb Cockpit/realcash.json` (jährliche Zahlungen der nächsten 14 Tage, wichtige Hinweise) für die Rüb-Startseite.
- **Hauptkalender (C193):** dieselbe Datei enthält `kontoTage` – je Tag ab heute (400 Tage) Mindestbestand, Kontostand laut Plan sowie die Anteile für Monats- und Jahresausgaben (C199) des Hauptkontos in ganzen Euro. Der Kalender zeigt sie nur an.
- **Excel für die Sicherung:** einmal im Monat `Export/Real Cash aktuell.xlsx` neben der Datendatei. Power Automate archiviert sie monatlich.
- Ohne `verbund.js` läuft Real Cash unverändert, das Modul bleibt also trennbar.

## Datenerhalt ab Go-Live

Code-Änderungen dürfen Inhalte (Aufgaben, Termine, Listen, Status) nie verändern oder verlieren. Berechnungen und Anzeige dürfen jederzeit korrigiert werden, weil abgeleitete Werte nicht gespeichert werden.

1. **Nur ergänzen:** Felder werden hinzugefügt, nie umbenannt oder gelöscht. Beim Bearbeiten werden Einträge mit `Object.assign` geändert, nicht neu aufgebaut, damit unbekannte Felder erhalten bleiben.
2. **Datenformat:** `DATENFORMAT` in `speicher.js` zählt nur hoch, wenn sich der Aufbau ändert. Findet eine ältere App eine neuere Datei, speichert sie nicht und bittet um Neuladen.
3. **Tagessicherung:** Vor dem ersten Speichern einer Sitzung wird der bisherige Stand nach `<Datenordner>/Sicherung/<Name>-JJJJ-MM-TT.json` kopiert (Real Cash: neben die Datendatei).
4. **Test vor jedem Push:** `tests/datenerhalt-test.js` im Repo der Startseite (Kalender und Familie: Zusatzfelder bleiben, Sicherung entsteht, neuere Datei wird nicht überschrieben).

## Speicherort im OneDrive

Alle App-Ordner liegen unter „Rüb-Verwaltung App“ (Unterordner Startseite, Kalender, Familie, Real Cash, Büro, Büro/Steuer, KI-Gedächtnis). Der Code nennt weiter die alten Pfade (z. B. „Kalender App/…“); `/ordner.js` lenkt sie um, sobald der neue Ordner existiert. Jeder Ordner wird einzeln geprüft, angelegt oder verschoben wird nichts. Test: `tests/ordner-test.js` im Repo der Startseite.

## Einmalzahlungen (ab 3.7, Datenformat 2)

Posten mit `rhythmus: "einmalig"` und optional `datum: "JJJJ-MM-TT"` (dazu `tag`/`monat` aus dem Datum; ohne Datum = „Termin offen“). Mit Datum erscheinen sie im Kontenkalender. Ab 3.8 zählt jede geplante einmalige Ausgabe (auch Übertrag vom Konto), die nicht in der Vergangenheit liegt, **ab heute voll** bei „Heute mindestens“ – eigene Zeile „davon Einmalzahlungen“. Einmalige Eingänge (ab 3.9) zählen erst ab ihrem Datum als Plus (ohne Datum gar nicht); ein einmaliger Übertrag gilt beim Zielkonto als Eingang an seinem Datum. Die Vorschau im Formular zeigt bei einem Eingang den Planstand am Zahltag mit und ohne ihn. Nicht im Monatsschnitt und nicht im Excel-Export. Gibt es mindestens eine Einmalzahlung, trägt die Datei `schema: 2`; ältere Apps (Format 1) speichern dann nicht.

## Sprachsteuerung (ab 4.0)

Real Cash nimmt Aufträge der gemeinsamen Sprachsteuerung (`/sprachbefehl.js`) über `sessionStorage` „rb.auftrag“ an: `einmalzahlung` öffnet das ausgefüllte Formular, `kontostand` die Eingabe „Echter Kontostand“. Gespeichert wird erst nach Bestätigung. Für die Frage „Wie viel muss heute aufs Konto?“ schreibt Real Cash zusätzlich `kennzahlen` (Hauptkonto: Marke, Planstand, Abstand, Einmalzahlungen, echter Stand) in `Rüb Cockpit/realcash.json`.

## Kontoauszug abgleichen (C45)

Kalender › Kontostand › „Kontoauszug abgleichen“: CSV-Export aus dem Online-Banking wählen (ING, Sparkasse, Volksbank – Spalten werden am Kopf erkannt).
Die App zeigt: wie geplant, Betrag weicht ab, geplant aber nicht gefunden, nicht im Plan, Kontostand laut Auszug.
Die Datei wird nur auf dem Gerät gelesen, nichts gespeichert. Den Kontostand übernehmt ihr mit einem Tipp (nur bei aktuellem Auszug, höchstens 3 Tage alt).

## Konten abrufen per FinTS (C71)

Knopf **Konten abrufen** beim Kontostand (Kalender). Weg: App → eigene Brücke (`bruecke/`, Cloudflare Worker) → Bank.

- **Einmalig:** FinTS-Registrierung (Registrierungsnummer) und Brücke einrichten (`bruecke/LIESMICH.md`), beides unter *Konten verbinden* eintragen, Bank hinzufügen, Konten zuordnen (Konto in Real Cash, Kredit oder Bausparvertrag).
- **Täglich:** Beim ersten Öffnen am Tag fragt Real Cash einmal nach dem Abruf. PIN eingeben, ggf. in der Banking-App freigeben.
- **Ergebnis:** Saldo und Umsätze der letzten 35 Tage gehen in den Kontoauszug-Abgleich (C45). Bei Krediten und Bausparverträgen erscheint der Bank-Saldo neben dem fortgeschriebenen Wert, und Real Cash übernimmt ihn erst nach „Übernehmen“ und Rückfrage.
- **Datenschutz:**
  - PIN und TAN werden nie gespeichert. Die PIN liegt nur im Arbeitsspeicher, bis die Seite geschlossen wird.
  - Auf dem Gerät (`localStorage` „rc.fints“) liegen Brücken-Adresse, Registrierungsnummer, Login-Name, Bank-Parameter und die Zuordnung, nichts davon im Repo.
  - Die Brücke speichert und protokolliert nichts.
- **Bibliothek:** lib-fints 1.7.0 (LGPL-2.1-or-later), wird erst beim Abruf geladen. Siehe `lib/lib-fints-bau/LIESMICH.md`.
- **Grenzen:**
  - C24 Bank bietet kein FinTS, also weiter per CSV-Abgleich.
  - Ob die LBS FinTS anbietet, ist offen. Die Institutsliste kommt mit der Registrierung.
  - Ein stiller Abruf ohne PIN-Eingabe ist bewusst nicht gebaut.

## Abgleich mit dem Excel-Register (C70)

Beim Kontoauszug-Abgleich prüft Real Cash die Buchungen „Nicht im Plan“ zusätzlich gegen vorerfasste (farbig markierte) Zeilen der verknüpften Excel-Register: gleicher Betrag, Datum ±10 Tage. Treffer stehen unter „Im Excel-Register vorerfasst“. Erst „Zahlung passt“ entfernt die Markierung in Excel; die Real-Cash-Datendatei bleibt unberührt.

## Enddatum eines Postens (C242)

Monatliche und jährliche Posten können `ende: "JJJJ-MM-TT"` haben (Posten bearbeiten → „Endet am“). Zahlungen nach diesem Tag entfallen im Plan, im Kalender und in der Rücklage; ab dem Folgetag zählt der Posten auch nicht mehr in „Real Cash“. Der Auftrag `vertragsende` (aus Büro › Verträge) öffnet den passenden Posten mit Enddatum. Gespeichert wird erst nach Bestätigung.

## Staffelmiete und Mieteingang (C74)

Monatliche Posten können eine **Staffel** haben (Posten bearbeiten → „Staffel“, je Zeile `01.01.2028 860,00`). Der Plan rechnet ab dem Datum mit dem neuen Betrag; davor gilt der Grundbetrag.

Beim Kontoauszug-Abgleich prüft Real Cash Mieteingänge („Miete“/„Pacht“ im Namen) gegen diesen Soll-Betrag. Nur wenn sie fehlen oder zu niedrig sind, erscheint auf der Startseite „Miete prüfen: …“. Geht die Miete später ein, verschwindet der Hinweis beim nächsten Abgleich. Der Hinweis wird nur auf diesem Gerät gemerkt; einen Brief an den Mieter schreibt die App nicht.

## Darlehen (C257)
Bereich `#darlehen` (`darlehen.js`): alle Kredite (Einträge `typ: "kredit"` unter `vermoegen`, nur anders gruppiert) und private Darlehen. Private Buchungen stehen im Feld `darlehen` der Datendatei (`id, richtung geliehen/verliehen, person, datum, betrag` mit Vorzeichen, `bemerkung`) und zählen im Nettovermögen, im Excel-Blatt „Vermögen“ und in der Selbstauskunft mit. Die alten Buchungen in `familie-daten.json` werden nur gelesen und per „Übernehmen“ kopiert, eine einzelne Buchung auch mit ihrer ersten Änderung. `einstellungen.darlehenAusFamilie` merkt die Kennungen gegen Doppelzählung, `einstellungen.darlehenVollstaendig` die vollständige Übernahme. Fehlen private Darlehen in der Summe, steht das dabei (`privatSummen().luecke`), und die Monats-Excel wartet.
