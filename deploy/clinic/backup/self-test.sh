#!/usr/bin/env bash
# Synthetic end-to-end check for the clinic backup scripts.
# Creates a throwaway compose file outside the repo. Does not write
# deploy/clinic/compose.yaml and does not use real patient data.

set -euo pipefail
umask 077

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
BACKUP_SH="${REPO}/deploy/clinic/backup/backup.sh"
RESTORE_SH="${REPO}/deploy/clinic/backup/restore.sh"
INSTALL_SH="${REPO}/deploy/clinic/backup/install.sh"
COMMON_SH="${REPO}/deploy/clinic/backup/common.sh"
MARKER="SYNTHETIC_MARKER_HIKMA_BACKUP_TEST"
PROJECT="hikma-backup-selftest"
DB_USER="hikma_test"
DB_NAME="hikma_test"
COUNT_SQL="SELECT 'patients', count(*) FROM patients UNION ALL SELECT 'visits', count(*) FROM visits ORDER BY 1"

WORKDIR="$(mktemp -d /tmp/hikma-backup-selftest.XXXXXX)"
COMPOSE="${WORKDIR}/compose.yaml"
CFG="${WORKDIR}/backup.env"
KEY="${WORKDIR}/identity.key"
USBMP="${WORKDIR}/usbmp"
KEEP=0

cleanup() {
  set +e
  if [[ -n "${USBMP:-}" ]] && mountpoint -q "$USBMP" 2>/dev/null; then
    sudo umount "$USBMP" || umount "$USBMP" || true
  fi
  if [[ -f "${COMPOSE:-}" ]]; then
    docker compose --file "$COMPOSE" --project-name "$PROJECT" --project-directory "$WORKDIR" down -v --remove-orphans
  fi
  docker rm -f hikma-backup-selftest-minio >/dev/null 2>&1 || true
  if [[ "$KEEP" -eq 1 ]]; then
    printf 'left %s for debugging\n' "$WORKDIR"
  else
    rm -rf "$WORKDIR"
  fi
}
on_err() {
  KEEP=1
  printf 'FAILED at line %s\n' "$1" >&2
}
trap 'on_err "$LINENO"' ERR
trap cleanup EXIT

section() {
  printf '\n===== %s =====\n' "$1"
}

expect_fail() {
  local desc="$1" rc
  shift
  set +e
  "$@"
  rc=$?
  set -e
  if [[ "$rc" -eq 0 ]]; then
    printf 'FAIL: %s (expected a non-zero exit)\n' "$desc" >&2
    exit 1
  fi
  printf 'OK: %s (exit %s)\n' "$desc" "$rc"
}

compose_cmd() {
  docker compose --file "$COMPOSE" --project-name "$PROJECT" --project-directory "$WORKDIR" --env-file "${WORKDIR}/.env" "$@"
}

psql_q() {
  local db="$1" sql="$2"
  # shellcheck disable=SC2016
  compose_cmd exec -T db sh -c '
    export PGPASSWORD="$POSTGRES_PASSWORD"
    exec psql -v ON_ERROR_STOP=1 --no-psqlrc -U "$1" -d "$2" -tAc "$3"
  ' psql "$DB_USER" "$db" "$sql"
}

section "versions"
age --version
rclone version | head -n 2
shellcheck --version | head -n 2
docker --version
docker compose version

section "shellcheck"
shellcheck -x -P SCRIPTDIR \
  "${REPO}/deploy/clinic/backup/common.sh" \
  "${REPO}/deploy/clinic/backup/backup.sh" \
  "${REPO}/deploy/clinic/backup/restore.sh" \
  "${REPO}/deploy/clinic/backup/install.sh" \
  "${REPO}/deploy/clinic/backup/mount-usb.sh" \
  "${REPO}/deploy/clinic/backup/self-test.sh"
printf 'shellcheck: ok\n'

section "installer text"
"$INSTALL_SH" --print --systemd --root "$REPO" | tee "${WORKDIR}/units.txt"
grep -F 'OnCalendar=*-*-* 02:00:00' "${WORKDIR}/units.txt"
grep -F 'Persistent=true' "${WORKDIR}/units.txt"
grep -F "${REPO}/deploy/clinic/backup/backup.sh" "${WORKDIR}/units.txt"
grep -F 'EnvironmentFile=/etc/hikma/backup.env' "${WORKDIR}/units.txt"
"$INSTALL_SH" --print --cron --root "$REPO" | tee "${WORKDIR}/cron.txt"
grep -F "0 2 * * * root ${REPO}/deploy/clinic/backup/backup.sh" "${WORKDIR}/cron.txt"
printf 'installer: ok\n'

section "usb inventory"
mkdir -p "${WORKDIR}/bin"
cat >"${WORKDIR}/bin/lsblk" <<'EOF'
#!/bin/bash
cat <<'JSON'
{
  "blockdevices": [
    {
      "path": "/dev/sda",
      "mountpoint": null,
      "rm": false,
      "tran": "sata",
      "type": "disk",
      "children": [
        {"path": "/dev/sda2", "mountpoint": "/", "rm": false, "tran": null, "type": "part"}
      ]
    },
    {
      "path": "/dev/sdb",
      "mountpoint": null,
      "rm": true,
      "tran": "usb",
      "type": "disk",
      "children": [
        {"path": "/dev/sdb1", "mountpoint": "/media/ubuntu/HIKMA", "rm": false, "tran": null, "type": "part"}
      ]
    }
  ]
}
JSON
EOF
chmod 700 "${WORKDIR}/bin/lsblk"
inventory="$(PATH="${WORKDIR}/bin:${PATH}" bash -c 'source "$1"; hikma_usb_inventory' bash "$COMMON_SH")"
printf '%s\n' "$inventory"
printf '%s\n' "$inventory" | grep -F $'/dev/sdb1'
if printf '%s\n' "$inventory" | grep -F '/dev/sda'; then
  printf 'FAIL: root disk was treated as a backup USB\n' >&2
  exit 1
fi
printf 'usb inventory: ok\n'

section "reject placeholder public key"
mkdir -p "${WORKDIR}/bad-out"
cat >"${WORKDIR}/bad.env" <<EOF
BACKUP_DIR=${WORKDIR}/bad-out
AGE_RECIPIENT=age1pastepublickeyhere00000000000000000000
BACKUP_PREFIX=hikma-clinic
BACKUP_KEEP=14
USB_MOUNT=off
EOF
expect_fail "placeholder public key" "$BACKUP_SH" --config "${WORKDIR}/bad.env"
grep -F 'AGE_RECIPIENT' "${WORKDIR}/bad-out/backup.log"
printf 'placeholder key: ok\n'

section "throwaway postgres"
cat >"${WORKDIR}/.env" <<EOF
DB_USER=${DB_USER}
DB_PASSWORD=synthetic-test-password
DB_NAME=${DB_NAME}
EOF
cat >"$COMPOSE" <<EOF
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: \${DB_USER}
      POSTGRES_PASSWORD: \${DB_PASSWORD}
      POSTGRES_DB: \${DB_NAME}
    volumes:
      - clinic_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER} -d ${DB_NAME}"]
      interval: 2s
      timeout: 5s
      retries: 30
  server:
    image: busybox:1.36
    command: ["sh", "-c", "while true; do sleep 3600; done"]
    depends_on:
      db:
        condition: service_healthy
volumes:
  clinic_pgdata:
EOF
printf '+ docker compose up -d --wait (postgres:16, service db, volume clinic_pgdata)\n'
compose_cmd up -d --wait
compose_cmd exec -T db postgres --version
cat >"${WORKDIR}/seed.sql" <<EOF
CREATE TABLE patients (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  marker text NOT NULL
);
CREATE TABLE visits (
  id integer PRIMARY KEY,
  patient_id integer NOT NULL REFERENCES patients (id),
  reason text NOT NULL
);
INSERT INTO patients (id, full_name, marker) VALUES
  (1, 'Persona Sintetica Uno', '${MARKER}'),
  (2, 'Persona Sintetica Dos', '${MARKER}'),
  (3, 'Persona Sintetica Tres', '${MARKER}');
INSERT INTO visits (id, patient_id, reason) VALUES
  (1, 1, '${MARKER} control'),
  (2, 2, '${MARKER} follow-up');
EOF
# shellcheck disable=SC2016
compose_cmd exec -T db sh -c '
  export PGPASSWORD="$POSTGRES_PASSWORD"
  exec psql -v ON_ERROR_STOP=1 --no-psqlrc -U "$1" -d "$2"
' psql "$DB_USER" "$DB_NAME" <"${WORKDIR}/seed.sql"
source_counts="$(psql_q "$DB_NAME" "$COUNT_SQL")"
printf 'source counts:\n%s\n' "$source_counts"
[[ "$source_counts" == $'patients|3\nvisits|2' ]]

section "age key"
age-keygen -o "$KEY" >"${WORKDIR}/age-keygen.err" 2>&1
chmod 600 "$KEY"
pub="$(sed -n 's/^# public key: //p' "$KEY")"
printf 'public key: %s\n' "$pub"
[[ "$pub" == age1* ]]

mkdir -p "${WORKDIR}/not-a-mount" "${WORKDIR}/backups"
cat >"$CFG" <<EOF
HIKMA_ROOT=${REPO}
COMPOSE_FILE=${COMPOSE}
COMPOSE_PROJECT_NAME=${PROJECT}
CLINIC_ENV_FILE=${WORKDIR}/.env
DB_USER=${DB_USER}
DB_NAME=${DB_NAME}
AGE_RECIPIENT=${pub}
BACKUP_DIR=${WORKDIR}/backups
BACKUP_KEEP=14
BACKUP_PREFIX=hikma-clinic
USB_MOUNT=${WORKDIR}/not-a-mount
RCLONE_REMOTE=offline:hikma-backups
RCLONE_CONFIG=${WORKDIR}/rclone-offline.conf
PG_DUMP_COMPRESS=6
EOF
cat >"${WORKDIR}/rclone-offline.conf" <<'EOF'
[offline]
type = s3
provider = Minio
access_key_id = hikmatest
secret_access_key = hikmatest-secret
endpoint = http://127.0.0.1:9
region = us-east-1
force_path_style = true
EOF
chmod 600 "${WORKDIR}/rclone-offline.conf" "$CFG"

section "backup while upload is unreachable"
printf '+ backup.sh (rclone endpoint 127.0.0.1:9)\n'
"$BACKUP_SH" --config "$CFG"
mapfile -t archives < <(find "${WORKDIR}/backups" -maxdepth 1 -type f -name 'hikma-clinic-*.dump.age' | sort)
[[ "${#archives[@]}" -eq 1 ]]
first="${archives[0]}"
printf 'archive: %s\n' "$first"
printf 'bytes: %s\n' "$(wc -c <"$first" | tr -d '[:space:]')"
printf 'header: %s\n' "$(head -c 21 "$first")"
[[ "$(head -c 21 "$first")" == "age-encryption.org/v1" ]]
hits="$(strings -a -n 8 "$first" | grep -c -F "$MARKER" || true)"
printf 'marker hits in ciphertext strings: %s\n' "$hits"
[[ "$hits" == "0" ]]
if grep -a -F "$MARKER" "$first"; then
  printf 'FAIL: marker is visible in the encrypted file\n' >&2
  exit 1
fi
printf 'marker absent from ciphertext: ok\n'
[[ ! -f "${first}.uploaded" ]]
grep -F 'Estado: COPIA CORRECTA' "${WORKDIR}/backups/LAST_BACKUP.txt"
grep -F 'Se intentará de nuevo' "${WORKDIR}/backups/LAST_BACKUP.txt"
grep -F 'Status: BACKUP OK' "${WORKDIR}/backups/LAST_BACKUP.txt"
grep -F 'no estaba conectada' "${WORKDIR}/backups/LAST_BACKUP.txt"
if [[ -d "${WORKDIR}/not-a-mount/hikma-backups" ]]; then
  printf 'FAIL: copied onto a directory that is not a mounted drive\n' >&2
  exit 1
fi
printf 'offline upload and unmounted path: ok\n'
printf 'LAST_BACKUP.txt:\n'
cat "${WORKDIR}/backups/LAST_BACKUP.txt"

section "decrypt proves the marker was inside"
age --decrypt --identity "$KEY" --output "${WORKDIR}/plain.dump" "$first"
file "${WORKDIR}/plain.dump" || true
# Custom-format dumps compress row data, so the marker is not visible to
# strings until pg_restore. Table definitions in the archive header are.
plain_schema="$(strings -a -n 8 "${WORKDIR}/plain.dump" | grep -c -F 'CREATE TABLE public.patients' || true)"
cipher_schema="$(strings -a -n 8 "$first" | grep -c -F 'CREATE TABLE public.patients' || true)"
printf 'CREATE TABLE hits in decrypted dump: %s\n' "$plain_schema"
printf 'CREATE TABLE hits in ciphertext: %s\n' "$cipher_schema"
[[ "$plain_schema" -ge 1 ]]
[[ "$cipher_schema" == "0" ]]
plain_hits="$(compose_cmd exec -T db pg_restore -f - <"${WORKDIR}/plain.dump" | grep -c -F "$MARKER" || true)"
printf 'marker hits after pg_restore of decrypted dump: %s\n' "$plain_hits"
[[ "$plain_hits" -ge 1 ]]
shred -u "${WORKDIR}/plain.dump" 2>/dev/null || rm -f "${WORKDIR}/plain.dump"
printf 'plaintext removed\n'

section "local minio upload and retry"
# docker.io/minio/minio is no longer public. alpine/minio packages the same server.
printf '+ docker pull alpine/minio:latest-release && docker run\n'
docker pull alpine/minio:latest-release
docker run -d --name hikma-backup-selftest-minio --user 0 \
  -p 127.0.0.1:19000:9000 \
  -e MINIO_ROOT_USER=hikmatest \
  -e MINIO_ROOT_PASSWORD=hikmatest-secret \
  alpine/minio:latest-release
ready=0
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:19000/minio/health/live >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
[[ "$ready" -eq 1 ]]
cat >"${WORKDIR}/rclone-minio.conf" <<'EOF'
[minio]
type = s3
provider = Minio
access_key_id = hikmatest
secret_access_key = hikmatest-secret
endpoint = http://127.0.0.1:19000
region = us-east-1
force_path_style = true
EOF
chmod 600 "${WORKDIR}/rclone-minio.conf"
rclone --config "${WORKDIR}/rclone-minio.conf" mkdir minio:hikma-backups
printf '+ backup.sh (retry pending file and upload the new one)\n'
RCLONE_REMOTE=minio:hikma-backups RCLONE_CONFIG="${WORKDIR}/rclone-minio.conf" \
  "$BACKUP_SH" --config "$CFG"
mapfile -t archives < <(find "${WORKDIR}/backups" -maxdepth 1 -type f -name 'hikma-clinic-*.dump.age' | sort)
[[ "${#archives[@]}" -eq 2 ]]
second="${archives[1]}"
[[ -f "${first}.uploaded" ]]
[[ -f "${second}.uploaded" ]]
printf 'rclone ls:\n'
rclone --config "${WORKDIR}/rclone-minio.conf" ls minio:hikma-backups
mkdir -p "${WORKDIR}/from-cloud"
rclone --config "${WORKDIR}/rclone-minio.conf" copy minio:hikma-backups "${WORKDIR}/from-cloud"
cmp "$first" "${WORKDIR}/from-cloud/$(basename "$first")"
cmp "$second" "${WORKDIR}/from-cloud/$(basename "$second")"
printf 'cloud bytes match local files: ok\n'

section "restore into a new database"
printf '+ restore.sh --target-db hikma_restore --yes\n'
"$RESTORE_SH" --config "$CFG" --backup "$second" --key "$KEY" --target-db hikma_restore --yes
restored_counts="$(psql_q hikma_restore "$COUNT_SQL")"
printf 'restored counts:\n%s\n' "$restored_counts"
[[ "$restored_counts" == "$source_counts" ]]
live_after="$(psql_q "$DB_NAME" "SELECT count(*) FROM patients")"
[[ "$live_after" == "3" ]]
printf 'row counts match and live database still has 3 patients: ok\n'

section "overwrite guards"
expect_fail "replace existing database without confirmation" \
  "$RESTORE_SH" --config "$CFG" --backup "$second" --key "$KEY" --target-db hikma_restore --yes
expect_fail "replace live database without --confirm-live-db" \
  "$RESTORE_SH" --config "$CFG" --backup "$second" --key "$KEY" \
  --target-db "$DB_NAME" --yes --confirm-overwrite "$DB_NAME"
live_after="$(psql_q "$DB_NAME" "SELECT count(*) FROM patients")"
[[ "$live_after" == "3" ]]
printf '+ restore.sh --confirm-overwrite hikma_restore\n'
"$RESTORE_SH" --config "$CFG" --backup "$first" --key "$KEY" \
  --target-db hikma_restore --yes --confirm-overwrite hikma_restore
restored_again="$(psql_q hikma_restore "$COUNT_SQL")"
printf 'counts after confirmed replace:\n%s\n' "$restored_again"
[[ "$restored_again" == "$source_counts" ]]
printf 'overwrite guards: ok\n'

section "usb copy"
mkdir -p "$USBMP" "${WORKDIR}/auto-usb"
sudo mount -t tmpfs -o size=16m hikma-usb-test "$USBMP"
printf '+ backup.sh --usb-only (tmpfs mount)\n'
USB_MOUNT="$USBMP" "$BACKUP_SH" --config "$CFG" --usb-only
usb_files="$(find "${USBMP}/hikma-backups" -maxdepth 1 -type f -name 'hikma-clinic-*.dump.age')"
[[ -n "$usb_files" ]]
grep -F 'llave' "${USBMP}/hikma-backups/LEAME.txt"
if grep -a -F "$MARKER" "${USBMP}/hikma-backups/"hikma-clinic-*.dump.age; then
  printf 'FAIL: marker visible in the USB copy\n' >&2
  exit 1
fi
printf 'tmpfs USB copy: ok\n'

cat >"${WORKDIR}/bin/lsblk-one" <<EOF
#!/bin/bash
cat <<JSON
{"blockdevices":[{"path":"/dev/sdb1","mountpoint":"${WORKDIR}/auto-usb","rm":true,"tran":"usb","type":"part"}]}
JSON
EOF
chmod 700 "${WORKDIR}/bin/lsblk-one"
mkdir -p "${WORKDIR}/bin-one"
cp "${WORKDIR}/bin/lsblk-one" "${WORKDIR}/bin-one/lsblk"
chmod 700 "${WORKDIR}/bin-one/lsblk"
printf '+ backup.sh --usb-only (auto-detected mount)\n'
PATH="${WORKDIR}/bin-one:${PATH}" USB_MOUNT='' \
  "$BACKUP_SH" --config "$CFG" --usb-only
auto_files="$(find "${WORKDIR}/auto-usb/hikma-backups" -maxdepth 1 -type f -name 'hikma-clinic-*.dump.age')"
[[ -n "$auto_files" ]]
printf 'auto-detected USB copy: ok\n'

mkdir -p "${WORKDIR}/bin-two" "${WORKDIR}/other-usb"
cat >"${WORKDIR}/bin-two/lsblk" <<EOF
#!/bin/bash
cat <<JSON
{"blockdevices":[
  {"path":"/dev/sdb1","mountpoint":"${WORKDIR}/auto-usb","rm":true,"tran":"usb","type":"part"},
  {"path":"/dev/sdc1","mountpoint":"${WORKDIR}/other-usb","rm":true,"tran":"usb","type":"part"}
]}
JSON
EOF
chmod 700 "${WORKDIR}/bin-two/lsblk"
expect_fail "two USB drives" env PATH="${WORKDIR}/bin-two:${PATH}" USB_MOUNT='' \
  "$BACKUP_SH" --config "$CFG" --usb-only
sudo umount "$USBMP"
printf 'usb: ok\n'

section "retention"
RCLONE_REMOTE=minio:hikma-backups RCLONE_CONFIG="${WORKDIR}/rclone-minio.conf" BACKUP_KEEP=1 \
  "$BACKUP_SH" --config "$CFG"
left="$(find "${WORKDIR}/backups" -maxdepth 1 -type f -name 'hikma-clinic-*.dump.age' | wc -l | tr -d '[:space:]')"
printf 'local archives after BACKUP_KEEP=1: %s\n' "$left"
[[ "$left" == "1" ]]
printf 'retention: ok\n'

section "no clinic compose file"
if [[ -e "${REPO}/deploy/clinic/compose.yaml" ]]; then
  printf 'FAIL: deploy/clinic/compose.yaml exists; this test must not create it\n' >&2
  exit 1
fi
printf 'deploy/clinic/compose.yaml was not created: ok\n'

section "SUMMARY"
printf 'backup, encryption, offline upload, MinIO retry, restore, and USB checks passed\n'
