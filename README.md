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
| <img src="tweaks/Vergleich/icon.png" width="32" alt=""> [Vergleich](tweaks/Vergleich) | 0.2.0 | `io.github.mattisklein.vergleich` |
| <img src="tweaks/Zwischenzeit/icon.png" width="32" alt=""> [Zwischenzeit](tweaks/Zwischenzeit) | 0.2.0 | `io.github.mattisklein.zwischenzeit` |
| <img src="tweaks/Breitbild/icon.png" width="32" alt=""> [Breitbild](tweaks/Breitbild) | 0.2.0 | `io.github.mattisklein.breitbild` |
| <img src="tweaks/Detailstopp/icon.png" width="32" alt=""> [Detailstopp](tweaks/Detailstopp) | 0.1.0 | `io.github.mattisklein.detailstopp` |
| <img src="tweaks/Versandkopie/icon.png" width="32" alt=""> [Versandkopie](tweaks/Versandkopie) | 0.1.0 | `io.github.mattisklein.versandkopie` |
| <img src="tweaks/Antwortteile/icon.png" width="32" alt=""> [Antwort in Teilen](tweaks/Antwortteile) | 0.1.0 | `io.github.mattisklein.antwortteile` |
| <img src="tweaks/Zeitfenster/icon.png" width="32" alt=""> [Passt noch rein?](tweaks/Zeitfenster) | 0.1.0 | `io.github.mattisklein.zeitfenster` |
| <img src="tweaks/WiederDa/icon.png" width="32" alt=""> [Wieder da](tweaks/WiederDa) | 0.1.0 | `io.github.mattisklein.wiederda` |
| <img src="tweaks/Linkstapel/icon.png" width="32" alt=""> [Linkstapel](tweaks/Linkstapel) | 0.1.0 | `io.github.mattisklein.linkstapel` |
| <img src="tweaks/NurNeues/icon.png" width="32" alt=""> [Nur Neues](tweaks/NurNeues) | 0.1.0 | `io.github.mattisklein.nurneues` |

Die [Erweiterung für LiveContainer](addons/Quellen) ist ein separates UI-Add-on für LiveContainer. Sie erscheint dort als Tab **Updates**.

## System-Tweaks

**Beim Umstieg von Version 0.1.0** aktualisiere Vergleich, Zwischenzeit und Breitbild. Beende JinSB einmal vollständig und starte es erneut. Kontrolliere, dass Vergleich und Zwischenzeit als System-Tweaks und Breitbild bei Quiche erscheinen. Bereits geladene Skripte werden unter Umständen erst nach dem Neustart ersetzt.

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

### Vergleich

Lege das Fotos-Symbol auf den Homescreen. Wähle in Fotos zwei Bilder aus und tippe auf **Teilen → Fotos kopieren**. Wechsle zum Homescreen und tippe beim Fotos-Symbol auf **A/B → Kopierte Fotos einsetzen**. Nur dieser Knopf fordert Bilder aus der Zwischenablage an. Bei Bedarf nacheinander einsetzen. Falls iOS den Zugriff auf die Bilder nicht erlaubt, bleibt die Ansicht leer.

Zoome durch Aufziehen oder Doppeltippen. Ziehe mit einem Finger, um beide Ansichten zusammen zu verschieben. **1×** setzt den Ausschnitt zurück. Mit dem Stern behältst du das bessere Bild für die nächste Runde. Nach zwei Minuten ohne Eingabe, beim Schließen oder beim Sperren wird die Auswahl verworfen. Die Mediathek bleibt unverändert.

### Zwischenzeit

Öffne bei laufendem Timer die erweiterte Timeransicht im Kontrollzentrum oder die Live-Aktivität. Zwischenzeit sucht in der Systemoberfläche nach lesbaren Sekundenwerten in Timer-Ansichten. Nach einem bestätigten Countdown-Schritt erscheint die geschätzte Enduhrzeit. **+1** steht für morgen. Sekunden sind optional. Bei einer Pause verschwindet die Schätzung.

Diese Variante ist experimentell. Bei ausgelagerten, rein grafischen oder nicht zuordenbaren Ansichten erscheint keine Endzeit. Es gibt keine Aktivierung in der Uhr-App. Der Tweak verändert keine Timer.

## Tweaks für einzelne Apps

Installiere das gewünschte Paket unter **Sources**. Wähle anschließend im Bereich **Apps** von JinSB die jeweilige App aus und aktiviere den Tweak mit **Inject**. Lass JinSB im Hintergrund geöffnet. Nach dem vollständigen Beenden der Ziel-App ist dieser Schritt erneut nötig. Siehe hierzu die [Anleitung von JinSB](https://github.com/34306/jinsb#tweaks-for-apps).

### Breitbild · Quiche Browser

Öffne in Quiche ein Video im nativen iOS-Vollbildplayer und drehe das iPhone. Im Modus **Mitdrehen** folgt die Fensteransicht der von iOS gemeldeten Gerätelage. Bei aktiver Ausrichtungssperre meldet iOS eventuell keine Lageänderung. Dann fordert **Direkt quer** beim Öffnen sofort Querformat an. Nach dem Schließen fragt Breitbild die ursprüngliche Ausrichtung an. iOS entscheidet, welche Drehung möglich ist. Die Einstellung im Kontrollzentrum bleibt unverändert. Eingebettete Videos, Bild-in-Bild und eigene Webplayer sind ausgenommen.

### Detailstopp · TikTok

Pausiere einen Clip mit sichtbarer Zeitleiste. Tippe auf **Detail** und warte kurz. Ziehe auf der Leiste nach links oder rechts und bewege den Finger dabei nach oben, um kleinere Schritte zu machen. Bedienungshilfen-Regler verwenden die von TikTok vorgegebenen Schritte. Bei unklarer oder nicht erkennbarer Zeitleiste bleibt die Steuerung aus.

### Versandkopie · WhatsApp

Tippe im Chatbereich zweimal mit zwei Fingern. Wähle im lokalen Editor deinen Screenshot und ziehe Rechtecke über private Stellen. Tippe auf **Prüfen** und kontrolliere das Bild bei **2×**. Kopiere die neu gerenderte PNG über **Kopieren** oder durch langes Drücken auf das Vorschaubild. Setze sie selbst in den Chat ein. Das Original bleibt unverändert. Es gibt keinen automatischen Versand. Benötigt WebKit und die Systemauswahl für Bilder.

### Antwort in Teilen · WhatsApp

Kopiere deine gewünschten Fragen und halte zwei Finger kurz ruhig auf dem Chat. Tippe auf **Fragen einsetzen**. Neue Zeilen und Fragezeichen trennen die Fragen. Wähle eine Nummer zum Lesen und hake sie ab, wenn du geantwortet hast. **−** klappt die Leiste ein. **×** verwirft alle Fragen. Sie sind vorübergehend in WhatsApp sichtbar, auch beim Wechsel des Chats. Beim Wechsel in den Hintergrund werden sie geleert. Dein Entwurf bleibt unverändert.

### Passt noch rein? · Spotify

Scrolle ganz nach oben in der Warteschlange und tippe auf **Abfahrt wählen**. Die Linie bezieht sich auf sichtbare Folgetitel bei normalem Tempo. Fehlen Zeitangaben, kannst du in den Einstellungen Ersatzzeiten festlegen und die Schätzung einschalten. **≈** steht für eine Schätzung, **≥** bedeutet, dass alle sichtbaren Folgetitel hineinpassen. Überblendungen, Werbung und Wiederholungen werden nicht berücksichtigt.

### Wieder da · Spotify

Halte in einer Playlist den Titelbereich des Miniplayers für etwa 0,6 Sekunden gedrückt. Nach **Position gemerkt** kannst du Alben öffnen. Halte den Miniplayer erneut gedrückt, um zurückzuspringen. **Zur Entdeckung** führt wieder zum Album. Die Navigation muss in derselben Sitzung erhalten bleiben.

### Linkstapel · X

Teile einen Post und tippe auf **+ Post**, falls genau eine Post-Adresse erkennbar ist. Alternativ nutze in X **Link kopieren** und dann **Stapel → Post-Link einsetzen**. Nur dieser Tipp liest die Zwischenablage. Sortiere die Adressen mit den Pfeilen und kopiere alle als Liste. Der Stapel ist temporär.

### Nur Neues · X

Aktualisiere den Startfeed wie gewohnt. Der Tweak merkt sich den zuvor obersten erkennbaren Beitrag und zeichnet beim Wiederfinden automatisch eine Linie darüber. Erst dann ist das Ziel für **Zur Grenze** bekannt. X kann den Feed neu sortieren, Beiträge ausblenden oder andere Oberflächen verwenden. Die Linie kennzeichnet daher einen Lesestand und garantiert keine zeitliche Reihenfolge.

## Teststand

Die automatisierten Tests simulieren die Oberflächen der Ziel-Apps. Den PNG-Export kannst du auf dem Mac mit `swift tools/test-editor.swift` in WebKit prüfen. Das Aussehen des Glases, das Verhalten der Gesten und die Verfügbarkeit einzelner Aktionen müssen auf dem jeweiligen iPhone geprüft werden. Für Rückmeldungen helfen Gerätemodell, iOS-Version, JinSB-Version und die beobachtete Reaktion auf die Geste.

## Neue Tweaks und Icons

Jeder Tweak erhält ein eigenes minimales Motiv. Verwende wenige, klar unterscheidbare Formen, eine eigene Grundfarbe und prüfe die Lesbarkeit auch bei 16 Pixeln. Die editierbaren Vorlagen für Icon Composer liegen unter [Artwork](Artwork).

1. Lege in `tweaks/<Name>/` eine `package.json`, eine `tweak.js` und ein quadratisches `icon.png` mit 256 × 256 Pixeln ab. Das Icon der Quelle liegt im Stammverzeichnis.
2. Erhöhe bei Änderungen die Paketversion. Erstelle das Paket mit `node tools/build.mjs <Name>`. Der Build veröffentlicht keine Pakete ohne Icon und überschreibt keine früheren Versionen.
3. Prüfe mit `node tools/build.mjs --check` und `node --test tools/test-*.mjs`. Stelle anschließend die neue Paketliste mit den zugehörigen Dateien aus `icons/` und `packages/` gemeinsam bereit.
