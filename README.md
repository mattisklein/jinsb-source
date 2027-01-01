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
| <img src="tweaks/CineShift/icon.png" width="32" alt=""> [CineShift](tweaks/CineShift) | 0.3.0 | `io.github.mattisklein.breitbild` |
| <img src="tweaks/OrbitDock/icon.png" width="32" alt=""> [OrbitDock](tweaks/OrbitDock) | 0.1.1 | `io.github.mattisklein.orbitdock` |
| <img src="tweaks/Sekundentipp/icon.png" width="32" alt=""> [Seconds](tweaks/Sekundentipp) | 0.4.0 | `io.github.mattisklein.seconds.bar` |

## CineShift für Quiche Browser

CineShift ist das Update für **Breitbild**. Installiere es unter **Sources** und aktiviere es unter **Apps → Quiche Browser → Inject**. Falls die vorherige Version noch läuft, beende Quiche vollständig, öffne es erneut und aktiviere CineShift wieder.

Öffne in Quiche ein Video über die Vollbildtaste des iOS-Players. **Direkt quer** fordert sofort Querformat an, auch bei aktiver Ausrichtungssperre. Mit **Insel links** oder **Insel rechts** legst du fest, auf welcher Seite die Dynamic Island liegt. **Mitdrehen** folgt der vom iPhone gemeldeten Gerätelage.

Beim Verlassen des Vollbilds fordert CineShift Hochformat an, selbst wenn das Video bereits im Querformat gestartet ist. Falls iOS beim Schließen noch mit der Animation beschäftigt ist, prüft CineShift die Ausrichtung erneut. Die Einstellung im Kontrollzentrum bleibt unverändert. Eingebettete Videos und Bild-in-Bild lösen keinen Wechsel ins Querformat aus. Eigene Webplayer können sich anders verhalten. iOS entscheidet, welche Drehung Quiche ausführen darf.

## System-Tweaks

### OrbitDock

Version 0.1.1 bringt das Paket-Icon. Die Dock-Funktionen bleiben gleich. OrbitDock ist für das waagerechte Standard-Dock eines iPhones mit ursprünglich vier Plätzen gedacht. iPad und iPhone Duo sind in dieser Testversion ausgenommen.

1. Deaktiviere andere Tweaks, die die Anzahl oder Position der Dock-Symbole verändern.
2. Lass die Voreinstellung von acht Plätzen bestehen oder wähle vier bis zehn Plätze.
3. Zieh im Bearbeitungsmodus des Homescreens zwei weitere Apps ins Dock. Beende den Bearbeitungsmodus. Ab sechs Apps lässt sich die Reihe endlos nach links und rechts drehen.
4. Vergleiche **Rad**, **Linear** und **Cover Flow** in den Einstellungen. Das Nachlaufen lässt sich abschalten.

Im Bearbeitungsmodus siehst du alle Apps auf einmal. **Bevor du OrbitDock oder JinSB ausschaltest, zieh alle zusätzlichen Apps zurück auf den Homescreen**, sodass im Dock höchstens vier Apps bleiben. Zum Prüfen empfiehlt es sich, die ursprüngliche Anordnung vorher mit einem Screenshot festzuhalten.

### Seconds

**Sperrbildschirm**
Seconds zeigt die Sekunden standardmäßig rechts unter der großen Uhr in einem kleinen Glasfeld. Die gestreckten Ziffern, das Datum und die Widgets behalten ihre Position. Wähle in JinSB die Ausrichtung, die Schriftgröße von 16 bis 34 Punkten und den Glashintergrund. Auf Systemen ohne nativen Glaseffekt ist der Hintergrund halbtransparent. Die Anzeige nimmt keine Berührungen entgegen. Wenn ein erkanntes Widget im Weg ist, sucht Seconds einen freien Platz unter der Uhr. Fehlt der Platz, bleibt das Feld ausgeblendet.

**Statusleiste**
Die Sekunden sind bei jedem Start sichtbar. Ein kurzer Tipp auf die kleine Uhr schaltet die Sekunden dort um. Wischen, App-Wechsel und Sperren erhalten die Auswahl. Die große Uhr hat einen eigenen Schalter. In der Statusleiste bleiben Schrift und Größe erhalten. Das Nachbarsymbol rückt bei Bedarf zur Seite. Die Animation und die Anzeige des Stumm-Symbols lassen sich abschalten.

**Minutenwechsel**
Seconds gleicht die Sekunden mit der von iOS angezeigten Minute ab. Wenn die alte Minute noch sichtbar ist, bleibt auch die Sekundenanzeige kurz bei 59. Sobald die Minute wechselt, zeigt Seconds den aktuellen Sekundenwert. Falls iOS bei einer Uhr keine auslesbare Uhrzeit liefert, richtet sich die Anzeige nach der Systemzeit.

Aktualisiere die Quelle unter **Sources** und installiere das Update. Wenn JinSB die alte Version noch als geladen meldet, starte die JinSB-Sitzung neu.

## Teststand

Die automatisierten Tests simulieren iOS-Oberflächen und prüfen die Paketdateien. Bitte prüfe Darstellung und Gesten auf deinem Gerät. Für Rückmeldungen helfen Gerätemodell, iOS-Version, JinSB-Version und die beobachtete Reaktion.

## Neue Tweaks und Icons

Jeder Tweak erhält ein eigenes minimales Motiv. Verwende wenige, klar unterscheidbare Formen, eine eigene Grundfarbe und prüfe die Lesbarkeit auch bei 16 Pixeln. Die editierbaren Vorlagen für Icon Composer liegen unter [Artwork](Artwork).

1. Lege in `tweaks/<Name>/` eine `package.json`, eine `tweak.js` und ein quadratisches `icon.png` mit 256 × 256 Pixeln ab. Das Icon der Quelle liegt im Stammverzeichnis.
2. Erhöhe bei Änderungen die Paketversion. Erstelle das Paket mit `node tools/build.mjs <Name>`. Der Build veröffentlicht keine Pakete ohne Icon und überschreibt keine früheren Versionen.
3. Prüfe mit `node tools/build.mjs --check` und `node --test tools/test-*.mjs`. Stelle anschließend die neue Paketliste mit den zugehörigen Dateien aus `icons/` und `packages/` gemeinsam bereit.
