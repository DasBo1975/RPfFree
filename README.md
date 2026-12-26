# RPfFree – RolePlay for Free

**[Deutsch](#deutsch) · [English](README.en.md)**

Entwicklung · **DasBo1975** · [GNU AGPL-3.0-only](LICENSE)

RPfFree wurde mit Unterstützung von ChatGPT und Codex entwickelt.

Projektkontakt · <dasbo1975@outlook.de>

[Haftungshinweise](DISCLAIMER.md) · [Datenschutz](PRIVACY.md)

## Deutsch

Du steuerst deine Figur. Andere Figuren und der Erzähler antworten über einen Sprachmodellserver deiner Wahl. Du kannst direkt mit einer Szene anfangen oder Figuren, Orte und Geheimnisse in einer eigenen Bibliothek vorbereiten.

**Beta 1 für Debian 13.** Nur für einen neuen, geschützten Einzelarbeitsplatz. Sichere vorhandene Daten. Keine Modelle oder fremden Spielinhalte enthalten.

[Installationsdateien](https://github.com/DasBo1975/RPfFree/releases/tag/v0.9.24-beta1) · [Quellcode](https://github.com/DasBo1975/RPfFree/tree/v0.9.24-beta1)

[Manuell aktualisieren](docs/operations.de.md) und [SHA-256 prüfen](docs/trust.md). Die optionale GitHub-Suche zeigt Versionen und Änderungen. Die Installation erfolgt in der Debian-Konsole.

![Vom Browser über RPfFree zum Textserver und optional zu Bild und Stimme](docs/network.de.svg)

### Was brauche ich?

- Einen eigenen Rechner oder vorbereiteten Container mit Debian 13 und systemd. Zur Installation brauchst du Administrationsrechte. Proxmox und eine Grafikkarte sind für RPfFree selbst entbehrlich.
- Einen aktuellen Browser. Die Bibliothek funktioniert schon ohne Modell. Für Antworten brauchst du einen laufenden Textserver mit geladenem Modell. Wir empfehlen KoboldCpp. Alternativen findest du in der [Einrichtung](docs/start.de.md).
- Einen vertraulichen Arbeitsplatz. Alle angemeldeten Geräte teilen dieselben Daten. Gib den Dienst nicht ins Internet frei.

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
