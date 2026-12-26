#!/usr/bin/env bash
# Mount the single clinic USB stick at USB_MOUNT.
# The nightly backup does not mount disks by itself. It copies only when a
# stick is already mounted. Run this when the desktop did not open the stick.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<'EOF'
Usage: sudo mount-usb.sh [--config FILE]

Plug in one USB stick, then run this. It mounts that stick at USB_MOUNT
(default /mnt/hikma-usb). If the desktop already opened it, the same files
are made available at USB_MOUNT.

Refuses to guess when more than one USB partition is present.
EOF
}

CONFIG_PATH=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      [[ $# -ge 2 ]] || die "--config needs a file path"
      CONFIG_PATH="$2"
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      die "Unknown argument: $1"
      ;;
  esac
done

[[ "$(id -u)" -eq 0 ]] || die "Run as root: sudo deploy/clinic/backup/mount-usb.sh"

load_config "$CONFIG_PATH"
if [[ -z "${USB_MOUNT:-}" || "$USB_MOUNT" == "off" ]]; then
  die "USB_MOUNT is empty. Set it in /etc/hikma/backup.env, for example USB_MOUNT=/mnt/hikma-usb."
fi

if mountpoint -q "$USB_MOUNT"; then
  printf '%s\n' "La memoria ya está en ${USB_MOUNT}."
  printf '%s\n' "USB is already mounted at ${USB_MOUNT}."
  exit 0
fi

inventory="$(hikma_usb_inventory)" || die "No se pudo revisar las memorias USB (lsblk)."

mounted_mnt=()
mounted_dev=()
free_dev=()
if [[ -n "$inventory" ]]; then
  while IFS= read -r line; do
    [[ -n "$line" ]] || continue
    IFS=$'\t' read -r kind mnt dev <<<"$line"
    if [[ "$kind" == "mounted" ]]; then
      mounted_mnt+=("$mnt")
      mounted_dev+=("$dev")
    elif [[ "$kind" == "free" ]]; then
      free_dev+=("$dev")
    fi
  done <<<"$inventory"
fi

mkdir -p "$USB_MOUNT"

if [[ ${#mounted_mnt[@]} -gt 1 || ( ${#mounted_mnt[@]} -eq 0 && ${#free_dev[@]} -gt 1 ) ]]; then
  die "Hay más de una memoria o partición USB. Deje conectada solo la de las copias."
fi

if [[ ${#mounted_mnt[@]} -eq 1 ]]; then
  if [[ "${mounted_mnt[0]}" == "$USB_MOUNT" ]]; then
    printf '%s\n' "La memoria ya está en ${USB_MOUNT}."
    exit 0
  fi
  mount --bind "${mounted_mnt[0]}" "$USB_MOUNT"
  printf '%s\n' "La memoria que estaba en ${mounted_mnt[0]} también está en ${USB_MOUNT}."
  exit 0
fi

if [[ ${#free_dev[@]} -eq 1 ]]; then
  mount "${free_dev[0]}" "$USB_MOUNT"
  printf '%s\n' "Memoria montada en ${USB_MOUNT} (${free_dev[0]})."
  exit 0
fi

die "No hay ninguna memoria USB. Conéctela y vuelva a intentar."
