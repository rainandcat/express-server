CREATE TYPE "SettingType" AS ENUM ('String', 'Number', 'Boolean', 'JSON');

CREATE TABLE "Setting" (
  "environmentId" TEXT NOT NULL REFERENCES "Environment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL,
  "type" "SettingType" NOT NULL,
  "value" JSONB NOT NULL,
  "displayValue" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "deleted" BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY ("environmentId", "key")
);
CREATE INDEX "Setting_environmentId_deleted_key_idx" ON "Setting"("environmentId", "deleted", "key");

WITH RECURSIVE nodes(env, key, value) AS (
  SELECT "environmentId", '', "data" FROM "ConfigDocument"
  UNION ALL
  SELECT n.env,
    CASE WHEN c.idx IS NOT NULL THEN n.key || '[' || (c.idx - 1)::text || ']'
         WHEN n.key = '' THEN c.name ELSE n.key || '.' || c.name END,
    c.value
  FROM nodes n CROSS JOIN LATERAL (
    SELECT name, value, NULL::bigint AS idx
    FROM jsonb_each(CASE WHEN jsonb_typeof(n.value)='object' THEN n.value ELSE '{}'::jsonb END) AS o(name,value)
    UNION ALL
    SELECT NULL::text, value, idx
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(n.value)='array' THEN n.value ELSE '[]'::jsonb END) WITH ORDINALITY AS a(value,idx)
  ) c
)
INSERT INTO "Setting" ("environmentId", "key", "type", "value", "displayValue")
SELECT env, key, CASE jsonb_typeof(value) WHEN 'string' THEN 'String'::"SettingType" ELSE 'Number'::"SettingType" END,
  value, value #>> '{}'
FROM nodes WHERE key <> '' AND jsonb_typeof(value) IN ('string','number');
