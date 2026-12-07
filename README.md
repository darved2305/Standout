# Standout

**Find an Indian startup you’d like to work for and write to its founder.**

Standout helps students find roles that match their skills, see which founders to contact, and write a short email. It also suggests projects students can build and helps them prepare a one-page résumé for a role.

[Open Standout](https://standout-app-black.vercel.app/) · [Methodology](https://docs.google.com/document/d/1Tp292gA5raKCtJlejNUrL1Y4p1xEN4FurQvrixHcNEI/edit) · [Data and method](https://standout-app-black.vercel.app/app/data)

![Standout Discover ranks Indian startups by role fit and explains each match](https://standout-app-black.vercel.app/submission/discover.jpg)

## From résumé to outreach

1. **Read and review your résumé.** Import a PDF, Word file, scan or pasted text. Edit the experience, projects and skills Standout extracted before using them.
2. **Find someone worth writing to.** Discover suggests companies based on open roles and your skills. People shows founder profiles, what you have in common and how their email addresses were checked.
3. **Find a project to build.** What to build compares the role with your résumé, then suggests three weekend projects with a checklist. Add a working link when you finish a project to use it in an email.
4. **Review the draft and tailor the résumé.** See where the details in the draft came from. You can also choose and reorder résumé content for one A4 page, review changes, save a version and print it.
5. **Send a test and track the next step.** The server sends only to the signed-in student. The pipeline tracks drafts, replies and calls. A saved résumé version stays linked to its draft so the student can export and attach it from their own mail client.

## Built to be safe for founders and honest for students

- **Ranking you can read.** Each person is scored on what you share, what they are hiring for and why now. A school or employer few founders have counts more than a common one like Bengaluru, and the page says so. The arithmetic is in `web/src/lib/startups`, not in a model.
- **Contact limits and opt-out.** A founder can hear from at most 3 students in 30 days. The server and a database trigger enforce it, so the browser can't skip it. Anyone can opt out at `/opt-out` without an account.
- **Email check.** Ten instant checks on the draft (length, one clear ask, how much is specific to this founder, stock phrases), plus a model that reads it as the founder would. It suggests fixes and never edits for you.
- **Reply assistant.** Paste a founder's reply and Standout tells you what it means and sets the next step.
- **Call prep and practice.** Once a founder replies, Standout builds a brief from their page, their reply and your resume, then runs a practice call where the founder asks and you answer.
- **Public profile.** Switch on a page at `/p/<handle>`, choose what it shows, and link it in your email. Email, phone and your resume file are never shown.

## Data at the deadline

| Live snapshot, 7 Dec 2026 | Records |
| --- | ---: |
| Active Indian startups | **539** |
| Active founder profiles | **1,195** |
| Open role records | **965** |
| Founder email candidates with a stored best result | **985** |
| Founder addresses marked verified | **348** |

The database starts with YC, Peak XV, Stellaris and Blume, plus public company pages and job feeds. Standout checks published addresses, mail domains and SMTP responses. It tries a made-up address to spot servers that accept any recipient. Each result shows how the address was checked. A verified address can still bounce. An earlier sample took about **28 minutes per 1,000 founders** at **₹0 in direct verification fees**.

## How it works

| Path | Responsibility |
| --- | --- |
| `web/` | React, Vite and TypeScript. Ranking, explanations, profile review, editing and print views. |
| `supabase/functions/` | Authenticated Deno Edge Functions for parsing, drafts, project ideas, résumé tailoring and self-test sends. |
| `supabase/functions/_shared/` | Schemas and source checks shared across the browser, functions and tests. |
| `supabase/migrations/` | Postgres tables, row-level security, rate limits, schedules and version ownership. |
| `supabase/pipeline/` | Local email address checks using DNS and SMTP. |

Vercel builds from the **repository root** so Vite can use the shared code. Supabase Mumbai holds Auth, Postgres and private résumé files. Open-weight models on Groq help read résumés, suggest projects and write drafts. The app ranks matches, checks generated text and applies contact limits in code.

## Run locally

Use **Node 26** and **pnpm 12**. For the complete workflow, use a configured Standout Supabase project with its migrations and Edge Functions deployed.

```sh
cp web/.env.example web/.env.local
pnpm --dir web install --frozen-lockfile
pnpm --dir web dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `web/.env.local`. Set the public Turnstile site key if your Supabase Auth instance requires it. Keep Groq, Resend, SMTP and admin credentials on the server. For a hosted instance, allow the deployed origin in the Edge Functions and the auth callback paths in Supabase.

```sh
cd web
pnpm exec tsc --noEmit -p .
pnpm test
pnpm build
pnpm test:db
pnpm test:live
```

Database tests use a disposable Postgres instance. Live tests require `supabase/.env.test` with a Standout test project’s URL, publishable key and secret key. Browser tests use Chrome.

**Assignment scope.** No founder emails are sent. Outreach status is manual or driven by a pasted reply. Suggested projects depend on the information in the job listing and model availability. Some mail servers can’t tell us whether an individual address works.
