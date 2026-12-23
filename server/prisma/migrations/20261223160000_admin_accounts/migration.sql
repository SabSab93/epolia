BEGIN;

CREATE TYPE "admin"."Permission" AS ENUM ('PROJECT', 'MARKETING', 'STUDENT_RECORDS', 'SERVICES', 'REPORTS', 'FULL');

-- CreateTable
CREATE TABLE "admin"."accounts" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "second_factor" TEXT NOT NULL,
    "last_step" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin"."permissions" (
    "account_id" UUID NOT NULL,
    "permission" "admin"."Permission" NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("account_id","permission")
);

-- CreateTable
CREATE TABLE "admin"."sessions" (
    "token_hash" CHAR(64) NOT NULL,
    "account_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_email_key" ON "admin"."accounts"("email");

-- CreateIndex
CREATE INDEX "sessions_account_id_idx" ON "admin"."sessions"("account_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "admin"."sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "admin"."permissions" ADD CONSTRAINT "permissions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "admin"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin"."sessions" ADD CONSTRAINT "sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "admin"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE admin.accounts ADD CONSTRAINT normalized_email CHECK (email = lower(btrim(email)) AND email <> '');
GRANT SELECT, UPDATE (last_step) ON admin.accounts TO admin_runtime;
GRANT SELECT, INSERT, DELETE ON admin.permissions, admin.sessions TO admin_runtime;
COMMIT;
