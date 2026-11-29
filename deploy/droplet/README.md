# $12 Droplet (recommended)

A DigitalOcean **Basic** Droplet, **2 GiB RAM, 1 vCPU, $12.00/month**
($0.01786/hour), from the
[Droplet pricing page](https://www.digitalocean.com/pricing/droplets).
Use it for occasional backups and restores. Start it by hand.

The Droplet **pulls** `ghcr.io/f3r10/hikma-health-server`. It does not
clone the repo to compile. `vite build` sets
`--max-old-space-size=5120`, which a 2 GiB machine cannot allocate.

The size slug is whatever the create page or `doctl compute size list`
shows for that 2 GiB / 1 vCPU / $12 row. This doc does not name a slug:
`/v2/sizes` was not called (it needs an API token).

## Where the image comes from

`.github/workflows/server-image.yaml` builds on `ubuntu-latest` and
pushes to GHCR. It runs only on **workflow_dispatch**, and only when
`github.repository` is `f3r10/hikma-health-platform`.

On a public repository, `ubuntu-latest` has 4 CPUs and 16 GB RAM
([GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)).
That is enough for the 5 GiB Vite heap. The runner disk is 14 GB. This
image is about 2.9 GB, so a build can run out of disk. That failure was
not reproduced here. If the job dies for disk, build on another machine
with the same Dockerfile and `docker push` the same tags.

GitHub only lists **Run workflow** after this file is on the default
branch. It has not been dispatched from this pull request.

Tags:

- `ghcr.io/f3r10/hikma-health-server:latest`
- `ghcr.io/f3r10/hikma-health-server:<git sha>`

Packages created by `GITHUB_TOKEN` are private until you change that.
Either make `hikma-health-server` public in the package settings, or on
the Droplet run `docker login ghcr.io` with a token that has
`read:packages`. Do not commit the token.

## First boot

On a new Ubuntu Droplet, install Docker Engine and the Compose plugin
from Docker's own instructions, then:

```sh
sudo mkdir -p /opt/hikma && cd /opt/hikma
# copy compose.yaml and env.example from this directory
cp env.example .env
# edit POSTGRES_PASSWORD
docker compose pull
docker compose up -d
```

`compose.yaml` has no `build:` key. Postgres is the `postgres:16` image,
not a build. The server talks to host `db` with `sslmode=disable`
because that container has no TLS.

Open `http://<droplet>:8080/rpc/heartbeat`, then `/setup`. The setup
token is `SETUP_TOKEN` in `.env`, or the one printed in
`docker compose logs server` when that variable is unset.

The admin sign-in cookie is Secure unless `COOKIE_SECURE=false`. A
browser on `http://<public-ip>:8080` will not keep a Secure cookie, so
sign-in from another device fails on that URL. Terminate TLS in front
of the port, or set `COOKIE_SECURE=false` only when the Droplet is on
an isolated network (see `env.example`). Leave it unset on any host
that is reachable from the internet.

A new Droplet gets a new public IP. Snapshots do not keep the old IP
([create or restore from snapshots](https://docs.digitalocean.com/products/snapshots/how-to/create-and-restore-droplets/)).

## Stop the $12 charge

A powered-off Droplet is still billed. Billing starts at create and
ends at destroy, because the CPU and RAM stay reserved
([Droplet pricing](https://docs.digitalocean.com/products/droplets/details/pricing/),
[power-off](https://docs.digitalocean.com/reference/doctl/reference/compute/droplet-action/power-off/)).

Cheapest verified way to keep the disk and stop the Droplet charge:

1. `docker compose stop`, then `sudo shutdown -h now`, so Postgres has
   flushed. A live snapshot can be inconsistent
   ([snapshot a Droplet](https://docs.digitalocean.com/products/snapshots/how-to/snapshot-droplets/)).
2. Take a snapshot.
3. Destroy the Droplet. Leave its snapshots **unchecked**. Destroy does
   not delete snapshots unless you opt in, and snapshots survive the
   Droplet
   ([destroy](https://docs.digitalocean.com/products/droplets/how-to/destroy/),
   [snapshot features](https://docs.digitalocean.com/products/snapshots/details/features/)).
4. The snapshot bills at **$0.06 per GB per month**, with a $0.01
   minimum. Price is "the size of the snapshot"
   ([snapshot pricing](https://docs.digitalocean.com/products/snapshots/details/pricing/)).
   How that size is measured (used bytes versus the 50 GiB disk) is not
   stated on that page.

To run again: Create Droplet, **Choose an image → Snapshots**, pick the
snapshot, and choose a disk **at least as large** as the original.
Select the same Basic 2 GiB / 1 vCPU / $12 plan
([quickstart](https://docs.digitalocean.com/products/snapshots/getting-started/quickstart/)).

## Spaces is not cheaper for this

[Spaces pricing](https://docs.digitalocean.com/products/spaces/details/pricing/):
Standard storage is **$5.00/month**, which includes 250 GiB, then
$0.02 per GiB. Cold storage is listed at **$0.007 per GiB per month**
plus retrieval fees and a 30-day minimum. That page does not say
whether Cold Storage also requires the $5 subscription. Spaces does not
restore a bootable Droplet. A snapshot is the verified way to destroy
the Droplet and recreate it.

From 1 January 2027, extra regional copies of a Droplet snapshot cost
the same as the original. One region avoids that.
