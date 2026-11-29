# Start the clinic

El personal lee primero [README.es.md](README.es.md). This file is the same guide in English.

This computer holds the brigade's records. It does not use the internet. Phones join the router's Wi-Fi. The program's own screens are in English; the bold words below are the words on the screen.

## What you need

- A mini-PC with a wired Ethernet cable. Do not join the mini-PC to Wi-Fi.
- A router with Wi-Fi and no internet. Leave the router's internet port unplugged. Put a password on the Wi-Fi.
- In the router, reserve this computer's address so it never changes. Write that address on a sticker on the computer. It looks similar to `192.168.1.50`.
- A power backup (UPS) between the wall and the computer. Plug the router into it as well when there is a spare outlet.
- Phones that already have the Hikma Health app installed. This network cannot download it. Install the app before the brigade, while you still have internet.

## First time, on the computer

The person who prepares the computer does this once.

1. Copy this `deploy/clinic` folder onto the computer.
2. Copy the example file and edit it:

   ```sh
   cp .env.example .env
   ```

3. In `.env`, replace `DB_PASSWORD` with your own password, letters and digits only.
4. Replace `SETUP_TOKEN` with your own key of at least 24 characters. Write it on paper and keep it with the computer. That key is only for creating the first administrator.
5. Leave `HIKMA_ECUADOR_PROFILE=1`. This program does not read that value, so the form does not ask for a cédula. That arrives with [pull request 3](https://github.com/f3r10/hikma-health-platform/pull/3), once that image is loaded.
6. Load the Docker images from the USB. The brigade computer must not build them. See [Load the program](#load-the-program).
7. In this folder, run:

   ```sh
   ./start.sh
   ```

8. When it says the clinic is ready, check that the printed address matches the sticker. If the program log says `https://<your-server>/setup`, `SERVER_URL` is empty. Ignore that sentence and use the address `./start.sh` prints.

## First time, in the browser

1. Join the clinic Wi-Fi.
2. Open the address that ends in `/setup`. Example: `http://192.168.1.50:3000/setup`. Use the sticker address, not `localhost`.
3. A red box may say **This connection is not secure**. That is expected on this network. There is no HTTPS certificate. Continue only on the clinic Wi-Fi.
4. Step 1, **Unlock setup**. In **Setup token**, type the `SETUP_TOKEN` from the paper. Press **Continue**.
5. Step 2, **Your organization**. Fill in **Organization name** and **Clinic name**. **Country** and **City** can stay empty. Press **Continue**.
6. Step 3, **Your administrator account**. Enter a name, an email, and a password of at least 8 characters that is not a common password. Confirm it. Tick the box about responsibility for the data. Press **Finish setup**.
7. **You're set up** leads to **Sign in**. Sign in with that email and password.
8. To connect a phone: open **Settings**, then **Devices**. The **Connect a mobile app** card shows a code. On the phone's sign-in screen, tap **Register App with QR Code** and point the camera at the code. The yellow HTTP note is expected. If the note says the address works only on that machine, you opened `localhost`. Open the sticker address and scan again.

This program has no screen to reset the administrator password. Keep the password with the setup-token paper.

### PRAS areas

This program does not create the PRAS areas. The change that adds them is still open: [pull request 2](https://github.com/f3r10/hikma-health-platform/pull/2). There is no button for them.

When that change is inside the image you load, an administrator opens the clinic details and chooses **Add PRAS areas**. That creates six areas: Enfermería / triaje, Atención médica, Nutrición, Psicología, Odontología, and Farmacia. Until then, do not look for them.

## Each brigade

At the start of the day:

1. Turn on the computer and the router. Wait until the Wi-Fi is up.
2. If someone ran `./stop.sh` at the end of the last day, run `./start.sh` again. If the computer was only powered off, Docker starts the clinic by itself. Running `./start.sh` anyway is safe.
3. On the phone and in the admin browser, open the sticker address, for example `http://192.168.1.50:3000`.

At the end of the day:

1. In this folder, run `./stop.sh`.
2. You can shut down the computer after that. The records stay on it.

`./stop.sh` does not delete charts. Do not run a command that ends in `-v`.

## What the messages mean

The program has no status light of its own. The computer's power light only means it has power.

| Message | What to do |
| --- | --- |
| Iniciando la clínica. / Starting the clinic. | Wait. The first start can take a few minutes. |
| Sigo esperando. / Still waiting. | It is still starting. Wait. |
| La clínica está lista. / The clinic is ready. | Open the address it prints. |
| Esta clínica todavía no tiene administrador. | Finish `/setup` in the browser. |
| La clínica está detenida. / The clinic is stopped. | Normal result of `./stop.sh`. Records are still saved. |
| Docker no está en marcha. / Docker is not running. | Restart the computer once. |
| DB_PASSWORD sigue siendo el ejemplo. | Change the password in `.env`. |
| SETUP_TOKEN debe ser una clave propia… | Put your own key of 24 characters or more in `.env`. |

## When something fails

- The phone cannot open the page. Check the clinic Wi-Fi, that the computer is on, and that `./start.sh` said the clinic is ready. Use the sticker address, with `:3000` at the end.
- `./start.sh` says it did not answer in time. Wait a minute and run it again. Do not delete anything. A helper can read the detail with:

  ```sh
  docker compose --env-file .env -f compose.yaml logs --tail 80
  ```

- The message says an image is missing. Load the USB file again. The records are not in that file.
- The power went out. The UPS covers a short cut. If the computer shut off, turn it on and run `./start.sh`. The records are still on the disk.
- The administrator password is forgotten. This program does not reset it.
- The setup token stops working after the administrator is created. The server ignores it.

## Load the program

The brigade computer does not build the image. The build asks Node for about 5 GiB (`--max-old-space-size=5120` in `apps/server/package.json`) and needs the source tree. Build on another machine and carry the file on a USB stick.

This folder is not `deploy/droplet/`. That one is the paid cloud computer and uses port 8080. This clinic uses port 3000.

On the machine that has the source code and free memory:

```sh
docker pull postgres:16
docker compose -f deploy/clinic/compose.yaml build
docker save postgres:16 ghcr.io/f3r10/hikma-health-server:latest -o clinic-images.tar
```

Copy `clinic-images.tar` to the USB stick. On the mini-PC:

```sh
docker load -i /path/to/usb/clinic-images.tar
```

`docker load` restores both images: `postgres:16` and `ghcr.io/f3r10/hikma-health-server:latest`.

When that machine is online, you can pull the published image instead of using the file:

```sh
docker pull postgres:16
docker pull ghcr.io/f3r10/hikma-health-server:latest
```

That name is what `.github/workflows/server-image.yaml` pushes. The workflow is manual, only on this repository, and it has not been run. The package stays private until someone makes it public. If `docker pull` fails, use the USB file. If you loaded the commit tag (`ghcr.io/f3r10/hikma-health-server:<sha>`), set it in `.env`:

```sh
HIKMA_SERVER_IMAGE=ghcr.io/f3r10/hikma-health-server:latest
```

Then run `./start.sh`. That script does not build and does not pull.
