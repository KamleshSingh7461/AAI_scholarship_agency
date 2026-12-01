-- DEMO DATA (temporary): five sample universities with two sample scholarships each, clearly labelled "Demo listing".
-- Run on aci_university. Undo: the block at the bottom (deletes only rows with slug prefix 'demo-').
BEGIN;

WITH u(slug, name, short, city, state, website, est, addr, tagline, description, sports, highlights, facilities) AS (
  VALUES
  ('demo-amity-noida', 'Amity University', 'Amity', 'Noida', 'Uttar Pradesh', 'https://www.amity.edu', 2005,
   'Sector 125, Noida, Uttar Pradesh 201313',
   'Demo listing · Sports scholarships at a leading private university',
   E'Demo listing for showcasing the platform; not a confirmed partnership or offer.\n\nAmity University in Noida is a large private university with programmes in engineering, management, law, sciences and sport sciences, and an active inter-university sports calendar.',
   ARRAY['Athletics','Basketball','Cricket','Football','Badminton','Table Tennis','Volleyball','Shooting'],
   ARRAY['Large multi-sport campus with indoor and outdoor arenas','Sports scholarships alongside full degree programmes','Regular inter-university and national-level participation'],
   ARRAY['Athletics track','Cricket ground','Indoor sports complex','Swimming pool','Gymnasium','Hostels']),
  ('demo-galgotias', 'Galgotias University', 'Galgotias', 'Greater Noida', 'Uttar Pradesh', 'https://www.galgotiasuniversity.edu.in', 2011,
   'Plot No. 2, Sector 17-A, Yamuna Expressway, Greater Noida, Uttar Pradesh 203201',
   'Demo listing · Train and study on the Yamuna Expressway campus',
   E'Demo listing for showcasing the platform; not a confirmed partnership or offer.\n\nGalgotias University in Greater Noida offers undergraduate and postgraduate programmes with dedicated sports facilities and teams across major disciplines.',
   ARRAY['Athletics','Kabaddi','Football','Volleyball','Basketball','Wrestling','Boxing'],
   ARRAY['Dedicated sports department and coaching staff','Teams in inter-university competitions','Hostel and mess on campus'],
   ARRAY['Football ground','Kabaddi and wrestling hall','Basketball courts','Gymnasium','Hostels']),
  ('demo-chandigarh-university', 'Chandigarh University', 'CU', 'Mohali', 'Punjab', 'https://www.cuchd.in', 2012,
   'NH-05, Chandigarh–Ludhiana Highway, Gharuan, Mohali, Punjab 140413',
   'Demo listing · A sports-first campus in Punjab',
   E'Demo listing for showcasing the platform; not a confirmed partnership or offer.\n\nChandigarh University near Mohali is a private university known for its sports culture, with athletes competing at university and national level across many sports.',
   ARRAY['Athletics','Hockey','Wrestling','Boxing','Kabaddi','Football','Cricket','Archery','Judo','Weightlifting'],
   ARRAY['Strong record in inter-university championships','High-performance training facilities','Scholarships for medal-winning athletes'],
   ARRAY['Synthetic athletics track','Hockey turf','Wrestling and boxing arenas','Indoor stadium','Swimming pool','Hostels']),
  ('demo-rntu-bhopal', 'Rabindranath Tagore University', 'RNTU', 'Bhopal', 'Madhya Pradesh', 'https://www.rntu.ac.in', 2010,
   'Village Mendua, Post Bhojpur, Raisen District, near Bhopal, Madhya Pradesh 464993',
   'Demo listing · Study and compete in central India',
   E'Demo listing for showcasing the platform; not a confirmed partnership or offer.\n\nRabindranath Tagore University near Bhopal offers programmes in engineering, sciences, humanities, management and physical education, with sports facilities on its campus.',
   ARRAY['Athletics','Kabaddi','Kho Kho','Volleyball','Cricket','Badminton'],
   ARRAY['Physical education programmes','Campus teams across traditional and modern sports','Affordable fees and hostels'],
   ARRAY['Sports ground','Volleyball and badminton courts','Gymnasium','Hostels']),
  ('demo-sage-indore', 'SAGE University', 'SAGE', 'Indore', 'Madhya Pradesh', 'https://www.sageuniversity.in', 2017,
   'Kailod Kartal, Rau–Bypass Road, Indore, Madhya Pradesh 452020',
   'Demo listing · Modern campus in Indore',
   E'Demo listing for showcasing the platform; not a confirmed partnership or offer.\n\nSAGE University in Indore is a private university with programmes across engineering, management, sciences and design, and growing sports teams.',
   ARRAY['Athletics','Basketball','Football','Table Tennis','Chess','Badminton'],
   ARRAY['New campus with modern facilities','Growing university sports teams','Industry-linked degree programmes'],
   ARRAY['Basketball court','Football ground','Indoor games hall','Gymnasium','Hostels'])
)
INSERT INTO universities (id, slug, name, "shortName", city, state, country, website, "establishedYear", address, tagline, description,
                          accreditations, "sportsOffered", highlights, facilities, featured, status, "updatedAt")
SELECT gen_random_uuid(), slug, name, short, city, state, 'India', website, est, addr, tagline, description,
       'UGC-recognised private university (demo listing)', sports, highlights, facilities, false, 'ACTIVE', now()
FROM u
ON CONFLICT (slug) DO NOTHING;

WITH p(uslug, code, slug, name, years, tuition_full, cover_bps, room, food, seats, closes, sports, courses, coverage) AS (
  VALUES
  ('demo-amity-noida', 'DEMO-AMITY-4Y-01', 'demo-amity-sports-excellence-4-year', 'Amity Sports Excellence Scholarship (4-Year)', 4, 30000000, 5000, 0, 0, 12, '2027-03-15', ARRAY['Athletics','Basketball','Cricket','Football','Shooting'], ARRAY['B.Tech','BBA','B.Sc'], 'PARTIAL'),
  ('demo-amity-noida', 'DEMO-AMITY-3Y-02', 'demo-amity-champions-3-year', 'Amity Champions Scholarship (3-Year)', 3, 22000000, 10000, 9000000, 0, 4, '2027-02-28', ARRAY['Athletics','Badminton','Table Tennis','Shooting'], ARRAY['BBA','B.Com','BA'], 'FULL'),
  ('demo-galgotias', 'DEMO-GU-4Y-01', 'demo-galgotias-sports-merit-4-year', 'Galgotias Sports Merit Scholarship (4-Year)', 4, 18000000, 5000, 0, 0, 15, '2027-03-31', ARRAY['Athletics','Kabaddi','Football','Volleyball','Wrestling'], ARRAY['B.Tech','BBA'], 'PARTIAL'),
  ('demo-galgotias', 'DEMO-GU-3Y-02', 'demo-galgotias-elite-3-year', 'Galgotias Elite Athlete Scholarship (3-Year)', 3, 15000000, 10000, 8000000, 0, 5, '2027-02-15', ARRAY['Kabaddi','Wrestling','Boxing'], ARRAY['BBA','B.Com'], 'FULL'),
  ('demo-chandigarh-university', 'DEMO-CU-4Y-01', 'demo-cu-sports-scholarship-4-year', 'CU Sports Scholarship (4-Year)', 4, 24000000, 7500, 0, 0, 20, '2027-03-31', ARRAY['Athletics','Hockey','Wrestling','Boxing','Kabaddi','Archery','Judo'], ARRAY['B.Tech','BBA','B.Sc'], 'PARTIAL'),
  ('demo-chandigarh-university', 'DEMO-CU-4Y-02', 'demo-cu-medal-winner-4-year', 'CU Medal Winner Scholarship (4-Year)', 4, 24000000, 10000, 12000000, 6000000, 6, '2027-01-31', ARRAY['Athletics','Hockey','Wrestling','Weightlifting'], ARRAY['B.Tech','BBA'], 'FULL'),
  ('demo-rntu-bhopal', 'DEMO-RNTU-3Y-01', 'demo-rntu-sports-talent-3-year', 'RNTU Sports Talent Scholarship (3-Year)', 3, 8000000, 5000, 0, 0, 25, '2027-03-31', ARRAY['Athletics','Kabaddi','Kho Kho','Volleyball'], ARRAY['BPEd','BA','B.Sc'], 'PARTIAL'),
  ('demo-rntu-bhopal', 'DEMO-RNTU-3Y-02', 'demo-rntu-state-medallist-3-year', 'RNTU State Medallist Scholarship (3-Year)', 3, 8000000, 10000, 4000000, 0, 8, '2027-02-28', ARRAY['Athletics','Kabaddi','Kho Kho'], ARRAY['BPEd','BA'], 'FULL'),
  ('demo-sage-indore', 'DEMO-SAGE-4Y-01', 'demo-sage-sports-scholarship-4-year', 'SAGE Sports Scholarship (4-Year)', 4, 12000000, 5000, 0, 0, 15, '2027-03-31', ARRAY['Athletics','Basketball','Football','Table Tennis'], ARRAY['B.Tech','BBA','B.Des'], 'PARTIAL'),
  ('demo-sage-indore', 'DEMO-SAGE-3Y-02', 'demo-sage-chess-and-indoor-3-year', 'SAGE Chess & Indoor Sports Scholarship (3-Year)', 3, 10000000, 7500, 0, 0, 6, '2027-02-28', ARRAY['Chess','Table Tennis','Badminton'], ARRAY['BBA','BCA'], 'PARTIAL')
)
INSERT INTO scholarship_programs (id, "universityId", code, slug, name, description, "scholarshipType", "coverageType", "durationYears", "academicYear",
  "intakeDate", "applicationOpensAt", "applicationClosesAt", "eligibleSports", "eligibilityCriteria", "minAge", "maxAge", courses,
  "tuitionFullPerYear", "tuitionCoverageBps", "tuitionPerYear", "roomPerYear", "foodPerYear", "seatsTotal", status, "publishedAt", "updatedAt")
SELECT gen_random_uuid(), u.id, p.code, p.slug, p.name,
       'Demo listing for showcasing the platform; not a confirmed offer. Sports scholarship for athletes with state, national or university-level results.',
       'ATHLETIC', p.coverage, p.years, '2026-27', DATE '2026-07-15', now(), (p.closes || ' 23:59:59+05:30')::timestamptz, p.sports,
       'State, national or inter-university level participation or medals in the listed sports.', 16, 25, p.courses,
       p.tuition_full::bigint, p.cover_bps, p.tuition_full::bigint * p.cover_bps / 10000, p.room::bigint, p.food::bigint, p.seats, 'PUBLISHED', now(), now()
FROM p JOIN universities u ON u.slug = p.uslug
ON CONFLICT (slug) DO NOTHING;

SELECT u.slug, u.status, count(s.id) AS programmes FROM universities u LEFT JOIN scholarship_programs s ON s."universityId" = u.id
WHERE u.slug LIKE 'demo-%' GROUP BY u.slug, u.status ORDER BY u.slug;
COMMIT;

-- UNDO (run when flushing the demo data):
-- BEGIN;
-- DELETE FROM scholarship_programs WHERE slug LIKE 'demo-%';
-- DELETE FROM universities WHERE slug LIKE 'demo-%';
-- COMMIT;

-- Images (added 2026-12-01): our own monogram logos and cover art (not the universities' real logos), stored as
-- UNIVERSITY_MEDIA documents in aci_document and linked via logoUrl/coverImageUrl. To remove them as well, in aci_document:
-- DELETE FROM documents WHERE category = 'UNIVERSITY_MEDIA' AND "fileName" LIKE 'demo-%';
-- Later the same day, at the owner's request, real images from Wikipedia / Wikimedia Commons replaced the artwork where
-- available (files named demo-*-wiki-*): Amity logo (Wikipedia, fair use) + campus (public domain); Galgotias campus
-- (CC BY-SA 3.0); Chandigarh University seal (CC BY-SA 4.0) + campus (CC BY-SA 4.0); RNTU campus (Commons).
-- CC BY-SA images need credit to their Commons authors if kept beyond the demo. SAGE keeps the monogram artwork.
-- SAGE logo + campus photo and RNTU logo were then taken from their official websites (sageuniversity.in, rntu.ac.in)
-- at the owner's request (files demo-*-site-*). These are the universities' own copyrighted/trademarked images:
-- remove them with the demo flush unless the university gives permission.
-- Galgotias logo also taken from galgotiasuniversity.edu.in (file demo-galgotias-site-logo.png), same caveat.
