[Deutsch](start.de.md) · [English](start.en.md)

# Herkunft und Prüfsummen · Source and checksums

## Deutsch

Für die erste öffentliche Ausgabe gibt es keinen eigenen dauerhaften Signierschlüssel. Eine SHA-256-Prüfsumme erkennt eine veränderte Datei, wenn der erwartete Wert vertrauenswürdig ist. Eine Prüfsummendatei neben dem Paket allein schützt nicht bei einem kompromittierten Herausgeberkonto.

1. Nur die offizielle GitHub-Release-Seite des Projekts über HTTPS verwenden. Solange die Adresse nicht freigegeben ist, gibt es keinen öffentlichen Download. Prüfe Projekt, Tag, Veröffentlichungsstatus und genauen Paketnamen. Bei Zertifikatswarnungen abbrechen.
2. Wenn verfügbar, prüfe die GitHub-Kennzeichnung **Immutable**. Sie betrifft Tag und Dateien. Beschreibung und Einstufung können sich ändern. Vergleiche den SHA-256-Wert des Installers bzw. Pakets mit dem für genau diese Datei bestätigten Wert. Nutze möglichst einen unabhängigen vertrauenswürdigen Weg zur Bestätigung. Bei Zweifeln nicht installieren.
3. Im privaten Downloadverzeichnis nur die erwarteten Dateien prüfen. `sha256sum install.sh rpffree_*_all.deb` zeigt die Werte für die Erstinstallation. Bei Updates reicht `sha256sum rpffree_*_all.deb`. Vergleiche alle 64 Stellen mit dem jeweiligen Wert aus `SHA256SUMS` und dem bestätigten Wert. Die [Erstinstallation](start.de.md) prüft den Installer vor Ausführung und dieser das Paket. Beim [Update](operations.de.md) prüft der vorhandene Helfer die Paketkopie vor dem Entpacken. Keine Befehle aus Release-Notizen direkt ausführen.

Bestehende signierte Installationen behalten ihre Signaturpflicht. Die neue Erstinstallation übernimmt solche Systeme nicht. Keine Schlüssel, Prüfdaten oder Sperrdateien entfernen, um die Prüfung zu umgehen.

## English

The first public distribution has no project signing key. SHA-256 detects changes only when the expected digest is trusted. A checksum on the same account cannot establish independent authenticity.

1. Use only the official GitHub release page over HTTPS. Public downloads are unavailable until the address is approved. Verify project, tag, release type and exact filename. Stop on any certificate warning.
2. Look for **Immutable** where supported. This covers the tag and assets. Notes and release status can change. Confirm the exact SHA-256 value through an independent trusted channel where possible. Do not install if in doubt.
3. In a private download directory, run `sha256sum install.sh rpffree_*_all.deb` for first installation or `sha256sum rpffree_*_all.deb` for updates. Compare all 64 characters with the matching entry in `SHA256SUMS` and the trusted value. [First installation](start.en.md) checks the installer before execution and the installer checks the package. [Manual updates](operations.en.md) check the staged copy before unpacking. Never run commands straight from release notes.

Existing signed installations still require signatures. The new installer will not take them over. Never remove keys, trust files or locks to bypass a check.

[GitHub Immutable Releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)
