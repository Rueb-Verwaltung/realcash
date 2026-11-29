// Einstellungen für die Anmeldung bei Microsoft.
// Solange clientId leer ist, läuft die App im Demo-Modus mit Beispieldaten
// (nur in diesem Browser gespeichert).
window.REALCASH_CONFIG = {
  // "Anwendungs-ID (Client)" aus der App-Registrierung in Microsoft Entra
  clientId: "",
  // "Verzeichnis-ID (Mandant)" aus derselben App-Registrierung
  tenantId: "",
  // Standard-Speicherort der Datendatei im OneDrive (relativ zu "Dokumente").
  // Kann in der App unter Einstellungen pro Gerät geändert werden.
  dateipfad: "Real Cash App/realcash-daten.json"
};
