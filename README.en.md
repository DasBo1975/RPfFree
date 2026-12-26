# RPfFree – RolePlay for Free

**[Deutsch](README.md) · English**

Developed by **DasBo1975** · [GNU AGPL-3.0-only](LICENSE)

RPfFree was developed with assistance from ChatGPT and Codex.

Project contact · <dasbo1975@outlook.de>

[Disclaimer](DISCLAIMER.md#disclaimer) · [Privacy](PRIVACY.md)

Play your character in a browser. A language model plays the other characters and narrates the story. Start with a single scene or build a world of your own. Run RPfFree on your computer or server and choose which model server to connect.

**Beta 1 for Debian 13.** Use a fresh, protected single-user installation. Back up existing data. No models or third-party stories are included.

[Installation files](https://github.com/DasBo1975/RPfFree/releases/tag/v0.9.24-beta1) · [Source](https://github.com/DasBo1975/RPfFree/tree/v0.9.24-beta1)

Use [manual updates](docs/operations.en.md) and [check SHA-256](docs/trust.md). The optional GitHub check shows releases and notes. No installation from the browser.

## One scene, different perspectives

*For the first time in thirty years, a light shines from the tower on Mist Island. Mira hands you the compass. Jorin thinks the crossing is too dangerous. Who do you listen to?*

![Three-column view with the scene and cast on the left, conversation in the centre and each character’s relationship with Ari on the right](docs/screenshots/play.png)

- **Encounters.** Speak to two travellers on the quay and both can join the cast, even before you know their names. Add guests yourself, review suggestions or let RPfFree add them automatically.
- **Memory and knowledge.** Who was there when you found the map? RPfFree tracks what each character witnessed and which secrets they know.
- **Personality and growth.** Characters have their own motives and can take the initiative. Open **Live relationships** to see how they feel about you or one another and jump to the message behind a change.
- **Continuity and play style.** Follow promises and plans in the diary and open story threads. Check **Play status** for active rules. Settings with built-in guidance let you adjust initiative, how talkative characters are and how the narrator tells the story.
- **Your library.** Import and export character cards, worlds and lorebooks. See [formats and limitations](docs/library.en.md) for what each format preserves.
- **Voices and saved stories.** With an optional speech server, narration and dialogue can switch between individual voices. Play a temporary scene or save a story to continue later.

<details>
<summary>Five more screenshots from the example story</summary>

These screenshots show the German interface with dialogue written for this example. The interface is also available in English.

![Two travellers offered together as new guests, with a choice to accept or decline](docs/screenshots/encounter.png)

![Character library with search, filters and import and export options](docs/screenshots/library.png)

![Mira’s character editor with appearance, personality, speech and relationships](docs/screenshots/editor.png)

![Settings grouped by topic and scope](docs/screenshots/settings.png)

![Play status showing active rules and the optional helper model switched off](docs/screenshots/status.png)

</details>

[How the browser, RPfFree and model servers work together](docs/network.en.svg)

## What do I need?

- A Debian 13 computer or prepared container running systemd. Installation requires administrator access. RPfFree itself needs neither a GPU nor Proxmox.
- A current browser. You can organise your library before connecting a model. To play, connect a running text server with a loaded model. We recommend KoboldCpp. See [Setup](docs/start.en.md) for alternatives.
- A trusted workspace. All signed-in devices share your data. Keep the service off the public internet.

## Your first scene

1. [Install and sign in](docs/start.en.md). This guide includes commands, HTTPS, ports, device access and how to switch the interface to English.
2. Open **Setup → Model server → Check connection**. Verify the model ID and choose **Save default**.
3. Select **New story → Start without a template**. Try “The last train” as your title. Select **Temporary** for a disposable session and choose **Start story**. Only use services that keep no persistent content logs for temporary play.
4. Try “*I walk up to the ticket office.* Is there another train to the coast tonight?” Send `/n` to ask the enabled narrator for a turn. Select **End** and confirm to discard the temporary story.

## Find help

|I want to …|Read|
|---|---|
|Connect an image or speech service, change language or troubleshoot|[Setup](docs/start.en.md)|
|Import a card, control who knows a secret or share a world|[Library and formats](docs/library.en.md)|
|Update, back up, recover or uninstall|[Operations](docs/operations.en.md)|
|Understand where my data goes|[Privacy](PRIVACY.md)|
|Report an issue or contribute|[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)|
|Review the licence and source|[Copyright and licence](LEGAL.md#copyright-and-licence) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Package build](packaging/debian/README.md)|

A model can confuse places, names and who knows what. Review imported material and check important story state as you play. A temporary story is no substitute for a backup.
