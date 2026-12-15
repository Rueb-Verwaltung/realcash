// Minimaler Buffer-Ersatz für lib-fints im Browser (nur latin1, base64, utf8) und Weiterleitung über die Brücke
const B64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
class RBuffer extends Uint8Array {
  static isBuffer(x) { return x instanceof RBuffer; }
  static from(wert, kod) {
    if (typeof wert !== "string") return new RBuffer(wert);
    if (kod === "base64") { const s = atob(wert.replace(/\s+/g, "")); const b = new RBuffer(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
    if (kod === "latin1" || kod === "binary") { const b = new RBuffer(wert.length); for (let i = 0; i < wert.length; i++) b[i] = wert.charCodeAt(i) & 0xff; return b; }
    const u = new TextEncoder().encode(wert); return new RBuffer(u.buffer, u.byteOffset, u.length);
  }
  toString(kod) {
    if (kod === "base64") return B64(this);
    if (kod === "latin1" || kod === "binary") { let s = ""; for (let i = 0; i < this.length; i += 0x8000) s += String.fromCharCode.apply(null, this.subarray(i, i + 0x8000)); return s; }
    return new TextDecoder("utf-8").decode(this);
  }
}
export { RBuffer as Buffer };
// Jede Bank-Nachricht geht an die eigene Brücke; die Ziel-URL der Bank steht im Parameter „ziel“
export function fintsFetch(url, opt) {
  const br = globalThis.LibFintsBruecke;
  if (!br) return Promise.reject(new Error("Keine Brücke eingestellt"));
  return globalThis.fetch(br + (br.includes("?") ? "&" : "?") + "ziel=" + encodeURIComponent(String(url)), opt);
}
