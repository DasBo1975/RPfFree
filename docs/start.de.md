[Startseite](../README.md) · [English](start.en.md)

# Von Debian zur ersten Anmeldung

RPfFree – RolePlay for Free · Entwicklung · **DasBo1975** · [GNU AGPL-3.0-only](../LICENSE)

Projektkontakt · <dasbo1975@outlook.de>

Bei der Anmeldung und unter **Kurzanleitung** findest du Lizenz, Quellcode und [Haftungshinweise](../DISCLAIMER.md).

## 1. Den Rechner prüfen

Der **Server** ist der Debian-Rechner, auf dem RPfFree läuft. Der **Client** ist dein Gerät mit Browser. Beides kann derselbe Rechner sein. Bei einem Container arbeitest du in dessen Konsole. Ein aktueller Browser mit JavaScript genügt auf dem Client.

Öffne am Server eine zuverlässige lokale Administrationskonsole. Bei einem normalen Konto kannst du mit `su -` zum Administrator wechseln, falls du dazu berechtigt bist. Kopiere diesen Block und drücke Enter.

~~~sh
. /etc/os-release
printf '%s %s\n' "$ID" "$VERSION_ID"
cat /proc/1/comm
id -u
~~~

Erwartet werden nacheinander `debian 13`, `systemd` und `0`. Weicht etwas ab, halte an. Stelle Datum und Uhrzeit richtig ein und prüfe den Zugang zu den Debian-Paketquellen. Plane freien Platz für Bilder und mehrere vollständige Sicherungen ein. Modellgewichte und deren Hardwarebedarf kommen auf dem jeweiligen Modellserver hinzu.

## 2. Einmalig installieren

**Nur für einen neuen Arbeitsplatz.** Bei bestehendem Paket lies [Manuell aktualisieren](operations.de.md). Für ältere signierte Installationen gilt weiter ihr bisheriger Vertrauensweg.

Lade von der offiziellen GitHub-Release-Seite per HTTPS `install.sh`, das zugehörige `.deb` und `SHA256SUMS` in ein eigenes, nur für dich beschreibbares Verzeichnis. Prüfe Repository, Tag, Dateinamen und SHA-256 nach der [Vertrauensanleitung](trust.md). Öffne als root dieses Verzeichnis auf Debian 13. Der folgende Block fragt den bestätigten SHA-256-Wert von `install.sh` ab. Bei Abweichung bricht er ab.

~~~sh
(
  set -eu
  umask 077
  test "$(id -u)" = 0
  . /etc/os-release
  test "$ID:$VERSION_ID" = debian:13
  test "$(cat /proc/1/comm)" = systemd
  printf 'SHA-256 (install.sh): '
  read -r pin </dev/tty
  printf '%s\n' "$pin" | grep -Eq '^[0-9a-f]{64}$'
  tmp=$(mktemp /run/rpffree.XXXXXXXX)
  trap 'rm -f -- "$tmp"' EXIT
  cat ./install.sh > "$tmp"
  printf '%s  %s\n' "$pin" "$tmp" | sha256sum -c -
  unset RP_RELEASE_URL
  sh "$tmp" </dev/tty
)
~~~

Der geprüfte Installer enthält die Paketprüfsumme, das Projekt und die genaue Version. Er prüft sie vor der Installation. Alternativ ist der zur Version gehörende, unabhängig bestätigte HTTPS-Befehl aus `HTTPS.txt` möglich. Keine ungeprüften Downloadbefehle ausführen. Nur einen Weg verwenden.

## 3. Den Zugang bestimmen

1. Gib zweimal dein neues Arbeitsplatzpasswort ein. Mindestens zwölf Zeichen, keine sichtbare Eingabe. Wenn das Paket installiert ist und die Einrichtung abbricht, hilft `rpffree-setup`. Das setzt kein vorhandenes Passwort zurück.
2. Wähle **1 HTTPS im LAN**. Übernimm **8200** mit Enter oder wähle einen freien Port von 1024 bis 65535. Der Port gehört zur Adresse, unter der dein Browser RPfFree erreicht.
3. Bei mehreren Netzwerkkarten wähle die private IPv4-Adresse des Servers, die dein Gerät erreichen kann. DHCP und feste Adressen funktionieren. Trage bei **Private Client-IP** die lokale IP deines Browsers bzw. Geräts ein. Mehrere Geräte mit Komma trennen. Eine leere Eingabe erlaubt das gesamte angezeigte Netz. Prüfe den Umfang und bestätige mit **ja**.
4. **Zertifikat 1** erzeugt ein lokales Zertifikat. Übertrage nur die öffentliche Datei `/etc/rpffree/network/trust.crt` auf einem sicheren Weg zum Client. Vergleiche den SHA-256-Fingerabdruck mit der Serveranzeige, über die Zertifikatsansicht oder im Ordner der Kopie mit `openssl x509 -in trust.crt -noout -fingerprint -sha256`. Importiere die bekannte, passende CA in den Vertrauensspeicher für Websites. Eine CA kann auch andere Websites bestätigen. Bei Unsicherheit abbrechen und die Geräteverwaltung fragen. Keine privaten Schlüssel kopieren.
5. **Zertifikat 2** ist für eine vorhandene PEM-Zertifikatskette mit genau dieser Server-IP im Feld SAN, separatem unverschlüsseltem Schlüssel mit beschränkten Zugriffsrechten und gegebenenfalls öffentlicher CA-Datei.
6. Öffne exakt die ausgegebene **Browseradresse** samt `https://` und Port. Melde dich mit dem Arbeitsplatzpasswort an. Bei einer Zertifikatswarnung anhalten und Adresse, Datum und Vertrauenskette prüfen.

Für den Betrieb auf demselben Gerät ist **2 Lokal / eigener Proxy** möglich. [Proxy-Hinweise](../packaging/debian/proxy.md). **3 HTTP im LAN** verlangt ausdrücklich `HTTP LAN`. Dabei sind Passwort und Spielinhalte unverschlüsselt, Wartung und einzelne Importfunktionen sind eingeschränkt. Keine Routerfreigabe einrichten.

## 4. Das Textmodell verbinden

Eine **Modellkennung** ist der Name, den dein Server für ein Modell meldet. Der **Profilname** ist dein eigener Anzeigename für diese Verbindung. Das **Kontextbudget** begrenzt, wie viel Text das Modell in einem Durchgang verarbeiten kann. Behalte zunächst die Vorgaben bei, sofern dein Server sie unterstützt.

- **Später einrichten** öffnet die Übersicht. **Einrichtung** startet den Assistenten erneut. Die Sprache unter **Einstellungen → Erscheinungsbild und Bedienung → Sprache** gilt für den Arbeitsplatz und beeinflusst auch die angeforderte Antwortsprache.
- Starte deinen Textserver und lade dort ein Modell. Wähle **KoboldCpp**, **llama.cpp** oder eine kompatible Chat-API. Trage bei **Serveradresse mit Port** die Basis ein, beispielsweise `https://modell.example:8443`. Ersetze den Beispielnamen und Port durch die Angaben deines Servers. Lass `/v1`, Dateipfade und Kennwörter weg. `localhost` meint den Debian-Server.
- **Verbindung prüfen** fragt Metadaten ab. KoboldCpp kann das geladene Modell melden. Eine Liste angebotener Kennungen belegt keinen Ladestatus. Andere APIs benötigen eine genaue Modellkennung. Wähle sie aus oder tippe sie ab. Eine erfolgreiche Abfrage garantiert keine funktionierende Textausgabe.
- Nenne das Profil beispielsweise „Mein Erzähler“. Erlaube temporäre Nutzung erst nach Prüfung des Servers. Gib dein Arbeitsplatzpasswort ein, wähle **Standard speichern** und kontrolliere das angezeigte Ziel. Das Speichern wechselt kein Servermodell. Unter **Einstellungen → KI und Sprachmodelle → Modellübersicht** findest du weitere Profile. Das Kontextbudget umfasst Verlauf und Antwort und muss zum Server passen.
- Ein notwendiger Bearer-Schlüssel gehört in die [serverseitige Zielverwaltung](../packaging/debian/maintenance.md), niemals ins Adressfeld. Die blauen Hilfen öffnen per Klick, Antippen oder Enter. Escape schließt sie.

## 5. Bild und Stimme nach Bedarf

|Dienst|Eingabe und Probe|
|---|---|
|Bild|Unter **Optional · Bild und Stimme** die Basisadresse wählen. Stable Diffusion WebUI benötigt die aktive API, alternativ eine kompatible Bild-API oder PNG über `/st23/render`. RPfFree ergänzt den Pfad. Der Katalogtest erzeugt kein Bild. Für PNG steht kein allgemeiner Modellkatalog bereit.|
|Stimme|Unter **Sprachausgabe** lokale Gerätestimmen wählen oder Piper HTTP, OpenAI API mit WAV bzw. audio.cpp einrichten. Hier ist die **vollständige** Adresse mit privater IP, Port und tatsächlichem Sprachpfad erforderlich. Für eine kompatible WAV-API kann der Pfad `/v1/audio/speech` sein. Kein DNS-Name, keine Abfrageparameter. Stimme wählen oder manuell eintragen. Eine Stimmprobe überträgt Text. Temporäre Nutzung gesondert prüfen.|

## Wenn etwas hakt

~~~sh
systemctl is-active rpffree
systemctl is-enabled rpffree
dpkg-query -W rpffree
~~~

Erwartet werden `active`, `enabled` und die installierte Paketversion. Bei fehlender Verbindung zuerst Serveradresse, Port, freigegebene Client-IP und Firewall prüfen. Bei DHCP-Wechsel alle Spiele beenden und als Administrator `systemctl stop rpffree && rpffree-network` ausführen. Für ein neues Zertifikat `systemctl stop rpffree && rpffree-network --renew` verwenden. Adresse und Vertrauen erneut prüfen.

Bleibt die Antwort aus, kontrolliere Ziel, Ladestatus, Kontextlimit und Empfängerauswahl. **Eigener Gedanke** löst absichtlich keine Antwort aus. Prüfe vor erneutem Senden, ob der Beitrag schon sichtbar ist. [Erste Spielszene](../README.md) · [Fehler melden](../CONTRIBUTING.md)
