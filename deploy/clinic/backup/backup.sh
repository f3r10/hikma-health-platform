#!/usr/bin/env bash
# Nightly encrypted backup of the clinic Postgres database.
#
# The dump uses pg_dump custom format, which compresses (level PG_DUMP_COMPRESS,
# default 6). It is then encrypted with age to a public key. The private key
# is not read and must not be stored on this computer. A symmetric passphrase
# or a gpg secret key would have to live here for an unattended 2am run, which
# would let anyone with the mini-PC open the backups.
#
# Contract with deploy/clinic/compose.yaml (service name db):
#   docker compose -f deploy/clinic/compose.yaml exec -T db pg_dump ...
#
# Cloud upload and USB copy are best-effort. A missing network or a missing
# USB stick does not fail the backup. The next run retries uploads that have
# no .uploaded marker.

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh" # common.sh lives next to this file

usage() {
  cat <<'EOF'
Usage: backup.sh [--config FILE] [--usb-only]

  --config FILE   Settings file. Default: /etc/hikma/backup.env when it exists.
  --usb-only      Copy backups already on this computer to the USB stick.
                  Does not take a new dump.

Exit 0 when a new encrypted backup is on this computer, even if the cloud or
the USB copy did not happen. Exit 1 when the dump or encryption failed.
--usb-only exits 1 when the stick is missing or nothing was copied.
EOF
}

USB_ONLY=0
CONFIG_PATH=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      [[ $# -ge 2 ]] || die "--config needs a file path"
      CONFIG_PATH="$2"
      shift 2
      ;;
    --usb-only)
      USB_ONLY=1
      shift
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

mkdir -p "$BACKUP_DIR"
chmod 755 "$BACKUP_DIR"
LOG_FILE="${BACKUP_DIR}/backup.log"
touch "$LOG_FILE"
chmod 644 "$LOG_FILE"

last_ok_local=""
last_ok_utc=""
last_ok_file=""
last_ok_bytes=""
last_ok_usb=""
last_ok_usb_path=""
last_ok_cloud=""
last_attempt_utc=""
last_attempt_result=""
last_attempt_detail=""

read_state() {
  local state="${BACKUP_DIR}/status.state" line
  [[ -f "$state" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    case "$line" in
      last_ok_local=*) last_ok_local="${line#last_ok_local=}" ;;
      last_ok_utc=*) last_ok_utc="${line#last_ok_utc=}" ;;
      last_ok_file=*) last_ok_file="${line#last_ok_file=}" ;;
      last_ok_bytes=*) last_ok_bytes="${line#last_ok_bytes=}" ;;
      last_ok_usb=*) last_ok_usb="${line#last_ok_usb=}" ;;
      last_ok_usb_path=*) last_ok_usb_path="${line#last_ok_usb_path=}" ;;
      last_ok_cloud=*) last_ok_cloud="${line#last_ok_cloud=}" ;;
      last_attempt_utc=*) last_attempt_utc="${line#last_attempt_utc=}" ;;
      last_attempt_result=*) last_attempt_result="${line#last_attempt_result=}" ;;
      last_attempt_detail=*) last_attempt_detail="${line#last_attempt_detail=}" ;;
    esac
  done <"$state"
}

write_state() {
  local tmp
  tmp="$(mktemp "${BACKUP_DIR}/.state.XXXXXX")"
  cat >"$tmp" <<EOF
last_ok_local=${last_ok_local}
last_ok_utc=${last_ok_utc}
last_ok_file=${last_ok_file}
last_ok_bytes=${last_ok_bytes}
last_ok_usb=${last_ok_usb}
last_ok_usb_path=${last_ok_usb_path}
last_ok_cloud=${last_ok_cloud}
last_attempt_utc=${last_attempt_utc}
last_attempt_result=${last_attempt_result}
last_attempt_detail=${last_attempt_detail}
EOF
  chmod 600 "$tmp"
  mv -f "$tmp" "${BACKUP_DIR}/status.state"
}

human_bytes() {
  local bytes="$1"
  if command -v numfmt >/dev/null 2>&1; then
    numfmt --to=iec-i --suffix=B "$bytes" 2>/dev/null || printf '%s bytes' "$bytes"
  else
    printf '%s bytes' "$bytes"
  fi
}

render_status() {
  local usb_es usb_en cloud_es cloud_en when_es when_en attempt_es attempt_en
  local state_es state_en size_es tmp
  case "${last_ok_usb:-}" in
    copied)
      usb_es="sí, en ${last_ok_usb_path:-la memoria USB}"
      usb_en="yes, at ${last_ok_usb_path:-the USB drive}"
      ;;
    absent)
      usb_es="no estaba conectada"
      usb_en="not connected"
      ;;
    several)
      usb_es="hay más de una memoria USB; no se copió"
      usb_en="more than one USB drive; not copied"
      ;;
    failed)
      usb_es="falló la copia a la memoria"
      usb_en="copy to USB failed"
      ;;
    skipped)
      usb_es="no se usa memoria USB"
      usb_en="USB copy disabled"
      ;;
    "")
      usb_es="todavía no hay copia"
      usb_en="no backup yet"
      ;;
    *)
      usb_es="$last_ok_usb"
      usb_en="$last_ok_usb"
      ;;
  esac
  case "${last_ok_cloud:-}" in
    uploaded)
      cloud_es="subida"
      cloud_en="uploaded"
      ;;
    pending)
      cloud_es="sin conexión o la subida falló. Se intentará de nuevo en la próxima copia. La copia sí está en este equipo."
      cloud_en="offline or upload failed. Will retry next run. The backup is on this computer."
      ;;
    skipped)
      cloud_es="no configurada. La copia está solo en este equipo."
      cloud_en="not configured. The backup is only on this computer."
      ;;
    rclone_missing)
      cloud_es="falta el programa rclone. La copia está en este equipo y se subirá cuando rclone esté instalado."
      cloud_en="rclone is not installed. The backup is on this computer and will upload once rclone is installed."
      ;;
    "")
      cloud_es="todavía no hay copia"
      cloud_en="no backup yet"
      ;;
    *)
      cloud_es="$last_ok_cloud"
      cloud_en="$last_ok_cloud"
      ;;
  esac
  if [[ -n "${last_ok_local:-}" ]]; then
    when_es="${last_ok_local} (hora de este equipo)"
    when_en="${last_ok_local} local"
    state_es="COPIA CORRECTA"
    state_en="BACKUP OK"
  else
    when_es="ninguna todavía"
    when_en="none yet"
    state_es="NO HAY NINGUNA COPIA CORRECTA"
    state_en="NO SUCCESSFUL BACKUP YET"
  fi
  case "${last_attempt_result:-}" in
    ok)
      attempt_es="correcta"
      attempt_en="ok"
      ;;
    failed)
      attempt_es="falló. ${last_attempt_detail:-vea backup.log}"
      attempt_en="failed. ${last_attempt_detail:-see backup.log}"
      ;;
    *)
      attempt_es="—"
      attempt_en="-"
      ;;
  esac
  if [[ -n "${last_ok_bytes:-}" ]]; then
    size_es="$(human_bytes "$last_ok_bytes")"
  else
    size_es="-"
  fi
  tmp="$(mktemp "${BACKUP_DIR}/.status.XXXXXX")"
  cat >"$tmp" <<EOF
Copia de seguridad de la clínica
================================
Estado: ${state_es}
Última copia correcta: ${when_es}
Fecha UTC: ${last_ok_utc:--}
Archivo: ${last_ok_file:--}
Tamaño: ${size_es}
Carpeta: ${BACKUP_DIR}
Memoria USB: ${usb_es}
Nube: ${cloud_es}
Último intento: ${attempt_es} (${last_attempt_utc:--} UTC)

Si la fecha de arriba es de hoy o de ayer, la copia de anoche funcionó.
Si la computadora estaba apagada a las 2 de la mañana, la copia se hace al encenderla.
"Sin conexión" en la nube no borra la copia de este equipo.

Last successful backup: ${when_en}
Status: ${state_en}
USB: ${usb_en}
Cloud: ${cloud_en}
Last attempt: ${attempt_en}
Log: ${LOG_FILE}
EOF
  chmod 644 "$tmp"
  mv -f "$tmp" "${BACKUP_DIR}/LAST_BACKUP.txt"
}

fail() {
  last_attempt_utc="$(date -u '+%Y-%m-%d %H:%M')"
  last_attempt_result="failed"
  last_attempt_detail="$1"
  log "ERROR: $1"
  write_state || true
  render_status || true
  exit 1
}

read_state

exec 9>"${BACKUP_DIR}/.lock"
if ! flock -n 9; then
  log "another backup is already running; leaving the previous one to finish"
  exit 0
fi

collect_archives() {
  local dir="$1"
  COLLECTED=()
  while IFS= read -r -d '' _hikma_archive; do
    COLLECTED+=("$_hikma_archive")
  done < <(find "$dir" -maxdepth 1 -type f -name "${BACKUP_PREFIX}-*.dump.age" -print0)
}

sort_newest() {
  local f
  SORTED=()
  if [[ $# -eq 0 ]]; then
    return 0
  fi
  while IFS= read -r f; do
    [[ -n "$f" ]] || continue
    SORTED+=("$f")
  done < <(
    for f in "$@"; do
      printf '%s\t%s\n' "$(stat -c '%Y' "$f")" "$f"
    done | sort -nr | cut -f2-
  )
}

prune_archives() {
  local dir="$1" keep="$2" copy_label="$3" i old base
  local -a found=()
  collect_archives "$dir"
  if [[ ${#COLLECTED[@]} -gt 0 ]]; then
    found=("${COLLECTED[@]}")
  fi
  if [[ ${#found[@]} -le $keep ]]; then
    return 0
  fi
  sort_newest "${found[@]}"
  for ((i = keep; i < ${#SORTED[@]}; i++)); do
    old="${SORTED[$i]}"
    base="$(basename "$old")"
    if [[ "$copy_label" == "local" && ! -f "${old}.uploaded" ]]; then
      log "pruning ${base} (it was never uploaded; newer copies are kept locally)"
    else
      log "pruning ${copy_label} ${base}"
    fi
    rm -f "$old" "${old}.uploaded"
  done
}

copy_to_usb() {
  USB_STATUS="absent"
  USB_PATH=""
  local dest_root="" dest="" f base copy_ok=1 inventory="" inventory_line
  local row_kind="" row_mnt=""
  local -a found=() mounted_paths=()

  if [[ "${USB_MOUNT:-}" == "off" ]]; then
    USB_STATUS="skipped"
    log "USB copy disabled (USB_MOUNT=off)"
    return 0
  fi

  if [[ -n "${USB_MOUNT:-}" ]] && [[ -d "$USB_MOUNT" ]] && command -v mountpoint >/dev/null 2>&1 && mountpoint -q "$USB_MOUNT"; then
    dest_root="$USB_MOUNT"
  else
    if [[ -n "${USB_MOUNT:-}" ]]; then
      log "USB path is not a mounted drive: ${USB_MOUNT}"
    fi
    if inventory="$(hikma_usb_inventory)"; then
      if [[ -n "$inventory" ]]; then
        while IFS= read -r inventory_line; do
          [[ -n "$inventory_line" ]] || continue
          IFS=$'\t' read -r row_kind row_mnt _ <<<"$inventory_line"
          if [[ "$row_kind" == "mounted" && -n "$row_mnt" ]]; then
            mounted_paths+=("$row_mnt")
          fi
        done <<<"$inventory"
      fi
    else
      log "could not list USB drives"
    fi
    if [[ ${#mounted_paths[@]} -eq 1 ]]; then
      dest_root="${mounted_paths[0]}"
      log "using the USB drive mounted at ${dest_root}"
    elif [[ ${#mounted_paths[@]} -gt 1 ]]; then
      USB_STATUS="several"
      log "several USB drives are mounted; not choosing one"
      return 0
    else
      USB_STATUS="absent"
      log "no USB drive is mounted"
      return 0
    fi
  fi

  dest="${dest_root%/}/hikma-backups"
  if ! mkdir -p "$dest"; then
    USB_STATUS="failed"
    log "could not create ${dest}"
    return 0
  fi
  cat >"${dest}/LEAME.txt" <<'EOF'
Estas son copias de seguridad cerradas con llave.
No se pueden abrir en esta memoria.
La llave privada se guarda en otro lugar, no aquí.
No borre estos archivos si no está seguro.

These backup files are locked. This stick cannot open them.
The private key is stored somewhere else, not on this stick.
EOF
  chmod 644 "${dest}/LEAME.txt" 2>/dev/null || true

  collect_archives "$BACKUP_DIR"
  if [[ ${#COLLECTED[@]} -gt 0 ]]; then
    found=("${COLLECTED[@]}")
  fi
  if [[ ${#found[@]} -eq 0 ]]; then
    USB_STATUS="failed"
    log "there is no backup file to copy to USB"
    return 0
  fi
  sort_newest "${found[@]}"
  for f in "${SORTED[@]}"; do
    base="$(basename "$f")"
    if [[ -f "${dest}/${base}" ]] && cmp -s "$f" "${dest}/${base}"; then
      continue
    fi
    if ! cp -f "$f" "${dest}/${base}.tmp"; then
      copy_ok=0
      rm -f "${dest}/${base}.tmp"
      break
    fi
    if ! mv -f "${dest}/${base}.tmp" "${dest}/${base}"; then
      copy_ok=0
      rm -f "${dest}/${base}.tmp"
      break
    fi
    chmod 600 "${dest}/${base}" 2>/dev/null || true
  done
  sync || true
  if [[ "$copy_ok" -ne 1 ]]; then
    USB_STATUS="failed"
    log "copy to ${dest} failed"
    return 0
  fi
  prune_archives "$dest" "$BACKUP_KEEP" "usb" || true
  USB_STATUS="copied"
  USB_PATH="$dest"
  log "USB copy is in ${dest}"
}

rclone_copy() {
  local src="$1" base dest rc
  local -a cmd
  base="$(basename "$src")"
  dest="${RCLONE_REMOTE%/}/${base}"
  cmd=(rclone)
  export RCLONE_ASK_PASSWORD=false
  if [[ -n "${RCLONE_CONFIG:-}" ]]; then
    cmd+=(--config "$RCLONE_CONFIG")
  fi
  cmd+=(
    copyto "$src" "$dest"
    --retries 2
    --low-level-retries 2
    --timeout 45s
    --contimeout 15s
  )
  set +e
  "${cmd[@]}" >>"$LOG_FILE" 2>&1
  rc=$?
  set -e
  return "$rc"
}

upload_pending() {
  CLOUD_STATUS="skipped"
  local f failed=0
  local -a found=()
  if [[ -z "${RCLONE_REMOTE:-}" ]]; then
    CLOUD_STATUS="skipped"
    log "cloud upload skipped (RCLONE_REMOTE is empty)"
    return 0
  fi
  if ! command -v rclone >/dev/null 2>&1; then
    CLOUD_STATUS="rclone_missing"
    log "cloud upload pending: rclone is not installed"
    return 0
  fi
  collect_archives "$BACKUP_DIR"
  if [[ ${#COLLECTED[@]} -eq 0 ]]; then
    CLOUD_STATUS="uploaded"
    return 0
  fi
  for f in "${COLLECTED[@]}"; do
    if [[ -f "${f}.uploaded" ]]; then
      continue
    fi
    log "uploading $(basename "$f") to ${RCLONE_REMOTE}"
    if rclone_copy "$f"; then
      printf '%s %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$RCLONE_REMOTE" >"${f}.uploaded"
      chmod 600 "${f}.uploaded" || true
      log "uploaded $(basename "$f")"
    else
      failed=$((failed + 1))
      log "upload failed for $(basename "$f"); will retry on the next run"
    fi
  done
  if [[ "$failed" -gt 0 ]]; then
    CLOUD_STATUS="pending"
  else
    CLOUD_STATUS="uploaded"
  fi
  return 0
}

record_success() {
  last_ok_local="$(date '+%Y-%m-%d %H:%M')"
  last_ok_utc="$(date -u '+%Y-%m-%d %H:%M')"
  last_ok_file="$(basename "$ARCHIVE_PATH")"
  last_ok_bytes="$(wc -c <"$ARCHIVE_PATH" | tr -d '[:space:]')"
  last_ok_usb="$USB_STATUS"
  last_ok_usb_path="$USB_PATH"
  last_ok_cloud="$CLOUD_STATUS"
  last_attempt_utc="$(date -u '+%Y-%m-%d %H:%M')"
  last_attempt_result="ok"
  last_attempt_detail=""
  write_state
  render_status
}

build_recipient_args() {
  RECIPIENT_ARGS=()
  local line trimmed count=0
  if [[ -n "${AGE_RECIPIENT:-}" ]]; then
    if ! valid_recipient "$AGE_RECIPIENT"; then
      fail "AGE_RECIPIENT is not an age public key. It must start with age1 and must not be the private key. Generate it on another computer with: age-keygen -o hikma-backup-identity.key"
    fi
    RECIPIENT_ARGS+=(--recipient "$AGE_RECIPIENT")
    count=$((count + 1))
  fi
  if [[ -n "${AGE_RECIPIENTS_FILE:-}" ]]; then
    [[ -f "$AGE_RECIPIENTS_FILE" ]] || fail "Recipients file not found: $AGE_RECIPIENTS_FILE"
    if grep -q 'AGE-SECRET-KEY-' "$AGE_RECIPIENTS_FILE"; then
      fail "Recipients file contains a private key. Keep only age1 public keys on this computer."
    fi
    while IFS= read -r line || [[ -n "$line" ]]; do
      trimmed="$(hikma_unquote "$line")"
      [[ -z "$trimmed" || "$trimmed" == \#* ]] && continue
      if ! valid_recipient "$trimmed"; then
        fail "Bad public key in $AGE_RECIPIENTS_FILE"
      fi
      RECIPIENT_ARGS+=(--recipient "$trimmed")
      count=$((count + 1))
    done <"$AGE_RECIPIENTS_FILE"
  fi
  [[ "$count" -ge 1 ]] || fail "Set AGE_RECIPIENT to the age public key (age1...). The private key stays off this computer."
}

preflight_age() {
  local probe="${BACKUP_DIR}/.age-preflight.$$"
  rm -f "$probe"
  if ! printf '' | age --encrypt "${RECIPIENT_ARGS[@]}" --output "$probe"; then
    rm -f "$probe"
    fail "age rejected the public key. Check AGE_RECIPIENT."
  fi
  rm -f "$probe"
}

dump_database() {
  # pg_dump runs inside the official postgres image. POSTGRES_PASSWORD stays
  # in that container; it is not passed on the host command line.
  # shellcheck disable=SC2016 # script runs inside the container
  compose exec -T db sh -c '
    user="$1"
    db="$2"
    compress="$3"
    if [ -n "${POSTGRES_PASSWORD:-}" ]; then
      export PGPASSWORD="$POSTGRES_PASSWORD"
    fi
    exec pg_dump -U "$user" -d "$db" --format=custom --compress="$compress" --no-owner --no-acl
  ' pg_dump "$DB_USER" "$DB_NAME" "$PG_DUMP_COMPRESS"
}

create_backup() {
  local stamp partial magic size
  [[ "$PG_DUMP_COMPRESS" =~ ^[0-9]$ ]] || fail "PG_DUMP_COMPRESS must be a digit from 0 to 9."
  require_cmd age
  build_recipient_args
  preflight_age
  require_compose_stack
  if ! compose exec -T db pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; then
    fail "The database container is not ready. Start the clinic stack (service db) and try again."
  fi
  stamp="$(date -u '+%Y%m%dT%H%M%SZ')"
  partial="${BACKUP_DIR}/.${BACKUP_PREFIX}-${stamp}.partial.dump.age"
  ARCHIVE_PATH="${BACKUP_DIR}/${BACKUP_PREFIX}-${stamp}.dump.age"
  rm -f "$partial"
  log "starting pg_dump of ${DB_NAME} as ${DB_USER}"
  if ! dump_database | age --encrypt "${RECIPIENT_ARGS[@]}" --output "$partial"; then
    rm -f "$partial"
    fail "pg_dump or age failed. The incomplete file was deleted. See ${LOG_FILE}."
  fi
  magic="$(head -c 21 "$partial" || true)"
  if [[ "$magic" != "age-encryption.org/v1" ]]; then
    rm -f "$partial"
    fail "Backup file is not age ciphertext. It was deleted."
  fi
  if head -c 5 "$partial" | grep -q 'PGDMP'; then
    rm -f "$partial"
    fail "Backup file is still a readable Postgres dump. It was deleted."
  fi
  size="$(wc -c <"$partial" | tr -d '[:space:]')"
  if [[ "$size" -lt 64 ]]; then
    rm -f "$partial"
    fail "Backup file is unexpectedly small (${size} bytes). It was deleted."
  fi
  chmod 600 "$partial"
  mv -f "$partial" "$ARCHIVE_PATH"
  log "wrote ${ARCHIVE_PATH} (${size} bytes)"
}

[[ "$BACKUP_PREFIX" =~ ^[A-Za-z0-9._-]+$ ]] || fail "BACKUP_PREFIX has unsupported characters."
[[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]] || fail "BACKUP_KEEP must be a positive integer."

if [[ "$USB_ONLY" -eq 1 ]]; then
  log "USB-only copy"
  copy_to_usb
  if [[ -n "${last_ok_file:-}" ]]; then
    last_ok_usb="$USB_STATUS"
    last_ok_usb_path="$USB_PATH"
  fi
  last_attempt_utc="$(date -u '+%Y-%m-%d %H:%M')"
  if [[ "$USB_STATUS" == "copied" ]]; then
    last_attempt_result="ok"
    last_attempt_detail=""
  else
    last_attempt_result="failed"
    case "$USB_STATUS" in
      absent) last_attempt_detail="la memoria USB no estaba conectada" ;;
      several) last_attempt_detail="hay más de una memoria USB" ;;
      skipped) last_attempt_detail="la copia a USB está desactivada" ;;
      *) last_attempt_detail="no se pudo copiar a la memoria USB" ;;
    esac
  fi
  write_state || true
  render_status || true
  if [[ "$USB_STATUS" == "copied" ]]; then
    exit 0
  fi
  exit 1
fi

create_backup
copy_to_usb
upload_pending
prune_archives "$BACKUP_DIR" "$BACKUP_KEEP" "local"
record_success
log "backup finished: ${ARCHIVE_PATH} usb=${USB_STATUS} cloud=${CLOUD_STATUS}"
exit 0
