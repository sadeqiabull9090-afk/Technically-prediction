# Korb Radar

Über/Unter-Prognose für Basketball. Eigene App im Unterordner, unabhängig von der Fußball-App im Hauptordner (eigener Service Worker, Caches `korb-radar-*`, localStorage `kr-*`).

- `engine.js` 5 Systeme mit 69 Fähigkeiten, `weights.js` geeichte Gewichte, `data.js` ESPN-Daten, `scan.js` + `ocr/` Screenshot lesen (Tesseract, Apache 2.0, läuft auf dem Gerät), `app.js` Oberfläche
- `hist/` frühere Ergebnisse, `demo.json` Testspiel, `build.js` baut beide
- `training/` Skripte zum Eichen und Prüfen
- Nach Änderungen `version.json` erhöhen, dann laden sich installierte Apps neu

Geeicht: NBA Herbst 2015 bis Sommer 2025, WNBA 2017 bis 2025, NCAA Männer 2025/26. Geprüft an Spielen danach: 1.813 NBA, 665 WNBA (2025 teils zum Eichen benutzt), 1.030 NCAA Männer (2026/27), dazu NBL, G League und NCAA Frauen (nie zum Eichen benutzt).
