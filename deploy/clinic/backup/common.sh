#!/usr/bin/env bash
# Shared helpers for the clinic backup scripts.
# This file is sourced. It does not read or print secrets.

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  printf '%s\n' "This file is a library. Run backup.sh, restore.sh, or install.sh." >&2
  exit 1
fi

HIKMA_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HIKMA_DEFAULT_ROOT="$(cd "${HIKMA_SCRIPT_DIR}/../../.." && pwd)"

HIKMA_CONFIG_KEYS=(
  HIKMA_ROOT
  COMPOSE_FILE
  COMPOSE_PROJECT_NAME
  CLINIC_ENV_FILE
  DB_USER
  DB_NAME
  AGE_RECIPIENT
  AGE_RECIPIENTS_FILE
  BACKUP_DIR
  BACKUP_KEEP
  BACKUP_PREFIX
  USB_MOUNT
  RCLONE_REMOTE
  RCLONE_CONFIG
  RCLONE_CONFIG_PASS
  MAINTENANCE_DB
  RESTORE_MODE
  PG_DUMP_COMPRESS
)

log() {
  local line
  line="$(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"
  printf '%s\n' "$line" >&2
  if [[ -n "${LOG_FILE:-}" ]]; then
    printf '%s\n' "$line" >>"$LOG_FILE"
  fi
}

die() {
  log "ERROR: $*"
  exit 1
}

warn() {
  log "WARNING: $*"
}

is_config_key() {
  local key="$1" item
  for item in "${HIKMA_CONFIG_KEYS[@]}"; do
    if [[ "$item" == "$key" ]]; then
      return 0
    fi
  done
  return 1
}

# Trim surrounding whitespace, then one matching pair of quotes.
hikma_unquote() {
  local value="$1" length first last
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  value="${value%$'\r'}"
  length="${#value}"
  if ((length >= 2)); then
    first="${value:0:1}"
    last="${value:length-1:1}"
    if [[ ("$first" == '"' && "$last" == '"') || ("$first" == "'" && "$last" == "'") ]]; then
      value="${value:1:length-2}"
    fi
  fi
  printf '%s' "$value"
}

# $1 file, $2 mode: config (allowlisted keys) or clinic (DB_USER and DB_NAME only).
# Values already present in the environment at process start are kept.
apply_env_file() {
  local file="$1" mode="$2" line key value
  [[ -f "$file" ]] || die "Config file not found: $file"
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line#"${line%%[![:space:]]*}"}"
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" == \#* ]] && continue
    if [[ "$line" == export[[:space:]]* ]]; then
      line="${line#export}"
      line="${line#"${line%%[![:space:]]*}"}"
    fi
    [[ "$line" == *=* ]] || continue
    key="${line%%=*}"
    value="${line#*=}"
    key="${key%"${key##*[![:space:]]}"}"
    key="${key#"${key%%[![:space:]]*}"}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    if [[ "$mode" == "clinic" ]]; then
      [[ "$key" == "DB_USER" || "$key" == "DB_NAME" ]] || continue
    elif ! is_config_key "$key"; then
      continue
    fi
    if [[ -n "${HIKMA_FROM_ENV[$key]:-}" ]]; then
      continue
    fi
    value="$(hikma_unquote "$value")"
    printf -v "$key" '%s' "$value"
    # The key is an allowlisted name, not the literal word "key".
    # shellcheck disable=SC2163
    export "$key"
  done <"$file"
}

snapshot_env() {
  local key
  # shellcheck disable=SC2034
  # HIKMA_FROM_ENV is read by apply_env_file.
  declare -gA HIKMA_FROM_ENV=()
  for key in "${HIKMA_CONFIG_KEYS[@]}"; do
    if [[ -n "${!key+x}" ]]; then
      HIKMA_FROM_ENV["$key"]=1
    fi
  done
}

resolve_path() {
  local value="$1"
  case "$value" in
    "" | /*) printf '%s' "$value" ;;
    *) printf '%s' "${HIKMA_ROOT%/}/$value" ;;
  esac
}

load_config() {
  local explicit="${1:-}" config_file key
  snapshot_env
  config_file=""
  if [[ -n "$explicit" ]]; then
    config_file="$explicit"
  elif [[ -n "${BACKUP_CONFIG:-}" && -f "${BACKUP_CONFIG}" ]]; then
    config_file="$BACKUP_CONFIG"
  elif [[ -f /etc/hikma/backup.env ]]; then
    config_file=/etc/hikma/backup.env
  fi
  if [[ -n "$config_file" ]]; then
    apply_env_file "$config_file" config
  fi

  if [[ -z "${HIKMA_ROOT:-}" ]]; then
    HIKMA_ROOT="$HIKMA_DEFAULT_ROOT"
    export HIKMA_ROOT
  fi
  HIKMA_ROOT="$(cd "$HIKMA_ROOT" && pwd)"

  if [[ -z "${COMPOSE_FILE+x}" ]]; then
    COMPOSE_FILE="deploy/clinic/compose.yaml"
  fi
  if [[ -z "${CLINIC_ENV_FILE+x}" ]]; then
    CLINIC_ENV_FILE="deploy/clinic/.env"
  fi
  if [[ -z "${BACKUP_DIR+x}" ]]; then
    BACKUP_DIR="/var/backups/hikma-clinic"
  fi
  if [[ -z "${BACKUP_KEEP+x}" ]]; then
    BACKUP_KEEP="14"
  fi
  if [[ -z "${BACKUP_PREFIX+x}" ]]; then
    BACKUP_PREFIX="hikma-clinic"
  fi
  if [[ -z "${USB_MOUNT+x}" ]]; then
    USB_MOUNT="/mnt/hikma-usb"
  fi
  if [[ -z "${RCLONE_REMOTE+x}" ]]; then
    RCLONE_REMOTE=""
  fi
  if [[ -z "${RCLONE_CONFIG+x}" ]]; then
    RCLONE_CONFIG=""
  fi
  if [[ -z "${MAINTENANCE_DB+x}" ]]; then
    MAINTENANCE_DB="postgres"
  fi
  if [[ -z "${RESTORE_MODE+x}" ]]; then
    RESTORE_MODE="compose"
  fi
  if [[ -z "${PG_DUMP_COMPRESS+x}" ]]; then
    PG_DUMP_COMPRESS="6"
  fi
  if [[ -z "${AGE_RECIPIENT+x}" ]]; then
    AGE_RECIPIENT=""
  fi
  if [[ -z "${AGE_RECIPIENTS_FILE+x}" ]]; then
    AGE_RECIPIENTS_FILE=""
  fi
  if [[ -z "${COMPOSE_PROJECT_NAME+x}" ]]; then
    COMPOSE_PROJECT_NAME=""
  fi
  if [[ -z "${DB_USER+x}" ]]; then
    DB_USER=""
  fi
  if [[ -z "${DB_NAME+x}" ]]; then
    DB_NAME=""
  fi

  COMPOSE_FILE="$(resolve_path "$COMPOSE_FILE")"
  CLINIC_ENV_FILE="$(resolve_path "$CLINIC_ENV_FILE")"
  BACKUP_DIR="$(resolve_path "$BACKUP_DIR")"
  if [[ -n "$RCLONE_CONFIG" ]]; then
    RCLONE_CONFIG="$(resolve_path "$RCLONE_CONFIG")"
  fi
  if [[ -n "$AGE_RECIPIENTS_FILE" ]]; then
    AGE_RECIPIENTS_FILE="$(resolve_path "$AGE_RECIPIENTS_FILE")"
  fi
  if [[ -n "$USB_MOUNT" && "$USB_MOUNT" != "off" ]]; then
    USB_MOUNT="$(resolve_path "$USB_MOUNT")"
  fi

  # Clinic .env is the source of the database name. Never import DB_PASSWORD.
  if [[ (-z "$DB_USER" || -z "$DB_NAME") && -f "$CLINIC_ENV_FILE" ]]; then
    apply_env_file "$CLINIC_ENV_FILE" clinic
  fi

  export HIKMA_ROOT COMPOSE_FILE CLINIC_ENV_FILE BACKUP_DIR BACKUP_KEEP BACKUP_PREFIX
  export USB_MOUNT RCLONE_REMOTE RCLONE_CONFIG MAINTENANCE_DB RESTORE_MODE
  export PG_DUMP_COMPRESS AGE_RECIPIENT AGE_RECIPIENTS_FILE COMPOSE_PROJECT_NAME
  export DB_USER DB_NAME
  if [[ -n "${RCLONE_CONFIG_PASS:-}" ]]; then
    export RCLONE_CONFIG_PASS
  fi
}

valid_ident() {
  [[ "$1" =~ ^[A-Za-z_][A-Za-z0-9_-]{0,62}$ ]]
}

valid_recipient() {
  local value="$1"
  [[ "$value" =~ ^age1[0-9a-z]{20,200}$ ]] || return 1
  case "$value" in
    *paste* | *example* | *changeme* | *xxxxxxxx*) return 1 ;;
  esac
  return 0
}

require_cmd() {
  local cmd
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || die "Required program not found: $cmd"
  done
}

compose() {
  local -a cmd
  cmd=(docker compose --file "$COMPOSE_FILE" --project-directory "$(dirname "$COMPOSE_FILE")")
  if [[ -n "${COMPOSE_PROJECT_NAME:-}" ]]; then
    cmd+=(--project-name "$COMPOSE_PROJECT_NAME")
  fi
  if [[ -n "${CLINIC_ENV_FILE:-}" && -f "$CLINIC_ENV_FILE" ]]; then
    cmd+=(--env-file "$CLINIC_ENV_FILE")
  fi
  "${cmd[@]}" "$@"
}

require_compose_stack() {
  require_cmd docker
  docker compose version >/dev/null 2>&1 || die "docker compose v2 is required (apt install docker-compose-v2)."
  [[ -f "$COMPOSE_FILE" ]] || die "Compose file not found: $COMPOSE_FILE. Expected deploy/clinic/compose.yaml with a service named db."
  valid_ident "$DB_USER" || die "DB_USER must be a simple database name (letters, digits, underscore, hyphen)."
  valid_ident "$DB_NAME" || die "DB_NAME must be a simple database name (letters, digits, underscore, hyphen)."
}

# Run psql inside the db container, or on this machine in direct mode.
# Extra arguments are psql arguments. SQL can be passed with -c or stdin.
psql_at() {
  local db="$1"
  shift
  if [[ "$RESTORE_MODE" == "direct" ]]; then
    require_cmd psql
    local -a cmd=(psql -v ON_ERROR_STOP=1 --no-psqlrc -d "$db")
    if [[ -n "${DB_USER:-}" ]]; then
      cmd+=(-U "$DB_USER")
    fi
    "${cmd[@]}" "$@"
    return
  fi
  require_compose_stack
  # shellcheck disable=SC2016 # script runs inside the container; $1 is not a host variable
  compose exec -T db sh -c '
    user="$1"
    db="$2"
    shift 2
    if [ -n "${POSTGRES_PASSWORD:-}" ]; then
      export PGPASSWORD="$POSTGRES_PASSWORD"
    fi
    exec psql -v ON_ERROR_STOP=1 --no-psqlrc -U "$user" -d "$db" "$@"
  ' psql "$DB_USER" "$db" "$@"
}

# pg_restore reads the custom-format archive from stdin.
pg_restore_into() {
  local db="$1"
  if [[ "$RESTORE_MODE" == "direct" ]]; then
    require_cmd pg_restore
    local -a cmd=(pg_restore --exit-on-error --single-transaction --no-owner --no-acl -d "$db")
    if [[ -n "${DB_USER:-}" ]]; then
      cmd+=(-U "$DB_USER")
    fi
    "${cmd[@]}"
    return
  fi
  require_compose_stack
  # shellcheck disable=SC2016 # script runs inside the container; $1 is not a host variable
  compose exec -T db sh -c '
    user="$1"
    db="$2"
    if [ -n "${POSTGRES_PASSWORD:-}" ]; then
      export PGPASSWORD="$POSTGRES_PASSWORD"
    fi
    exec pg_restore --exit-on-error --single-transaction --no-owner --no-acl -U "$user" -d "$db"
  ' pg_restore "$DB_USER" "$db"
}

# Print removable USB filesystems. One row per line:
#   mounted<TAB>mountpoint<TAB>/dev/node
#   free<TAB>-<TAB>/dev/node
# Partitions inherit tran=usb from the parent disk. The root disk is excluded.
hikma_usb_inventory() {
  command -v python3 >/dev/null 2>&1 || return 1
  command -v lsblk >/dev/null 2>&1 || return 1
  python3 - <<'PY'
import json
import os
import re
import subprocess
import sys


def root_source():
    try:
        with open("/proc/mounts", encoding="utf-8") as handle:
            for line in handle:
                parts = line.split()
                if len(parts) >= 2 and parts[1] == "/":
                    src = parts[0].replace("\\040", " ")
                    if src.startswith("/"):
                        return os.path.realpath(src)
                    return src
    except OSError:
        return ""
    return ""


def disk_of(path):
    base = os.path.basename(path)
    nvme = re.match(r"^(nvme\d+n\d+)p\d+$", base)
    if nvme:
        return "/dev/" + nvme.group(1)
    mmc = re.match(r"^(mmcblk\d+)p\d+$", base)
    if mmc:
        return "/dev/" + mmc.group(1)
    generic = re.match(r"^([a-z]+)\d+$", base)
    if generic:
        return "/dev/" + generic.group(1)
    return os.path.realpath(path) if path.startswith("/") else path


def flag(value):
    if value is True or value == 1:
        return True
    return str(value).strip() in {"1", "true", "True"}


def walk(nodes, parent_tran="", parent_rm=False):
    for node in nodes or []:
        tran = str(node.get("tran") or parent_tran or "").lower()
        rm = flag(node.get("rm")) or parent_rm
        yield node, tran, rm
        yield from walk(node.get("children"), tran, rm)


try:
    raw = subprocess.check_output(
        ["lsblk", "-J", "-o", "PATH,MOUNTPOINT,RM,TRAN,TYPE"],
        text=True,
    )
except (OSError, subprocess.CalledProcessError) as exc:
    print(f"lsblk failed: {exc}", file=sys.stderr)
    sys.exit(1)

try:
    data = json.loads(raw)
except json.JSONDecodeError as exc:
    print(f"lsblk JSON failed: {exc}", file=sys.stderr)
    sys.exit(1)

root = root_source()
root_disk = disk_of(root) if root.startswith("/dev/") else ""
rows = []
seen = set()
for node, tran, _rm in walk(data.get("blockdevices")):
    if tran != "usb":
        continue
    path = node.get("path") or ""
    typ = node.get("type") or ""
    if not path or path in seen or typ not in {"part", "disk"}:
        continue
    real = os.path.realpath(path)
    if root_disk and disk_of(real) == root_disk:
        continue
    mountpoint = node.get("mountpoint") or ""
    if mountpoint in {"/", "/boot", "/boot/efi", "/home"}:
        continue
    seen.add(path)
    rows.append((typ, mountpoint, path))

parts = [row for row in rows if row[0] == "part"]
chosen = parts if parts else [row for row in rows if row[0] == "disk"]
for _typ, mountpoint, path in chosen:
    if mountpoint:
        sys.stdout.write(f"mounted\t{mountpoint}\t{path}\n")
    else:
        sys.stdout.write(f"free\t-\t{path}\n")
PY
}
