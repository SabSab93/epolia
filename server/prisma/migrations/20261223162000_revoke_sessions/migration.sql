CREATE FUNCTION admin.revoke_sessions() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM admin.sessions WHERE account_id = NEW.id;
  RETURN NEW;
END
$$;

CREATE TRIGGER revoke_sessions
AFTER UPDATE OF active, password_hash, second_factor ON admin.accounts
FOR EACH ROW
WHEN (NOT NEW.active OR NEW.password_hash <> OLD.password_hash OR NEW.second_factor <> OLD.second_factor)
EXECUTE FUNCTION admin.revoke_sessions();
