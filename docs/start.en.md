[Home](../README.en.md) · [Deutsch](start.de.md)

# From Debian to your first sign-in

RPfFree – RolePlay for Free · Developed by **DasBo1975** · [GNU AGPL-3.0-only](../LICENSE)

Project contact · <dasbo1975@outlook.de>

On the sign-in screen and under **Quick guide**, you can find the licence, source code and [disclaimer](../DISCLAIMER.md#disclaimer).

## 1. Check your computer

The **server** runs Debian and RPfFree. The **client** runs a current browser with JavaScript. They can be the same computer. In a container use the guest console. Open a trusted administrator terminal on the server. If authorised, use `su -` to become root. Paste this block and press Enter.

~~~sh
. /etc/os-release
printf '%s %s\n' "$ID" "$VERSION_ID"
cat /proc/1/comm
id -u
~~~

Expect `debian 13`, `systemd` and `0` in that order. Stop if they differ. Check the clock and access to Debian package sources. Allow room for images and several complete backups. Models require separate storage and computing resources on their respective servers.

## 2. Install once

**For a new workspace only.** For an existing installation see [Manual updates](operations.en.md). Older signed installations retain their original trust requirements.

Download `install.sh`, the matching `.deb` and `SHA256SUMS` over HTTPS from the official GitHub release into a private directory. Verify the repository, tag, filenames and SHA-256 using the [trust guide](trust.md). Open that directory as root on Debian 13. Enter the confirmed SHA-256 of `install.sh` when prompted. A mismatch stops the command.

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

The verified installer pins the package digest, project and version. Alternatively use the independently confirmed HTTPS command in `HTTPS.txt` for that exact version. Never run unchecked downloaded commands. Use one method only.

## 3. Secure access

The terminal prompts are in German.

1. Enter a new workspace password twice at **Neues RPfFree-Passwort**. Type at least twelve characters. The terminal does not echo them. If setup is interrupted after package installation, resume with `rpffree-setup`. This preserves existing passwords.
2. At **Zugang wählen**, choose **1 HTTPS im LAN**. Press Enter for port **8200** or choose a free port between 1024 and 65535. The port is part of the browser address.
3. For **Nummer der Schnittstelle**, choose the server's private IPv4 address reachable from the client. Static and DHCP addresses work. At **Private Client-IP**, enter the local IP of your browser device. Separate multiple devices with commas. A blank answer allows the entire displayed network. Review it and type **ja** to confirm.
4. Choose **Zertifikat 1** to create a local certificate. Securely transfer only the public `/etc/rpffree/network/trust.crt` to the client. Compare its SHA-256 fingerprint with the terminal using your certificate viewer or `openssl x509 -in trust.crt -noout -fingerprint -sha256` in the copy's folder. Trust the matching, known CA for websites in your device or browser certificate store. A CA can also certify other websites. If unsure, ask your device administrator. Never move a private key to the client.
5. **Zertifikat 2** accepts an existing PEM chain with the server IP in the SAN field, a separate access-restricted unencrypted key and an optional public CA file.
6. Open the exact **Browseradresse** including `https://` and the port. Sign in with your workspace password. Stop on certificate warnings and check address, clock and certificate trust.

**2 Lokal / eigener Proxy** is for local use or an existing [proxy](../packaging/debian/proxy.md). **3 HTTP im LAN** requires typing `HTTP LAN`. This exposes passwords and story data in transit and restricts maintenance and some imports. Do not forward ports from the internet.

## 4. Connect your model

The **model ID** is the name your server reports. A **profile name** is your own label for the connection. The **context budget** limits how much text the model can process in one turn. Start with the defaults if your server supports them.

- Choose **Später einrichten** to open the overview. Under **Einstellungen → Erscheinungsbild und Bedienung → Sprache**, select **English**, enter the current password if asked and save. This changes the shared interface and requested reply language. Return to **Setup** from the overview.
- Start your model server and load a model there. Choose **KoboldCpp**, **llama.cpp** or a compatible chat API. Enter the **Server URL with port**, e.g. `https://model.example:8443`. Substitute your own host and port. Omit `/v1`, file paths and passwords. Here `localhost` means the Debian server.
- **Check connection** queries metadata. KoboldCpp can report the loaded model. A list of available IDs proves only availability. Other APIs require an exact ID. Select one or type it manually. A successful check alone cannot guarantee generation.
- Name the profile, for instance “My narrator”. Enable temporary use only after checking the server's storage policy. Enter your workspace password, choose **Save default** and review the destination. Saving does not load a model. Use **Settings → AI and language models → Model overview** for more profiles. Leave room for both transcript and reply within the server context limit.
- Manage [bearer tokens on the server](operations.en.md). Keep them out of address fields. Click, tap or press Enter on the blue help icons. Escape closes the tip.

## 5. Optional services

|Service|Address and test|
|---|---|
|Images|Under **Optional · Images and voice**, enter the base URL. Use Stable Diffusion WebUI with its API enabled, a compatible image API or PNG via `/st23/render`. The app adds the path. A catalogue test creates no image. The PNG adapter has no general model catalogue.|
|Speech|Under **Read aloud**, choose local device voices, Piper HTTP, OpenAI API with WAV or audio.cpp. A server needs the **full endpoint** with a private IP, port and path. A compatible WAV API may use `/v1/audio/speech`. Omit DNS names and query strings. Select a voice or enter one manually. A sample sends text. Review temporary use separately.|

## Troubleshooting

~~~sh
systemctl is-active rpffree
systemctl is-enabled rpffree
dpkg-query -W rpffree
~~~

Expect `active`, `enabled` and the package version. If unreachable, check the address, port, allowed client IP and firewall. After a DHCP address change, close all games and run `systemctl stop rpffree && rpffree-network` as root. To renew a certificate use `systemctl stop rpffree && rpffree-network --renew`. Verify the new address and trust again.

For missing replies check the server, loaded model, context limit and audience. **Private thought** deliberately gets no response. Check whether a message is present before sending it again. [First scene](../README.en.md) · [Report a problem](../CONTRIBUTING.md)
