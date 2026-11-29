#!/usr/bin/env bash
# Stop the clinic server and database. Records stay on the disk.
# Does not remove containers, images, or the clinic_pgdata volume.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

say() {
  printf '%s\n' "$*"
}

fail() {
  say "$*"
  exit 1
}

if ! command -v docker >/dev/null 2>&1; then
  fail "$(cat <<'EOF'
Docker no está instalado en esta computadora.
Docker is not installed on this computer.
EOF
)"
fi

if ! docker info >/tmp/clinic-docker-info.err 2>&1; then
  if grep -qi 'permission denied' /tmp/clinic-docker-info.err; then
    rm -f /tmp/clinic-docker-info.err
    fail "$(cat <<'EOF'
Docker está instalado, pero este usuario no tiene permiso para usarlo.
Docker is installed, but this user is not allowed to use it.

Los registros siguen en esta computadora. Pida que agreguen a este usuario al grupo docker.
The records are still on this computer. Ask for this user to be added to the docker group.
EOF
)"
  fi
  rm -f /tmp/clinic-docker-info.err
  fail "$(cat <<'EOF'
Docker no está en marcha, así que la clínica ya está apagada.
Docker is not running, so the clinic is already stopped.

Los registros siguen en esta computadora. Para volver a trabajar, inicie Docker y ejecute ./start.sh.
The records are still on this computer. To work again, start Docker and run ./start.sh.
EOF
)"
fi
rm -f /tmp/clinic-docker-info.err

args=(docker compose -f compose.yaml)
if [[ -f .env ]]; then
  args+=(--env-file .env)
fi

if ! "${args[@]}" stop; then
  fail "$(cat <<'EOF'
No se pudo detener la clínica. Pida ayuda. No borre la carpeta ni ejecute comandos con -v.
The clinic could not be stopped. Ask for help. Do not delete this folder or run commands with -v.
EOF
)"
fi

say "La clínica está detenida. Los registros siguen guardados en esta computadora."
say "The clinic is stopped. The records are still saved on this computer."
say ""
say "Para trabajar de nuevo, ejecute ./start.sh."
say "To work again, run ./start.sh."
say "No use 'down -v'. Eso borraría los registros."
say "Do not run 'down -v'. That would delete the records."
