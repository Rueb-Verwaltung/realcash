/* Real Cash – FinTS-Brücke (Cloudflare Worker).
   Reicht FinTS-Nachrichten aus der Real-Cash-App an die Bank weiter, weil Banken dem Browser keinen direkten Zugriff (CORS) erlauben.
   Grundsätze: nichts speichern, nichts protokollieren, nur erlaubte Bank-Adressen, nur Anfragen von der eigenen App,
   nur lesende Aufträge: Überweisung, Lastschrift, Dauerauftrag, PIN-Änderung usw. gehen nie an die Bank.
   Keine Geheimnisse in dieser Datei: erlaubter Ursprung und Bank-Hosts stehen in wrangler.toml unter [vars]. */

const STANDARD_URSPRUNG = "https://rueb-verwaltung.github.io";
const STANDARD_HOSTS = "fints.ing.de";
const MAX_BYTES = 2 * 1024 * 1024;

// Eintrag „fints.ing.de“ = genau dieser Host; „*.beispiel.de“ = jeder Unter-Host davon
export function hostErlaubt(host, liste) {
  host = String(host || "").toLowerCase();
  return String(liste || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)
    .some((e) => (e.startsWith("*.") ? host.endsWith(e.slice(1)) && host.length > e.length - 1 : host === e));
}

// Nur lesen: Eine Nachricht geht nur weiter, wenn JEDES Segment hier steht. Neue oder unbekannte Aufträge sind damit gesperrt.
const HUELLE = ["HNHBK", "HNVSK", "HNVSD", "HNSHK", "HNSHA", "HNHBS"];
const NUR_LESEN = ["HKIDN", "HKVVB", "HKSYN", "HKEND", "HKTAN", "HKTAB",     // Anmeldung, Freigabe des Abrufs, Abmeldung
  "HKSPA", "HKSAL", "HKKAZ", "HKCAZ", "HKKKU", "HKEKA", "HKWPD"];            // Konten, Saldo, Umsätze, Kreditkarte, Auszug, Depot

// Zerlegt FinTS-Text in Segmente. „?“ entwertet das nächste Zeichen, „@Länge@“ leitet Binärdaten ein. null = nicht sauber lesbar
function segmente(text) {
  const raus = []; let anfang = 0, daten = [];
  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (z === "?") { i++; continue; }
    if (z === "@") {
      const m = /^@(\d{1,8})@/.exec(text.slice(i, i + 10)); if (!m) return null;
      const von = i + m[0].length, bis = von + Number(m[1]); if (bis > text.length) return null;
      daten.push(text.slice(von, bis)); i = bis - 1; continue;
    }
    if (z === "'") {
      const kopf = /^([A-Z]{5,6}):\d+:\d+[:+']/.exec(text.slice(anfang, i + 1)); if (!kopf) return null;
      raus.push({ id: kopf[1], daten }); anfang = i + 1; daten = [];
    }
  }
  return anfang === text.length && raus.length ? raus : null;
}
export function nurLesend(body) {
  let text; try { text = atob(String(body).replace(/\s+/g, "")); } catch (e) { return false; }
  const aussen = segmente(text); if (!aussen || aussen[0].id !== "HNHBK") return false;
  for (const s of aussen) {
    if (s.id !== "HNVSD") { if (!HUELLE.includes(s.id) && !NUR_LESEN.includes(s.id)) return false; continue; }
    if (s.daten.length !== 1) return false;   // der eigentliche Auftrag steckt hier; wirklich Verschlüsseltes ist nicht prüfbar und bleibt gesperrt
    const innen = segmente(s.daten[0]);
    if (!innen || !innen.every((x) => x.id === "HNSHK" || x.id === "HNSHA" || NUR_LESEN.includes(x.id))) return false;
  }
  return true;
}

function antwort(body, status, ursprung, extra = {}) {
  return new Response(body, { status, headers: {
    "Access-Control-Allow-Origin": ursprung, "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store", "Vary": "Origin", "Content-Type": "text/plain; charset=utf-8", ...extra } });
}

export default {
  async fetch(req, env = {}) {
    const erlaubt = (env.ERLAUBTER_URSPRUNG || STANDARD_URSPRUNG).split(",").map((x) => x.trim());
    const ursprung = req.headers.get("Origin") || "";
    if (!erlaubt.includes(ursprung)) return new Response("Ursprung nicht erlaubt", { status: 403 });
    if (req.method === "OPTIONS") return antwort(null, 204, ursprung);
    if (req.method !== "POST") return antwort("Nur POST", 405, ursprung);

    let ziel;
    try { ziel = new URL(new URL(req.url).searchParams.get("ziel") || ""); } catch (e) { return antwort("Ziel fehlt", 400, ursprung); }
    if (ziel.protocol !== "https:" || ziel.username || ziel.password || ziel.port && ziel.port !== "443") return antwort("Ziel ungültig", 400, ursprung);
    if (!hostErlaubt(ziel.hostname, env.BANK_HOSTS || STANDARD_HOSTS)) return antwort("Bank nicht freigegeben", 403, ursprung);

    const body = await req.text();
    if (body.length > MAX_BYTES) return antwort("Nachricht zu groß", 413, ursprung);
    if (!nurLesend(body)) return antwort("Nur lesende Aufträge erlaubt", 403, ursprung);
    // Nur der FinTS-Text geht weiter: keine Cookies, keine Kopfzeilen des Browsers, keine Weiterleitungen
    let bank;
    try {
      bank = await fetch(ziel.toString(), { method: "POST", headers: { "Content-Type": "text/plain" }, body, redirect: "manual" });
    } catch (e) { return antwort("Bank nicht erreichbar", 502, ursprung); }
    const text = await bank.text();
    return antwort(bank.status >= 200 && bank.status < 300 ? text : "Bank antwortet mit Status " + bank.status, bank.status >= 200 && bank.status < 300 ? 200 : 502, ursprung);
  },
};
