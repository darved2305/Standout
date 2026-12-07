-- YC's image links were stored with an S3 signature that expires after an hour,
-- so every logo and photo broke soon after it was saved. The images are public
-- without it; keep the permanent address.
update public.startups set logo_url = regexp_replace(logo_url, '\?.*$', '') where logo_url ~ 'X-Amz-Signature=';
update public.startup_founders set avatar_url = regexp_replace(avatar_url, '\?.*$', '') where avatar_url ~ 'X-Amz-Signature=';
