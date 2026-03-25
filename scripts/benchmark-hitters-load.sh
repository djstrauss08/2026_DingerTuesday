#!/usr/bin/env bash
# Benchmark hitters BFF paths. Requires Next on :3000. Usage:
#   DATE=2025-07-15 bash scripts/benchmark-hitters-load.sh
set -euo pipefail
DATE="${DATE:-$(date +%F)}"
BASE="${BASE:-http://127.0.0.1:3000}"

json_source() {
  python3 -c "import json,sys; print(json.load(sys.stdin).get('_source','?'))" 2>/dev/null || echo "?"
}

echo "=== Config DATE=$DATE BASE=$BASE ==="

run_curl() {
  local label="$1"
  local url="$2"
  local t
  t=$(curl -sS -o /tmp/bench-hitters.json -w '%{time_total}' "$url" || echo "err")
  local src
  src=$(cat /tmp/bench-hitters.json | json_source)
  local n
  n=$(python3 -c "import json; d=json.load(open('/tmp/bench-hitters.json')); print(len(d.get('hitters',[])))" 2>/dev/null || echo "?")
  echo "$label | ${t}s | _source=$src | hitters=$n"
}

echo "--- A) Cold live (no snapshot read: skip cache layers that apply to row/summary)"
run_curl "noSnapshot+skipCache depth=full no odds" \
  "$BASE/api/hitters?date=$DATE&depth=full&includeOdds=false&skipCache=true&noSnapshot=true"

echo "--- B) Snapshot-first (typical after build; may still be live if no snapshot)"
run_curl "default full no odds" \
  "$BASE/api/hitters?date=$DATE&depth=full&includeOdds=false"

echo "--- C) With synchronous odds on BFF (blocks on odds provider)"
run_curl "full includeOdds=true" \
  "$BASE/api/hitters?date=$DATE&depth=full&includeOdds=true"

echo "--- D) Odds batch only"
t=$(curl -sS -o /tmp/bench-odds.json -w '%{time_total}' \
  "$BASE/api/odds?date=$DATE&eventId=${DATE}-slate&playerIds=660271" || echo "err")
echo "GET /api/odds (1 player) | ${t}s"

echo "=== Done ==="
