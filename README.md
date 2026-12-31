# mattisklein · JinSB

Öffentliche Testquelle für zwei unabhängig installierbare Tweaks.

## Quelle hinzufügen

Öffne in [JinSB](https://github.com/34306/jinsb) **Sources → +** und füge diese Adresse ein.

```text
https://raw.githubusercontent.com/mattisklein/jinsb-source/main/repo.json
```

Zieh die Liste unter **Sources** nach unten, um nach Aktualisierungen zu suchen. GitHub kann die [Paketliste](https://raw.githubusercontent.com/mattisklein/jinsb-source/main/repo.json) einige Minuten zwischenspeichern.

## Testversionen

| Tweak | Version | Paket-ID |
| --- | --- | --- |
| [App-Infos](tweaks/AppInfo) | 0.1.0 | `io.github.mattisklein.appinfo` |
| [OrbitDock](tweaks/OrbitDock) | 0.1.0 | `io.github.mattisklein.orbitdock` |

### App-Infos

Wische auf dem Homescreen auf einem App-Symbol nach oben. Für die ausgewählte App erscheint eine Infokarte. Tippe auf die Bundle-ID, um sie zu kopieren, oder neben die Karte, um sie zu schließen.

Die Karte zeigt nur verfügbare Angaben. Version, Build, Speichergrößen und Datumsangaben können je nach App und iOS-Version fehlen. Speicherangaben, Datumsangaben und die Einblendanimation lassen sich getrennt ausschalten. Der Tweak löscht keine App-Daten.

### OrbitDock

OrbitDock 0.1.0 ist für das waagerechte Standard-Dock eines iPhones mit ursprünglich vier Plätzen gedacht. iPad und iPhone Duo sind in dieser Testversion ausgenommen.

1. Deaktiviere andere Tweaks, die die Anzahl oder Position der Dock-Symbole verändern.
2. Lass die Voreinstellung von acht Plätzen bestehen oder wähle vier bis zehn Plätze.
3. Zieh im Bearbeitungsmodus des Homescreens zwei weitere Apps ins Dock. Beende den Bearbeitungsmodus. Ab sechs Apps lässt sich die Reihe endlos nach links und rechts drehen.
4. Vergleiche **Rad**, **Linear** und **Cover Flow** in den Einstellungen. Das Nachlaufen lässt sich abschalten.

Im Bearbeitungsmodus siehst du alle Apps auf einmal. **Bevor du OrbitDock oder JinSB ausschaltest, zieh alle zusätzlichen Apps zurück auf den Homescreen**, sodass im Dock höchstens vier Apps bleiben. Zum Prüfen empfiehlt es sich, die ursprüngliche Anordnung vorher mit einem Screenshot festzuhalten.

Beide Tweaks lassen sich einzeln installieren. Wenn beide aktiv sind, ist eine Wischbewegung nach oben auf einem App-Symbol für App-Infos vorgesehen, eine seitliche Bewegung im Dock für OrbitDock.

### Teststand

Die Tests simulieren die Oberfläche. Die Funktion auf einem echten iPhone ist noch offen. Für Rückmeldungen helfen Gerätemodell, iOS-Version, JinSB-Version und die beobachtete Reaktion auf die Geste.
