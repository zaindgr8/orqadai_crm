# Orqad AI CRM

> Formerly Orqad AI CRM. Rebranded to Orqad AI on 10 December 2026; the CRM product is **Orqad AI CRM**, part of the Orqad AI family.

**The AI-first CRM for real estate teams**, a product of Devmate Solutions. Starting market: Dubai.

See [BUILD_BLUEPRINT.md](BUILD_BLUEPRINT.md) for the product plan and [REA_STUDY_PLAN.md](REA_STUDY_PLAN.md) for the competitor research plan.

## What's built (Phase 1, slice 1)

- **Multi-tenant core:** organisations, users with roles (owner / manager / agent) and RERA broker card numbers.
- **Lead engine** (`src/server/leads/core.ts`)
  - Phone normalisation (UAE local formats → `9715…`, international `+` / `00`)
  - **De-duplication:** a repeat enquiry from another portal is attached to the existing open lead
  - **Lead score v0** (0–100, rule-based; the AI model replaces it in Phase 3)
  - **Round-robin auto-assignment** to agents with routing on
  - **Speed-to-lead:** each new lead gets a high-priority "call within 15 min" task
- **Lead intake API:** `POST /api/v1/leads` with `x-api-key`, for website forms, portals, Meta/Google and Zapier.
- **Web app:** sign-in, dashboard (KPIs, hottest leads, sources, pipeline), leads list with search and filters, lead page (timeline, call/WhatsApp/email logging, status, reassignment, follow-ups), tasks (overdue / today / upcoming, mine/team), settings (team, API key).
- **Company sign-up and team management:** `/signup` for new workspaces; owners and managers add agents and switch lead routing on or off.
- **Access control:** agents see only their own leads and tasks; managers and owners see everything.

## Also built (Phase A–C and the admin panel)

- **Admin panel (`/admin`, Devmate staff only):** approve or suspend companies, set paid seats, access end date and yearly price, create a company with its owner login in one step, give any email access, change passwords, turn users off.
  - New sign-ups wait on `/pending` until approved. Suspended or expired companies are sent there too; their data is kept.
  - Company owners can add agents only up to their seat limit.
  - Make someone a platform admin by setting `users.is_platform_admin = true`.
- **Lead sources:** portals (Property Finder, Bayut, Dubizzle), ads and social (Meta, Facebook, Instagram, Google, TikTok, LinkedIn), direct (website, Google Form, WhatsApp, email, QR code, referral, walk-in).
- **Task types** (call, call back, meeting, site visit, follow-up) and a **Calendar** page.
- **Lost reasons** when a lead is marked Lost.
- **Notifications bell:** new leads, repeat enquiries and reassignments, checked every 30 seconds.
- **Reports** (`/reports`): by agent, by source, status and lost reasons, with date/agent/source filters and CSV export.
- **Listings:** draft → live → reserved → sold/rented → archived, Trakheesi permit warning, matching open leads, WhatsApp share text.
- **Projects:** off-plan and ready projects with units (available / reserved / sold).
- **Team** (`/team`): monthly targets per agent (calls, site visits, deals) with progress, and daily check-in/check-out with optional location.

## Orqad AI CRM MCP (AI assistant connector)

`POST /api/mcp` is a Model Context Protocol server (Streamable HTTP, stateless JSON). Each user creates a personal token in **Settings → AI assistant** and connects Claude Desktop, Claude Code, Cursor or any MCP client with `Authorization: Bearer pm_pat_…`. Tokens are stored only as SHA-256 hashes and can be turned off any time.

- **Ask:** `find_leads`, `get_lead`, `list_tasks`, `pipeline_summary`, `performance_report`, `find_listings`, `find_projects`, `list_team`
- **Act:** `log_activity`, `schedule_task`, `complete_task`, `update_lead_status`, `assign_lead` (managers), `create_lead`
- The assistant sees exactly what the user sees in Orqad AI CRM (agents: own leads only).
- Remote clients need Orqad AI CRM on a public HTTPS address. Claude.ai web and ChatGPT connectors also need OAuth sign-in (not built yet).

## In-app AI assistant and Integrations

- **AI assistant** (`/assistant`, plus the "Ask Nova" button on every screen). Companies bring their own key: Claude (Anthropic), ChatGPT (OpenAI), Gemini (Google) or Muse Spark (Meta), set by an owner or manager in **Settings → AI assistant**.
  - Keys are stored AES-256-GCM encrypted (`src/server/ai/crypto.ts`), using `AI_KEY_SECRET` or, if unset, `SESSION_SECRET`.
  - The assistant uses the same tools as the MCP server (`src/server/mcp/tools.ts`, now 21 tools) with the user's own permissions. Changes wait for a Confirm card unless the owner turns on "act without asking".
  - Provider adapters: `src/server/ai/providers.ts`. Agent loop and saved chats: `src/server/ai/agent.ts`, `/api/assistant/*`.
  - Local testing only: `PM_AI_BASE_URL_<ANTHROPIC|OPENAI|GOOGLE|META>` points a provider at a fake server (ignored in production).
- **Meta Muse** can use the Orqad AI CRM MCP: Settings → Connect outside AI apps → Meta Muse tab.
- **Integrations** (`/integrations`) lists working and coming-soon connectors. "Request activation" and "Contact support" save a request that Devmate sees at the top of `/admin` and as a notification.

## Stack

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL 16 · Drizzle ORM · jose (signed session cookies) · bcrypt · zod.

The domain logic lives in `src/server`, separate from the UI, so it can move to its own API service (NestJS) when the mobile app and integrations need it.

## Database

Production data lives in **Supabase** (PostgreSQL 17, Sydney region `ap-southeast-2`). The app connects to it directly from the server through the transaction pooler.

- Every table has row level security switched on with no policies, and the `anon` / `authenticated` roles have no table access. So the publishable key can't read any data through Supabase's Data API. Only the Orqad AI CRM server can.
- Schema changes go through migrations in `drizzle/`: edit `src/server/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate`.
- New companies start at `/signup`, which creates the workspace and its owner. Owners and managers add agents in **Settings**.

## Run locally

Needs Node.js 24+.

Create `.env.local` (never commit it):

```
DATABASE_URL=postgresql://postgres.<project-ref>:<url-encoded-password>@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require
SESSION_SECRET=<random string, 32+ characters>
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
SUPABASE_SECRET_KEY=<secret key>
```

Encode special characters in the password (`@` becomes `%40`).

```bash
npm install
```

```bash
npm run db:migrate
```

```bash
npm run dev
```

Open http://localhost:3000/signup and create your company.

### Demo data (local database only)

To try Orqad AI CRM with sample data, point `DATABASE_URL` at a local Postgres (`postgres://<user>@localhost:5432/orqadai_crm`) and run `npm run db:seed`. The seed refuses to run against any non-local database, because it deletes everything first.

### Send a test lead

```bash
curl -X POST http://localhost:3000/api/v1/leads -H "x-api-key: <key from seed output or Settings>" -H "content-type: application/json" -d '{"name":"Test Lead","phone":"0501112233","source":"website","area":"JVC","budgetMax":1200000}'
```

The response is `201` for a new lead and `200` with `"duplicate": true` when the enquiry is merged into an existing lead.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:generate` | Create a migration from schema changes |
| `npm run db:migrate` | Apply migrations to the database |
| `npm run db:seed` | Reset and load demo data (local database only). The demo owner is also a platform admin. |

## Next up (Phase 1, remaining)

1. Listings and property inventory, with Property Finder / Bayut / Dubizzle XML feed publishing
2. Portal lead connectors (PF / Bayut lead webhooks, Meta Lead Ads, Google Ads lead forms)
3. Assignment rules (by source, area, project, language) and SLA reassignment
4. Team management UI (invite users, routing on/off), password reset
5. Reports (source ROI, agent performance, response time)
6. Mobile app (React Native / Expo)
