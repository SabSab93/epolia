#!/usr/bin/env bash
set -euo pipefail
[[ $# == 0 ]] || exit 2

cd "$(dirname "$0")/../.."
# Never reuse a running database, a .env file or the caller's connection settings.
env -i PATH="$PATH" bash -eu -o pipefail <<'REHEARSAL'
back="$(cd ../../epolia-back && pwd)"
test -f "$back/dist/app.js" || { echo "Build epolia-back first" >&2; exit 1; }

work="$(mktemp -d /tmp/epolia-cutover.XXXXXXXX)"
export HOME="$work" NODE_ENV=test DOTENV_CONFIG_PATH=/dev/null
export npm_config_offline=true CHECKPOINT_DISABLE=1
cleanup() {
  if [[ -f "$work/data/postmaster.pid" ]]; then
    pg_ctl -D "$work/data" -m fast -w stop || return 1
  fi
  rm -rf "$work"
}
trap cleanup EXIT
port="$(node -e "const s = require('node:net').createServer()
  s.listen(0, '127.0.0.1', () => { console.log(s.address().port); s.close() })")"
printf '%s\n' only-in-tests > "$work/password"
initdb -D "$work/data" -U postgres --pwfile="$work/password" \
  --auth-host=scram-sha-256 --auth-local=trust --encoding=UTF8 --locale=C > "$work/init.log"
pg_ctl -D "$work/data" -l "$work/server.log" -w \
  -o "-h 127.0.0.1 -p $port -k $work" start

export PGHOST=127.0.0.1 PGPORT="$port" PGUSER=postgres PGPASSWORD=only-in-tests
export TEST_PG_PORT="$port" BACK_ROOT="$back"
createdb epolia_admin_test
bash tests/integration/database.sh --setup-only
createdb epolia_records_test
url="postgresql://postgres:only-in-tests@127.0.0.1:$port/epolia_records_test"
(
  cd "$back"
  DIRECT_URL="$url" node_modules/.bin/prisma migrate deploy
  psql -X -v ON_ERROR_STOP=1 -d epolia_records_test -1 \
    -c 'GRANT SELECT ON users, user_roles, user_profiles, student_profiles, student_educations,
        student_verifications, student_verification_object_cleanup TO api_runtime;
        GRANT SELECT ON non_cesu_service_candidates TO api_runtime;
        GRANT INSERT, SELECT, UPDATE ON student_specialty_suggestions TO api_runtime;
        GRANT UPDATE ON users, student_profiles, student_verifications TO api_runtime;
        GRANT INSERT, UPDATE ON student_verification_object_cleanup TO api_runtime;' \
    -f prisma/staged/student_record_actions/migration.sql \
    -f prisma/staged/student_suggestion_actions/migration.sql
)
export DATABASE_URL="$url"
export ADMIN_DATABASE_URL="postgresql://admin_runtime:test-admin@127.0.0.1:$port/epolia_admin_test?schema=admin"
export ADMIN_MIGRATION_URL="postgresql://admin_migrator:test-migrations@127.0.0.1:$port/epolia_admin_test?schema=admin"
node --test tests/cutover/rehearsal.ts
REHEARSAL
