# <img src="icon.png" width="48" alt=""> Quellen für LiveContainer

**Quellen** ergänzt LiveContainer 3.8.18 um den Tab **Updates**. Er zeigt, welche deiner bereits eingetragenen AltStore-Quellen zu den sichtbaren, ungesperrten Apps in LiveContainer passen. Ein Treffer bedeutet, dass die Bundle-IDs übereinstimmen. Daraus lässt sich weder die ursprüngliche Herkunft noch die Echtheit einer App ableiten.

## Einrichten

**[Quellen.dylib herunterladen · Version 0.1.0](https://raw.githubusercontent.com/mattisklein/jinsb-source/430bd2b13d458ebb9a1210d9ec6c314e7c5869e9/addons/Quellen/releases/0.1.0/Quellen.dylib)**

Alternativ findest du den Download in JinSB unter **Tweaks → Quellen → LiveContainer → Quellen.dylib laden**. Der JinSB-Eintrag ist optional. Er öffnet nur die von dir gewählte Adresse. Falls deine JinSB-Version die Auswahl beibehält, wähle vor einem erneuten Download zuerst **Auswählen**.

1. Sichere die Datei in der Dateien-App. Öffne in der Hauptinstanz von LiveContainer **Einstellungen → Add-ons**, damit LiveContainer den Ordner für UI-Add-ons anlegt.
2. Öffne in LiveContainer **Tweaks → UIAddOns → + → Tweak importieren** und wähle `Quellen.dylib`. Die Erweiterung gehört in den [Ordner für UI-Add-ons](https://github.com/LiveContainer/LiveContainer/blob/527ea7ec64b4a2ac9de4016cc7d20969a32e81f1/LiveContainerSwiftUI/Models/LCAddOn.swift#L40-L57) der Hauptinstanz.
3. Aktiviere die integrierte Quellenverwaltung und das Add-on in LiveContainer. Starte LiveContainer neu und blende bei Bedarf die Tabs **Quellen** und **Updates** ein.
4. Über **Updates → Quellen in LiveContainer verwalten** kannst du neue Kataloge eintragen. Mit **Updates → Quellen prüfen** startest du den Vergleich.

Die veröffentlichte Datei wurde für iOS auf arm64 gebaut. Ihr SHA-256-Prüfwert ist `070a1762b61d8fbe1a9737ebeea299a1937d55fa101c0e330ee17dbbd84c3611`.

## Eine App aktualisieren

Bei mehreren Treffern wählst du die gewünschte Quelle durch Antippen. Die Nummer neben dem Namen entspricht dem Eintrag unter **Quellen** am Listenende. Über **Zuordnung vergessen** löschst du deine Wahl. Bei einer einzigen passenden Quelle schlägt die Erweiterung diese automatisch vor, sofern alle Kataloge erreichbar sind. Fehlt eine gemerkte Quelle, bleibt die Auswahl offen.

**Aktualisieren …** erscheint nur bei eindeutig neuerer Version und gültigem HTTPS-Link. Prüfe im Dialog die Bundle-ID, beide Versionen und den Download-Host. **Abbrechen** verwirft den Vorgang. **Übergeben** öffnet den Apps-Tab und übergibt den Link an LiveContainer. LiveContainer kann daraufhin direkt mit dem Download beginnen. Installation und Signierung bleiben bei LiveContainer. Es gibt keine automatischen Updates.

## Grenzen und Datenschutz

- Die Prüfung vergleicht numerische Versionsangaben wie `2.10` und `2.9`. `2.0` und `2.0.0` zählen als gleich. Buildnummern bleiben außen vor. Zusätze wie `-beta` verhindern den automatischen Versionsvergleich.
- Bei modernen AltStore-Listen zählt der erste Eintrag unter `versions`. Ältere Quellen dürfen `version` und `downloadURL` direkt an der App angeben. Relative Links werden gegen die eingetragene Katalogadresse aufgelöst.
- Fehlende oder mehrdeutige Einträge, doppelte lokale Bundle-IDs und ungültige Download-Adressen verhindern die Übergabe. Ein fehlender Treffer kann auch an einer geänderten Bundle-ID liegen.
- Nur HTTPS-Kataloge bis 8 MiB werden gelesen. HTTP, lokale Dateien, eingebettete Zugangsdaten und Umleitungen der Kataloganfrage auf HTTP werden abgewiesen. Die Erweiterung zeigt Ladefehler für jede Quelle einzeln an.
- Der Abgleich erfolgt lokal. Die Erweiterung lädt die eingetragenen Kataloge ohne App-Liste, Cookies, dauerhaften Netzwerk-Cache oder Telemetrie. Wie bei jedem Abruf sehen die jeweiligen Server die Anfrage einschließlich ihrer eigenen URL und der IP-Adresse.
- Als Präferenz werden nur SHA-256-Fingerabdrücke von Bundle-ID und Katalogadresse in LiveContainers lokalen Einstellungen gespeichert. Die ursprüngliche Quellenliste bleibt unverändert.
- Beim Verlassen des Tabs oder Wechsel in den Hintergrund wird die App-Ansicht geleert. Unmittelbar vor der Übergabe prüft die Erweiterung erneut Sichtbarkeit, Sperre, Version, Quelle und aktiven Tab.

## Bauen und prüfen

Vorausgesetzt wird ein Mac mit Xcode und iPhoneOS-SDK. Das Ziel ist ein iPhone mit arm64 und iOS 16 oder neuer. Im Ordner `addons/Quellen` ausführen.

```sh
./test.sh
./build.sh /tmp/Quellen.dylib
```

Der Build erzeugt ausschließlich die dynamische Bibliothek. Das Skript installiert nichts und verwendet keine externe Abhängigkeit. Die lokalen Tests prüfen die App-Auswahl mit simuliertem Host sowie den Versionsvergleich, die Quellenauswahl, das Merken und Löschen, die URL-Regeln und simulierte HTTP-Antworten. Sie benötigen weder Internet noch persönliche App-Daten.

Für den Gerätetest zuerst mit zwei Quellen für dieselbe Test-App prüfen, dass erst nach einer Auswahl ein Update angeboten wird. Dann den Tab neu öffnen, die gespeicherte Wahl kontrollieren und den Übergabedialog abbrechen. Zum Schluss die Test-App sperren und sicherstellen, dass sie aus der Liste verschwindet. Die echte Tab-Einbindung und die Übergabe an LiveContainer müssen auf einem passenden Gerät geprüft werden.

## Schnittstellen

Die Registrierung und die Tabwechsel erfolgen über [LCUITweakHelper](https://github.com/LiveContainer/LiveContainer/blob/527ea7ec64b4a2ac9de4016cc7d20969a32e81f1/LiveContainerSwiftUI/Utilities/LCUITweakHelper.h). Die App-Liste kommt aus [LCAppManagement](https://github.com/LiveContainer/LiveContainer/blob/527ea7ec64b4a2ac9de4016cc7d20969a32e81f1/LiveContainerSwiftUI/Utilities/LCAppManagement.swift). Für Quellen und Übergabe orientiert sich die Erweiterung an [LiveContainers eingebauter Quellenverwaltung](https://github.com/LiveContainer/LiveContainer/blob/527ea7ec64b4a2ac9de4016cc7d20969a32e81f1/AddOns/LCSourceManagerAddOn/LCAltStoreSourcesView.swift). Der Einstellungsschlüssel `LCAltStoreSourceURLs` und die Nachricht `InstallAppNotification` können sich mit neueren Host-Versionen ändern.
