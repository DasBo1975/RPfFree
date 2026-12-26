# RPfFree – RolePlay for Free

**[Deutsch](#deutsch) · [English](README.en.md)**

Entwicklung · **DasBo1975** · [GNU AGPL-3.0-only](LICENSE)

RPfFree wurde mit Unterstützung von ChatGPT und Codex entwickelt.

Projektkontakt · <dasbo1975@outlook.de>

[Haftungshinweise](DISCLAIMER.md) · [Datenschutz](PRIVACY.md)

## Deutsch

Du spielst deine Figur im Browser. Ein Sprachmodell übernimmt die anderen Figuren und den Erzähler. Starte mit einer einzigen Szene oder bereite eine eigene Welt vor. RPfFree läuft auf deinem Rechner oder Server. Den Modellserver wählst du selbst.

**Beta 1 für Debian 13.** Nur für einen neuen, geschützten Einzelarbeitsplatz. Sichere vorhandene Daten. Keine Modelle oder fremden Spielinhalte enthalten.

[Installationsdateien](https://github.com/DasBo1975/RPfFree/releases/tag/v0.9.24-beta1) · [Quellcode](https://github.com/DasBo1975/RPfFree/tree/v0.9.24-beta1)

[Manuell aktualisieren](docs/operations.de.md) und [SHA-256 prüfen](docs/trust.md). Die optionale GitHub-Suche zeigt Versionen und Änderungen. Die Installation erfolgt in der Debian-Konsole.

### Eine Szene, mehrere Perspektiven

*Auf der Nebelinsel leuchtet zum ersten Mal seit dreißig Jahren der Turm. Mira vertraut dir den Kompass an. Jorin hält die Überfahrt für zu riskant. Wem hörst du zu?*

![Dreispaltige Spielansicht mit Szene und Figuren links, Gespräch in der Mitte und Beziehungen zu Ari rechts](docs/screenshots/play.png)

- **Begegnungen.** Sprich zwei Reisende am Kai an. Aus beiden können Nebenfiguren werden, auch ohne Namen. Du kannst sie selbst hinzufügen, Vorschläge bestätigen oder die Übernahme automatisieren.
- **Gedächtnis und Wissen.** Wer war dabei, als du die Karte gefunden hast? RPfFree berücksichtigt, was jede Figur miterlebt hat und welche Geheimnisse sie kennt.
- **Persönlichkeit und Entwicklung.** Figuren haben eigene Motive und können von sich aus handeln. „Beziehungen im Blick“ zeigt, wie sie zu dir oder zueinander stehen. Ein Klick führt zum auslösenden Beitrag.
- **Handlung und Spielstil.** Tagebuch und offene Handlungsstränge helfen dir, Versprechen und Vorhaben weiterzuverfolgen. Der Spielstatus zeigt aktive Regeln. Erklärte Einstellungen steuern unter anderem Eigeninitiative, Gesprächigkeit und Erzählweise.
- **Eigene Bibliothek.** Importiere und exportiere Charakterkarten, Welten und Lorebooks. [Formate und Grenzen](docs/library.de.md) erklären, welche Angaben beim Austausch erhalten bleiben.
- **Stimmen und Speicherung.** Mit einem optionalen Sprachserver wechseln sich Erzähler und Figuren mit eigenen Stimmen ab. Spiele eine temporäre Szene oder speichere eine Geschichte zum Weiterspielen.

<details>
<summary>Fünf weitere Ansichten aus der Beispielgeschichte</summary>

Die folgenden Aufnahmen zeigen die echte Oberfläche mit eigens geschriebenen Beispieldialogen.

![Zwei Reisende gemeinsam als Nebenfiguren übernehmen oder ablehnen](docs/screenshots/encounter.png)

![Charakterbibliothek mit Suche, Filtern und Austauschfunktionen](docs/screenshots/library.png)

![Miras Charakterprofil mit Aussehen, Persönlichkeit, Ausdrucksweise und Beziehungen](docs/screenshots/editor.png)

![Einstellungen nach Themen und Geltungsbereich](docs/screenshots/settings.png)

![Geöffneter Spielstatus mit aktiven Regeln und deaktiviertem Hilfsmodell](docs/screenshots/status.png)

</details>

### Was brauche ich?

- Einen eigenen Rechner oder vorbereiteten Container mit Debian 13 und systemd. Zur Installation brauchst du Administrationsrechte. Proxmox und eine Grafikkarte sind für RPfFree selbst entbehrlich.
- Einen aktuellen Browser. Die Bibliothek funktioniert schon ohne Modell. Für Antworten brauchst du einen laufenden Textserver mit geladenem Modell. Wir empfehlen KoboldCpp. Alternativen findest du in der [Einrichtung](docs/start.de.md).
- Einen vertraulichen Arbeitsplatz. Alle angemeldeten Geräte teilen dieselben Daten. Gib den Dienst nicht ins Internet frei.

[So arbeiten Browser, RPfFree und die Modellserver zusammen](docs/network.de.svg)

### Der kürzeste Weg zur ersten Szene

1. [Installieren und anmelden](docs/start.de.md) · Kopierbare Befehle, HTTPS, Port und Gerätezugriff.
2. **Einrichtung → Modellserver → Verbindung prüfen**. Modellkennung prüfen und **Standard speichern**.
3. **Neue Geschichte → Ohne Vorlage starten**. Gib der Geschichte den Titel „Der letzte Zug“. Für eine flüchtige Probe **Temporär** anhaken und **Geschichte starten** wählen. Nutze dafür nur geeignete Server ohne dauerhafte Inhaltsprotokolle.
4. Schreibe etwa „*Ich trete an den Schalter.* Fährt heute noch ein Zug an die Küste?“ Mit `/n` bittest du den aktivierten Erzähler um einen Beitrag. **Beenden** und das Verwerfen bestätigen löscht die temporäre Geschichte aus der laufenden Ansicht.

### Weiterführende Hilfe

|Ich möchte …|Anleitung|
|---|---|
|einen Bild- oder Sprachserver einrichten, die Sprache wechseln oder einen Fehler eingrenzen|[Einrichtung und Fehlerhilfe](docs/start.de.md)|
|eine Karte importieren, Wissen begrenzen oder eine Welt weitergeben|[Bibliothek und Formate](docs/library.de.md)|
|aktualisieren, Daten sichern, zurückholen oder das Programm entfernen|[Betrieb und Wiederherstellung](docs/operations.de.md)|
|nachvollziehen, wohin Daten gelangen|[Datenschutz](PRIVACY.md)|
|Fehler melden oder mitarbeiten|[Mitwirkung](CONTRIBUTING.md) · [Sicherheit](SECURITY.md)|
|Quellen und Lizenz prüfen|[Urheberrecht und Lizenz](LEGAL.md) · [Fremdkomponenten](THIRD_PARTY_NOTICES.md) · [Paketbau](packaging/debian/README.md)|

Eine KI kann Orte, Namen oder Wissen verwechseln. Kontrolliere importierte Inhalte und prüfe wichtige Zustände im Spiel. Eine temporäre Geschichte ist keine Sicherung.
