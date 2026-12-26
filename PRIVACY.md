[Deutsch](README.md) · [English](README.en.md)

# Datenschutz im Betrieb

**Ein gemeinsamer Arbeitsplatz.** Geräte mit dem Arbeitsplatzpasswort haben Zugriff auf denselben Bestand. Das Wissen einzelner Spielfiguren schützt keine Dateien vor anderen angemeldeten Menschen. Verwende HTTPS und ein eigenes Passwort. Melde dich auf gemeinsam genutzten Geräten ab.

|Ort|Daten und Kontrolle|
|---|---|
|Browser|Ein Sitzungscookie dient der Anmeldung. Farbschema und Ansicht bleiben im lokalen Browserspeicher. Heruntergeladene Exporte, Geräteansichten und Bildschirmaufnahmen verwaltest du selbst.|
|Debian-Server|Dauerhafte Spiele und Vorlagen liegen unter `/var/lib/rpffree/data`, Einstellungen und Passwortprüfwert unter `/var/lib/rpffree/config`. Netz- und optionale Zugangsdaten liegen unter `/etc/rpffree`. Systemadministratoren können auf diese Dateien zugreifen.|
|Temporäre Geschichte|Der Spielstand bleibt im Tab. Zum Antworten verarbeiten Anwendung und gewählte Dienste Inhalte im Arbeitsspeicher. Verwerfen oder Neuladen beendet die flüchtige Geschichte. Bewusst gespeicherte Vorlagen und Downloads bleiben davon getrennt.|
|Zusatzdienste|Textmodelle erhalten den ausgewählten Kontext. Bilddienste erhalten Bildvorgaben, ein beauftragter Sichtdienst möglicherweise ein Bild. Sprachdienste erhalten vorzulesenden Text. Gerätefunktionen hängen vom jeweiligen Browser und Betriebssystem ab. Prüfe jedes Ziel vor Verwendung.|
|Wartung|Die optionale Suche fragt api.github.com nach öffentlichen Releases des Projektarchivs. Der Link öffnet GitHub erst beim Anklicken. Ein externer Dienst kann Netzwerkdaten wie Adresse, Zeit und angeforderte Datei sehen. Die Suche benötigt keine Rollenspielinhalte. Lokale Sicherungen enthalten auch vertrauliche Einstellungen.|
|Entfernung|In der Anwendung gelöschte Inhalte können in älteren Sicherungen, Exporten und fremden Diensten weiterbestehen. [Aufbewahrung und Löschung](docs/operations.de.md).|

Die Anwendung kann die Aufbewahrung durch fremde Dienste, Browserwiederherstellung, Erweiterungen, Betriebssystem, Proxy oder Speicherabbilder nicht kontrollieren. Verwende für flüchtige Spiele nur zuvor überprüfte Ziele. Der private Spielmodus ersetzt keine solche Prüfung.

Diese Hinweise betreffen die lokale Software. Für einen von Dritten betriebenen Dienst gelten zusätzlich die Informationen seines Betreibers. Bei einem öffentlichen Fehlerbericht können Kontodaten und Beitrag dauerhaft sichtbar werden. Verwende ausschließlich neutrale Beispiele. [GitHub-Datenschutzhinweise](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

# Privacy in operation

**One shared workspace.** Devices using the workspace password share the same data. Character knowledge limits do not restrict access by signed-in people. Use HTTPS and a unique password. Sign out on shared devices.

- The browser uses a session cookie and stores theme and layout locally. Manage downloads, layout exports and screenshots yourself.
- Persistent stories and templates live in `/var/lib/rpffree/data`. Settings and the password verifier live in `/var/lib/rpffree/config`. Network files and optional credentials live in `/etc/rpffree`. Server administrators can access them.
- Temporary story state stays in the tab. RPfFree and selected services process content in memory for replies. Discarding or reloading ends that story. Deliberate template saves and downloads remain separate.
- Text servers receive selected context. Image servers receive prompts. A requested vision analysis can send an image. Speech services receive text. Device voice behaviour depends on your browser and operating system. Check each destination before use.
- Optional update checks request public releases from api.github.com without roleplay content. The link opens GitHub only when clicked. External hosts can observe connection details such as IP, time and file names. Local backups may contain secrets. Removing an item leaves older backups, exports and external copies untouched. [Retention and removal](docs/operations.en.md).
- External retention, extensions, browser recovery, proxies, system paging and crash dumps are outside application control. Use only verified services for temporary play.
- These notes describe the local application. Consult your operator's privacy notice if someone else hosts it. Public reports and account details may remain visible. Use synthetic examples only. [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
