[Startseite](../README.md) · [English](operations.en.md)

# Sicher durch Wartung und Updates

## Versionen prüfen

**Einstellungen → System und Aktualisierungen** zeigt über HTTPS oder lokal den installierten Stand. Mit dem Arbeitsplatzpasswort einmalig oder optional täglich suchen. Dabei fragt der Server die letzten 30 öffentlichen Releases des beim Bau festgelegten Projekts bei GitHub ab. Test zeigt auch neuere stabile Ausgaben. Erst wenn du eine stabile Ausgabe manuell erfolgreich installierst, wechselt die Suche dauerhaft zu Stable. Dann bleiben Vorabversionen ausgeschlossen. Bei einer fehlgeschlagenen Installation wird auch der vorherige Kanal wiederhergestellt. Die Anzeige nennt die höchste passende Debian-Version und zeigt die ersten 4.000 Zeichen der Änderungen als Text. Der Link öffnet die vollständige Ausgabe. Eine leere Auswahl oder ein Netzfehler ist keine Bestätigung der Aktualität.

## Manuell aktualisieren

1. Änderungen und Paketversion prüfen. Alle Spielenden informieren, temporäre Geschichten bewusst beenden, andere Tabs schließen und laufende Aufträge abwarten. **Jetzt sichern** verwenden und die Sicherung getrennt aufbewahren. Der Dienststopp beendet Sitzungen.
2. Das neue `rpffree_…_all.deb` und `SHA256SUMS` per HTTPS von der offiziellen Release-Seite in ein eigenes, geschütztes Verzeichnis laden. Nur ein Paket dort ablegen. [Vertrauen und Prüfsumme prüfen](trust.md). Bei alten signierten Installationen hier anhalten. Den folgenden Ablauf nur für manuell installierte Ausgaben verwenden.
3. Im Downloadverzeichnis als root ausführen und den bestätigten SHA-256-Wert des **Pakets** eingeben. Während der Aktualisierung die Konsole geöffnet lassen.

~~~sh
(
  set -eu
  test "$(id -u)" = 0
  set -- "$PWD"/rpffree_*_all.deb
  test "$#" = 1 && test -f "$1" || exit 1
  printf 'SHA-256 (.deb): '
  read -r pin </dev/tty
  printf '%s\n' "$pin" | grep -Eq '^[0-9a-f]{64}$'
  printf '%s  %s\n' "$pin" "$1" | sha256sum -c -
  systemctl stop rpffree
  rpffree-admin update "$1" "$pin"
)
~~~

Der Helfer prüft Paket und Rückweg erneut, sichert die Daten, migriert und prüft den Start. Bei Erfolg neu anmelden. Scheitert die Installation oder Startprüfung, versucht er automatisch die vorige Version und die Sicherung wiederherzustellen. Bei Ablehnung vor Paketänderung und ohne offene Transaktion lässt sich der alte Dienst mit `systemctl start rpffree` starten. Bleibt `/var/lib/rpffree-maint/transaction.json` bestehen, im Wartungsfenster den Fehler klären und `rpffree-admin recover` ausführen. Keine Sperrdateien löschen. Kein direktes `dpkg -i` zum Aktualisieren.

## Sicherung und Wiederherstellung am Server

Nur als Administrator im vereinbarten Wartungsfenster. Eine Sicherung enthält dauerhafte Geschichten, Vorlagen, Bilder in den Datensätzen, Einstellungen, Passwortprüfwert, Modellprofile, Netzwerkkonfiguration, mögliche Schlüssel sowie Quelle und Suchoption. Sie umfasst weder flüchtige Geschichten noch externe Dienste oder Modellgewichte. Bewahre auch das passende geprüfte Paket und den geprüften Installer getrennt auf. Unter `/var/backups/rpffree` liegen **unverschlüsselte** Kopien für root. Kopiere sie zusätzlich verschlüsselt auf einen getrennten Datenträger. Prüfe den freien Platz. Keine automatische Löschung.

**Sicherung ohne Browser**. Nach Erfolg startet der Dienst wieder. Bei einem Fehler hält der Block an. Kontrolliere den Dienststatus.

~~~sh
(
  set -eu
  systemctl stop rpffree
  rpffree-admin backup
  systemctl start rpffree
)
~~~

**Nur prüfen**. Wähle eine Kennung aus der angezeigten Liste. Vergleiche die beiden Paketversionen. Sie müssen übereinstimmen. Verwende ausschließlich eigene, vertrauenswürdige Sicherungen. Eine Prüfsumme allein belegt keine Herkunft.

~~~sh
(
  set -eu
  ls -1 /var/backups/rpffree
  printf 'Backup ID: '
  read -r id </dev/tty
  rpffree-admin verify "$id"
  dpkg-query -W rpffree
)
~~~

**Zurückholen** ersetzt den aktuellen Bestand. Vorherigen Stand separat sichern. Der Helfer legt eine weitere Sicherheitskopie an. Gib die geprüfte Kennung erneut ein und bestätige bewusst mit `RESTORE`.

~~~sh
(
  set -eu
  printf 'Backup ID: '
  read -r id </dev/tty
  rpffree-admin verify "$id"
  printf 'RESTORE: '
  read -r answer </dev/tty
  test "$answer" = RESTORE
  systemctl stop rpffree
  rpffree-admin restore "$id" RESTORE
)
~~~

Nur nach Erfolg Netzwerk, Freigaben, Zertifikate und Schlüssel prüfen. Dann `systemctl start rpffree` ausführen. Melde dich mit dem damaligen Passwort an. Prüfe auch die Updatequelle und die tägliche Suche. Bei Fehlschlag die Fehlermeldung klären und keine Dateien manuell löschen.

## Deinstallieren

**Daten behalten** entfernt das Programm und lässt Daten, Konfiguration und Rückkehrpaket auf dem Server.

~~~sh
systemctl stop rpffree && rpffree-admin remove keep
~~~

Die [Wartungsanleitung](../packaging/debian/maintenance.md) beschreibt die Wiederaufnahme. Für endgültiges Entfernen den Dienst zunächst anhalten. Wähle genau eine Alternative. `rpffree-admin remove delete keep-backups` löscht die aktiven Daten und erhält lokale Sicherungen. `rpffree-admin remove delete delete-backups` entfernt zusätzlich diese Sicherungen. Die Sicherheitsabfragen einzeln lesen. Externe Kopien, Geräteansicht und Exporte bleiben bestehen.
