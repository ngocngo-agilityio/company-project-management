-- Hand-written: no two projects (archived ones included) share a name. Two names are the same when they match
-- after lowercasing, trimming and collapsing runs of spaces, like `normalizeProjectName` in @board/shared.
-- Prisma cannot express an index on an expression, so it is written here.

-- Stops with a clear message, and changes nothing, when projects already share a name. Rename them first.
DO $$
DECLARE
  clash text;
BEGIN
  SELECT lower(btrim(regexp_replace("name", '\s+', ' ', 'g')))
    INTO clash
    FROM "project"
   GROUP BY 1
  HAVING count(*) > 1
   LIMIT 1;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION 'Rename the projects that share a name before this migration. Example: "%"', clash;
  END IF;
END $$;

CREATE UNIQUE INDEX "project_name_normalized_key" ON "project"(lower(btrim(regexp_replace("name", '\s+', ' ', 'g'))));
