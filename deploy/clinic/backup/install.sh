#!/usr/bin/env bash
# Install the 02:00 clinic backup timer.
# systemd is preferred: if the mini-PC was off at 02:00, the missed run
# happens at the next boot (Persistent=true). Cron only runs when the
# computer is already on at 02:00.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<'EOF'
Usage: sudo install.sh [--print] [--systemd | --cron] [--root DIR] [--env-file FILE]

  --print       Show the unit or cron file. Do not install it.
  --systemd     Install the systemd timer (default when systemd is running).
  --cron        Install /etc/cron.d/hikma-clinic-backup instead.
  --root DIR    Checkout that contains deploy/clinic/backup. Default: this repo.
  --env-file F  Settings file. Default: /etc/hikma/backup.env.

The timer runs backup.sh every day at 02:00 in the computer's local timezone.
Re-running this script updates the timer and does not overwrite an existing
settings file.
EOF
}

PRINT=0
METHOD=""
ENV_FILE="/etc/hikma/backup.env"
ROOT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --print)
      PRINT=1
      shift
      ;;
    --systemd)
      METHOD="systemd"
      shift
      ;;
    --cron)
      METHOD="cron"
      shift
      ;;
    --env-file)
      [[ $# -ge 2 ]] || die "--env-file needs a path"
      ENV_FILE="$2"
      shift 2
      ;;
    --root)
      [[ $# -ge 2 ]] || die "--root needs a directory"
      ROOT="$2"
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

if [[ -n "$ROOT" ]]; then
  HIKMA_ROOT="$(cd "$ROOT" && pwd)"
else
  HIKMA_ROOT="$HIKMA_DEFAULT_ROOT"
fi

if printf '%s' "${HIKMA_ROOT}${ENV_FILE}" | grep -q '[@&\\]'; then
  die "Install paths cannot contain @, &, or a backslash."
fi

[[ -f "${HIKMA_ROOT}/deploy/clinic/backup/backup.sh" ]] || die "backup.sh not found under ${HIKMA_ROOT}"

if [[ -z "$METHOD" ]]; then
  if [[ -d /run/systemd/system ]] && command -v systemctl >/dev/null 2>&1; then
    METHOD="systemd"
  else
    METHOD="cron"
  fi
fi
[[ "$METHOD" == "systemd" || "$METHOD" == "cron" ]] || die "Method must be systemd or cron."

render_template() {
  local file="$1" line
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line//@HIKMA_ROOT@/$HIKMA_ROOT}"
    line="${line//@ENV_FILE@/$ENV_FILE}"
    printf '%s\n' "$line"
  done <"$file"
}

if [[ "$PRINT" -eq 1 ]]; then
  if [[ "$METHOD" == "systemd" ]]; then
    printf '%s\n' "# ${HIKMA_ROOT} -> /etc/systemd/system/hikma-clinic-backup.service"
    render_template "${SCRIPT_DIR}/systemd/hikma-clinic-backup.service"
    printf '\n%s\n' "# /etc/systemd/system/hikma-clinic-backup.timer"
    render_template "${SCRIPT_DIR}/systemd/hikma-clinic-backup.timer"
  else
    printf '%s\n' "# /etc/cron.d/hikma-clinic-backup"
    printf '%s\n' "# Cron does not catch up when the computer was off at 02:00."
    render_template "${SCRIPT_DIR}/cron/hikma-clinic-backup"
  fi
  exit 0
fi

[[ "$(id -u)" -eq 0 ]] || die "Run install.sh as root: sudo deploy/clinic/backup/install.sh"

install -d -m 700 /etc/hikma
if [[ ! -f "$ENV_FILE" ]]; then
  install -m 600 "${SCRIPT_DIR}/backup.env.example" "$ENV_FILE"
  printf '%s\n' "Created ${ENV_FILE}. Edit AGE_RECIPIENT before the first night."
else
  printf '%s\n' "Kept existing ${ENV_FILE}."
fi

if [[ -f "$ENV_FILE" ]] && grep -E '^AGE_RECIPIENT=.*paste' "$ENV_FILE" >/dev/null; then
  printf '%s\n' "AGE_RECIPIENT in ${ENV_FILE} is still the placeholder. The nightly run will fail until you paste the age1 public key."
fi

load_config "$ENV_FILE"
install -d -m 755 "$BACKUP_DIR"
chmod 755 "$BACKUP_DIR"

if [[ "$METHOD" == "systemd" ]]; then
  render_template "${SCRIPT_DIR}/systemd/hikma-clinic-backup.service" >/etc/systemd/system/hikma-clinic-backup.service
  render_template "${SCRIPT_DIR}/systemd/hikma-clinic-backup.timer" >/etc/systemd/system/hikma-clinic-backup.timer
  chmod 644 /etc/systemd/system/hikma-clinic-backup.service /etc/systemd/system/hikma-clinic-backup.timer
  if [[ -f /etc/cron.d/hikma-clinic-backup ]] && grep -q 'deploy/clinic/backup/backup.sh' /etc/cron.d/hikma-clinic-backup; then
    rm -f /etc/cron.d/hikma-clinic-backup
    printf '%s\n' "Removed /etc/cron.d/hikma-clinic-backup so the backup does not run twice."
  fi
  systemctl daemon-reload
  systemctl enable hikma-clinic-backup.timer
  systemctl start hikma-clinic-backup.timer
  printf '%s\n' "Timer enabled: every day at 02:00 (local time). If the computer was off, the backup runs at the next boot."
  printf '%s\n' "Try it once now: systemctl start hikma-clinic-backup.service"
  printf '%s\n' "Then read: ${BACKUP_DIR}/LAST_BACKUP.txt"
else
  if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
    systemctl disable --now hikma-clinic-backup.timer >/dev/null 2>&1 || true
  fi
  render_template "${SCRIPT_DIR}/cron/hikma-clinic-backup" >/etc/cron.d/hikma-clinic-backup
  chmod 644 /etc/cron.d/hikma-clinic-backup
  printf '%s\n' "Cron installed: 02:00 local time. This does not catch up if the computer was off at that hour."
  printf '%s\n' "Prefer systemd when it is available. Try a backup now: ${HIKMA_ROOT}/deploy/clinic/backup/backup.sh"
fi
