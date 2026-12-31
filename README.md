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
| <img src="tweaks/AppInfo/icon.png" width="32" alt=""> [App-Infos](tweaks/AppInfo) | 0.2.0 | `io.github.mattisklein.appinfo` |
| <img src="tweaks/OrbitDock/icon.png" width="32" alt=""> [OrbitDock](tweaks/OrbitDock) | 0.1.1 | `io.github.mattisklein.orbitdock` |
| <img src="tweaks/Breitbild/icon.png" width="32" alt=""> [Breitbild](tweaks/Breitbild) | 0.1.0 | `io.github.mattisklein.breitbild` |
| <img src="tweaks/Zwischenzeit/icon.png" width="32" alt=""> [Zwischenzeit](tweaks/Zwischenzeit) | 0.1.0 | `io.github.mattisklein.zwischenzeit` |
| <img src="tweaks/Vergleich/icon.png" width="32" alt=""> [Vergleich](tweaks/Vergleich) | 0.1.0 | `io.github.mattisklein.vergleich` |

### App-Infos

Wische auf einem App-Symbol nach oben. Die Karte federt ins Bild. Wische am oberen Rand der Karte nach unten, tippe auf das X oder neben die Karte, um sie zu schließen.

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

## Tweaks für einzelne Apps

Installiere das gewünschte Paket unter **Sources**. Wähle anschließend im Bereich **Apps** von JinSB die jeweilige App aus und aktiviere den Tweak mit **Inject**. Lass JinSB im Hintergrund geöffnet. Nach dem vollständigen Beenden der Ziel-App ist dieser Schritt erneut nötig. Siehe hierzu die [Anleitung von JinSB](https://github.com/34306/jinsb#tweaks-for-apps).

### Breitbild · Safari

1. Öffne in Safari ein Video im nativen iOS-Vollbildplayer und drehe das iPhone. Im Modus **Mitdrehen** folgt die Fensteransicht der von iOS gemeldeten Gerätelage.
2. Wenn die Ausrichtungssperre eine Lageänderung unterdrückt, probiere **Direkt quer**. Dann fordert Breitbild beim Öffnen sofort Querformat an.
3. Schließe das Video. Hat der Tweak eine Drehung angefordert, fragt er für dasselbe Fenster wieder die ursprüngliche Ausrichtung an.

iOS entscheidet, welche Drehungen möglich sind. Die Einstellung im Kontrollzentrum bleibt unverändert. Eingebettete Videos, Bild-in-Bild, eigene HTML-Player und andere Apps sind ausgenommen.

### Zwischenzeit · Uhr

Starte einen Timer und tippe ihn an. Sobald die sichtbare Restzeit herunterzählt, erscheint die geschätzte Enduhrzeit. **+1** steht für morgen. Sekunden sind optional. Prüfe auch das Pausieren, Fortsetzen und Verlängern. Bei mehreren Timern hängt die Anzeige vom Platz in der jeweiligen Zeile ab. Die Timer selbst bleiben unverändert.

Der Tweak braucht sichtbare, lesbare Zeitwerte in der Uhr-App. Zeichnet die App die Ziffern ohne zugänglichen Text, bleibt die Anzeige aus.

### Vergleich · Fotos

1. Öffne ein einzelnes Foto und tippe auf **A wählen**. Blättere zum zweiten Bild und tippe auf **B wählen**.
2. Wenn die Bildansicht nicht erkannt wird, nutze in Fotos **Teilen → Foto kopieren** und wähle im Hinweis **Kopiertes Foto einsetzen**. Nur dieser Knopf fordert ein Bild aus der Zwischenablage an.
3. Ziehe zwei Finger auseinander oder tippe doppelt zum Zoomen. Ziehe mit einem Finger, um beide Ansichten zusammen zu verschieben. **1×** setzt den Ausschnitt zurück.
4. Über den Stern behältst du das bessere Bild für die nächste Runde. Die Vergleiche nutzen die geladenen Vorschauen oder von dir eingesetzte Bilder. Die Auswahl ist temporär und ändert weder Originale noch Favoriten der Mediathek.

## Teststand

Die automatisierten Tests simulieren die Oberfläche. Das Aussehen des Glases, das Verhalten der Gesten und die Verfügbarkeit einzelner Aktionen müssen auf dem jeweiligen iPhone geprüft werden. Für Rückmeldungen helfen Gerätemodell, iOS-Version, JinSB-Version und die beobachtete Reaktion auf die Geste.

## Neue Tweaks und Icons

Jeder Tweak erhält ein eigenes minimales Motiv. Verwende wenige, klar unterscheidbare Formen, eine eigene Grundfarbe und prüfe die Lesbarkeit auch bei 16 Pixeln. Die editierbaren Vorlagen für Icon Composer liegen unter [Artwork](Artwork).

1. Lege in `tweaks/<Name>/` eine `package.json`, eine `tweak.js` und ein quadratisches `icon.png` mit 256 × 256 Pixeln ab. Das Icon der Quelle liegt im Stammverzeichnis.
2. Erhöhe bei Änderungen die Paketversion. Erstelle das Paket mit `node tools/build.mjs <Name>`. Der Build veröffentlicht keine Pakete ohne Icon und überschreibt keine früheren Versionen.
3. Prüfe mit `node tools/build.mjs --check` und `node --test tools/test-*.mjs`. Stelle anschließend die neue Paketliste mit den zugehörigen Dateien aus `icons/` und `packages/` gemeinsam bereit.
