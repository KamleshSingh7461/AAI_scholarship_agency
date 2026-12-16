-- Partner universities and their Scholarship Transfer Letters, from the MOU list supplied on 2026-12-16.
-- Run on aci_university. Safe to run twice: existing universities (matched by name) and letters (matched by date) are skipped.
-- New universities go in as INACTIVE (staff portal only). ACTIVE ones show on the public site and in its partner count.
--
-- Left out: the list's last row (Vinayaka Mission Research Foundation, date cut off after "02").
-- To check: "School of Arts and Science" looks like an incomplete name, so keep it INACTIVE until confirmed.
-- effectiveDate is required, so it is set to the date of agreement. Term and expiry were not supplied.
BEGIN;

CREATE TEMP TABLE mou_list (name text PRIMARY KEY, dates text[] NOT NULL) ON COMMIT DROP;
INSERT INTO mou_list (name, dates) VALUES
  ('Aarupadai Veedu Institute of Technology', '{20/11/2025}'),
  ('Aditya University', '{19/05/2026,03/01/2026}'),
  ('Agni College of Technology', '{19/05/2026,21/11/2025}'),
  ('Agurchand Manmull Jain College', '{20/11/2025}'),
  ('Alpha College of Engineering', '{19/05/2026,22/11/2025}'),
  ('Anand Institute of Higher Technology', '{19/11/2025}'),
  ('Anjaneya University', '{26/07/2025}'),
  ('Avinashlingam University', '{19/05/2026,16/09/2025,04/06/2025}'),
  ('Baddi University of Emerging Sciences and Technology', '{18/11/2025}'),
  ('Bharath Institute of Higher Education and Research', '{02/01/2025}'),
  ('Chettinad Academy of Research and Education', '{30/09/2025}'),
  ('Christ University', '{02/01/2025}'),
  ('Dhanalakshmi Srinivasan University', '{03/01/2026}'),
  ('Dr. M.G.R. Educational and Research Institute', '{19/05/2026,02/01/2025}'),
  ('FS University', '{09/02/2026}'),
  ('IES University', '{08/05/2026,11/04/2025}'),
  ('Jeppiaar University', '{24/04/2025}'),
  ('JNCT Professional University', '{22/07/2025}'),
  ('Joy University', '{27/01/2026,13/09/2025,02/06/2025}'),
  ('Kalasilingam University', '{19/05/2026,16/09/2025,04/06/2025}'),
  ('Karpagam University', '{19/05/2026,16/09/2025,03/06/2025}'),
  ('Karunya University', '{03/06/2025}'),
  ('Kings College of Engineering', '{25/11/2025}'),
  ('Koneru Lakshmaiah Education Foundation', '{03/12/2025}'),
  ('LNCT Group', '{11/04/2025}'),
  ('LNCT University', '{18/07/2025}'),
  ('Meenakshi Academy of Higher Education & Research (MAHER)', '{19/05/2026,02/01/2025}'),
  ('National Sanskrit University', '{19/05/2026,02/01/2025}'),
  ('New Prince Shri Bhavani College of Engineering and Technology', '{19/05/2026,20/11/2025}'),
  ('Ponnaiyah Ramajayam Institute of Science & Technology', '{13/09/2025,28/04/2025}'),
  ('SAI University', '{19/05/2026,19/09/2025,18/06/2025}'),
  ('Sastra Deemed University', '{03/01/2026}'),
  ('Saveetha Institute of Medical, Dental & Technical Sciences', '{19/05/2026,02/01/2025}'),
  ('School of Arts and Science', '{20/11/2025}'),
  ('Shri Khushal Das University', '{04/10/2025}'),
  ('Sri Chandrasekharendra Saraswathi Viswa Mahavidyalaya (SCSVMV)', '{19/05/2026,19/09/2025}'),
  ('SRM Institute of Science and Technology', '{04/04/2025,25/06/2025,12/09/2025}'),
  ('St. Peter''s Institute of Higher Education and Research', '{03/01/2026}'),
  ('Tagore Engineering College', '{19/11/2025}'),
  ('Takshashila University', '{15/09/2025,02/06/2025}'),
  ('Thangavelu Engineering College', '{19/05/2026,22/11/2025}'),
  ('The University of Science and Technology, Meghalaya (USTM)', '{20/01/2026}'),
  ('Vels Institute of Science, Technology & Advanced Studies', '{25/04/2025}'),
  ('VelTech University', '{20/06/2025,13/09/2025}'),
  ('Vinayaka Mission Research Foundation', '{12/09/2025}');

-- Slug follows slugify() in program.service.ts, with apostrophes dropped first.
WITH added AS (
  INSERT INTO universities (id, name, slug, status, "updatedAt")
  SELECT gen_random_uuid(), m.name,
         left(trim(BOTH '-' FROM regexp_replace(lower(replace(m.name, '''', '')), '[^a-z0-9]+', '-', 'g')), 80),
         'INACTIVE', now()
  FROM mou_list m
  WHERE NOT EXISTS (SELECT 1 FROM universities u WHERE lower(u.name) = lower(m.name))
  RETURNING *
)
INSERT INTO audit_logs (id, actor_role, action, entity_type, entity_id, after)
SELECT gen_random_uuid(), 'SYSTEM', 'university.create', 'University', id::text, to_jsonb(added) FROM added;

WITH added AS (
  INSERT INTO partnership_agreements (id, "universityId", type, title, "signedDate", "effectiveDate", notes, "updatedAt")
  SELECT gen_random_uuid(), u.id, 'SCHOLARSHIP_TRANSFER', 'Scholarship Transfer Letter', d.signed, d.signed,
         'Signing company: ACI. Imported from the MOU list, 2026-12-16.', now()
  FROM mou_list m
  JOIN universities u ON lower(u.name) = lower(m.name)
  CROSS JOIN LATERAL (SELECT to_date(x, 'DD/MM/YYYY') AS signed FROM unnest(m.dates) x) d
  WHERE NOT EXISTS (
    SELECT 1 FROM partnership_agreements a
    WHERE a."universityId" = u.id AND a.type = 'SCHOLARSHIP_TRANSFER' AND a."signedDate" = d.signed
  )
  RETURNING *
)
INSERT INTO audit_logs (id, actor_role, action, entity_type, entity_id, after)
SELECT gen_random_uuid(), 'SYSTEM', 'agreement.create', 'PartnershipAgreement', id::text, to_jsonb(added) FROM added;

COMMIT;
