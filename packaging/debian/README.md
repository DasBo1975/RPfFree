# RPfFree – RolePlay for Free

Entwicklung · DasBo1975 · GNU AGPL-3.0-only

Das Paket enthält unter `/usr/share/doc/rpffree/` den Lizenztext in `copyright`, die [Rechtehinweise](../../LEGAL.md) und den [Haftungshinweis](../../DISCLAIMER.md). Öffentlicher Projektkontakt und Maintainer-Adresse · <dasbo1975@outlook.de>.

## Erste Schritte auf Debian 13

Für eine leere Installation mit systemd als PID 1, auch in einem unprivilegierten LXC. Du brauchst ein Terminal mit root-Rechten, korrekte Uhrzeit, funktionierende Paketquellen und für den Download DNS und HTTPS. Für die spätere Einrichtung genügt ein Browser. Du kannst die Bibliothek vor dem Anschluss eines Modellservers benutzen.

### 1 · Installation

[Deutsch](../../docs/start.de.md) · [English](../../docs/start.en.md) · [Vertrauen und SHA-256](../../docs/trust.md). Installer und Debian-Paket vor Ausführung per SHA-256 prüfen. Die Installation benötigt keinen projektspezifischen Signierschlüssel. Der Installationsassistent startet nach erfolgreicher Prüfung.

### 2 · Arbeitsplatz schützen und Zugriff wählen

1. Vergib zweimal dasselbe neue Passwort mit mindestens zwölf Zeichen. Während der Eingabe bleibt das Feld unsichtbar. Bei Abbruch nach der Paketinstallation mit `rpffree-setup` fortfahren. Vorhandene Passwörter werden dabei erhalten.
2. **HTTPS im LAN** wählen. Übernimm Port 8200 oder wähle einen freien Port von 1024 bis 65535. Der Assistent erkennt aktive private IPv4-Adressen bei DHCP und statischer Konfiguration. Wähle bei mehreren Karten die Schnittstelle, die deine Geräte erreichen können.
3. Trage für den Zugriff möglichst die private IP deines Endgeräts ein. Mehrere IPs oder private Netze in CIDR-Schreibweise durch Komma trennen. Die leere Eingabe übernimmt das angezeigte lokale Netz. Kontrolliere die Liste vor der Bestätigung. Router, Portweiterleitungen und Firewall bleiben unverändert. Keine Freigabe ins Internet einrichten.
4. Wähle ein lokal erzeugtes Zertifikat oder eine eigene PEM-Kette mit IP-Adresse im SAN, passendem getrenntem Schlüssel und gegebenenfalls CA-Datei. Der Dienst prüft Anmeldungsschutz, Startseite, Zertifikat und Bereitschaft, bevor er die vollständige Browseradresse ausgibt.
5. Übertrage bei eigener lokaler CA ausschließlich das öffentliche Zertifikat `/etc/rpffree/network/trust.crt` auf einem sicheren Weg auf jedes Endgerät. Vergleiche den SHA-256-Fingerabdruck mit der Terminalausgabe, etwa mit `openssl x509 -in trust.crt -noout -fingerprint -sha256`. Bestätige nur bei Übereinstimmung und bekannter Herkunft das Vertrauen für Websites in der Zertifikatsverwaltung des Geräts oder Browsers. Niemals den privaten Schlüssel übertragen oder eine Browserwarnung übergehen. Öffne genau die ausgegebene Adresse mit Protokoll und Port.
6. **Nur lokal** beschränkt den Dienst auf diesen Rechner. Ein [vorhandener Proxy](proxy.md) ist optional. **HTTP im LAN** erfordert die genaue Bestätigung `HTTP LAN`. Passwort, Sitzung und Spielinhalte sind dann unverschlüsselt. Nur in einem vertrauenswürdigen Netz verwenden. Browserfunktionen wie die Integritätsprüfung beim Kartenimport können fehlen. Für den regulären Betrieb HTTPS nutzen.

### 3 · Im Browser anmelden

1. Mit dem Arbeitsplatzpasswort anmelden. **Später einrichten** öffnet die Übersicht. **Einrichtung** startet den Assistenten erneut.
2. Wähle die Schnittstelle des laufenden Textservers. KoboldCpp ist erprobt und empfohlen. Auch llama.cpp und passende OpenAI-kompatible Server sind möglich. Die Basisadresse mit Protokoll und Port aus Sicht des RPfFree-Servers eingeben, ohne API-Pfad, Zugangsdaten oder Modellverzeichnis. `localhost` meint den RPfFree-Rechner.
3. **Verbindung prüfen** fragt nur Metadaten ab. „Geladen“ bezeichnet eine konkrete Servermeldung zum Prüfzeitpunkt. Eine Liste angebotener Kennungen belegt keinen Ladestatus. Die Kennung auswählen oder manuell eintragen. Das Speichern des Profils lädt kein anderes Modell. Unbekannte Kennung am Modellserver prüfen. Bei Verbindungsfehlern Adresse, Port, Route, Zugriffsrechte und Zertifikatskette prüfen.
4. Gib dem Standardprofil einen Namen. Temporäre Geschichten nur für Dienste zulassen, deren Speicher- und Protokollverhalten du kennst. Diese Prüfung kann RPfFree nicht für dich übernehmen.
5. Optional Bilderzeugung oder Sprachausgabe aufklappen. Schnittstelle und Ziel angeben. Ein Katalogtest löst kein Rendering aus. Eine Stimmprobe ist ein eigener Audioauftrag. Zusätzliche Dienste bleiben freiwillig. Die blauen Hilfen öffnen per Klick, Antippen oder Enter und schließen mit Escape.
6. Aktuelles Passwort eingeben, **Standard speichern** wählen und angezeigte Ziele kontrollieren. Weitere Profile, Kontext und Sampler erreichst du in der Modellverwaltung. Einen ausstehenden Beitrag nach der Einrichtung bewusst erneut senden.

### Netzwerk ändern

Beende laufende Spiele und sichere deine Daten. Als root im Leerlauf `systemctl stop rpffree` und dann `rpffree-network` ausführen. Bei geänderter DHCP-Adresse neu auswählen und Zertifikat sowie Gerätevertrauen prüfen. Eine DHCP-Reservierung erleichtert den Betrieb. Bei unveränderter HTTPS-Adresse wird das bestehende Zertifikat wiederverwendet. Ablaufdatum beachten und vor Ablauf mit `rpffree-network --renew` erneuern. Ein neu erzeugtes lokales Zertifikat erfordert einen erneuten Vertrauensabgleich. Alte lokale Vertrauensanker nach dem Wechsel entfernen. Bei einem Fehler die Meldung beachten und die Einrichtung wiederholen. Die letzte Konfiguration bleibt bei fehlgeschlagener Dienstprüfung erhalten, der Dienst bleibt im Zweifel gestoppt.

## Zugriff und Rechte

Der Dienst läuft unter dem gesperrten Systemkonto rpffree ohne Linux-Capabilities. Programm unter /usr/lib/rpffree, root-verwaltete Dienstparameter in /etc/rpffree/service.env, persönliche Einstellungen in /var/lib/rpffree/config und Spielinhalte in /var/lib/rpffree/data. Die optionale LAN-Freigabe wird unter `/etc/rpffree/network` verwaltet. Auf gemeinsam genutzten Hosts muss der Betreiber auch den lokalen Zugriff und die Zuverlässigkeit anderer Systembenutzer berücksichtigen.

Für den Betrieb über einen bereits vorhandenen HTTPS-Proxy auf demselben Rechner siehe [Proxy-Beispiel](proxy.md). TLS-Terminierung, vertrauenswürdige Zertifikate und Zugangsbeschränkung sind Aufgabe des Betreibers. Kein automatischer Eingriff in Webserver, Firewall, DNS oder Zertifikatsspeicher. Unverschlüsselter öffentlicher Betrieb wird nicht unterstützt.

## Diagnose und Grenzen

`systemctl status rpffree`, `systemctl is-enabled rpffree` und der lokale Pfad /health prüfen den Dienst. Bei Portkonflikten über `rpffree-network` einen freien Port wählen. In einer eingeschränkten Umgebung System- und Namespace-Rechte überprüfen. Keine Schutzmechanismen abschalten.

Der Erstinstaller weist vorhandene Installationen ab. Für Aktualisierung, Sicherung und Entfernung die [Wartungsanleitung](maintenance.md) verwenden. Der Paketdienst darf beim ersten Start nur mit neuem oder ausdrücklich wiederhergestelltem Arbeitsplatz starten.

## Paket erstellen

Im geprüften, bereinigten Quellbaum unter Debian 13 mit Python 3 und dpkg als unprivilegierter Benutzer arbeiten. Für abweichende Projekte die freigegebene GitHub-Kennung beim Bau anpassen. Das Ausgabeverzeichnis muss neu sein und außerhalb des Projekts liegen.

~~~sh
python3 -IB packaging/debian/build.py ../out --repository DasBo1975/RPfFree --channel test
~~~

Die 41 Laufzeitdateien, der Lizenztext und die öffentliche README sind per Prüfsumme gebunden. Bei Änderungen zuerst Inhalte und dann runtime.sha256, PUBLIC_README_HASH und die Freigabeliste prüfen. Versionsnummer und reproduzierbaren Zeitstempel im Build abstimmen. Test bedeutet GitHub-Vorabversion, stable eine reguläre Ausgabe. Debian 0.9.24~beta1-1 entspricht dem Tag v0.9.24-beta1 und der Datei rpffree_0.9.24-beta1-1_all.deb. Stable 0.9.24-1 erhält v0.9.24. Ab Revision 2 folgt der Zusatz -deb2 usw. Maßgeblich für die Reihenfolge ist ausschließlich die Debian-Version im Paket. Für jede Ausgabe auch den Quelllink in der Anwendung und die beiden READMEs aktualisieren. Der Build lädt nichts hoch.

Ausgabe prüfen und erst nach gesonderter Freigabe als vollständigen Entwurf vorbereiten. GitHub Immutable Releases möglichst vorab aktivieren. Verwende für jede Änderung eine neue Versionsnummer. Das Paket, install.sh, SHA256SUMS, CHANGES.txt, INSTALL.txt, HTTPS.txt und UPDATE.txt gemeinsam mit den zugehörigen Quellen bereitstellen. UPDATE.txt ist nur der letzte Befehl nach dem Dienststopp. Die vollständige [Wartungsanleitung](../../docs/operations.de.md) beachten.
