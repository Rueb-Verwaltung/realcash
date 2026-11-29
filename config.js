// Einstellungen für die Anmeldung bei Microsoft.
// Solange clientId leer ist, läuft die App im Demo-Modus mit Beispieldaten
// (nur in diesem Browser gespeichert).
window.REALCASH_CONFIG = {
  // "Anwendungs-ID (Client)" aus der App-Registrierung in Microsoft Entra
  clientId: "d6c8954f-e242-407e-a7d3-45919bc259c7",
  // "Verzeichnis-ID (Mandant)" aus derselben App-Registrierung
  tenantId: "6340eda6-50c9-41ee-97fc-6651dae5e2a6",
  // Standard-Speicherort der Datendatei im OneDrive (relativ zu "Dokumente").
  // Kann in der App unter Einstellungen pro Gerät geändert werden.
  dateipfad: "Real Cash App/realcash-daten.json"
};
