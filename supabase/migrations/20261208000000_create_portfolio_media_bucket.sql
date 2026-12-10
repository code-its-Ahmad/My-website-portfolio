-- Private media bucket used by the admin upload API.
-- Objects are served through long-lived signed URLs, so the bucket must stay
-- private and must not be publicly listable. The storage.objects policies for
-- this bucket live in 20260901104011_fb0f3568-835b-4c8b-bd0e-9b8920b8cd66.sql.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('portfolio-media', 'portfolio-media', false, 10485760)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760;
