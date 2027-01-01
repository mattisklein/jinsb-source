# <img src="icon.png" width="48" alt=""> mattisklein · JinSB

Öffentliche Testquelle für unabhängig installierbare Tweaks.

## Quelle hinzufügen

Öffne in [JinSB](https://github.com/34306/jinsb) **Sources → +** und füge diese Adresse ein.

```text
https://raw.githubusercontent.com/mattisklein/jinsb-source/main/repo.json
```

Zieh die Liste unter **Sources** nach unten, um nach Aktualisierungen zu suchen. GitHub kann die [Paketliste](https://raw.githubusercontent.com/mattisklein/jinsb-source/main/repo.json) einige Minuten zwischenspeichern.

## Testversionen

| Tweak | Version | Paket-ID |
| --- | --- | --- |
| <img src="tweaks/AppInfo/icon.png" width="32" alt=""> [App-Infos](tweaks/AppInfo) | 0.2.1 | `io.github.mattisklein.appinfo` |
| <img src="tweaks/OrbitDock/icon.png" width="32" alt=""> [OrbitDock](tweaks/OrbitDock) | 0.1.1 | `io.github.mattisklein.orbitdock` |
| <img src="tweaks/Sekundentipp/icon.png" width="32" alt=""> [Seconds](tweaks/Sekundentipp) | 0.2.2 | `io.github.mattisklein.seconds.bar` |
| <img src="tweaks/Zeitwerk/icon.png" width="32" alt=""> [Dawn](tweaks/Zeitwerk) | 0.2.3 | `io.github.mattisklein.dawn.display` |
| <img src="tweaks/Quellen/icon.png" width="32" alt=""> [Quellen für LiveContainer](addons/Quellen) | 0.1.0 | `io.github.mattisklein.quellen` |

**Umstieg auf Seconds 0.2.2 und Dawn 0.2.3**

JinSB kann in einer laufenden Sitzung nach einem Update noch die frühere Version verwenden. Deshalb haben Seconds und Dawn eigene Paket-IDs. Schalte die bisherigen Pakete Sekundentipp, Zeitwerk, Seconds bis 0.2.1 oder Dawn bis 0.2.2 vor der Installation aus. Die Einstellungen der alten Pakete werden nicht übernommen.

## Quellen für LiveContainer

Der JinSB-Eintrag öffnet den Download und die [Anleitung](addons/Quellen#einrichten). Der Tab **Updates** erscheint nach dem Import in LiveContainer.

1. Wähle **Tweaks → Quellen → LiveContainer → Quellen.dylib laden** in JinSB oder [lade die Datei direkt herunter](https://raw.githubusercontent.com/mattisklein/jinsb-source/430bd2b13d458ebb9a1210d9ec6c314e7c5869e9/addons/Quellen/releases/0.1.0/Quellen.dylib).
2. Öffne in LiveContainer **Einstellungen → Add-ons**, dann **Tweaks → UIAddOns → + → Tweak importieren**.
3. Wähle `Quellen.dylib`, aktiviere das Add-on und die integrierte Quellenverwaltung und starte LiveContainer neu.

## System-Tweaks

### App-Infos

Wische auf einem App-Symbol nach oben. Seit 0.2.1 bekommen lange Werte eine eigene Zeile. Bei schlecht lesbaren Hintergründen kannst du unter **Hintergrund der Karte** auf **Hoher Kontrast** wechseln. Die Karte federt ins Bild. Wische am oberen Rand der Karte nach unten, tippe auf das X oder neben die Karte, um sie zu schließen.

- Öffne die App, rufe ihre App-Store-Seite auf oder teile den Link über das iOS-Teilen-Menü. Fehlt die Store-ID, kannst du nach dem App-Namen suchen oder die angezeigten Informationen als Text teilen.
- Tippe auf einen einzelnen Wert oder auf **Kopieren** für die gesamte Übersicht. App-Symbol und Store-Link lassen sich separat kopieren.
- Vergleiche die App-Größe mit dem Speicher für Dokumente und Daten. Der Cache kann darin enthalten sein und wird deshalb nicht noch einmal zur Summe addiert.
- Scrolle zu Version, Build, Entwickler, Installationsdatum, letzter Aktualisierung, Mindest-iOS, Kategorie, App-Typ, Team-ID, Store-ID, SDK-Version und Architektur. Ein vorhandenes Kennzeichen lässt sich entfernen, wenn iOS es erlaubt.

Welche Felder und Aktionen sichtbar sind, hängt von iOS und der App ab. Der Tweak löscht keine App-Daten. Die Einstellungen erlauben es, Animation, Speicher, Datumsangaben und technische Details einzeln abzuschalten.

Die Karte verwendet Apples [UIGlassEffect](https://developer.apple.com/documentation/uikit/uiglasseffect) mit dem Stil „Regular“ ab iOS 26. Ist der Effekt nicht verfügbar, verwendet die Karte einen Systemhintergrund.

### OrbitDock

Version 0.1.1 bringt das Paket-Icon. Die Dock-Funktionen bleiben gleich. OrbitDock ist für das waagerechte Standard-Dock eines iPhones mit ursprünglich vier Plätzen gedacht. iPad und iPhone Duo sind in dieser Testversion ausgenommen.

1. Deaktiviere andere Tweaks, die die Anzahl oder Position der Dock-Symbole verändern.
2. Lass die Voreinstellung von acht Plätzen bestehen oder wähle vier bis zehn Plätze.
3. Zieh im Bearbeitungsmodus des Homescreens zwei weitere Apps ins Dock. Beende den Bearbeitungsmodus. Ab sechs Apps lässt sich die Reihe endlos nach links und rechts drehen.
4. Vergleiche **Rad**, **Linear** und **Cover Flow** in den Einstellungen. Das Nachlaufen lässt sich abschalten.

Im Bearbeitungsmodus siehst du alle Apps auf einmal. **Bevor du OrbitDock oder JinSB ausschaltest, zieh alle zusätzlichen Apps zurück auf den Homescreen**, sodass im Dock höchstens vier Apps bleiben. Zum Prüfen empfiehlt es sich, die ursprüngliche Anordnung vorher mit einem Screenshot festzuhalten.

Beide Tweaks lassen sich einzeln installieren. Wenn beide aktiv sind, ist eine Wischbewegung nach oben auf einem App-Symbol für App-Infos vorgesehen, eine seitliche Bewegung im Dock für OrbitDock.

### Seconds

Tippe auf die Uhr links oben, um Sekunden einzublenden. Ein zweiter Tipp schaltet zurück. Optional wechselt die Anzeige nach 5 bis 120 Sekunden von selbst zurück. Beim Sperren endet die Sekundenanzeige.

Die Sekunden verwenden die Schrift der sichtbaren Uhr in Originalgröße. Beim Einblenden gleitet das benachbarte Symbol nach rechts. Bei einer aktiven Dynamic Island kann zusätzlich die Uhr leicht nach links rücken. Falls der Platz insgesamt fehlt, bleibt die normale Uhr stehen. Die Animation lässt sich abschalten. Der Schalter zum Ausblenden der Glocke wirkt nur auf ein erkanntes Stumm-Symbol. Die Statusleiste muss zu SpringBoard gehören und Berührungen annehmen.

### Dawn

Wähle unter **Stil → Dawn** die linksbündige Uhr mit hellem Datum und lavendelfarbenem Batteriebalken. Diese Vorlage lässt die gespeicherten Werte unberührt. **Stil → Eigene Werte** schaltet wieder auf die individuellen Regler um. Die Einstellungen für Mitteilungen funktionieren in beiden Fällen. Deaktiviere andere Sperrbildschirm-Uhren vor dem Test. Öffne anschließend den iPhone-Sperrbildschirm im Hochformat.

- **Mitteilungen** ergänzt zum Beispiel „vor 40 Min. • 17:26“. Wähle Punkt, Strich oder Klammern und optional Sekunden. Schalte **Eigenes Design** aus, wenn du nur die Mitteilungszeiten verwenden willst.
- **Aufbau** verschiebt die Gruppe über zwei Regler. Wähle links, mittig oder rechts und passe Rand und Zeilenabstand an. **Platz für Widgets lassen** begrenzt die Schriftgröße anhand der nativen Uhrfläche. Schalte die Option für besonders große Ziffern aus. Manuelle Verschiebungen können andere Elemente überdecken.
- **Uhr** bietet neun Schriften und den PostScript-Namen einer auf dem iPhone verfügbaren Schrift. Fehlt die Schrift, greift die Systemschrift. Passe Stärke der Systemschrift, Zifferngröße, 12- oder 24-Stunden-Format, Sekunden, Trennzeichen, führende Null und die Position der Uhr an.
- **Datum** kann oberhalb oder unterhalb der Uhr stehen, ausgeblendet werden oder im Apple-Layout bleiben. Wähle Format, eigene Zeile oder Textzusatz, Kalenderwoche, Großschreibung, Schriftgröße, Ausrichtung und Position. Ein eigener Text ist auf dem gesperrten Gerät sichtbar.
- **Batterie** zeigt Balken, Segmente oder Prozent und lässt sich separat ausrichten oder ganz abschalten. Breite und Höhe des Balkens, Textgröße, Ladehinweis und Warnfarbe sind einstellbar. Ohne gültigen Wert entfällt die Zeile.
- **Farben** enthält fünf Paletten und eigene Hexfarben für Uhr, Datum und Batterie. Dazu kommen Textschatten, Deckkraft und ein optionaler Hintergrund mit verstellbaren Ecken. Glas verwendet [UIGlassEffect](https://developer.apple.com/documentation/uikit/uiglasseffect) und fällt bei fehlender Unterstützung auf eine dunkle Fläche zurück.

**Grenzen der Testversion**

Die Elemente lassen sich über die JinSB-Regler verschieben. Die Apple-Widgets, die Schnellaktionen und das Entsperren bleiben bei iOS. Dawn braucht eine erkennbare und sichtbare iOS-Uhr. Ist die Datumszeile nicht eindeutig erkennbar, bleibt die iOS-Zeile stehen. Im Querformat, bei einer abgeschnittenen Uhrfläche oder nach dem Ausschalten kehrt die Originaluhr zurück.

Der Zusatz neben einer Mitteilung verwendet den Zeitpunkt, den iOS im sichtbaren Kopf für sie hinterlegt. Dieser kann vom tatsächlichen Empfang abweichen. Fehlt Platz oder ein eindeutiger Wert, bleibt die relative Zeit allein stehen. Dawn fragt keine Meldungstexte ab. Nach einem Wechsel der Mitteilungen kann die Ergänzung kurz verzögert erscheinen.

## Teststand

Die automatisierten Tests simulieren iOS-Oberflächen und prüfen die Paketdateien. Bitte prüfe Darstellung und Gesten auf deinem Gerät. Für Rückmeldungen helfen Gerätemodell, iOS-Version, JinSB-Version und die beobachtete Reaktion.

## Neue Tweaks und Icons

Jeder Tweak erhält ein eigenes minimales Motiv. Verwende wenige, klar unterscheidbare Formen, eine eigene Grundfarbe und prüfe die Lesbarkeit auch bei 16 Pixeln. Die editierbaren Vorlagen für Icon Composer liegen unter [Artwork](Artwork).

1. Lege in `tweaks/<Name>/` eine `package.json`, eine `tweak.js` und ein quadratisches `icon.png` mit 256 × 256 Pixeln ab. Das Icon der Quelle liegt im Stammverzeichnis.
2. Erhöhe bei Änderungen die Paketversion. Erstelle das Paket mit `node tools/build.mjs <Name>`. Der Build veröffentlicht keine Pakete ohne Icon und überschreibt keine früheren Versionen.
3. Prüfe mit `node tools/build.mjs --check` und `node --test tools/test-*.mjs`. Stelle anschließend die neue Paketliste mit den zugehörigen Dateien aus `icons/` und `packages/` gemeinsam bereit.
