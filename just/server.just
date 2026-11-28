# Server — install / build / run / dev / test / clean.

install-server:
    # Root devDependencies include `just` and `dotenvx`. `server:build` and
    # `server:start` call both, so a server-only filter cannot boot a clean
    # checkout. `.` is the workspace root.
    pnpm install --filter "hikma-health-server..." --filter "."

# Build the server against an already-installed tree. Backs the
# `server:build` npm script, which is what deploy platforms (render.yaml,
# .do/*.yaml) call after their own `pnpm install` — a second install here
# would rewrite node_modules underneath the live `pnpm run` → `just` process
# tree that is executing out of it. Reaching this recipe at all means an
# install already happened: `just` itself comes from the root `rust-just`
# devDependency.

# Build the server. Assumes dependencies are already installed.
build-server-only: build-utils-js build-database build-hh-forms
    #!/usr/bin/env bash
    set -euo pipefail
    # shellcheck source=just/env.sh
    source just/env.sh
    run_with_env pnpm --filter hikma-health-server run build

# Install then build — the local entry point.
build-server: install-server build-server-only

# Runs migrate → recovery-permissions → setup-token → start-only on every
# start, on every platform. Migrate is idempotent; failure at any step aborts
# boot loudly.
# Requires a prior `just build-server` — this boots the built .output/.

# Boot the built server. Pass a port to override PORT from .env (default: Nitro's 3000).
start-server port='':
    #!/usr/bin/env bash
    set -euo pipefail
    # shellcheck source=just/env.sh
    source just/env.sh
    # An exported PORT wins over .env, so setting it only when an arg was
    # passed leaves the default path untouched.
    [ -n "{{ port }}" ] && export PORT="{{ port }}"
    run_with_env pnpm --filter @hikmahealth/database run migrate-latest
    run_with_env pnpm --filter hikma-health-server run recovery-permissions
    run_with_env pnpm --filter hikma-health-server run setup-token
    run_with_env pnpm --filter hikma-health-server run start-only

# No effect once setup is complete or when SETUP_TOKEN is set (change it to rotate).

# Discard the generated first-run setup token and print a new one.
setup-token-reset:
    #!/usr/bin/env bash
    set -euo pipefail
    # shellcheck source=just/env.sh
    source just/env.sh
    run_with_env pnpm --filter hikma-health-server run setup-token -- --reset

# Differs from start-server: skips recovery-permissions (prod hardening), and
# runs a one-shot res:build so ReScript sources are importable — for ReScript
# HMR run `pnpm --filter hikma-health-server run res:dev` alongside this.
# Migrations still run; the schema must be current to start.

# Server in dev mode — vite dev server with HMR instead of the built .output/.
dev-server: build-utils-js build-database build-hh-forms
    #!/usr/bin/env bash
    set -euo pipefail
    # shellcheck source=just/env.sh
    source just/env.sh
    pnpm --filter hikma-health-server run res:build
    run_with_env pnpm --filter @hikmahealth/database run migrate-latest
    run_with_env pnpm --filter hikma-health-server run dev

test-server: build-utils-js build-database build-hh-forms
    pnpm --filter hikma-health-server run test

clean-server:
    rm -rf apps/server/.output
    pnpm --filter hikma-health-server run res:clean
