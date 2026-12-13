-- Admin-controlled Contact section configuration.
--
-- Shape (normalized in src/api/services.ts):
-- {
--   "enabled": true,
--   "headline": "Contact & Consultation",
--   "subheadline": "...",
--   "success_message": "...",
--   "low_price_note": "...",
--   "project_types": ["Full Stack Web", ...],
--   "budget_options": [
--     { "id": "launch", "label": "Launch Lite", "range": "$149 - $500",
--       "scope": "...", "delivery": "48-72 hours", "badge": "Lowest price" }
--   ],
--   "show_whatsapp": true
-- }
--
-- An empty object is intentional: the frontend fills every missing field from
-- DEFAULT_CONTACT_CONFIG, so existing rows keep working immediately.

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS contact_config jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.site_settings.contact_config IS
  'Admin-controlled Contact section copy, project types, budget ranges and channel visibility.';
