#!/usr/bin/env bash
set -euo pipefail

# Run only against a fresh local PostgreSQL test service.
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE
export PGHOST=127.0.0.1 PGPORT="${TEST_PG_PORT:?}" PGDATABASE=epolia_admin_test
export PGUSER=postgres PGPASSWORD=only-in-tests
export ADMIN_MIGRATION_URL="postgresql://admin_migrator:test-migrations@$PGHOST:$PGPORT/$PGDATABASE?schema=admin"
export ADMIN_DATABASE_URL="postgresql://admin_runtime:test-admin@$PGHOST:$PGPORT/$PGDATABASE?schema=admin"
psql -X -v ON_ERROR_STOP=1 -1 -f tests/integration/bootstrap.sql
npm run prisma:migrate
if [[ ${1:-} == --setup-only ]]; then exit 0; fi
node tests/integration/first-account.ts
psql -X -v ON_ERROR_STOP=1 -1 -f tests/integration/isolation.sql
npm run prisma:migrate
test "$(psql -XAt -c "SELECT count(*) FROM admin.accounts WHERE password_hash = 'internal-only'")" = 1
test "$(psql -XAt -c "SELECT count(*) FROM public.users WHERE credential = 'public-only'")" = 1
node --test --test-concurrency=1 tests/integration/*.spec.ts
test "$(psql -XAt -c "SELECT count(*) FROM public.users WHERE credential = 'public-only'")" = 1
test "$(psql -XAt -c "SELECT count(*) FROM public.users WHERE email = 'factor@example.invalid' AND credential = 'unchanged'")" = 1
