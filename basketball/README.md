# Korb Radar

Über/Unter-Prognose für Basketball. Eigene App im Unterordner, unabhängig von der Fußball-App im Hauptordner (eigener Service Worker, Caches `korb-radar-*`, localStorage `kr-*`).

- `engine.js` 5 Systeme mit 69 Fähigkeiten, `weights.js` geeichte Gewichte, `data.js` ESPN-Daten, `scan.js` + `ocr/` Screenshot lesen (Tesseract, Apache 2.0, läuft auf dem Gerät), `app.js` Oberfläche
- `hist/` frühere Ergebnisse, `demo.json` Testspiel, `build.js` baut beide
- `training/` Skripte zum Eichen und Prüfen
- Nach Änderungen `version.json` erhöhen, dann laden sich installierte Apps neu

Geeicht: NBA Herbst 2015 bis Sommer 2025, WNBA 2017 bis 2025, NCAA Männer 2025/26. Geprüft an Spielen danach: 1.813 NBA, 665 WNBA (2025 teils zum Eichen benutzt), 1.030 NCAA Männer (2026/27), dazu NBL, G League und NCAA Frauen (nie zum Eichen benutzt).

Ligen aus aller Welt (`world.js`): Live-Stand, Viertel und Über/Unter-Linien von SportScore (kostenlos, ohne Schlüssel; Bedingung: sichtbarer Link "Powered by SportScore", rund 10.000 Abfragen in 24 Stunden). Keine Uhr, die Restzeit wird geschätzt. Grundbestand neu bauen: `training/crawl.py`, dann `node buildworld.js state.json`. Geprüft an 1.407 Spielen, die nie zum Eichen benutzt wurden: 90-%-Tipps vor dem Spiel trafen zu 91 bis 93 %.

## Blick in die Zukunft (ab Version 27)
`Systeme.zukunft` zeichnet den erwarteten Weg der Punkte bis zum Ende (Bereich für 8 von 10 Spielen; gemessen 77 bis 81 %) und nennt für die nächsten zwei Zeitpunkte die Punktestände, ab denen Über oder Unter auf die heutige Mitte etwa 90 % erreicht. Prüfung mit `training/plan.js`: NBA 2025/26 94,0 %, NBA 2026/27 93,1 %, WNBA 96,3 %, College Männer 93,7 %, College Frauen 94,4 % richtig, wenn der Stand eintrat (25 bis 31 % der Fälle). Nicht geprüft: Welt-Ligen. Ein lernendes Baum-Modell (LightGBM, 190.000 Zeilen seit 2015) brachte nur 0,1 % und wurde nicht eingebaut.

## Tipp mit 90 % Chance (ab Version 26)
Neben dem besten Tipp nahe der Mitte steht live die nächste Zahl mit mindestens 90 % Chance (`Systeme.sicher`). An 1.813 NBA-Spielen je nach Restzeit 88 bis 97 % richtig; Abstand zur Mitte etwa 20 Punkte zur Halbzeit, 12 vor dem 4. Viertel, 7 bei 5 Minuten, 5 bei 1 Minute. `Systeme.deckel`: In den letzten 40 Sekunden bei 4 bis 14 Punkten Abstand zeigt die App höchstens 75 %.

## Aufbau ab Version 23: 5 → 3 → 1
Fünf Sammler (VENOMX, RAPTOR, MEDUSA, SKORPION, KRONOS) → LEVIATHAN (verbindet), HYDRA (`hydra.js`, 1 Mio. Durchläufe über `hydra-worker.js`), OMEGA (entscheidet) → OOPART (`lern.json`, gelernte Gewichte). Alles in `systeme.js`, in der App unsichtbar.
Tägliches Lernen: `node training/taeglich.js 3` holt neue NBA- und College-Spiele, danach `lern.json`, `hist/spieler.json` und `training/*.gz` sichern. `version.json` dabei nicht erhöhen.
