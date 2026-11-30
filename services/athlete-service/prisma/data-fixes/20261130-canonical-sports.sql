-- One-off data fix (athlete-service database): rewrite athletes' stored primary sport to the shared
-- catalogue names in @aci/contracts (packages/contracts/src/sports.ts), e.g. "Swimming" -> "Aquatics (...)",
-- "Kho-Kho" -> "Kho Kho". Not a Prisma migration: run it by hand, once, after the code is deployed.
-- Eligibility already tolerates the old names, so this is clean-up (admin lists, filters, stats), not a fix
-- athletes are waiting on. Only rows whose sport is a known sport under another spelling change; "Other" and
-- anything unknown are left alone. Changed rows are copied to sports_profiles_sport_backup_20261130 first.
-- The name map below is generated from @aci/contracts (SPORTS + SPORT_ALIASES); the key expression mirrors
-- normaliseSportName(): lower case, "&" -> " and ", runs of anything but a-z/0-9 -> one space, trimmed.
--
-- Step 1, preview (read-only):  run only the part up to the END-OF-PREVIEW line, e.g.
--   head -n "$(grep -n "^-- end preview$" FILE | cut -d: -f1)" FILE | psql ... -d aci_athlete
-- Step 2, apply:                run the BEGIN ... COMMIT block.
-- Undo:                         see the bottom of this file.

CREATE TEMP TABLE sport_map (key text PRIMARY KEY, canonical text NOT NULL);
INSERT INTO sport_map (key, canonical) VALUES
  ('aquatics swimming diving and water polo', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('archery', 'Archery'),
  ('athletics', 'Athletics'),
  ('badminton', 'Badminton'),
  ('baseball', 'Baseball'),
  ('basketball', 'Basketball'),
  ('boxing', 'Boxing'),
  ('canoeing and kayaking', 'Canoeing & Kayaking'),
  ('chess', 'Chess'),
  ('cricket', 'Cricket'),
  ('cycling', 'Cycling'),
  ('fencing', 'Fencing'),
  ('football', 'Football'),
  ('gymnastics', 'Gymnastics'),
  ('handball', 'Handball'),
  ('hockey', 'Hockey'),
  ('judo', 'Judo'),
  ('kabaddi', 'Kabaddi'),
  ('karate', 'Karate'),
  ('kho kho', 'Kho Kho'),
  ('kickboxing', 'Kickboxing'),
  ('netball', 'Netball'),
  ('rowing', 'Rowing'),
  ('rugby', 'Rugby'),
  ('shooting', 'Shooting'),
  ('table tennis', 'Table Tennis'),
  ('taekwondo', 'Taekwondo'),
  ('tennis', 'Tennis'),
  ('volleyball', 'Volleyball'),
  ('weightlifting', 'Weightlifting'),
  ('wrestling', 'Wrestling'),
  ('wushu', 'Wushu'),
  ('swimming', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('swim', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('diving', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('water polo', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('waterpolo', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('aquatics', 'Aquatics (Swimming, Diving and Water Polo)'),
  ('khokho', 'Kho Kho'),
  ('canoeing', 'Canoeing & Kayaking'),
  ('kayaking', 'Canoeing & Kayaking'),
  ('canoe', 'Canoeing & Kayaking'),
  ('kayak', 'Canoeing & Kayaking'),
  ('canoe kayak', 'Canoeing & Kayaking'),
  ('canoeing kayaking', 'Canoeing & Kayaking'),
  ('canoe and kayak', 'Canoeing & Kayaking'),
  ('track and field', 'Athletics'),
  ('weight lifting', 'Weightlifting'),
  ('tt', 'Table Tennis'),
  ('ping pong', 'Table Tennis'),
  ('field hockey', 'Hockey'),
  ('soccer', 'Football'),
  ('taekwon do', 'Taekwondo'),
  ('kick boxing', 'Kickboxing'),
  ('lawn tennis', 'Tennis'),
  ('rifle shooting', 'Shooting'),
  ('pistol shooting', 'Shooting'),
  ('gymnastic', 'Gymnastics');

SELECT sp."primarySport" AS stored, m.canonical AS becomes, count(*) AS athletes
FROM sports_profiles sp
JOIN sport_map m ON m.key = btrim(regexp_replace(replace(lower(sp."primarySport"), '&', ' and '), '[^a-z0-9]+', ' ', 'g'))
WHERE sp."primarySport" <> m.canonical
GROUP BY 1, 2
ORDER BY 3 DESC;
-- end preview

BEGIN;
CREATE TABLE sports_profiles_sport_backup_20261130 AS
  SELECT sp.id, sp."primarySport", now() AS backed_up_at
  FROM sports_profiles sp
  JOIN sport_map m ON m.key = btrim(regexp_replace(replace(lower(sp."primarySport"), '&', ' and '), '[^a-z0-9]+', ' ', 'g'))
  WHERE sp."primarySport" <> m.canonical;

UPDATE sports_profiles sp
SET "primarySport" = m.canonical
FROM sport_map m
WHERE m.key = btrim(regexp_replace(replace(lower(sp."primarySport"), '&', ' and '), '[^a-z0-9]+', ' ', 'g'))
  AND sp."primarySport" <> m.canonical;

SELECT count(*) AS backed_up FROM sports_profiles_sport_backup_20261130;
COMMIT;

-- Undo (only if needed):
-- UPDATE sports_profiles sp SET "primarySport" = b."primarySport"
--   FROM sports_profiles_sport_backup_20261130 b WHERE b.id = sp.id;
-- Drop the backup table once you are happy:
-- DROP TABLE sports_profiles_sport_backup_20261130;
