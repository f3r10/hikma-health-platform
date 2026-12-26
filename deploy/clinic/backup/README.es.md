# Copias de seguridad de la clínica

La guía para el personal está primero. La instalación, al final, es para quien prepara la computadora.

Cada noche, a las **2:00** (hora del reloj de esta computadora), el equipo guarda una copia de la base de datos. La copia queda **cerrada con llave**. Esta computadora puede cerrarla, pero no puede abrirla. La llave que abre se guarda en otro lugar.

Si a las 2:00 la computadora estaba apagada, la copia se hace cuando se vuelve a encender.

Si no hay internet, la copia igual se guarda en este equipo. La subida a la nube se intenta de nuevo la próxima vez.

## Cómo saber si la copia de anoche funcionó

Abra este archivo de texto:

`/var/backups/hikma-clinic/LAST_BACKUP.txt`

Mire la primera fecha. Se escribe **año-mes-día**.

- Si dice **Estado: COPIA CORRECTA** y la fecha es de hoy o de ayer, la copia funcionó.
- Si la computadora estuvo apagada, la fecha puede ser de la hora en que se encendió. Eso también sirve, si es reciente.
- **Memoria USB: no estaba conectada** significa que aquí sí hay copia, pero no se pasó a la memoria. Vea la sección siguiente.
- **Nube: sin conexión** no es un fallo. La copia está en este equipo. Se intentará subir después.
- Si dice **NO HAY NINGUNA COPIA CORRECTA**, o la fecha tiene varios días, avise el mismo día a la persona que instaló el equipo.

Quien instala el equipo también puede mirar el registro:

```bash
cat /var/backups/hikma-clinic/LAST_BACKUP.txt
```

## Cómo copiar a una memoria USB

La memoria no es la llave. La memoria solo guarda copias cerradas. No ponga la llave privada en esa misma memoria.

1. Inicie sesión en la computadora.
2. Conecte la memoria de las copias. Deje solo esa memoria, no otra al mismo tiempo.
3. Espere a que el sistema la abra.
4. Déjela conectada. Si sigue conectada a las 2:00, la copia de la noche se copia sola.
5. Por la mañana, abra `LAST_BACKUP.txt`. La línea **Memoria USB** debe decir **sí**.

Si dice que no estaba conectada, pida que ejecuten estos dos comandos (o déjelos escritos junto a la computadora):

```bash
sudo /RUTA/DEL/REPO/deploy/clinic/backup/mount-usb.sh
sudo /RUTA/DEL/REPO/deploy/clinic/backup/backup.sh --usb-only
```

El primero abre la memoria. El segundo copia lo que ya está en el equipo. No hace una copia nueva. En la memoria, la carpeta se llama `hikma-backups`. Dentro hay un archivo `LEAME.txt`.

No borre esos archivos para “hacer espacio” sin preguntar. El equipo guarda las últimas 14 copias y borra las más viejas él solo, en el equipo y en esa carpeta de la memoria.

## Cómo restaurar en una computadora nueva

Haga esto junto con la persona que guarda la llave. No restaure encima del nombre de la base de la clínica hasta haber probado en un nombre nuevo.

1. En la computadora nueva, deje funcionando el programa de la clínica (Docker) con la base vacía.
2. Copie el archivo `hikma-clinic-....dump.age` (está en `LAST_BACKUP.txt`, o en la memoria, o en la nube).
3. Traiga la llave privada en una memoria **distinta** a la de las copias. El archivo de la llave tiene una línea que empieza por `AGE-SECRET-KEY-1`.
4. Cree una base nueva, que no sea la de todos los días. Cambie la fecha del nombre:

```bash
sudo deploy/clinic/backup/restore.sh \
  --backup /RUTA/hikma-clinic-FECHA.dump.age \
  --key /RUTA/hikma-backup-identity.key \
  --target-db hikma_restaurada_FECHA
```

5. El programa pregunta. Escriba `RESTAURAR` y pulse Enter.
6. Al terminar, muestra cuántas filas hay en cada tabla. Si los números tienen sentido, la copia se pudo abrir.
7. Borre el archivo de la llave de esta computadora cuando termine:

```bash
shred -u /RUTA/hikma-backup-identity.key
```

Si no existe `shred`, borre el archivo y vacíe la papelera.

La base que usa la clínica no se toca con esos pasos. Para pasar la copia al nombre de todos los días, solo después de revisar los números, y solo si esta computadora va a reemplazar a la anterior:

```bash
sudo deploy/clinic/backup/restore.sh \
  --backup /RUTA/hikma-clinic-FECHA.dump.age \
  --key /RUTA/hikma-backup-identity.key \
  --target-db NOMBRE_DE_LA_BASE \
  --confirm-overwrite NOMBRE_DE_LA_BASE
```

Si ese nombre es el de la base en uso, el programa pide además la frase `BORRAR BASE VIVA`. Hasta que no se escribe esa frase, no reemplaza la base de la clínica.

## Cómo restaurar en el servidor de la nube (Droplet)

El Droplet es otra computadora. La copia cerrada se puede subir desde la memoria o bajar del balde de la nube. La llave privada se copia al Droplet solo durante la restauración y se borra al terminar. No la deje en el Droplet y no la suba al mismo balde que las copias.

Si el Droplet usa Docker Compose con el mismo servicio `db`:

```bash
sudo deploy/clinic/backup/restore.sh \
  --backup /RUTA/hikma-clinic-FECHA.dump.age \
  --key /RUTA/hikma-backup-identity.key \
  --target-db hikma_restaurada_FECHA
```

Si en el Droplet Postgres está instalado en el sistema, sin el contenedor `db`:

```bash
sudo apt install -y age postgresql-client
export PGHOST=127.0.0.1
export PGPORT=5432
export PGPASSWORD='la-clave-de-esa-base'
sudo --preserve-env=PGHOST,PGPORT,PGPASSWORD \
  deploy/clinic/backup/restore.sh \
  --mode direct \
  --backup /RUTA/hikma-clinic-FECHA.dump.age \
  --key /RUTA/hikma-backup-identity.key \
  --target-db hikma_restaurada_FECHA
unset PGPASSWORD
```

No escriba la clave de la base en la misma línea que `restore.sh`. Queda en la lista de procesos. `PGPASSWORD` o un archivo `~/.pgpass` con permisos `600` es el lugar.

Después: `shred -u` sobre la llave privada en el Droplet.

## Dónde guardar la llave privada

Hay dos piezas:

- La **llave pública** empieza por `age1`. Va en la computadora de la clínica, en `/etc/hikma/backup.env`, en `AGE_RECIPIENT`. Solo sirve para cerrar.
- La **llave privada** es el archivo que crea `age-keygen`. Tiene una línea `AGE-SECRET-KEY-1...`. Sirve para abrir. No va en la computadora de la clínica, ni en la memoria de las copias, ni en el correo, ni en WhatsApp, ni en la misma nube que las copias.

Hágala en una computadora que se quede en la oficina de la fundación:

```bash
sudo apt install -y age
age-keygen -o hikma-backup-identity.key
chmod 600 hikma-backup-identity.key
```

En la pantalla, y dentro del archivo, hay una línea `# public key: age1...`. Copie solo `age1...` a la computadora de la clínica.

Guarde el archivo privado en dos lugares:

1. Una memoria USB, o una copia impresa, en un cajón o caja con llave en la oficina. Escriba en el sobre: “Llave de copias Hikma” y la fecha.
2. Otra copia con una segunda persona de confianza.

No guarde las dos copias en el mismo edificio si puede evitarlo.

Si se pierden las dos, las copias viejas no se pueden abrir. Hay que crear una llave nueva y hacer una copia nueva ese mismo día. Las copias anteriores quedan ilegibles.

Si roban la computadora de la clínica, se llevan copias cerradas y la llave pública. Sin la llave privada no se leen los datos de los pacientes.

## Prueba de restauración cada mes

Una copia que nunca se abrió puede estar dañada sin que nadie lo note. Una vez al mes:

1. Elija el archivo más nuevo (`LAST_BACKUP.txt` dice el nombre).
2. Restaure a una base nueva, por ejemplo `hikma_prueba_2026_11_29`. No use el nombre de la base de todos los días.
3. Mire el número de pacientes. Tiene que parecerse a lo que la clínica espera.
4. Borre esa base de prueba cuando termine. No borre la base de la clínica.
5. Anote en un cuaderno: la fecha, el nombre del archivo y “se pudo abrir”.
6. Si no se abre, avise a la fundación el mismo día.

Para borrar solo la base de prueba (el nombre tiene que ser el de la prueba):

```bash
docker compose -f deploy/clinic/compose.yaml exec -T db \
  psql -U USUARIO -d postgres -c 'DROP DATABASE hikma_prueba_FECHA'
```

## Instalación (una sola vez)

En la mini-PC, con el repositorio de la clínica ya presente y Docker funcionando:

```bash
sudo apt update
sudo apt install -y age rclone
sudo deploy/clinic/backup/install.sh
```

Eso copia `backup.env.example` a `/etc/hikma/backup.env` si aún no existe, y activa un temporizador de systemd a las 2:00. El temporizador usa `Persistent=true`: si el equipo estaba apagado, corre al arrancar.

Edite `/etc/hikma/backup.env`:

- `AGE_RECIPIENT` = la llave pública `age1...`
- `RCLONE_REMOTE` vacío si todavía no hay nube
- `USB_MOUNT=/mnt/hikma-usb` (o `off`)

La contraseña de Postgres no va en ese archivo. `backup.sh` la usa dentro del contenedor.

Prueba manual:

```bash
sudo systemctl start hikma-clinic-backup.service
cat /var/backups/hikma-clinic/LAST_BACKUP.txt
```

Ver el reloj del temporizador:

```bash
systemctl status hikma-clinic-backup.timer
```

La zona horaria es la del equipo (`timedatectl`). Las 2:00 son las 2:00 de ese reloj.

Si el equipo no usa systemd, `install.sh` instala cron a las 2:00. Cron no recupera la noche en que la computadora estuvo apagada. Prefiera systemd.

### Qué espera de `deploy/clinic/compose.yaml`

Ese archivo lo arma el despliegue de la clínica. Esta copia no trae otro `compose.yaml`. El contrato es:

- servicio llamado `db`, imagen `postgres:16`
- volumen `clinic_pgdata`
- archivo `deploy/clinic/.env` con `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- el contenedor recibe esos valores como `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB`

La orden de la copia es:

```bash
docker compose -f deploy/clinic/compose.yaml exec -T db pg_dump ...
```

Se hace dentro de `backup.sh`. El formato es el formato custom de Postgres (`--format=custom`), comprimido (`--compress=6` por defecto) y luego cifrado con age. No se vuelve a comprimir con gzip: el formato custom ya comprime, y `pg_restore` lee ese formato después de descifrar.

Se copia una sola base, la de `DB_NAME`. No se copian las contraseñas de los roles de Postgres. En una máquina nueva, Compose crea el usuario y una base vacía; la restauración llena esa base o una base con otro nombre.

### Nube

Cuando haya internet a veces, copie `rclone.conf.example` a `/etc/hikma/rclone.conf`, ponga las llaves del proveedor (DigitalOcean Spaces o Backblaze B2 por su API S3), `chmod 600`, y en `backup.env` ponga por ejemplo:

```text
RCLONE_REMOTE=spaces:hikma-clinic-backups
RCLONE_CONFIG=/etc/hikma/rclone.conf
```

Cree el balde en el sitio del proveedor antes de la primera noche. Si no hay red, la copia local sigue siendo correcta y la subida queda pendiente. La siguiente ejecución reintenta los archivos que no tengan la marca `.uploaded`.

Este programa no borra objetos viejos en la nube. Si el balde debe vaciarse solo, ponga una regla de vencimiento en el proveedor.

Use una llave de almacenamiento que pueda subir y, si el proveedor lo permite, que no pueda borrar. Quien robe la mini-PC podría subir o, si la llave lo permite, borrar copias en la nube. No puede leerlas sin la llave privada de age.

### Prueba automática

`self-test.sh` levanta un Postgres 16 desechable, con filas sintéticas, y comprueba cifrado, restauración, fallo de red y subida a un MinIO local. El archivo compose de esa prueba se crea en un directorio temporal. No es `deploy/clinic/compose.yaml` y no se guarda en el repositorio.

### Por qué age y no una contraseña

Una contraseña de `gpg` o de `age` simétrico tendría que estar escrita en la mini-PC para que la copia de las 2:00 funcione sola. Quien se lleve el equipo se lleva también la forma de abrir las copias.

`age` con llave pública guarda en la mini-PC solo el candado (`age1...`). La llave que abre se queda en la oficina. En Ubuntu 24.04 y 22.04, y en Debian 12, el paquete se llama `age` (`sudo apt install age`). `gpg` está en todos lados, pero pide un llavero y un agente; para este trabajo `age` es un solo programa y un solo archivo de llave.
