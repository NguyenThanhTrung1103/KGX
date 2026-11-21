#!/bin/sh
set -eu

# Initialize ephemeral local D1 database with canonical schema if not yet applied
npx --no-install wrangler d1 execute kgx-lab-db --local --file=docs/contracts/schema.sqlite.sql -c docker/security-lab/wrangler.lab.toml

exec npx --no-install wrangler dev --local --ip 0.0.0.0 --port 8787 -c docker/security-lab/wrangler.lab.toml
