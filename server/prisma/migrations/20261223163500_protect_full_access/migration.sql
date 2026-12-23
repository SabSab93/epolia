-- Deactivation and grant edits must agree on the last active administrator.
CREATE FUNCTION admin.check_deactivation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  LOCK TABLE admin.permissions IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (
    SELECT 1 FROM admin.permissions WHERE account_id = OLD.id AND permission = 'FULL'
  ) AND NOT EXISTS (
    SELECT 1 FROM admin.accounts a JOIN admin.permissions p ON p.account_id = a.id
    WHERE a.active AND a.id <> OLD.id AND p.permission = 'FULL'
  ) THEN
    RAISE EXCEPTION 'LAST_FULL_ACCESS';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER check_deactivation
BEFORE UPDATE OF active ON admin.accounts
FOR EACH ROW WHEN (OLD.active AND NOT NEW.active)
EXECUTE FUNCTION admin.check_deactivation();
