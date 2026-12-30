# Korb Radar

Über/Unter-Prognose für Basketball. Eigene App im Unterordner, unabhängig von der Fußball-App im Hauptordner (eigener Service Worker, Cache `korb-radar-*`, localStorage `kr-*`).

- `engine.js` Modell, `data.js` ESPN-Daten, `app.js` Oberfläche, `hist/` frühere Ergebnisse, `demo.json` Testspiel, `build.js` baut `hist/` und `demo.json`
- Nach Änderungen `version.json` erhöhen, dann laden sich installierte Apps neu
- Geeicht: NBA 2025/26, WNBA bis Juli 2026, NCAA bis 7.12.2026. Geprüft an späteren Spielen (NBA 2026/27, WNBA ab August, NCAA ab 8.12.2026)
