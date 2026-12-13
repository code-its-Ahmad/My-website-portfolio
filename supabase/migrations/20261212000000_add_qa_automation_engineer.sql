-- Adds "QA Automation Engineer" to the live portfolio: profile title, six
-- skills, a service offering, and a chatbot knowledge entry.
--
-- Guarded by the profile singleton existing. On a brand-new database this
-- migration does nothing, so `seed-portfolio` can import data.json (which
-- already contains the same rows) without the tables looking "already full".

-- 1. Profile title -----------------------------------------------------------
UPDATE public.profile
SET titles = array_append(COALESCE(titles, ARRAY[]::text[]), 'QA Automation Engineer')
WHERE id = 1
  AND NOT ('QA Automation Engineer' = ANY(COALESCE(titles, ARRAY[]::text[])));

-- 2. QA skills ---------------------------------------------------------------
WITH qa_skills (
  name,
  category,
  level,
  percentage,
  icon,
  color,
  featured,
  years_experience
) AS (
  VALUES
    ('QA Automation Engineering', 'QA Automation', 'Expert', 92, '🧪', 'from-lime-400 to-emerald-600', true, '3+ yrs'),
    ('Playwright & Cypress E2E', 'QA Automation', 'Expert', 93, '🎭', 'from-emerald-400 to-teal-600', true, '3+ yrs'),
    ('Mobile App Testing (Appium)', 'QA Automation', 'Advanced', 88, '📱', 'from-cyan-400 to-blue-600', true, '2+ yrs'),
    ('API Testing (Pytest / Postman)', 'QA Automation', 'Expert', 90, '🔌', 'from-sky-400 to-indigo-600', true, '3+ yrs'),
    ('Performance Testing (k6)', 'QA Automation', 'Advanced', 84, '⚡', 'from-amber-400 to-orange-600', false, '2+ yrs'),
    ('CI/CD Quality Gates', 'QA Automation', 'Advanced', 89, '🔁', 'from-purple-400 to-indigo-600', true, '2+ yrs')
)
INSERT INTO public.skills (
  name,
  category,
  level,
  percentage,
  icon,
  color,
  featured,
  years_experience,
  order_index
)
SELECT
  qa_skills.name,
  qa_skills.category,
  qa_skills.level,
  qa_skills.percentage,
  qa_skills.icon,
  qa_skills.color,
  qa_skills.featured,
  qa_skills.years_experience,
  COALESCE((SELECT max(order_index) FROM public.skills), 0) + row_number() OVER ()
FROM qa_skills
WHERE EXISTS (SELECT 1 FROM public.profile WHERE id = 1)
  AND NOT EXISTS (
    SELECT 1 FROM public.skills existing
    WHERE lower(existing.name) = lower(qa_skills.name)
  );

-- 3. QA service --------------------------------------------------------------
INSERT INTO public.services (
  title,
  icon,
  description,
  features,
  starting_price,
  timeline_estimate,
  order_index,
  category,
  badge,
  packages,
  addons,
  is_active
)
SELECT
  'QA Automation Engineering',
  'ShieldCheck',
  'End-to-end test automation for web and mobile products: Playwright/Cypress UI suites, Appium flows, API contract tests, performance budgets and CI quality gates that stop regressions before release.',
  ARRAY[
    'Playwright / Cypress E2E suites',
    'Appium mobile automation (Android & iOS)',
    'API & contract testing (Pytest / Postman)',
    'Performance budgets with k6',
    'GitHub Actions CI gates & flake control',
    'Clear QA reports and release sign-off'
  ]::text[],
  '$699',
  '1-2 weeks',
  COALESCE((SELECT max(order_index) FROM public.services), 0) + 1,
  'QA Automation',
  'Quality First',
  $packages$[
    {
      "name": "QA Starter",
      "price": 699,
      "delivery": "1 week",
      "description": "Smoke + critical-path automation for one web application.",
      "features": ["Up to 15 E2E tests", "CI pipeline", "HTML report", "1 week support"]
    },
    {
      "name": "Web + Mobile Pro",
      "price": 1499,
      "delivery": "2 weeks",
      "description": "Cross-browser web suite plus Android/iOS Appium flows.",
      "features": ["Web + mobile E2E", "API tests", "CI gates", "Flake triage", "2 weeks support"]
    },
    {
      "name": "Enterprise Quality",
      "price": 2999,
      "delivery": "4 weeks",
      "description": "Full regression suite, performance budgets and a release dashboard.",
      "features": ["Full regression suite", "k6 performance suite", "Test dashboard", "Release sign-off", "30 days support"]
    }
  ]$packages$::jsonb,
  $addons$[
    { "id": "qa-perf", "name": "k6 Performance Baseline", "price": 199, "timelineImpact": "+3 days" },
    { "id": "qa-mobile", "name": "Appium Mobile Pack", "price": 249, "timelineImpact": "+4 days" },
    { "id": "qa-ci", "name": "CI/CD Pipeline Hardening", "price": 149, "timelineImpact": "+2 days" }
  ]$addons$::jsonb,
  true
WHERE EXISTS (SELECT 1 FROM public.profile WHERE id = 1)
  AND NOT EXISTS (
    SELECT 1 FROM public.services
    WHERE lower(title) = lower('QA Automation Engineering')
  );

-- 4. Chatbot knowledge -------------------------------------------------------
INSERT INTO public.chatbot_knowledge (
  category,
  trigger_keywords,
  question,
  answer,
  order_index,
  is_active
)
SELECT
  'skills',
  'qa, quality assurance, test automation, playwright, cypress, selenium, appium, mobile testing, api testing, k6',
  'What is Muhammad Ahmad''s QA Automation Engineering experience?',
  'Muhammad also works as a QA Automation Engineer. He builds Playwright/Cypress/Selenium web suites, Appium flows for Android and iOS, API tests with Pytest/Postman, k6 performance checks, and GitHub Actions quality gates. QA engagements start at $699.',
  COALESCE((SELECT max(order_index) FROM public.chatbot_knowledge), 0) + 1,
  true
WHERE EXISTS (SELECT 1 FROM public.profile WHERE id = 1)
  AND NOT EXISTS (
    SELECT 1 FROM public.chatbot_knowledge
    WHERE lower(question) = lower('What is Muhammad Ahmad''s QA Automation Engineering experience?')
  );
