#!/usr/bin/env bash
# Decrypt an age backup and load it into a database.
#
# A new database name is the safe path: the clinic database is not modified.
# Replacing an existing database requires the operator to type that name, or
# to pass --confirm-overwrite with that exact name. Replacing the live
# clinic database (DB_NAME) also requires the phrase BORRAR BASE VIVA or
# --confirm-live-db.
#
# The private key is read only to decrypt. Remove it from this computer
# afterwards if this computer is the clinic mini-PC.

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<'EOF'
Usage: restore.sh --backup FILE --key FILE --target-db NAME [options]

  --config FILE            Settings file (default: /etc/hikma/backup.env).
  --backup FILE            Encrypted dump (*.dump.age).
  --key FILE               age private key. Not stored by this script.
  --target-db NAME         Database to create or, with confirmation, replace.
  --yes                    Create a new database without the RESTAURAR prompt.
                           Does not allow replacing an existing database.
  --confirm-overwrite NAME Must equal --target-db to replace an existing one.
  --confirm-live-db        Also required when NAME is the live clinic DB_NAME
                           and nobody is at the keyboard to type the phrase.
  --mode compose|direct    compose uses the clinic db container (default).
                           direct uses pg_restore on this machine (Droplet).

The decrypted dump is streamed into pg_restore. It is not written to disk.
EOF
}

CONFIG_PATH=""
BACKUP_FILE=""
KEY_FILE=""
TARGET_DB=""
ASSUME_YES=0
CONFIRM_OVERWRITE=""
CONFIRM_LIVE=0
MODE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      [[ $# -ge 2 ]] || die "--config needs a file path"
      CONFIG_PATH="$2"
      shift 2
      ;;
    --backup)
      [[ $# -ge 2 ]] || die "--backup needs a file path"
      BACKUP_FILE="$2"
      shift 2
      ;;
    --key)
      [[ $# -ge 2 ]] || die "--key needs a file path"
      KEY_FILE="$2"
      shift 2
      ;;
    --target-db)
      [[ $# -ge 2 ]] || die "--target-db needs a database name"
      TARGET_DB="$2"
      shift 2
      ;;
    --yes)
      ASSUME_YES=1
      shift
      ;;
    --confirm-overwrite)
      [[ $# -ge 2 ]] || die "--confirm-overwrite needs the database name"
      CONFIRM_OVERWRITE="$2"
      shift 2
      ;;
    --confirm-live-db)
      CONFIRM_LIVE=1
      shift
      ;;
    --mode)
      [[ $# -ge 2 ]] || die "--mode needs compose or direct"
      MODE="$2"
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      die "Unknown argument: $1 (see --help)"
      ;;
  esac
done

load_config "$CONFIG_PATH"
if [[ -n "$MODE" ]]; then
  RESTORE_MODE="$MODE"
fi
if [[ -d "$BACKUP_DIR" && -w "$BACKUP_DIR" ]]; then
  LOG_FILE="${BACKUP_DIR}/backup.log"
fi

[[ -n "$BACKUP_FILE" && -n "$KEY_FILE" && -n "$TARGET_DB" ]] || die "Need --backup, --key, and --target-db. See --help."
[[ -f "$BACKUP_FILE" ]] || die "Backup file not found: $BACKUP_FILE"
[[ -f "$KEY_FILE" ]] || die "Private key file not found: $KEY_FILE"
[[ "$RESTORE_MODE" == "compose" || "$RESTORE_MODE" == "direct" ]] || die "--mode must be compose or direct."
valid_ident "$TARGET_DB" || die "--target-db must be a simple name (letters, digits, underscore, hyphen), at most 63 characters."
valid_ident "$MAINTENANCE_DB" || die "MAINTENANCE_DB is not a simple database name."

if ! grep -q '^AGE-SECRET-KEY-1' "$KEY_FILE"; then
  die "The key file does not look like an age private key. Expected a line starting with AGE-SECRET-KEY-1. The public key (age1...) cannot open a backup."
fi

key_real="$(readlink -f "$KEY_FILE")"
backup_real="$(readlink -f "$BACKUP_FILE")"
if [[ "$key_real" == "$backup_real" ]]; then
  die "The key and the backup are the same file."
fi
case "$key_real" in
  "$(readlink -f "$HIKMA_ROOT")" | "$(readlink -f "$HIKMA_ROOT")"/*)
    warn "The private key is inside the clinic software folder. Remove it when the restore finishes."
    ;;
esac
if [[ -d "$BACKUP_DIR" ]]; then
  case "$key_real" in
    "$(readlink -f "$BACKUP_DIR")" | "$(readlink -f "$BACKUP_DIR")"/*)
      warn "The private key is inside the backup folder. Do not store it with the backups."
      ;;
  esac
fi
case "$key_real" in
  /media/* | /run/media/* | /mnt/*)
    warn "The private key is under /media, /run/media, or /mnt. Do not leave it on the same stick as the backups."
    ;;
esac
key_mode="$(stat -c '%a' "$KEY_FILE")"
case "$key_mode" in
  600 | 400) ;;
  *) warn "Private key permissions are ${key_mode}. Prefer: chmod 600 on the key file." ;;
esac

require_cmd age
if [[ "$RESTORE_MODE" == "compose" ]]; then
  require_compose_stack
else
  require_cmd psql pg_restore
  [[ -n "$DB_USER" ]] || die "DB_USER is empty. Set it or PGUSER via --config. direct mode also needs PGPASSWORD or a ~/.pgpass file, not a password on the command line."
fi

log "checking that the private key opens $(basename "$BACKUP_FILE")"
probe_err="$(mktemp)"
magic="$(
  set +o pipefail
  age --decrypt --identity "$KEY_FILE" "$BACKUP_FILE" 2>"$probe_err" | head -c 5
  true
)"
if [[ "$magic" != "PGDMP" ]]; then
  cat "$probe_err" >&2 || true
  rm -f "$probe_err"
  die "The key does not open this backup, or the file is not a Postgres custom dump. La llave no abre esta copia."
fi
rm -f "$probe_err"

# psql does not expand :variables inside -c. The SQL has to be on stdin.
db_exists() {
  local name="$1" result
  if ! result="$(
    psql_at "$MAINTENANCE_DB" -v "name=${name}" -tA <<SQL
SELECT 1 FROM pg_database WHERE datname = :'name'
SQL
  )"; then
    die "Could not query Postgres. Is the db service running? No se pudo consultar la base."
  fi
  result="${result//[[:space:]]/}"
  [[ "$result" == "1" ]]
}

confirm_create() {
  local answer
  if [[ "$ASSUME_YES" -eq 1 ]]; then
    return 0
  fi
  if [[ ! -t 0 ]]; then
    die "Refusing to restore without a person at the keyboard. Re-run with --yes to create ${TARGET_DB}. That does not erase ${DB_NAME:-the clinic database}."
  fi
  cat <<EOF
Se va a crear la base "${TARGET_DB}" y cargar la copia:
  ${BACKUP_FILE}
No se borra la base de la clínica${DB_NAME:+ ($DB_NAME)}.

This creates "${TARGET_DB}" and does not erase the clinic database.
Type RESTAURAR to continue:
EOF
  read -r answer
  [[ "$answer" == "RESTAURAR" ]] || die "Cancelled. Nothing was changed."
}

confirm_overwrite() {
  local answer
  if [[ -n "$CONFIRM_OVERWRITE" ]]; then
    [[ "$CONFIRM_OVERWRITE" == "$TARGET_DB" ]] || die "--confirm-overwrite must be exactly ${TARGET_DB}."
  elif [[ -t 0 ]]; then
    cat <<EOF
La base "${TARGET_DB}" YA EXISTE. Se va a reemplazar con:
  ${BACKUP_FILE}
The database "${TARGET_DB}" already exists and will be replaced.
Escriba el nombre exacto de la base para confirmar:
EOF
    read -r answer
    [[ "$answer" == "$TARGET_DB" ]] || die "Cancelled. The name did not match. Nothing was replaced."
  else
    die "Refusing to replace ${TARGET_DB} without --confirm-overwrite ${TARGET_DB}."
  fi

  if [[ -n "${DB_NAME:-}" && "$TARGET_DB" == "$DB_NAME" ]]; then
    confirm_live
  fi
}

confirm_live() {
  local answer
  if [[ "$CONFIRM_LIVE" -eq 1 && ("$ASSUME_YES" -eq 1 || ! -t 0) ]]; then
    log "confirmed replace of live database ${DB_NAME} via --confirm-live-db"
    return 0
  fi
  if [[ ! -t 0 ]]; then
    die "Refusing to replace the live clinic database ${DB_NAME}. Restore into a new --target-db, or pass --confirm-live-db --confirm-overwrite ${DB_NAME} --yes if you really mean to erase it."
  fi
  cat <<EOF
"${TARGET_DB}" es el nombre de la base que usa la clínica.
Reemplazarla borra los datos actuales de esa base.

"${TARGET_DB}" is the live clinic database. Replacing it erases current data.
Escriba BORRAR BASE VIVA para continuar:
EOF
  read -r answer
  [[ "$answer" == "BORRAR BASE VIVA" ]] || die "Cancelled. The clinic database was not touched."
}

create_database() {
  local name="$1"
  log "creating database ${name}"
  psql_at "$MAINTENANCE_DB" -v "name=${name}" <<SQL
CREATE DATABASE :"name"
SQL
}

drop_database() {
  local name="$1"
  log "dropping database ${name}"
  psql_at "$MAINTENANCE_DB" -v "name=${name}" <<SQL || true
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'name' AND pid <> pg_backend_pid();
SQL
  psql_at "$MAINTENANCE_DB" -v "name=${name}" <<SQL
DROP DATABASE IF EXISTS :"name"
SQL
}

rename_database() {
  local from="$1" to="$2"
  psql_at "$MAINTENANCE_DB" -v "name=${from}" <<SQL || true
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'name' AND pid <> pg_backend_pid();
SQL
  psql_at "$MAINTENANCE_DB" -v "name=${from}" -v "other=${to}" <<SQL
ALTER DATABASE :"name" RENAME TO :"other"
SQL
}

load_dump_into() {
  local dest="$1"
  log "loading backup into ${dest}"
  # Second decrypt. The first pass only checked the header. Nothing is saved.
  age --decrypt --identity "$KEY_FILE" "$BACKUP_FILE" | pg_restore_into "$dest"
}

print_counts() {
  log "row counts in ${TARGET_DB}"
  psql_at "$TARGET_DB" <<'SQL' || warn "Could not list row counts. The restore itself finished."
SELECT count(*) AS public_tables
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r';
SELECT format('SELECT %L AS table_name, count(*)::text FROM %I.%I', c.relname, n.nspname, c.relname)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname
\gexec
SQL
}

if db_exists "$TARGET_DB"; then
  confirm_overwrite
  suffix="$$"
  new_db="${TARGET_DB}_n${suffix}"
  old_db="${TARGET_DB}_o${suffix}"
  valid_ident "$new_db" || die "Database name is too long to replace safely. Pick a shorter --target-db."
  valid_ident "$old_db" || die "Database name is too long to replace safely. Pick a shorter --target-db."
  if db_exists "$new_db" || db_exists "$old_db"; then
    die "Temporary names ${new_db} and ${old_db} must not already exist."
  fi
  if ! create_database "$new_db"; then
    die "Could not create temporary database ${new_db}. ${TARGET_DB} was not changed."
  fi
  if ! load_dump_into "$new_db"; then
    drop_database "$new_db" || warn "Temporary database ${new_db} could not be dropped."
    die "Restore failed. ${TARGET_DB} was not changed."
  fi
  if ! rename_database "$TARGET_DB" "$old_db"; then
    drop_database "$new_db" || warn "Temporary database ${new_db} is still present."
    die "Could not rename ${TARGET_DB}. It was left in place. Temporary database dropped if possible."
  fi
  if ! rename_database "$new_db" "$TARGET_DB"; then
    log "CRITICAL: ${TARGET_DB} is currently named ${old_db}. Putting that name back."
    if ! rename_database "$old_db" "$TARGET_DB"; then
      die "CRITICAL: the previous database is named ${old_db}. Rename it back to ${TARGET_DB} before using the clinic app. The loaded copy is ${new_db}."
    fi
    drop_database "$new_db" || true
    die "Replace failed. ${TARGET_DB} was put back."
  fi
  if ! drop_database "$old_db"; then
    warn "The new data is in ${TARGET_DB}. The previous copy remains as ${old_db}. Drop it when you are sure."
  fi
else
  confirm_create
  if ! create_database "$TARGET_DB"; then
    die "Could not create ${TARGET_DB}."
  fi
  if ! load_dump_into "$TARGET_DB"; then
    drop_database "$TARGET_DB" || warn "Incomplete database ${TARGET_DB} could not be dropped."
    die "Restore failed. ${TARGET_DB} was removed again."
  fi
fi

print_counts
if [[ -n "${DB_NAME:-}" && "$TARGET_DB" == "$DB_NAME" ]]; then
  printf '%s\n' "Se reemplazó la base de la clínica ${DB_NAME}."
  printf '%s\n' "Replaced the live clinic database ${DB_NAME}."
else
  printf '%s\n' "Listo. Los datos están en ${TARGET_DB}."
  if [[ -n "${DB_NAME:-}" ]]; then
    printf '%s\n' "La base en uso (${DB_NAME}) no se modificó."
  fi
  printf '%s\n' "Restore finished in ${TARGET_DB}."
fi
printf '%s\n' "Si esta computadora es la de la clínica, borre la llave privada ahora."
printf '%s\n' "If this is the clinic computer, delete the private key now."
