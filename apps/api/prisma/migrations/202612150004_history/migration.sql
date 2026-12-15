CREATE TYPE "SettingAction" AS ENUM ('Initial', 'Create', 'Update', 'Delete', 'Import', 'Restore');

CREATE TABLE "SettingRevision" (
  "environmentId" TEXT NOT NULL REFERENCES "Environment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "type" "SettingType" NOT NULL,
  "value" JSONB NOT NULL,
  "deleted" BOOLEAN NOT NULL,
  "action" "SettingAction" NOT NULL,
  "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("environmentId", "key", "version")
);

CREATE TABLE "AuditEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "environmentId" TEXT NOT NULL REFERENCES "Environment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "action" "SettingAction" NOT NULL,
  "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuditEvent_environmentId_createdAt_idx" ON "AuditEvent"("environmentId", "createdAt");
CREATE INDEX "AuditEvent_environmentId_action_createdAt_idx" ON "AuditEvent"("environmentId", "action", "createdAt");

INSERT INTO "SettingRevision" ("environmentId", "key", "version", "type", "value", "deleted", "action")
SELECT "environmentId", "key", "version", "type", "value", "deleted", 'Initial'::"SettingAction" FROM "Setting";
