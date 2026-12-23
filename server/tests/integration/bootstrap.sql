-- Disposable test database only. Stop on existing roles or tables.
CREATE ROLE api_runtime LOGIN PASSWORD 'test-api';
CREATE ROLE admin_migrator LOGIN PASSWORD 'test-migrations';
CREATE ROLE admin_runtime LOGIN PASSWORD 'test-admin';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE TABLE public.users (email text PRIMARY KEY, credential text NOT NULL);
GRANT SELECT, UPDATE ON public.users TO api_runtime;
INSERT INTO public.users VALUES ('same@example.invalid', 'public-only');
CREATE SCHEMA admin AUTHORIZATION admin_migrator;
REVOKE ALL ON SCHEMA admin FROM PUBLIC;
GRANT USAGE ON SCHEMA admin TO admin_runtime;
INSERT INTO public.users VALUES ('factor@example.invalid','unchanged');
