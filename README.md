# Standout

Standout helps students turn what they’ve built into a reason for a founder to meet them. It finds startups worldwide that fit their interests and helps them write a personal introduction that shows why they chose that team and what they could contribute, backed by real work.

The landing page, accounts, and private student workspace are implemented. Founder discovery and outreach are the next product milestones.

## Run locally

Use Node 22.12 or newer and pnpm.

```sh
pnpm --dir web install --frozen-lockfile
cp web/.env.example web/.env.local
pnpm --dir web dev
```

### Credentials

| Where | Values |
| --- | --- |
| `web/.env.local` and frontend host | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY` for deployments with bot protection |
| Supabase Auth → Google provider | The Google Cloud Web OAuth client ID and client secret |
| Supabase Auth → Custom SMTP | Host, port, SMTP username/password, verified From address, and sender name |
| Supabase Auth → Bot and Abuse Protection | The Turnstile secret matching the frontend site key |

The app uses the signed-in user’s token for database access. The frontend requires no service-role key, Supabase management token, database password, or Gmail API credentials.

### Connect the backend

1. Apply [the profile migration](supabase/migrations/202612060001_candidate_profiles.sql) to the intended Supabase project, using its SQL Editor for initial setup or the Supabase CLI migration workflow. The migration creates the profile table, row policies, and save function.
2. Enable email/password, require email confirmation, and disable anonymous sign-in. Set the minimum password length to 15, leave additional character requirements off, and use an OTP/link expiry of at most one hour. Enable leaked-password checks if available on your plan.
3. Set the Supabase Site URL to your application origin. Add exact redirect URLs ending in `/auth/callback`, `/auth/confirm`, and `/auth/recovery` for each trusted app origin. For local Vite, the origin is `http://localhost:5173`. Use a separate Supabase project for staging when testing changes against a public launch.
4. For Google, register the **Supabase** callback shown in the Google provider settings as an authorized Google redirect URI. It normally looks like `https://<project-ref>.supabase.co/auth/v1/callback`. The **app** callback in the Supabase allowlist is the separate `/auth/callback` URL.
5. For public delivery, configure custom SMTP and install the [confirmation](supabase/templates/confirmation.html) and [recovery](supabase/templates/recovery.html) templates. Turn off link tracking for auth mail and use a verified sender domain. During development, Supabase’s default emails work for authorized project addresses when opened in the same browser that started the request. The custom templates also support cross-device verification.
6. For a public deployment, enable Turnstile in Supabase and configure the matching site key at build time. On Vercel, set the root directory to `web`. [The deployment config](web/vercel.json) supplies deep-link rewrites and security headers. Add your exact Auth API origin to the content security policy if you use a Supabase custom domain.
7. Verify email signup, resend, expired links, reset, Google consent, and returning sign-in against a staging deployment. Test email delivery using an address outside the Supabase organization. Verify one account cannot read another account’s profile.

[Supabase production security](https://supabase.com/docs/guides/security/production-checklist) · [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [SMTP configuration](https://supabase.com/docs/guides/auth/auth-smtp) · [CAPTCHA setup](https://supabase.com/docs/guides/auth/auth-captcha)

## Onboarding and routing

Students start with their goals and can choose “Still exploring.” Background comes next, with education and project details optional. The review step shows exactly what they’ve entered. This works for students using a personal email and for people starting with coursework, vocational training, independent learning, or volunteer work. [Notion’s tailored starter experience](https://www.notion.com/help/start-with-a-template) informed the live preview. [Lovable’s working starting points](https://academy.lovable.app/academy) informed the examples.

Supabase Auth handles identities. Postgres stores one private profile per user with an indexed primary key. Each completed step updates that row in a transaction. The save function derives ownership from the session, validates the requested transition, and rejects stale revisions so two tabs cannot silently overwrite each other. New users start or resume onboarding, while completed profiles open the protected workspace and can be edited separately. Existing Auth accounts with no completed profile enter onboarding the first time they use Standout.

## Checks

```sh
pnpm --dir web build
pnpm --dir web lint
pnpm --dir web test
bash supabase/tests/run-local.sh
```

The browser suite uses local Chrome and intercepts Supabase and Turnstile requests. The database test starts a disposable PostgreSQL instance and exercises the actual migration with test Auth claims. The browser suite checks the app workflow. The staging checks above validate Google, SMTP, Turnstile, and the hosted Supabase setup.
