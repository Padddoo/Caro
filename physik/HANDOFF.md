# HANDOFF: Physik-Lab in caro.annastreet.cloud einbauen

Anleitung für Claude Code. Ziel: Die interaktive Physik-Formelsammlung (Klasse 9) wird ein neuer Bereich der bestehenden Webseite **https://caro.annastreet.cloud**.

## 1. Was in diesem Ordner liegt

```
physik-lab/
  index.html           Übersicht mit 5 Kacheln, Link „← Zurück zur Startseite“ (../index.html)
  bewegung.html        Szene 1: v = s/t, a = Δv/Δt, s-t- und v-t-Diagramm
  kraftgesetz.html     Szene 2: F = m · a
  gewichtskraft.html   Szene 3: F_G = m · g (Erde, Mond, Mars, Jupiter)
  federkraft.html      Szene 4: F = D · s (Hooke)
  reibung.html         Szene 5: Haft-, Gleit-, Rollreibung, schiefe Ebene
  zusammenfassung-1.html … zusammenfassung-5.html
                       je eine Lernzusammenfassung pro Thema, genau eine iPad-Seite quer
                       (1180 × 760, skaliert sich per Skript passend aufs Display)
  assets/
    three.min.js       Three.js r149 (lokal, kein CDN)
    physlab.js         gemeinsame Helfer: 3D-Bühne, Kraftpfeile, Etiketten, 2D-Diagramme
    dc-lite.js         Mini-Laufzeit für Template + Logik (siehe Abschnitt 4)
    styles.css         gemeinsames Design (Karten, Buttons, Formel-Brüche)
  HANDOFF.md           diese Datei
```

- **Reines statisches HTML/JS:** kein Framework, kein Build-Schritt, kein npm.
- **Relative Pfade:** Alle Pfade sind relativ, der Ordner funktioniert also in jedem Unterverzeichnis.
- **Einzige externe Abhängigkeit:** Google Fonts (Inter, Space Grotesk). Fällt sie weg, greift die Systemschrift.
- **Getestet:** in Chromium, alle Seiten ohne Konsolenfehler. Safari/iPad muss noch geprüft werden.

## 2. Die Zielseite (Stand der Analyse)

caro.annastreet.cloud ist eine schlichte statische HTML-Seite ohne erkennbares Framework, gehostet auf dem eigenen Server (annastreet).

- **Startseite `index.html`:** Überschrift „PlayLoud“, Medien-Links (Audio, Video), eine **nummerierte Navigation**: `00 Stumm` (Link `#`), `01 Geschichte` (→ `geschichte.html`), dann der Schriftzug „Caro.“ mit „Freestyle. Hip Hop. Fun.“
- **Unterseite `geschichte.html`:** Link „← Zurück“ auf `index.html`, Nummer „01“, Überschrift „Geschichte“, nummerierte Einträge wie `01.1 Erklärvideo …`.

Achtung: Ich konnte das rohe HTML/CSS der Seite nicht einsehen, nur den Textinhalt. **Lies zuerst `index.html` und `geschichte.html` im Repo bzw. auf dem Server**, bevor du etwas änderst.

## 3. Einbau (empfohlener Weg, ca. 10 Minuten)

1. **Ordner kopieren:** `physik-lab/` als `physik/` neben `index.html` ins Webroot legen, also `/physik/index.html`, `/physik/assets/…`
2. **Navigation erweitern:** In der Startseiten-`index.html` einen Eintrag **`02 Physik`** ergänzen, der auf `physik/index.html` zeigt. Markup, Klassen und Schreibweise exakt wie bei `01 Geschichte` übernehmen.
3. **Zurück-Link prüfen:** In `physik/index.html` zeigt „← Zurück zur Startseite“ auf `../index.html`. Wenn die Seite woanders liegt, den Pfad anpassen.
4. **Optional, einheitlicher Look:** Die Übersicht `physik/index.html` im Stil von `geschichte.html` gestalten (Nummer „02“, Unterpunkte `02.1 Bewegung` … `02.5 Reibung`, jeweils mit Link auf Szene und Zusammenfassung). Szenen und Zusammenfassungen bleiben unverändert, sie haben ihr eigenes Layout. Die Zusammenfassungen dürfen nicht länger werden, sonst passen sie nicht mehr auf eine iPad-Seite.
5. **Server prüfen:** `.js` muss mit `Content-Type: text/javascript` ausgeliefert werden (Standard bei nginx, Apache, Caddy). Nichts sonst nötig.
6. **Testen:** jede Szene öffnen, „Losfahren“, „Anschieben“, „+ 50 g“, „Langsam ziehen“ klicken und die Konsole auf Fehler prüfen. Besonders auf iPad/Safari testen: Die 3D-Szene dreht man dort per Finger, und Mausrad-Zoom gibt es auf Touch nicht.

Nicht nötig, also bitte nicht machen: die Szenen in ein Framework portieren, Three.js aktualisieren oder `dc-lite.js` ersetzen.

## 4. Wie eine Szene aufgebaut ist (falls du etwas ändern musst)

Jede Szenen-Datei hat drei Teile:

```html
<div id="dc-root"></div>                      ← hier wird gerendert
<template id="dc-template"> … </template>     ← Markup mit {{ platzhaltern }}
<script type="text/x-dc"> class Component extends DCLogic { … } </script>
<script src="assets/dc-lite.js"></script>     ← verbindet beides
```

`dc-lite.js` (ca. 150 Zeilen) unterstützt:

- **Platzhalter:** `{{ pfad }}`, nur Nachschlagen, keine Ausdrücke.
- **Bedingungen und Schleifen:** `<sc-if value="{{ x }}">` und `<sc-for list="{{ liste }}" as="item">`
- **Ereignisse:** `onClick="{{ fn }}"`, `onChange="{{ fn }}"`. Bei Range-Slidern wird daraus `input`, bei Checkboxen `change`.
- **Refs:** `ref="{{ fn }}"` übergibt der Funktion das echte DOM-Element. Den Inhalt eines solchen Elements (z. B. den Three.js-Canvas) fasst die Laufzeit nicht an.
- **Zustand:** `this.state`, `this.setState()` (gebündelt per Microtask), `componentDidMount`, `componentDidUpdate`, `componentWillUnmount`
- **Aktualisierung:** Beim Neuzeichnen gleicht die Laufzeit den DOM-Baum ab, statt ihn zu ersetzen. Fokus, Slider und 3D-Canvas bleiben dabei erhalten.

**Wo man was ändert:**

| Was | Wo |
|---|---|
| Aufgaben aus dem Heft (Text, Lösungsschritte) | im `<script type="text/x-dc">` der Szene, Array `tasks` in `renderVals()` |
| Reibungswerte (Holz 1,7/1,3 N aus dem Heft; Eis, Sandpapier, Rollen sind angenommen) | `reibung.html`, Objekt `this.SURF` |
| Federkonstanten und Überdehnungsgrenze | `federkraft.html`, Objekt `this.SPRINGS` |
| Ortsfaktoren | `gewichtskraft.html`, Objekt `this.PLACES` |
| Beispiel-Voreinstellungen, Detektiv-Kurven | `bewegung.html`, `presets` und `this.targets` |
| Farben, Buttons, Bruchdarstellung | `assets/styles.css` |
| 3D-Bühne (Kamera, Licht, Pfeile), Diagramm-Zeichnung | `assets/physlab.js` |

Farbcode der Größen (bitte beibehalten): Strecke/s blau `#1d4ed8`, Geschwindigkeit/Kraft orange `#c2410c`/`#ea580c`, Beschleunigung/F_H violett `#6d28d9`, F_N/Gewichtskraft grün `#047857`.

## 5. Inhaltlicher Rahmen

- **Zielgruppe:** Klasse 9, Formelsammlung aus dem Physik-Heft (28.08.–20.11.2026).
- **Formeln:** In jeder Szene stehen alle drei Umformungen als Karten. Ein Antippen wählt die gesuchte Größe, und die Rechnung wird mit den Live-Werten eingesetzt. Diese Darstellung ist der Kern und soll so bleiben.
- **Aufgaben:** Mit „Zusatz“ markierte Aufgaben stehen nicht im Heft.
- **Schiefe Ebene:** F_H = F_G · sin α und F_N = F_G · cos α werden intern berechnet, aber nicht als Formel gezeigt, weil das nicht im Heft steht.
