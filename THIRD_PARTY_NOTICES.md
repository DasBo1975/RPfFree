[Deutsch](README.md) · [English](README.en.md)

# Bestandteile und Fremdlizenzen · Components and licences

**Umfang / Scope** · Anwendungsquellen 0.9.24 und Debian-Bauanleitung / Application sources 0.9.24 and Debian build instructions.

|Bestandteil / Component|Herkunft und Umfang / Source and scope|
|---|---|
|RPfFree – RolePlay for Free|[Lizenz / Licence](LICENSE) · GNU AGPL-3.0-only · DasBo1975. Lokale Python- und Browsermodule, Gestaltung, Paketbau und Dokumentation / Local Python and browser modules, design, packaging and documentation.|
|System|[Debian](https://www.debian.org/legal/licenses/) stellt Python 3, adduser, ca-certificates, systemd, util-linux, OpenSSL, iproute2 und je nach Installationsweg curl bereit. Keine Bündelung von Interpreter oder Systempaketen. / Installed separately through Debian. No bundled interpreter or system packages.|
|Browser|Systemschriften und Browserfunktionen / System fonts and browser APIs. The reviewed source tree includes no third-party font files, browser framework bundle or external script loader.|
|Formate / Formats|[Character Card V2](https://github.com/malfoyslastname/character-card-spec-v2), [V3](https://github.com/kwaroran/character-card-spec-v3), [AICC](https://aicharactercards.com/guides/the-aicc-card-format). Verweise zur Interoperabilität / References for interoperability. No external card collection or specification documents bundled.|
|Externe Dienste / External services|[KoboldCpp](https://github.com/LostRuins/koboldcpp), [llama.cpp](https://github.com/ggml-org/llama.cpp), [Stable Diffusion WebUI](https://github.com/AUTOMATIC1111/stable-diffusion-webui), [Piper](https://github.com/OHF-Voice/piper1-gpl), [audio.cpp](https://github.com/0xShug0/audio.cpp). Unabhängige Schnittstellen, keine Auslieferung dieser Programme, Modelle oder Stimmen / Independent interfaces. No distribution of these servers, models or voices.|

Die genauen Lizenztexte der installierten Debian-Pakete stehen in `/usr/share/doc/PAKET/copyright`. Prüfe externe Dienste und Gewichte in der tatsächlich verwendeten Version. Die Nennung eines Namens bedeutet keine Zusammenarbeit oder Empfehlung durch den Rechteinhaber.

For the installed versions see `/usr/share/doc/PACKAGE/copyright` on Debian. Check licences of the actual external service and model versions you use. Mentioning a name does not imply affiliation or endorsement.
