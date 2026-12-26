#!/usr/bin/env bash
# Start the clinic database and server. Safe to run more than once.
# Does not build an image and does not delete data.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

HOST_PORT=3000
HEARTBEAT_URL="http://127.0.0.1:${HOST_PORT}/rpc/heartbeat"
WAIT_SECONDS=240
EXAMPLE_PASSWORD="change-me-to-a-long-password"
TOKEN_PLACEHOLDER="paste-a-long-passphrase-or-leave-blank"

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

Pida ayuda a la persona que preparó el equipo. No siga con otros comandos.
Ask the person who prepared this computer. Do not try other commands.
EOF
)"
fi

if ! docker info >/tmp/clinic-docker-info.err 2>&1; then
  if grep -qi 'permission denied' /tmp/clinic-docker-info.err; then
    rm -f /tmp/clinic-docker-info.err
    fail "$(cat <<'EOF'
Docker está instalado, pero este usuario no tiene permiso para usarlo.
Docker is installed, but this user is not allowed to use it.

Pida a quien preparó el equipo que lo agregue al grupo docker. No borre nada.
Ask the person who prepared the computer to add this user to the docker group. Do not delete anything.
EOF
)"
  fi
  rm -f /tmp/clinic-docker-info.err
  fail "$(cat <<'EOF'
Docker no está en marcha.
Docker is not running.

Reinicie la computadora una vez. Si este mensaje vuelve, pida ayuda.
Restart the computer once. If you see this again, ask for help.
EOF
)"
fi
rm -f /tmp/clinic-docker-info.err

if [[ ! -f .env ]]; then
  fail "$(cat <<'EOF'
Falta el archivo .env en esta carpeta.
The .env file is missing in this folder.

La persona que prepara el equipo copia .env.example a .env y escribe la contraseña y la clave de instalación.
The person who prepares the computer copies .env.example to .env and fills in the password and the setup token.
EOF
)"
fi

env_value() {
  local key="$1"
  local line value
  line="$(grep -E "^${key}=" .env | tail -n 1 || true)"
  value="${line#"${key}"=}"
  value="${value%$'\r'}"
  if [[ ${#value} -ge 2 && "${value:0:1}" == '"' && "${value: -1}" == '"' ]]; then
    value="${value:1:${#value}-2}"
  elif [[ ${#value} -ge 2 && "${value:0:1}" == "'" && "${value: -1}" == "'" ]]; then
    value="${value:1:${#value}-2}"
  fi
  printf '%s' "$value"
}

db_user="$(env_value DB_USER)"
db_password="$(env_value DB_PASSWORD)"
db_name="$(env_value DB_NAME)"
setup_token="$(env_value SETUP_TOKEN)"

if [[ -z "$db_user" || -z "$db_name" || -z "$db_password" ]]; then
  fail "$(cat <<'EOF'
.env debe tener DB_USER, DB_PASSWORD y DB_NAME.
.env must set DB_USER, DB_PASSWORD, and DB_NAME.
EOF
)"
fi

if [[ "$db_password" == "$EXAMPLE_PASSWORD" ]]; then
  fail "$(cat <<'EOF'
DB_PASSWORD sigue siendo el ejemplo. Cámbielo en .env y vuelva a intentar.
DB_PASSWORD is still the example. Change it in .env and try again.
EOF
)"
fi

if [[ "$setup_token" == "$TOKEN_PLACEHOLDER" || ${#setup_token} -lt 24 ]]; then
  fail "$(cat <<'EOF'
SETUP_TOKEN debe ser una clave propia de al menos 24 caracteres.
SETUP_TOKEN must be your own key, at least 24 characters.

El texto de ejemplo no sirve. Escríbala en un papel y guárdelo con el equipo.
The example text does not work. Write the key on paper and keep it with the computer.
EOF
)"
fi

say "Iniciando la clínica. La primera vez puede tardar unos minutos."
say "Starting the clinic. The first time can take a few minutes."

if ! docker compose --env-file .env -f compose.yaml up -d --no-build; then
  fail "$(cat <<'EOF'
No se pudo iniciar la clínica.
The clinic did not start.

Si el mensaje de arriba dice que falta una imagen, hay que cargar el archivo del USB. Vea el README. No borre nada.
If the lines above say an image is missing, load the file from the USB. See the README. Do not delete anything.
EOF
)"
fi

have_curl=0
have_wget=0
have_python=0
command -v curl >/dev/null 2>&1 && have_curl=1
command -v wget >/dev/null 2>&1 && have_wget=1
command -v python3 >/dev/null 2>&1 && have_python=1

if [[ "$have_curl" -eq 0 && "$have_wget" -eq 0 && "$have_python" -eq 0 ]]; then
  fail "$(cat <<'EOF'
Esta computadora no tiene curl, wget ni python3, así que no puedo comprobar si la clínica respondió.
This computer has no curl, wget, or python3, so the script cannot check that the clinic answered.

La clínica puede estar iniciando. Pida que instalen curl y ejecute ./start.sh otra vez.
The clinic may still be starting. Ask for curl to be installed, then run ./start.sh again.
EOF
)"
fi

heartbeat_ok() {
  if [[ "$have_curl" -eq 1 ]]; then
    curl -fsS --max-time 3 "$HEARTBEAT_URL" >/dev/null 2>&1
    return
  fi
  if [[ "$have_wget" -eq 1 ]]; then
    wget -q -O /dev/null --timeout=3 "$HEARTBEAT_URL" >/dev/null 2>&1
    return
  fi
  python3 - "$HEARTBEAT_URL" <<'PY'
import sys, urllib.request
try:
    with urllib.request.urlopen(sys.argv[1], timeout=3) as response:
        raise SystemExit(0 if response.status == 200 else 1)
except Exception:
    raise SystemExit(1)
PY
}

deadline=$((SECONDS + WAIT_SECONDS))
next_note=$((SECONDS + 15))
ready=0
while (( SECONDS < deadline )); do
  if heartbeat_ok; then
    ready=1
    break
  fi
  if (( SECONDS >= next_note )); then
    say "Sigo esperando. / Still waiting."
    next_note=$((SECONDS + 15))
  fi
  sleep 3
done

if [[ "$ready" -ne 1 ]]; then
  fail "$(cat <<EOF
La clínica no respondió a tiempo (${HEARTBEAT_URL}).
The clinic did not answer in time (${HEARTBEAT_URL}).

Espere un minuto y ejecute ./start.sh otra vez. Si sigue igual, no borre datos.
Wait a minute and run ./start.sh again. If it is still down, do not delete data.

Quien ayude puede mirar los registros con:
A helper can read the logs with:
  docker compose --env-file .env -f compose.yaml logs --tail 80
EOF
)"
fi

lan_ip="$(ip -4 -o addr show scope global 2>/dev/null | awk '$2 !~ /^(lo|docker|br-|veth|tun|tap)/ { split($4, a, "/"); print a[1]; exit }')"
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(hostname -I 2>/dev/null | awk '{ print $1 }')"
fi

say ""
say "La clínica está lista."
say "The clinic is ready."
say ""

if [[ -n "$lan_ip" ]]; then
  say "En el teléfono y en el navegador de administración, abra:"
  say "On the phone and in the admin browser, open:"
  say "  http://${lan_ip}:${HOST_PORT}"
  say ""
  say "La primera vez, abra la página de instalación:"
  say "The first time, open the setup page:"
  say "  http://${lan_ip}:${HOST_PORT}/setup"
  say ""
  say "Esa dirección debe ser la misma que está escrita en la etiqueta de la computadora."
  say "That address should match the sticker on the computer."
else
  say "No encontré la dirección de la red. Use la dirección escrita en la etiqueta:"
  say "No network address found. Use the address written on the sticker:"
  say "  http://<dirección>:${HOST_PORT}"
  say "  http://<dirección>:${HOST_PORT}/setup"
fi

setup_location=""
if command -v curl >/dev/null 2>&1; then
  setup_location="$(curl -sI --max-time 5 "http://127.0.0.1:${HOST_PORT}/" | awk 'BEGIN { IGNORECASE=1 } /^location:/ { print $2 }' | tr -d '\r')"
fi
if [[ "$setup_location" == *"/setup"* ]]; then
  say ""
  say "Esta clínica todavía no tiene administrador. Use la clave SETUP_TOKEN del archivo .env en la página /setup."
  say "This clinic has no administrator yet. Use the SETUP_TOKEN from .env on the /setup page."
fi
