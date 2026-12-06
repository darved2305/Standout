-- YC marks missing logos with a placeholder whose host was lost on the way in
-- ("https://company/thumb/missing.png"). Clear those and refuse them from now on.

update public.startups set logo_url = null where logo_url !~ '^https://[^/]+\.[^/]+/' or logo_url ~ '/missing\.(png|jpg|svg)$';
update public.startup_founders set avatar_url = null where avatar_url !~ '^https://[^/]+\.[^/]+/' or avatar_url ~ '/missing\.(png|jpg|svg)$';

alter table public.startups add constraint startups_logo_url_host check (logo_url is null or logo_url ~ '^https://[^/]+\.[^/]+/');
alter table public.startup_founders add constraint startup_founders_avatar_url_host check (avatar_url is null or avatar_url ~ '^https://[^/]+\.[^/]+/');
