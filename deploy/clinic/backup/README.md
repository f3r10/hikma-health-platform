# Clinic database backups

Staff at the clinic should use [README.es.md](README.es.md). That is the Spanish guide. This file is the same procedure in English.

Every night at **02:00** on the computer's own clock, the mini-PC saves the clinic database. The file is **locked**. This computer can lock it and cannot open it. The key that opens it is kept somewhere else.

If the computer was off at 02:00, the backup runs when it is next turned on.

If there is no internet, the backup is still saved on this computer. The cloud upload is tried again on the next run.

## How to see whether last night's backup worked

Open this text file:

`/var/backups/hikma-clinic/LAST_BACKUP.txt`

Read the first date. Dates are **year-month-day**.

- **Estado: COPIA CORRECTA** and a date of today or yesterday means it worked.
- If the computer was off, the date may be the time it was turned back on. That is fine when the date is recent.
- **Memoria USB: no estaba conectada** means the copy is on this computer and was not copied to a USB stick. See below.
- A cloud line that says there was no connection is not a failure. The copy is on this computer. Upload will be tried again.
- **NO HAY NINGUNA COPIA CORRECTA**, or a date that is many days old, needs a call the same day to the person who set the computer up.

```bash
cat /var/backups/hikma-clinic/LAST_BACKUP.txt
```

## How to copy onto a USB stick

The stick is not the key. It only holds locked copies. Do not put the private key on that same stick.

1. Sign in on the computer.
2. Plug in the backup stick. Unplug any other USB stick.
3. Wait until the system opens it.
4. Leave it plugged in. If it is still plugged in at 02:00, that night's backup is copied automatically.
5. In the morning, open `LAST_BACKUP.txt`. The USB line should say the copy was made.

If it says the stick was not connected, run:

```bash
sudo /PATH/TO/REPO/deploy/clinic/backup/mount-usb.sh
sudo /PATH/TO/REPO/deploy/clinic/backup/backup.sh --usb-only
```

The first command mounts the stick. The second copies backups already stored on the computer. It does not take a new dump. On the stick, the folder is `hikma-backups`, with a `LEAME.txt` note inside.

The computer keeps the last 14 backups and deletes older ones by itself, on the internal disk and inside that folder on the stick. It does not delete other files on the stick.

## Restore onto a new computer

Do this with the person who holds the private key. Do not restore over the clinic database name until a restore into a new name has been checked.

1. On the new computer, start the clinic Docker stack so Postgres is running.
2. Copy the `hikma-clinic-....dump.age` file named in `LAST_BACKUP.txt` (or take it from the USB stick or the cloud bucket).
3. Bring the private key on a different stick from the backups. The key file contains a line starting with `AGE-SECRET-KEY-1`.
4. Restore into a new database name, not the everyday name:

```bash
sudo deploy/clinic/backup/restore.sh \
  --backup /PATH/hikma-clinic-DATE.dump.age \
  --key /PATH/hikma-backup-identity.key \
  --target-db hikma_restored_DATE
```

5. When asked, type `RESTAURAR` and press Enter.
6. The script prints a row count per table. If the numbers make sense, the backup opened.
7. Delete the private key from this computer when finished:

```bash
shred -u /PATH/hikma-backup-identity.key
```

Those steps do not change the database the clinic is using. To put the backup into the everyday database name, do it only after the counts look right, and only when this computer is meant to replace the old one:

```bash
sudo deploy/clinic/backup/restore.sh \
  --backup /PATH/hikma-clinic-DATE.dump.age \
  --key /PATH/hikma-backup-identity.key \
  --target-db EVERYDAY_DATABASE_NAME \
  --confirm-overwrite EVERYDAY_DATABASE_NAME
```

If that name is the live clinic database, the script also requires the phrase `BORRAR BASE VIVA`. Until that phrase is typed, the live database is not replaced.

## Restore onto the cloud Droplet

The Droplet is a different computer. Copy the locked backup onto it from the USB stick or the bucket. Copy the private key only for the restore, then delete it. Do not leave the key on the Droplet and do not upload it to the same bucket as the backups.

When the Droplet runs Docker Compose with the same `db` service, use the same `restore.sh` command as on a new computer.

When Postgres is installed on the Droplet itself:

```bash
sudo apt install -y age postgresql-client
export PGHOST=127.0.0.1
export PGPORT=5432
export PGPASSWORD='the-database-password'
sudo --preserve-env=PGHOST,PGPORT,PGPASSWORD \
  deploy/clinic/backup/restore.sh \
  --mode direct \
  --backup /PATH/hikma-clinic-DATE.dump.age \
  --key /PATH/hikma-backup-identity.key \
  --target-db hikma_restored_DATE
unset PGPASSWORD
```

Do not put the database password on the `restore.sh` command line. It shows up in the process list. `PGPASSWORD` or a `~/.pgpass` file with mode `600` is the place for it.

Then `shred -u` the private key on the Droplet.

## Where to keep the private key

There are two pieces:

- The **public key** starts with `age1`. It goes on the clinic computer, in `/etc/hikma/backup.env`, as `AGE_RECIPIENT`. It can only lock.
- The **private key** is the file `age-keygen` writes. It contains `AGE-SECRET-KEY-1...`. It can open backups. It does not go on the clinic computer, the backup USB stick, email, WhatsApp, or the same cloud bucket as the backups.

Create it on a computer that stays at the foundation office:

```bash
sudo apt install -y age
age-keygen -o hikma-backup-identity.key
chmod 600 hikma-backup-identity.key
```

The screen and the file show `# public key: age1...`. Copy only the `age1...` text to the clinic computer.

Keep the private file in two places:

1. A USB stick, or a printed copy, in a locked drawer at the office. Label it "Hikma backup key" and the date.
2. A second copy with a second trusted person.

Do not keep both copies in the same building if you can avoid it.

If both copies are lost, old backups cannot be opened. Create a new key pair and take a new backup the same day. Older backups stay unreadable.

If the clinic computer is stolen, the locked files and the public key go with it. Patient data in those files cannot be read without the private key.

## Monthly restore test

A backup that has never been opened can be damaged without anyone noticing. Once a month:

1. Take the newest file (its name is in `LAST_BACKUP.txt`).
2. Restore into a new database, for example `hikma_prueba_2026_11_29`. Do not use the everyday database name.
3. Check the patient count against what the clinic expects.
4. Drop that test database when finished. Do not drop the clinic database.
5. Write the date, the file name, and "it opened" in a notebook.
6. If it does not open, tell the foundation the same day.

Drop only the test database:

```bash
docker compose -f deploy/clinic/compose.yaml exec -T db \
  psql -U USER -d postgres -c 'DROP DATABASE hikma_prueba_DATE'
```

## Install (once)

On the mini-PC, with this repository present and Docker working:

```bash
sudo apt update
sudo apt install -y age rclone
sudo deploy/clinic/backup/install.sh
```

That copies `backup.env.example` to `/etc/hikma/backup.env` when the file is missing, and enables a systemd timer at 02:00. The timer sets `Persistent=true`, so a missed night runs at the next boot.

Edit `/etc/hikma/backup.env`:

- `AGE_RECIPIENT` = the `age1...` public key
- leave `RCLONE_REMOTE` empty until cloud storage exists
- `USB_MOUNT=/mnt/hikma-usb`, or `off`

The Postgres password is not stored in that file. `backup.sh` uses the password already inside the database container.

Manual run:

```bash
sudo systemctl start hikma-clinic-backup.service
cat /var/backups/hikma-clinic/LAST_BACKUP.txt
systemctl status hikma-clinic-backup.timer
```

02:00 is 02:00 in the computer's timezone (`timedatectl`).

If systemd is not running, `install.sh` installs cron at 02:00 instead. Cron does not catch up after a night when the computer was off. Use systemd when you can.

### What this expects from `deploy/clinic/compose.yaml`

The clinic deploy owns that file. This folder does not add a second compose file. The contract is:

- a service named `db`, image `postgres:16`
- a volume named `clinic_pgdata`
- `deploy/clinic/.env` with `DB_USER`, `DB_PASSWORD`, and `DB_NAME`
- those values passed into the container as `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`

The dump command, run from `backup.sh`, is:

```bash
docker compose -f deploy/clinic/compose.yaml exec -T db pg_dump ...
```

`pg_dump` writes a custom-format archive (`--format=custom`) compressed at `--compress=6` by default, then age encrypts that stream. There is no extra gzip step. Custom format is already compressed, and `pg_restore` reads it after age decrypts it.

One database is dumped: `DB_NAME`. Postgres role passwords are not. On a new machine, Compose creates the user and an empty database; restore fills a database you name.

### Cloud

When the site sometimes has internet, copy `rclone.conf.example` to `/etc/hikma/rclone.conf`, fill in a DigitalOcean Spaces or Backblaze B2 S3 key, `chmod 600`, and set for example:

```text
RCLONE_REMOTE=spaces:hikma-clinic-backups
RCLONE_CONFIG=/etc/hikma/rclone.conf
```

Create the bucket in the provider's console before the first night. Offline, the local backup still succeeds and the upload stays pending. The next run retries every `*.dump.age` file that has no `.uploaded` marker beside it.

This program does not delete old cloud objects. Set a lifecycle rule on the bucket if they should expire.

Prefer a storage key that can upload and, when the provider allows it, cannot delete. Someone who steals the mini-PC could upload, and could delete cloud copies if the key allows delete. They cannot read the files without the age private key.

### Automated check

`self-test.sh` starts a throwaway Postgres 16, loads synthetic rows, and checks encryption, restore, a failed upload, and an upload to a local MinIO. The compose file for that run is created in a temporary directory. It is not `deploy/clinic/compose.yaml` and it is not committed.

### Why age, and not a passphrase

A gpg or age passphrase would have to be stored on the mini-PC for an unattended 02:00 run. Whoever takes the computer then also has the way to open the backups.

age's public key stores only the lock (`age1...`) on the mini-PC. The key that opens the lock stays at the office. On Ubuntu 24.04 and 22.04, and on Debian 12, the package name is `age` (`sudo apt install age`). gpg is available everywhere, but it needs a keyring and an agent. For this job age is one program and one key file.
