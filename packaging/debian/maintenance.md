# Wartung und Wiederherstellung auf Debian 13

## In RPfFree

[Versionssuche, manueller Aktualisierungsbefehl und Rückweg](../../docs/operations.de.md). Der Browser kann vor Ort oder über HTTPS nach Anmeldung die Versionssuche, den Suchzeitplan und die Sicherung bedienen. Installationen laufen ausschließlich in der administrativen Konsole bei gestopptem Dienst. Die tägliche Suche ist ab Werk aus.

## Bezugsquelle und Vertrauensanker

Das beim Bau angegebene GitHub-Projekt ist an die manuelle Erstinstallation gebunden. Aus den Release-Notizen wird weder ein Download noch ein Befehl ausgeführt. Nur der Administrator wählt das neue Paket und den SHA-256-Wert aus. Quelldateien unter /var/lib/rpffree-maint nie umschreiben. Ältere signierte Installationen benötigen ihren bisherigen Schlüssel und ihre Prüfungen. Die manuelle Ausgabe ist kein Migrationsweg für solche Bestände. [Prüfverfahren](../../docs/trust.md).

## Modellzugänge

`rpffree-admin target https://modell.example.org allow` erlaubt genau die konfigurierte Basis. Die erste Zielregel aktiviert eine Freigabeliste für die angebundenen Anwendungsdienste. Alle benötigten Text-, Bild-, Sicht- und Sprachziele einzeln eintragen. Mit `token` anstelle von `allow` den Bearer-Schlüssel verdeckt am Terminal vergeben. Nur HTTPS für Schlüssel verwenden. Mit `remove` Ziel und Schlüssel aus der aktiven Liste entfernen. Die Liste bleibt auch leer restriktiv. Frühere Sicherungen können alte Schlüssel enthalten. Bei Verlust am Zielserver widerrufen.

Die Datei /etc/rpffree/targets.json gehört root und ist für die Dienstgruppe lesbar. Keine Schlüssel in Adressfeldern, Browserprofilen oder Downloads. Ohne Liste kann ein angemeldeter Nutzer zulässige Ziele selbst wählen. Die Freigabeliste ersetzt keine Firewall. Für temporäre Geschichten nur Dienste ohne dauerhafte Inhaltsprotokolle, Caches oder Sicherung der Eingaben zulassen.

## Daten sichern und zurückholen

Die lokalen Sicherungen unter /var/backups/rpffree sind root vorbehalten. Sie enthalten den Datenbestand, Arbeitsplatzkonfiguration, Passwortprüfwert, Modellprofile, Dateien unter /etc/rpffree einschließlich Zertifikaten und gegebenenfalls Geheimnissen sowie ab Paketrevision rp51.3 Quelle, Kanal und Suchoption. Keine Modellgewichte oder Fremdserver. Temporäre Geschichten verbleiben im Browser und werden von der Speicher-API abgewiesen. Geräteansicht separat sichern. Sicherungen sind nicht zusätzlich verschlüsselt. Zugriff begrenzen, freien Platz kontrollieren und eine getrennte verschlüsselte Kopie vorhalten. Keine automatische Löschung.

Für manuelle Arbeiten zunächst Geschichten schließen, Leerlauf feststellen und `systemctl stop rpffree` ausführen. Als root die folgenden Schritte nach Bedarf einzeln ausführen.

- `rpffree-admin backup` liefert die Kennung der Sicherung.
- `rpffree-admin verify KENNUNG` vergleicht Bestände und Prüfsummen. Eine lokale Prüfsumme schützt vor Beschädigung. Nur Sicherungen aus vertrauenswürdiger Herkunft verwenden.
- `rpffree-admin restore KENNUNG RESTORE` ersetzt den aktuellen Stand. Die passende Paketversion muss bereits installiert sein. Der bisherige Bestand wird vorher separat gesichert. Netzwerkadresse, Zertifikate, Berechtigungen und Zugänge prüfen, dann `systemctl start rpffree`. Das Passwort der Sicherung gilt wieder. Zum Rückweg die Sicherheitskopie verwenden.
- Bei einer fehlgeschlagenen Aktualisierung stellt der Helfer das bisherige per SHA-256 geprüfte Paket und die bisherige Sicherung wieder her. Nach einer unterbrochenen Transaktion mit verbliebener Transaktionsdatei Zustand und freien Platz prüfen. Im gesicherten Wartungsfenster `rpffree-admin recover` verwenden. Bei beschädigter Paketverwaltung zuerst fachkundig den Debian-Zustand prüfen lassen. Sperrdateien nicht von Hand entfernen.

## Entfernen

Vorher Sicherungen und Leerlauf prüfen und den Dienst stoppen. Eine Auswahl ist zwingend. Für den normalen Fall `rpffree-admin remove keep` wählen. Das Programm wird entfernt, persönliche Daten, Konto und Rückkehrpaket bleiben. Nur bei manueller Erstinstallation. Zur Wiederaufnahme ausschließlich das verifizierte, zurückbehaltene Paket als root verwenden.

~~~sh
set -eu
cd /var/lib/rpffree-maint
test -f manual.json
test ! -e signers
test ! -e current/package.sig
python3 -IB - <<'PY'
from pathlib import Path
import hashlib,json
d=json.loads(Path('current/info').read_bytes())
if hashlib.sha256(Path('current/package.deb').read_bytes()).hexdigest()!=d['sha']:
    raise SystemExit('SHA-256 mismatch')
PY
touch /run/rpffree-reinstall
trap 'rm -f -- /run/rpffree-reinstall' EXIT
dpkg --install current/package.deb
systemctl enable --now rpffree
~~~

Nur zum ausdrücklich gewünschten Löschen der Anwendungsdaten `rpffree-admin remove delete keep-backups` wählen. Zum zusätzlichen Entfernen lokaler Sicherungen dient `rpffree-admin remove delete delete-backups`. Beide Löschentscheidungen erfordern eigene Bestätigungstexte. Externe Sicherungen, Browserdaten, heruntergeladene Dateien und andere Dienste bleiben außerhalb des Löschumfangs.
