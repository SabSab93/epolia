BEGIN;
ALTER TABLE admin.accounts
  ADD COLUMN first_name varchar(80),
  ADD COLUMN last_name varchar(80);

CREATE TABLE admin.invitations (
  id uuid PRIMARY KEY,
  email varchar(254) UNIQUE NOT NULL,
  first_name varchar(80) NOT NULL,
  last_name varchar(80) NOT NULL,
  permissions admin."Permission"[] NOT NULL,
  token_hash char(64) UNIQUE NOT NULL,
  expires_at timestamptz(3) NOT NULL
);
GRANT SELECT, INSERT, DELETE ON admin.invitations TO admin_runtime;
GRANT UPDATE (id, token_hash, expires_at) ON admin.invitations TO admin_runtime;

-- Only an outstanding invitation can create a runtime account.
-- The caller cannot supply a different identity or set of permissions.
CREATE FUNCTION admin.activate_invitation(
  digest text, account_id uuid, password_hash text, factor text, step integer
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  invitation admin.invitations%ROWTYPE;
BEGIN
  SELECT * INTO invitation FROM admin.invitations
    WHERE token_hash = digest FOR UPDATE;
  IF NOT FOUND OR invitation.expires_at <= clock_timestamp() THEN
    RETURN false;
  END IF;

  INSERT INTO admin.accounts (id, email, first_name, last_name, password_hash, second_factor, last_step)
    VALUES (account_id, invitation.email, invitation.first_name, invitation.last_name, password_hash, factor, step)
    ON CONFLICT (email) DO NOTHING;
  IF NOT FOUND THEN
    DELETE FROM admin.invitations WHERE id = invitation.id;
    RETURN false;
  END IF;
  INSERT INTO admin.permissions (account_id, permission)
    SELECT account_id, unnest(invitation.permissions);
  DELETE FROM admin.invitations WHERE id = invitation.id;
  RETURN true;
END
$$;
REVOKE ALL ON FUNCTION admin.activate_invitation(text, uuid, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin.activate_invitation(text, uuid, text, text, integer) TO admin_runtime;
COMMIT;
