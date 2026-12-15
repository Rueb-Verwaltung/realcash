# FinTS-Brücke für Real Cash

Banken erlauben Browsern keinen direkten FinTS-Zugriff (CORS). Diese Brücke reicht die Nachrichten nur weiter.

**Was sie tut:** Nachricht von der Real-Cash-App annehmen → an eine freigegebene Bank-Adresse schicken → Antwort zurückgeben.
**Was sie nicht tut:** nichts speichern, nichts protokollieren, keine Weiterleitungen folgen, keine anderen Ursprünge als die eigene App, keine anderen Hosts als die in `BANK_HOSTS`.

PIN und TAN stecken verschlüsselt im FinTS-Text (TLS zur Brücke und zur Bank); die Brücke liest sie nicht aus und legt nichts ab.
Die Registrierungsnummer (Produkt-ID) steht **nicht** hier, sondern nur in den Einstellungen der App auf dem Gerät.

## Einrichten (einmalig, ca. 15 Minuten)

1. Kostenloses Konto bei Cloudflare anlegen (Workers Free reicht: 100.000 Aufrufe am Tag).
2. Auf dem Rechner mit Node: im Ordner `bruecke` `npx wrangler login`, dann `npx wrangler deploy`.
3. Die angezeigte Adresse (`https://realcash-bruecke.<name>.workers.dev`) in Real Cash unter *Konten verbinden → Brücke* eintragen.
4. Für Sparkasse/LBS den FinTS-Host in `wrangler.toml` bei `BANK_HOSTS` ergänzen und erneut `npx wrangler deploy`.

## Test

`node tests/realcash-c71-test.js` im Repo `rueb` prüft Ursprung, Host-Liste, Weiterleitung und Fehlerfälle mit einer Schein-Bank.
