# Real Cash

Haushaltsplanung als Web-App für das Handy, abgeleitet aus der Excel „Real Cash“.

- **Übersicht:** Real Cash pro Monat und Jahr, Rechnung, Jahresausgaben, nötiger Startbestand, nächste Zahlungen
- **Posten:** alle Zu- und Abgänge mit Suche, Filtern und Eingabemaske
- **Kalender:** Kontostand im Jahresverlauf je Konto; der Startbestand zum 01.01. wird automatisch berechnet
- **Auswertung:** Quoten Kosten/Sparen und fix/variabel, größte Abgänge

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
