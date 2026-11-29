#!/usr/bin/env bash
# Load root .env, then apps/server/.env, when those files exist.
# Variables already in the environment win (dotenvx does not override them).
# Platform deploys (Render, DigitalOcean, Docker) inject env and have no .env
# file; boot must still run.
run_with_env() {
  local args=()
  if [ -f .env ]; then
    args+=(-f .env)
  fi
  if [ -f apps/server/.env ]; then
    args+=(-f apps/server/.env)
  fi
  if [ ${#args[@]} -eq 0 ]; then
    "$@"
  else
    pnpm exec dotenvx run "${args[@]}" -- "$@"
  fi
}
