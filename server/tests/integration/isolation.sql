SET ROLE admin_migrator;
INSERT INTO admin.accounts (id, email, password_hash, second_factor)
VALUES (gen_random_uuid(), 'same@example.invalid', 'internal-only', 'fixture');
SET ROLE admin_runtime;
DO $$
BEGIN
  BEGIN
    PERFORM * FROM public.users;
    RAISE EXCEPTION 'Business data was readable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.users SET credential = 'unexpected';
    RAISE EXCEPTION 'Business data was writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF has_schema_privilege('admin', 'CREATE') OR
     has_table_privilege('admin.accounts','DELETE') OR
     has_column_privilege('admin.accounts','password_hash','UPDATE') THEN
    RAISE EXCEPTION 'Runtime permissions too broad';
  END IF;
END $$;
SET ROLE api_runtime;
DO $$
BEGIN
  BEGIN
    PERFORM * FROM admin.accounts;
    RAISE EXCEPTION 'Admin data was readable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF has_schema_privilege('admin', 'USAGE') THEN
    RAISE EXCEPTION 'Public role can use admin schema';
  END IF;
END $$;
