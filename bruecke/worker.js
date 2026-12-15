/* Real Cash – FinTS-Brücke (Cloudflare Worker).
   Reicht FinTS-Nachrichten aus der Real-Cash-App an die Bank weiter, weil Banken dem Browser keinen direkten Zugriff (CORS) erlauben.
   Grundsätze: nichts speichern, nichts protokollieren, nur erlaubte Bank-Adressen, nur Anfragen von der eigenen App.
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
    // Nur der FinTS-Text geht weiter: keine Cookies, keine Kopfzeilen des Browsers, keine Weiterleitungen
    let bank;
    try {
      bank = await fetch(ziel.toString(), { method: "POST", headers: { "Content-Type": "text/plain" }, body, redirect: "manual" });
    } catch (e) { return antwort("Bank nicht erreichbar", 502, ursprung); }
    const text = await bank.text();
    return antwort(bank.status >= 200 && bank.status < 300 ? text : "Bank antwortet mit Status " + bank.status, bank.status >= 200 && bank.status < 300 ? 200 : 502, ursprung);
  },
};
