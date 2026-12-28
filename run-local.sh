#!/bin/bash
# Local-only development stack. Keep the PostgreSQL socket private to this user.
set -eu
cd "$(dirname "$0")"
export SETS_DIRECTORY=data/sets BIND_ADDRESS=127.0.0.1:18080 INTERNAL_API=http://127.0.0.1:18080
frontend_url=http://127.0.0.1:5173
probe() {
  curl --noproxy '*' -fs --max-time 8 "$1"
}
api_ready() {
  probe "$INTERNAL_API/api/courses/index" | grep -q '"courses":'
}
if probe "$frontend_url/about" | grep -q 'MarbleRunSim'; then
  if api_ready && probe "$frontend_url/api/courses/index" | grep -q '"courses":'; then
    echo "MarbleRunSim is already running at $frontend_url/"
    exit 0
  fi
  echo "MarbleRunSim is open at $frontend_url/ but the API is unavailable. Stop the existing dev server with Ctrl+C and retry." >&2
  exit 1
fi
if lsof -nP -iTCP:5173 -iTCP:18080 -sTCP:LISTEN; then
  echo "A required port is busy. Check the listeners above before starting MarbleRunSim." >&2
  exit 1
fi

state="$PWD/.local"
mkdir -p "$state"
chmod 700 "$state"
export PGHOST="$state" PGDATA="$state/db" PGDATABASE=postgres
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  initdb -D "$PGDATA" --locale=C -E UTF8 --auth-local=trust --auth-host=reject
fi
if ! pg_ctl status >/dev/null; then
  pg_ctl -l "$state/postgres.log" -o "-k '$state' -h ''" start
fi
psql -X -v ON_ERROR_STOP=1 -c 'CREATE TABLE IF NOT EXISTS courses (code text PRIMARY KEY, serialized_bytes bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now())'
export DATABASE_URL="postgres://$(id -un)@localhost/postgres?host=$(python3 -c 'import os,urllib.parse; print(urllib.parse.quote(os.environ["PGHOST"],safe=""))')"
[ -d frontend/node_modules ] || (cd frontend && npm ci)
cargo build --locked -p murmelbahn-web
target/debug/murmelbahn-web &
api=$!
trap 'kill "$api" 2>/dev/null || true' EXIT
for attempt in {1..50}; do
  if ! kill -0 "$api" 2>/dev/null; then
    echo "MarbleRunSim API failed to start." >&2
    exit 1
  fi
  if api_ready; then break; fi
  sleep 0.2
done
if ! api_ready; then
  echo "MarbleRunSim API did not become ready at $INTERNAL_API." >&2
  exit 1
fi
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
