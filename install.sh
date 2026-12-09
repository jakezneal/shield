#!/bin/sh
# shield installer: install, update or remove shield in a project.
#
# The clone's POSIX sh wrapper. The installer itself is TypeScript in src/, run
# here by Node 22.18 or later with no build step. Run it from a local clone of the
# shield repository, after `pnpm install` there:
#   ./install.sh --project /path/to/project
# The npm package's entry is src/cli.ts instead, built into dist/ when packed.
#
# See src/install.ts for the safety rules it keeps.

set -eu

SRC_DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(process.features.typescript ? 0 : 1)' >/dev/null 2>&1; then
  printf "error: shield's installer needs Node.js 22.18 or later\n" >&2
  exit 1
fi
if [ ! -d "$SRC_DIR/node_modules/zod" ]; then
  printf 'error: run pnpm install in %s first\n' "$SRC_DIR" >&2
  exit 1
fi

exec node --disable-warning=ExperimentalWarning "$SRC_DIR/src/main.js" "$@"
