CREATE TABLE "Project" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL
);

CREATE TABLE "Environment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "projectId" TEXT NOT NULL REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  CONSTRAINT "Environment_projectId_name_key" UNIQUE ("projectId", "name")
);

CREATE TABLE "ConfigDocument" (
  "environmentId" TEXT NOT NULL PRIMARY KEY REFERENCES "Environment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "data" JSONB NOT NULL,
  "importedHash" TEXT
);
