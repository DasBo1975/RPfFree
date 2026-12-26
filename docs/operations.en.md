[Home](../README.en.md) · [Deutsch](operations.de.md)

# Backups, updates and removal

## Check versions

Open **Settings → System and updates** locally or over HTTPS. Use your workspace password to check once or opt in to daily checks. The server reads the last 30 public releases from the project selected at build time. Test also shows newer stable releases. Only a successful manual installation of a stable package switches you to Stable. This excludes subsequent prereleases. A failed upgrade restores the previous channel too. RPfFree shows the highest matching Debian version and the first 4,000 characters of release notes as text. Use the link for the full release. An empty selection or network failure does not confirm that you are up to date.

## Manual updates

1. Read the notes, inform users, finish temporary stories deliberately, close tabs and wait for pending jobs. Use **Back up now** and keep a separate copy. Stopping the service ends sessions.
2. Download the new `rpffree_…_all.deb` and `SHA256SUMS` over HTTPS from the official release page into a private directory containing just one package. [Check trust and digest](trust.md). Stop here on older signed installations. This procedure applies only to the manual distribution.
3. As root in the download directory, run the following and enter the confirmed SHA-256 of the **package**. Keep the console open.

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

The helper rechecks the package and fallback, creates a backup, migrates and checks startup. Sign in again on success. A failed installation or startup triggers an attempt to restore the previous package and data. If rejected before any changes and no transaction is pending, restart the old service with `systemctl start rpffree`. If `/var/lib/rpffree-maint/transaction.json` remains, investigate and run `rpffree-admin recover` during maintenance. Never remove lock files or update directly with `dpkg -i`.

## Operator instructions

For optional access control, use `rpffree-admin target BASE allow`, substituting the exact service base without a trailing slash. Use `token` instead of `allow` to enter a bearer secret privately at the terminal over an HTTPS target. Use `remove` to remove the entry. The first rule enables a restrictive list, even if later emptied. Include every required service. Revoke compromised credentials on the provider too.

Server copies include durable stories, templates, embedded pictures, settings, password verifier, profiles, network files, potential secrets and update settings. Temporary stories, external services and model weights are excluded. Keep the corresponding verified package and verified installer separately. Local copies in `/var/backups/rpffree` are **unencrypted** and restricted to root. Keep an encrypted off-device copy and watch free space. There is no automatic pruning.

**Back up without the browser.** Agree a maintenance window first. On error the block stops. Check service status afterwards.

~~~sh
(
  set -eu
  systemctl stop rpffree
  rpffree-admin backup
  systemctl start rpffree
)
~~~

**Verify only.** Choose an ID from the list. Both package versions must match. Use trusted backups only. A digest alone does not establish origin.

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

**Restore replaces the current data.** Back it up first. The helper also makes a safety copy. Re-enter the verified ID and type `RESTORE` to proceed.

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

After success check network access, certificates and credentials before running `systemctl start rpffree`. Use the restored password and check the update source and daily check setting. Investigate failures before doing anything else.

## Uninstall

**Keep data.** This removes the program and retains the data, settings and recovery package.

~~~sh
systemctl stop rpffree && rpffree-admin remove keep
~~~

To reinstall the retained package from this trusted machine, check its retained digest first. Only use this procedure for manual packages. Stop on any error.

~~~sh
(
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
)
~~~

**Permanent removal.** Stop the service and choose one command. `rpffree-admin remove delete keep-backups` removes active data while keeping local backups. `rpffree-admin remove delete delete-backups` also deletes local backups. The German prompts ask you to type `DATEN LÖSCHEN` for data and separately `SICHERUNGEN LÖSCHEN` for backups. External copies, browser preferences and exports remain.
