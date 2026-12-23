# FinTS-Brücke für Real Cash

Banken erlauben Browsern keinen direkten FinTS-Zugriff (CORS). Diese Brücke reicht die Nachrichten nur weiter.

**Was sie tut:** Nachricht von der Real-Cash-App annehmen → an eine freigegebene Bank-Adresse schicken → Antwort zurückgeben.
**Was sie nicht tut:** nichts speichern, nichts protokollieren, keine Weiterleitungen folgen, keine anderen Ursprünge als die eigene App, keine anderen Hosts als die in `BANK_HOSTS`.

**Nur lesen:** Jede Nachricht wird vor dem Weiterreichen zerlegt. Erlaubt sind nur Anmeldung, Kontenliste, Saldo, Umsätze, Kreditkarte, Auszug und Depot (`NUR_LESEN` in `worker.js`). Alles andere, auch Überweisungen und alles Unbekannte, weist die Brücke mit 403 ab.
**Grenze:** Das schützt den Weg über diese Brücke. Die PIN selbst hat bei der Bank weiterhin volle Rechte; wer sie kennt, kann sich auf anderem Weg anmelden.

PIN und TAN sind auf dem Weg zur Brücke und zur Bank per TLS verschlüsselt. In der Brücke liegen sie für den Moment der Weitergabe im Klartext im Arbeitsspeicher; sie wertet sie nicht aus, speichert und protokolliert nichts.
Die Registrierungsnummer (Produkt-ID) steht **nicht** hier, sondern nur in den Einstellungen der App auf dem Gerät.

## Einrichten (einmalig, ca. 15 Minuten)

1. Kostenloses Konto bei Cloudflare anlegen (Workers Free reicht: 100.000 Aufrufe am Tag).
2. Auf dem Rechner mit Node: im Ordner `bruecke` `npx wrangler login`, dann `npx wrangler deploy`.
3. Die angezeigte Adresse (`https://realcash-bruecke.<name>.workers.dev`) in Real Cash unter *Konten verbinden → Brücke* eintragen.
4. Für Sparkasse/LBS den FinTS-Host in `wrangler.toml` bei `BANK_HOSTS` ergänzen und erneut `npx wrangler deploy`.

## Test

`node tests/realcash-c71-test.js` im Repo `rueb` prüft Ursprung, Host-Liste, Weiterleitung und Fehlerfälle mit einer Schein-Bank.
