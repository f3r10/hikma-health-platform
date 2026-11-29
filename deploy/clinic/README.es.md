# Cómo encender la clínica

Esta computadora guarda las historias de la brigada. No necesita internet.
Los teléfonos se conectan por el Wi-Fi del enrutador. La guía en inglés está en [README.md](README.md).

La pantalla del programa está en inglés. Abajo, las palabras en inglés son las que verá en la pantalla.

## Qué se necesita

- Una computadora pequeña (mini-PC) con cable de red, no por Wi-Fi.
- Un enrutador con Wi-Fi, sin internet. El puerto de internet del enrutador queda desconectado. Ponga contraseña al Wi-Fi.
- En el enrutador, reserve la dirección de esta computadora para que no cambie. Escriba esa dirección en una etiqueta pegada a la computadora. Se verá parecida a `192.168.1.50`.
- Un respaldo de energía (UPS) entre la pared y la computadora. Si puede, conecte también el enrutador.
- Los teléfonos con la aplicación Hikma Health ya instalada. Aquí no hay internet para descargarla. Instálela antes de salir a la brigada.

## La primera vez, en la computadora

Esto lo hace la persona que prepara el equipo, una sola vez.

1. Copie esta carpeta `deploy/clinic` a la computadora.
2. Copie el archivo de ejemplo y edítelo:

   ```sh
   cp .env.example .env
   ```

3. En `.env` cambie `DB_PASSWORD` por una contraseña propia, solo letras y números.
4. Cambie `SETUP_TOKEN` por una clave propia de al menos 24 caracteres. Escríbala en un papel y guárdelo con el equipo. Esa clave solo sirve para crear el primer administrador.
5. Deje `HIKMA_ECUADOR_PROFILE=1`. Este programa todavía no lee ese valor, así que el formulario no pide cédula. Eso llega con el [pull request 3](https://github.com/f3r10/hikma-health-platform/pull/3), cuando esa imagen esté cargada.
6. Cargue las imágenes de Docker desde el USB (la computadora de la brigada no debe construirlas). Vea la sección [Cargar el programa](#cargar-el-programa).
7. En esta carpeta ejecute:

   ```sh
   ./start.sh
   ```

8. Cuando diga que la clínica está lista, anote la dirección que imprime. Debe coincidir con la etiqueta. Si el registro del programa dice `https://<your-server>/setup`, es porque `SERVER_URL` está vacío. No use esa frase: use la dirección que imprime `./start.sh`.

## La primera vez, en el navegador

1. Conéctese al Wi-Fi de la clínica.
2. Abra la dirección que termina en `/setup`. Ejemplo: `http://192.168.1.50:3000/setup`. Use la dirección de la etiqueta, no `localhost`.
3. Puede aparecer un recuadro rojo: **This connection is not secure**. Es normal en esta red. No hay certificado HTTPS. Siga solo si está en el Wi-Fi de la clínica.
4. Paso 1, **Unlock setup**. En **Setup token** escriba la clave `SETUP_TOKEN` del papel. Pulse **Continue**.
5. Paso 2, **Your organization**. Escriba **Organization name** y **Clinic name**. **Country** y **City** se pueden dejar vacíos. Pulse **Continue**.
6. Paso 3, **Your administrator account**. Escriba el nombre, el correo y una contraseña de al menos 8 caracteres que no sea una contraseña común. Confírmela. Marque la casilla de responsabilidad sobre los datos. Pulse **Finish setup**.
7. La pantalla **You're set up** lleva a **Sign in**. Entre con ese correo y esa contraseña.
8. Para enlazar un teléfono: en el menú, **Settings**, luego **Devices**. La tarjeta **Connect a mobile app** muestra un código. En el teléfono, en la pantalla de entrada, toque **Register App with QR Code** y apunte la cámara al código. El aviso amarillo de HTTP es normal. Si el aviso dice que la dirección solo funciona en esa máquina, abrió `localhost`: vuelva a entrar con la dirección de la etiqueta y escanee de nuevo.

No hay una pantalla para recuperar la contraseña del administrador. Guárdela con el papel de la clave.

### Áreas PRAS

Este programa no crea las áreas PRAS. El cambio que las agrega sigue abierto: [pull request 2](https://github.com/f3r10/hikma-health-platform/pull/2). No hay un botón para crearlas.

Cuando ese cambio esté dentro de la imagen que cargue, un administrador abre los datos de la clínica y elige **Add PRAS areas**. Eso crea seis áreas: Enfermería / triaje, Atención médica, Nutrición, Psicología, Odontología y Farmacia. Hasta entonces, no las busque.

## Cada brigada

Al empezar el día:

1. Encienda la computadora y el enrutador. Espere a que el enrutador tenga el Wi-Fi encendido.
2. Si al final del día anterior ejecutó `./stop.sh`, ejecute otra vez `./start.sh`. Si solo apagó la computadora, Docker vuelve a abrir la clínica solo. Ejecutar `./start.sh` de todos modos es seguro.
3. Abra en el teléfono y en el navegador la dirección de la etiqueta, por ejemplo `http://192.168.1.50:3000`.

Al terminar el día:

1. En esta carpeta ejecute `./stop.sh`.
2. Puede apagar la computadora después. Los registros se quedan en ella.

`./stop.sh` no borra historias. No ejecute comandos que terminen en `-v`.

## Qué significan los mensajes

El programa no tiene una luz propia. La luz de encendido de la computadora solo dice si tiene corriente.

| Mensaje | Qué hacer |
| --- | --- |
| Iniciando la clínica. La primera vez puede tardar unos minutos. | Espere. |
| Sigo esperando. / Still waiting. | Sigue arrancando. Espere. |
| La clínica está lista. / The clinic is ready. | Ya puede abrir la dirección. |
| Esta clínica todavía no tiene administrador. | Falta el paso del navegador `/setup`. |
| La clínica está detenida. Los registros siguen guardados. | Es el resultado normal de `./stop.sh`. |
| Docker no está en marcha. | Reinicie la computadora una vez. |
| DB_PASSWORD sigue siendo el ejemplo. | Hay que cambiar la contraseña en `.env`. |
| SETUP_TOKEN debe ser una clave propia… | Escriba una clave de 24 caracteres o más en `.env`. |

## Si algo falla

- El teléfono no abre la página. Compruebe el Wi-Fi de la clínica, que la computadora esté encendida y que `./start.sh` haya dicho que está lista. Use la dirección de la etiqueta, con `:3000` al final.
- `./start.sh` dice que no respondió a tiempo. Espere un minuto y ejecútelo otra vez. No borre nada. Quien ayude puede ver el detalle con:

  ```sh
  docker compose --env-file .env -f compose.yaml logs --tail 80
  ```

- El mensaje dice que falta una imagen. Hay que volver a cargar el archivo del USB. Los registros no están en ese archivo.
- Se fue la luz. El respaldo de energía cubre un corte corto. Si la computadora se apagó, enciéndala y ejecute `./start.sh`. Los registros siguen en el disco.
- Olvidó la contraseña del administrador. Este programa no la restablece.
- La clave de instalación ya no sirve después de crear el administrador. El servidor la ignora.

## Cargar el programa

La computadora de la brigada no construye la imagen. Construirla pide unos 5 GiB de memoria para Node (`--max-old-space-size=5120` en `apps/server/package.json`) y el código fuente. Hágala en otra máquina y llévela en el USB.

Esta carpeta no es `deploy/droplet/`. Esa otra es la computadora de pago en la nube y usa el puerto 8080. Aquí el puerto es 3000.

En la máquina que tiene el código y memoria libre:

```sh
docker pull postgres:16
docker compose -f deploy/clinic/compose.yaml build
docker save postgres:16 ghcr.io/f3r10/hikma-health-server:latest -o clinic-images.tar
```

Copie `clinic-images.tar` al USB. En la mini-PC:

```sh
docker load -i /ruta/del/usb/clinic-images.tar
```

`docker load` deja las dos imágenes: `postgres:16` y `ghcr.io/f3r10/hikma-health-server:latest`.

Cuando esa máquina tiene internet, puede traer la imagen publicada en lugar del archivo:

```sh
docker pull postgres:16
docker pull ghcr.io/f3r10/hikma-health-server:latest
```

Ese nombre lo escribe `.github/workflows/server-image.yaml`. El flujo es manual, solo en este repositorio, y todavía no se ha ejecutado. El paquete queda privado hasta que alguien lo haga público. Si `docker pull` falla, use el archivo del USB. Si cargó la etiqueta del commit (`ghcr.io/f3r10/hikma-health-server:<sha>`), escríbala en `.env`:

```sh
HIKMA_SERVER_IMAGE=ghcr.io/f3r10/hikma-health-server:latest
```

Luego `./start.sh`. Ese script no construye y no intenta descargar.
