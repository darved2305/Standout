# Standout

Standout helps students turn what they’ve built into a reason for a founder to meet them. It finds startups worldwide that fit their interests and helps them write a personal introduction that shows why they chose that team and what they could contribute, backed by real work.

Students add a resume, then see Indian startups and founders ranked by fit, with the reasons. They write a draft built only from verified facts, send a **test to themselves** (the server refuses any other recipient), and track what happens next, including reading a founder's reply.

| Screen | What it does |
| --- | --- |
| Discover | Startups ranked by how well their open roles fit the student; live from the database |
| People | Founders ranked by what they share with the student, with email status |
| Startup page | Founders, open roles, why it fits, one-click draft |
| Email | The draft, the facts it rests on, test send, reply assistant |
| Pipeline | Drafts, Sent, Replied, Call, Won, Closed with next steps |
| Data and method | Live counts, email-status mix, how addresses are found, cost per 1,000 |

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

Students go through **Resume → Profile → Goals**. Each completed step is saved through `save_candidate_profile_step()`, which takes the user from the verified token, enforces the step order, checks the resume's shape and rejects stale revisions, so two tabs can't silently overwrite each other. New users resume where they stopped. Completed profiles open the workspace, and each part can be edited on its own from the profile page. Students without a resume skip to a short "something you've worked on" box.

## Resume parsing

```
browser                                  Supabase (Mumbai)
-------                                  -----------------
read file (PDF.js, mammoth)   --upload-->  Storage: resumes/<user>/<sha256>.<ext>  (private, owner-only)
rebuild reading order,        --POST---->  resume-parse function
collect hidden links,                        verify user, body, file hash
render scans to images                       per-user rate limit (Postgres token bucket)
                                             same file -> saved result
                                             scans -> qwen3.8-27b reads the page images
                                             text -> gpt-oss-120b, strict JSON schema
                                             keep only values found in the source
                                             skipped lines -> second pass (gpt-oss-20b)
                                             still unplaced -> filed under "Other"
                                             no model -> rule-based parser
                                           resume_documents row (status, timings, report)
                                           llm_calls row for every model call
```

- **Models:** open-weight models on Groq. Several API keys are rotated. Their per-minute token budgets live in `llm_key_budgets`, so concurrent function instances share one view of capacity. Groq's rate-limit headers keep it accurate, and a 429 puts a key on cooldown. Calls time out and retry with jittered backoff before falling back to the next model.
- **Accuracy rules:** a value is kept only if it appears in the uploaded document. Impossible dates (30 February, month 13, 2099) are kept and flagged for the student instead of being dropped. Text planted in a resume can't add anything that isn't on the page.
- **Shared code:** `supabase/functions/_shared/resume` holds the schema, date rules, source checks and fallback parser. The browser (through the `@shared` alias), the function and the tests all use it. `resume_conforms()` in Postgres mirrors the same shape, so a malformed resume can't be stored.
- **Logs:** the function writes one JSON object per event (`resume_parsed`, `resume_parse_rejected`, `resume_recovery_failed` and others) with request ID, method, model, coverage and timings. It never logs resume text. Filter them with `supabase logs --remote --service functions --search resume_parsed`.

### Function secrets

| Secret | Value |
| --- | --- |
| `GROQ_API_KEYS` | Comma-separated Groq API keys, tried in order of remaining budget |
| `ALLOWED_ORIGINS` | Comma-separated app origins allowed to call the functions |

Set them with `supabase secrets set --env-file <file>`. Deploy with `supabase db push` and `supabase functions deploy resume-parse account-delete`.

## Data pipeline

All data is public and read at a polite pace (`robots.txt` honoured, an identifying User-Agent). Scheduled edge functions refresh it every 10 minutes (`pg_cron`; the URL and shared secret live in Vault).

| Function | Job |
| --- | --- |
| `startups-sync` | Indian YC companies and their founders and roles; Peak XV and Stellaris portfolio pages; company job boards found from each company's own site |
| `founders-enrich` | Founders from a company's about and team pages, each with a quote that appears on the page |
| `jobs-enrich` | Open roles from careers pages for companies with no job-board feed, each with a quote |
| `draft-email`, `send-test`, `reply-assist` | Called by the signed-in student |
| `opt-out` | Public. Puts an address, and optionally its company domain, on the list every draft and send is checked against |

**Contact limits.** A founder can hear from at most 3 different students in any 30 days (one row in `contact_limits`; SQL and TypeScript both read it from there). `contact_state()` gives students only counts and a date. The rule is enforced in `draft-email`, `send-test` and by a trigger on `outreach`, so the browser can't skip it. Anyone can opt out at `/opt-out` without an account; opt-outs match founders by any address we hold and by domain.

Founder email checking runs on a laptop, because cloud hosts block outbound port 25:

```sh
node supabase/pipeline/emails.ts --limit 100      # reads supabase/.env.test; add --dry to preview
```

It reads the company's published addresses, looks up mail servers, and asks them whether each likely address exists (it stops before sending anything). Results, with the evidence, are stored per founder.

Extra function secrets: `RESEND_API_KEY` (test sends), `SYNC_SECRET` (scheduled jobs). Deploy with `supabase functions deploy <name>` and `supabase db push`.

## Checks

```sh
pnpm --dir web build
pnpm --dir web lint
pnpm --dir web test        # app flows in Chrome, ranking, and every rule in supabase/functions/_shared
pnpm --dir web test:db     # migrations and database rules on a disposable Postgres
pnpm --dir web test:live   # real Supabase, function and models; needs supabase/.env.test
pnpm --dir web fixtures    # rebuild the test resumes (PDF, Word, scans, photos, broken files)
```

The live suites create throwaway users with the project's secret key from `supabase/.env.test` (git-ignored: `STANDOUT_SUPABASE_URL`, `STANDOUT_PUBLISHABLE_KEY`, `STANDOUT_SECRET_KEY`) and delete them afterwards. They cover two-column PDFs, Word tables, plain text, scanned PDFs, phone photos, fake dates, planted instructions, non-resumes, locked, blank and oversized files, concurrent duplicate uploads, rate limits and account deletion.

The browser suite uses local Chrome and intercepts Supabase and Turnstile requests. The database test starts a disposable PostgreSQL instance and exercises the actual migration with test Auth claims. The browser suite checks the app workflow. The staging checks above validate Google, SMTP, Turnstile, and the hosted Supabase setup.
