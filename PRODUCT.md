# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Ein Paar, das den gemeinsamen Haushalt plant. Eine Person nutzt Android, die andere ein iPhone. Beide öffnen die App als installierte Web-App (Home-Bildschirm) auf dem Handy, meist kurz und einhändig: abends zu Hause, unterwegs vor einer größeren Ausgabe, nach Gehaltseingang. Beide arbeiten mit demselben Datenstand.

## Product Purpose

Vorausschauende Liquiditätsplanung für einen Privathaushalt. Die App beantwortet: Wie viel muss heute mindestens auf dem Hauptkonto sein, damit es in den nächsten 12 Monaten nie ins Minus rutscht? Daneben: Was bleibt im Monat wirklich frei (Real Cash), welche Zahlungen kommen als Nächstes, wie entwickelt sich das Vermögen. Erfolg: Ein Blick genügt, um zu wissen, ob das Geld reicht; keine Überraschung durch Jahreszahlungen.

## Positioning

Kein Haushaltsbuch (was wurde ausgegeben), sondern ein tagesgenauer Kontenkalender (wann muss wie viel da sein). Der Mindestbestand wird aufgeteilt in Monatsausgaben (absolutes Minimum) und Jahresausgaben (Puffer). Die Methode stammt aus einer über Jahre gewachsenen Excel-Datei.

## Operating Context

- Daten liegen ausschließlich als JSON-Datei im eigenen OneDrive; Zugriff direkt vom Handy über Microsoft Graph (OAuth PKCE). Kein eigener Server, keine Daten bei Dritten.
- Belege (Kontoauszüge, Kredit- und Bausparverträge, Depot-Excel) liegen ebenfalls im OneDrive und sind Quelle für Vermögenswerte.
- Konten: ein Gemeinschafts-Hauptkonto und ein Konto für Monatsausgaben; Kredite, Bausparverträge, Depots, Immobilien (selbst genutzt und vermietet).
- Ausgaben werden als Excel exportiert; eine Selbstauskunft für Banken wird als Druckseite erzeugt.

## Capabilities and Constraints

- Posten: Zu- und Abgänge, Überträge; monatlich oder jährlich (auch alle n Jahre); Konto, Verursacher, Kosten/Sparen, fix/variabel.
- Kalender: Kontoverlauf je Konto, nötiger Startbestand am 01.01., Mindestbestand für jeden wählbaren Tag; Sichten Gesamt / Jahresausgaben / Monatsausgaben; Abgleich mit dem echten Kontostand.
- Vermögen: Immobilien, Kredite, Bausparverträge, Depots mit Fortschreibung ab Stichtag; geschätzte Werte sind gekennzeichnet.
- Selbstauskunft (Druck/PDF), Excel-Export, JSON-Sicherung und -Import.
- Automatische Aktualisierung beim Öffnen; offline mit letztem Stand.
- Bedienung mit dem Daumen: keine Bedienelemente am oberen Bildschirmrand; Menüwechsel auch per Wischen.
- Öffentliches Repository: nur Code, niemals personenbezogene Daten oder Finanzwerte.
- Offen: Import echter Kontoumsätze (CSV von ING und C24) mit Plan-Ist-Abgleich; Format noch nicht anhand einer echten Datei geprüft.

## Brand Commitments

- Name „Finanzen“ (seit C257, vorher „Real Cash“).
- Logo bleibt unverändert (`icons/logo.png`, App-Icons in `icons/`).
- Sprache: Deutsch, Du-/Ihr-Ansprache, sachlich.

## Evidence on Hand

- Demo-Daten in `app.js` (synthetisch) für den Modus ohne Anmeldung.
- Echte Daten nur im OneDrive des Haushalts, nie im Repository.

## Product Principles

1. Die eine Zahl zuerst: Was heute mindestens auf dem Konto sein muss.
2. Ruhig statt verspielt: keine Gamification, keine Effekte ohne Bedeutung.
3. Wenig auf einmal: Details erst auf Nachfrage, Aufklappen statt Zahlenwüste.
4. Daumen zuerst: alle Bedienung in der unteren Bildschirmhälfte.
5. Jede Zahl weiß, woher sie kommt: belegt, geschätzt oder hochgerechnet.

## Accessibility & Inclusion

Kontraste nach WCAG AA in hellem und dunklem Design; Systemschrift-Größen respektieren; reduzierte Bewegung respektieren.
