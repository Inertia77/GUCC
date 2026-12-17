#!/usr/bin/env bash
# Run only against a new PostgreSQL container with no network or mounted host volumes.
set -euo pipefail
cd "$(dirname "$0")"
container="$(docker run --detach --network none --rm --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=gucc_rehearsal postgres:17)"
trap 'docker rm --force "$container" >/dev/null 2>&1 || true' EXIT
ready=false
for attempt in {1..75}; do
  if docker exec "$container" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q -U postgres -d gucc_rehearsal'; then
    ready=true
    break
  fi
  sleep 1
done
test "$ready" = true
docker cp . "$container:/rehearsal"
run_sql() {
  docker exec -e PGOPTIONS='-c gucc.isolated_test=yes' "$container" \
    psql -X -q -U postgres -d gucc_rehearsal -v ON_ERROR_STOP=1 -f "/rehearsal/$1"
}
run_sql restore.sql
run_sql verify.sql
run_sql roles.sql
if run_sql restore.sql >/dev/null 2>&1; then
  echo "Expected non-empty database guard to reject a second install" >&2
  exit 1
fi
run_sql verify.sql
echo "Empty database restored, catalog rechecked and repeated install blocked."
