[Startseite](../README.md) · [English](library.en.md)

# Eine Figur in eine eigene Welt mitnehmen

Eine **Karte** beschreibt eine Figur. Eine **Persona** ist eine Vorlage für die Spielerrolle. Eine **Welt** enthält eine Beschreibung und bei Bedarf strukturierte Wissenseinträge. Ein **Lorebook** ist eine Sammlung solcher Einträge. Eine **Gruppe** verbindet mehrere Vorlagen für den Spielstart.

## Beispiel „Die Fähre“

1. Öffne **Charaktere → Importieren**, für eine Spielerrolle **Personas**. Wähle eine lokale Datei. Prüfe Namen, Szenario, Rechte, Bilder, übersprungene Felder und Verweise. Wähle nur das Gewünschte. Fehlende Ziele mit auswählen oder die betroffene Verknüpfung abwählen. Die Bestätigung erzeugt Kopien. Ein Namenszusatz wie „(2)“ kennzeichnet eine weitere Vorlage.
2. Unter **Welten** eine Welt „Nordhafen“ anlegen. In die einfache Beschreibung passt „Die Fähre legt am alten Kai ab.“ Lege „Ersatzschlüssel“ als strukturierten Eintrag an. Gib den Aufbewahrungsort nur für die Hafenmeisterin frei. Ein Auslöser wie „Schlüssel“ entscheidet über Relevanz, der Empfängerkreis über Wissen. Schreibe das Geheimnis daher nicht in die allgemeine Beschreibung.
3. Über **Welten → Importieren** ein separates Buch einlesen. Überprüfe gesperrte Fremdeinträge einzeln und aktiviere nur passende. Weitere Bücher lassen sich an Welt, Figur oder Geschichte hängen. Stichwörter, zusätzliche Bedingungen, Ort, Figuren und Priorität beeinflussen die Auswahl. Das Buchbudget begrenzt den Platz im Modellkontext. Ein dauerhaft relevanter Eintrag umgeht die Stichwortsuche, seine Wissensgrenze gilt weiter.
4. Über **Neue Geschichte → Vorhandene Figuren und Welten verwenden** Figuren und Welt wählen. Kartenszenario und Einstieg lassen sich getrennt wählen oder weglassen. `{{user}}` steht für die Spielerrolle, `{{char}}` für die Karte. Eine Aufzählung in Freitext bleibt eine gemeinsame Rolle. Die laufende Geschichte verwendet Kopien.
5. Unter **Exportieren** für eine verbundene Welt **RPfFree · Mit verknüpften Vorlagen** wählen, sofern angeboten. Prüfe dabei Motive, Geheimnisse, Freitext, Bilder, Bildmetadaten und Nutzungsrechte. Auch eine deaktivierte Information kann in der Datei stehen. Teile nur freigegebene Inhalte.

## Formate dieser Fassung

|Datei|Einlesen|Ausgeben und Grenzen|
|---|---|---|
|RPfFree Bibliothek 1 · `.rpffree.json`|Einzelne und verbundene Vorlagen|Charaktere, Personas, Gruppen und Welten mit unterstützten Verweisen und ausgewählten Bildern. Beste Wahl für erneute Nutzung in RPfFree.|
|Character Card · JSON|V1 bzw. passende Altformate, V2, V3|V2 und V3 aus **Charaktere**. Kein V1-Export.|
|Karten-PNG|Unterstützte eingebettete Kartendaten, etwa `chara` oder `ccv3`|V3 mit ausgewähltem Porträt. Ein gewöhnliches Foto ist keine Karte.|
|CHARX|Unterstütztes unverschlüsseltes Archiv mit `card.json` und V3-Daten|V3 mit unterstützten lokalen Bildern.|
|AICC|`aicc_card` 1.0 als JSON sowie unterstützte Manifest-Bündel, auch mehrere Karten. Einzelne PNG-Varianten lesbar.|AICC 1.0 JSON. Kein Bündel- oder AICC-PNG-Export.|
|Lorebook V3 / World Info|JSON, unterstützte eingebettete Bücher und einfache Welt-JSON|Beide JSON-Formate aus einer Welt mit strukturierten Einträgen. Nur allgemeine Einträge ohne Orts- oder Figurenbindung.|
|Bildressourcen|Unterstützte PNG-, JPEG- und WebP-Bilder|Je nach Zielformat und Auswahl. Keine automatische Übernahme externer URLs.|

Bei Fremdkarten Bücher eigens auswählen. Das erste steht im Standardfeld, weitere in einer RPfFree-Erweiterung. Andere Anwendungen können solche Ergänzungen verlieren. Persona- und Gruppenexport verwenden das eigene Format. Das Austauschpaket ersetzt keine [Sicherung](operations.de.md). Es enthält keine Spielhistorie oder Modellserverkonfiguration aus dem Arbeitsplatz.

## Welches Ziel passt?

**Eigene Bibliothek** · Wähle für eine möglichst vollständige Welt das verknüpfte RPfFree-Paket. Die Datei enthält Vorlagen mit ihren Verweisen. Geschützte Einträge sind für Leser der Datei sichtbar. Bei sensiblen Vorlagen ist eine zusätzliche Bestätigung erforderlich. Freitext und Bildmetadaten selbst prüfen.

**Andere Anwendungen** · V2-JSON kennt kein Standardporträt. V3-PNG trägt das Porträt direkt, CHARX bündelt Bilder, V3- und AICC-JSON verwenden eingebettete Bilddaten. Ein Fremdprogramm kann zusätzliche Bilder, Rechteangaben und Eigenschaften in Erweiterungen ignorieren. AICC hat eigene Felder für Aussehen, Hintergrund und Sprechweise. Prüfe deshalb Darstellung und Lizenz am Ziel. Erinnerungsnotizen und Entwicklungsstand bleiben beim Fremdkartenexport außen vor.

**Welten weitergeben** · Lorebook V3 und World Info enthalten ausschließlich aktive allgemeine Einträge ohne Orts- oder Figurenbindung und ohne reguläre Ausdrücke. Welttext, Kartenbilder und geschützte Inhalte werden dabei ausgelassen. World Info ist ein Anwendungsformat. Prüfe die Auslöser und Reihenfolge nach dem Einlesen. Kein Austauschformat ersetzt eine Sicherung.

**Grenzen.** Bis 24 MiB je Import, 80 Vorlagen und 40 Bilder, je Rasterbild höchstens 8 MiB. Weitere Grenzen gelten für Bildabmessungen, Anzahl je Karte und entpackte Archive. Bei fehlender Integritätsprüfung HTTPS oder localhost verwenden. Skripte und fremde Systemvorgaben werden nicht als Programmregeln aktiviert. Prüfe freien Text dennoch. Unbekannte Erweiterungen, komplexe Trigger und Metadaten können entfallen. Originaldateien aufbewahren. Die Tabelle beschreibt implementierte Wege, keine Garantie für jede Drittanbieterdatei.
