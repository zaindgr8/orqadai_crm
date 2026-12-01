# PropMate: Real Estate CRM Build Blueprint
*A Devmate Solutions product*
### Studying LeadRat → building our own, more advanced product, starting with Dubai

*Prepared 30 Nov 2026 · Scope: product and build only (sales and marketing come later)*

---

## 0. A note on "reverse engineering"

We study what LeadRat **does** from its public site, demos and published features. Then we design and write **our own** code, data model, UI and brand. We don't copy their code, screens, text, logos or private APIs. Features and workflows can't be owned. Implementation and branding can. If we stay clean on this, nobody can sue us and investors won't hesitate later.

---

## 1. What LeadRat is today

**Company:** Dhinwa Solutions. HQ in Bengaluru, India. UAE entity in The Exchange Tower, Business Bay, Dubai.
**Claims:** 1,700+ real estate companies and 30,000+ realtors. 24/7 support. Hosted on AWS. Shows "GDPR" and "SOC" badges.
**Pricing model:** one plan with every feature. Priced per user per month, billed yearly, in AED or USD. Shown with a 10-user default. Demo only, no free trial.
**Their website:** WordPress plus Elementor (a marketing site, not the app).

### 1.1 Their feature inventory

| Area | What they have |
|---|---|
| **Lead capture** | Bayut, Property Finder, Dubizzle, Meta (FB/IG) lead ads, Google, website forms, Gmail lead extraction. In India: 99acres, MagicBricks, Housing.com |
| **Distribution** | Manual or auto-assign by location, source or project. Instant notifications |
| **Follow-ups** | Tasks with High, Medium or Low priority. Reminders. Custom statuses. Filters |
| **Client history** | Full interaction timeline. KYC and site-visit documents on each lead |
| **Listings** | Create and edit listings across portals. Statuses: Draft, Approved, Refused, Archived, Sold. Property matching from client requirements |
| **Microsites** | Auto-built property page (brochure, floor plans, photos, video, location) that agents share on WhatsApp |
| **Projects / inventory** | Off-plan and ready projects, inventory kept in sync |
| **Builder CRM (India, new)** | AI reads a brochure or cost sheet PDF and builds towers, floors and units. Unit stacking view. Bookings, demand notes, collections, ageing. Buyer 360. Channel-partner commission tiers and payouts |
| **Team** | Attendance tracking, targets and goals, agent coaching |
| **Reports** | Leads, conversions and site visits by source and by agent |
| **Comms** | WhatsApp sharing. Bulk SMS, email and WhatsApp through the customer's own accounts |
| **AI** | "Leadrat MCP" so an AI assistant can query the CRM (overdue follow-ups, weekly reports). AI project setup from PDFs |
| **Apps** | Web, Android and iOS, kept in sync |

### 1.2 What they're missing or weak at (our opening)

None of these appeared on their public pages:

1. **Calling:** no cloud telephony, click-to-call, call recording or IVR. In Dubai, deals close on the phone.
2. **Workflow / automation builder.** They have assignment rules only, no "if X then Y" automations.
3. **AI lead scoring and AI replies.** Their AI only answers reports. It doesn't do the work.
4. **Dubai compliance:** nothing on Trakheesi permits, DLD/RERA, Form A/B/F, Ejari, Oqood or broker card tracking.
5. **Official WhatsApp Business API inbox.** They share over WhatsApp but have no shared team inbox, templates or chatbot.
6. **Commission and deal accounting for UAE brokerages** (agent splits, co-broker splits, developer commission claims). Their payout module is built for India.
7. **Open integrations:** no Zapier, public API or webhooks marketplace.
8. **Arabic and RTL UI** isn't mentioned. Neither is a client-facing portal or app.
9. **Market data:** no DLD transaction data, price-per-sqft comps or valuations inside the CRM.
10. **Marketing tools:** no landing page builder, campaign builder or ad spend vs ROI tracking.
11. **Transparent pricing / self-serve trial.** Demo-gated. (A business point, but it changes how we build onboarding.)

---

## 2. Product vision

> **A Dubai-native, AI-first operating system for real estate brokerages and developers. It doesn't just store leads, it works them.**

LeadRat is a **system of record**: agents type data in, managers read reports.
We build a **system of action**. AI agents and automations respond to, qualify, follow up on and match leads around the clock. Humans step in to talk and close.

**Three product pillars**

1. **Broker OS:** leads, calls, WhatsApp, listings, deals, commissions, compliance.
2. **Developer OS:** off-plan projects, unit inventory, broker network, bookings, payment plans, collections.
3. **AI layer:** scoring, auto-replies, voice agents, matching, copilot. Runs across both.

---

## 3. Full feature set: Parity → Upgrade → Moat

### Tier 1: Parity (MVP, must match LeadRat)
- Lead capture: Property Finder, Bayut, Dubizzle (portal lead APIs/emails), Meta Lead Ads, Google Ads lead forms, website forms/widget, email parsing, CSV import
- Duplicate detection and merging (same phone across portals)
- Auto-assignment: round-robin, by source, project, area, language or agent availability. Reassign the lead if nobody touches it within X minutes
- Lead timeline, tasks, reminders, custom statuses and pipelines, documents
- Listings: create once, publish to PF / Bayut / Dubizzle through their XML feeds or APIs. Statuses. Photo management
- Property matching (requirement → listings)
- Shareable property microsites with tracking
- Projects and unit inventory (off-plan and ready)
- Team: roles, permissions, attendance (geo check-in), targets
- Reports: source ROI, agent performance, funnel, site visits
- Web app plus iOS/Android apps

### Tier 2: Upgrades (we beat them here)
- **Cloud telephony:** click-to-call, UAE virtual numbers, call recording, call logging to the lead, missed-call → task. Calls transcribed and summarised by AI.
- **WhatsApp Business API (official):** shared team inbox, approved templates, broadcast campaigns, chatbot, read receipts, and every message logged to the lead.
- **Visual automation builder:** "When a lead from PF asks about Dubai Marina and budget > 2M → assign to the Marina team → send WhatsApp template → create a call task in 5 min → escalate if not called."
- **Dubai compliance module:**
  - Trakheesi / permit number tracked on each listing, with expiry alerts
  - Agent RERA broker card numbers and expiry
  - Form A (seller–broker), Form B (buyer–broker), Form F (MOU) generated from deal data, ready for e-signature
  - Ejari / tenancy contract fields, Oqood tracking for off-plan
  - KYC/AML checklist (UAE AML rules for real estate, goAML reporting support)
- **Deals and commissions:** offer → MOU → transfer pipeline. Agent/team/co-broker splits. Developer commission claims and invoicing. VAT 5% handled.
- **Arabic and English UI** (full RTL), plus Russian, Chinese and Hindi templates for client messages.
- **Client portal / app:** buyers see shortlists, book viewings, sign documents and track payment plans.
- **Public API, webhooks, Zapier/Make.**

### Tier 3: Moat (very hard for them to copy quickly)
- **AI lead scoring:** ranks each lead by likely conversion using source, budget, behaviour, response time and message content. Agents call the hottest leads first.
- **AI first response in under 60 seconds** on WhatsApp/email, in the client's language. It qualifies budget, area, timeline, cash vs mortgage and Golden Visa interest, then books a viewing or hands off.
- **AI voice agent:** calls back new leads in seconds, 24/7, qualifies them and books a slot. A human takes over warm leads.
- **AI copilot:** "Show me all cash buyers interested in JVC under 1.5M who went cold in the last 30 days, and draft a WhatsApp for each." Also exposed over MCP, like LeadRat, but able to take *actions* as well as answer questions.
- **AI listing studio:** writes listing descriptions in Arabic and English, enhances photos, checks portal quality scores before publishing.
- **Market intelligence:** DLD transaction data (Dubai Pulse open data) for each building and area: price per sqft, rental yields, comps. Instant CMA/valuation PDF for sellers.
- **Off-plan developer hub:** live inventory feed to every connected broker. Brokers hold units online, upload EOI/booking docs, and commissions are tracked automatically. Network effect: developers bring brokers, brokers bring developers.
- **Smart attribution:** spend from Meta/Google/portals is pulled in → cost per lead, cost per deal and ROI by channel.
- **Agent productivity coach:** response-time leaderboard, missed follow-ups, AI call-quality scoring.

---

## 4. Technical architecture

### 4.1 Recommended stack

| Layer | Choice | Why |
|---|---|---|
| Web app | **Next.js (React) + TypeScript + Tailwind + shadcn/ui** | Fast UI work, SSR for microsites, RTL support |
| Mobile | **React Native (Expo)** | One codebase for iOS and Android, shares TS types and logic |
| Backend API | **NestJS (Node/TypeScript)** *or* Python FastAPI for AI services | One language across the stack. Python only where AI/ML needs it |
| Database | **PostgreSQL** (multi-tenant, row-level security) | Relational data fits CRM. RLS keeps tenants isolated |
| Search | **OpenSearch / Meilisearch** | Fast lead and listing search, property matching |
| Cache / queues | **Redis + BullMQ** (or AWS SQS) | Lead ingestion, notifications, automations |
| Workflow engine | **Temporal** (or BullMQ-based) | Reliable long-running automations (wait 2 days, then …) |
| Files | S3-compatible storage + CDN | Photos, documents, brochures |
| Realtime | WebSockets (Socket.IO) | Live lead alerts, inbox |
| AI | Claude (Anthropic) API for reasoning/agents, embeddings + **pgvector** for matching/search, Whisper-class STT for call transcription | |
| Telephony | Twilio / Plivo, or a UAE-licensed provider (calls in UAE must comply with TDRA rules) | |
| WhatsApp | Meta WhatsApp Cloud API (direct or via a BSP like 360dialog) | |
| Auth | Email/OTP + Google SSO, 2FA, role-based access | |
| Hosting | **AWS me-central-1 (UAE region)** or Azure UAE North | UAE data residency is a selling point for compliance |
| Observability | Sentry, OpenTelemetry, Grafana | |

### 4.2 High-level shape

```
 Portals (PF/Bayut/Dubizzle) ─┐
 Meta / Google lead ads ──────┤
 Website forms / widget ──────┼──► Ingestion service ──► Dedupe + enrich ──► Lead DB (Postgres)
 Email / WhatsApp / Calls ────┘            │                                   │
                                           ▼                                   ▼
                                  Event bus (queue) ──► Automation engine ──► Tasks / notifications
                                           │                 │
                                           ▼                 ▼
                                     AI services ◄────► Comms (WhatsApp, SMS, email, voice)
                               (scoring, replies,
                              matching, copilot, MCP)
                                           │
              Web app (Next.js) ◄── API (NestJS, REST + GraphQL) ──► Mobile app (React Native)
                                           │
                                   Public API / Webhooks / Zapier
```

### 4.3 Core data model (simplified)
- **Tenant** (company) → **Branch / Team** → **User** (role, RERA card, languages, areas)
- **Contact** (person, can be both buyer and landlord) ↔ **Lead** (one enquiry, with source, campaign, requirement, score, stage)
- **Activity** (call, WhatsApp, email, note, visit, status change), one timeline per contact
- **Task**, **Appointment / Viewing**
- **Property / Listing** (unit, building, community, permit no., portal publish status)
- **Project → Phase/Tower → Floor → Unit** (developer side, statuses Available/Hold/Booked/Sold)
- **Deal** (offer → MOU → transfer/handover) → **Commission split** → **Invoice**
- **Document** (KYC, Forms A/B/F, contracts, e-signature status)
- **Automation**, **Template**, **Integration**, **AuditLog**

Multi-tenant from day one, with every row carrying `tenant_id` and Postgres RLS. That lets us host hundreds of brokerages on one cluster, and offer dedicated databases to large developers.

### 4.4 Security and compliance baseline
- UAE PDPL (Federal Decree-Law 45/2021) and GDPR-ready: consent records, data export and deletion
- Encryption at rest and in transit, field-level encryption for passport/Emirates ID
- Full audit log, IP allowlisting, 2FA, session control
- Data-export restrictions so agents can't download the whole database when they leave. **Brokers pay for this, because data theft by departing agents is a huge pain in Dubai.**
- Aim for SOC 2 Type I within year one (do it properly, not just a badge)

---

## 5. Build roadmap (phases)

| Phase | Duration (est.) | Deliverable |
|---|---|---|
| **0. Discovery** | 2–3 wks | Interview 10–15 Dubai brokers and 2–3 developers. Get PF/Bayut API/feed access. Wireframes. Design system and brand |
| **1. MVP (Parity core)** | 10–12 wks | Multi-tenant platform, lead capture (PF, Bayut, Dubizzle, Meta, web), dedupe, auto-assign, timeline, tasks, listings with portal publishing, basic reports, mobile app v1 |
| **2. Dubai Pro** | 8 wks | WhatsApp Business inbox, click-to-call and recording, automation builder v1, compliance module (permits, Forms A/B/F), deals and commissions, Arabic UI |
| **3. AI layer** | 8 wks | AI lead scoring, AI first response, call summaries, AI copilot + MCP, listing writer |
| **4. Developer OS** | 8 wks | Projects/unit inventory, broker network portal, bookings, payment plans, collections |
| **5. Moat** | ongoing | Voice agent, DLD market intelligence, client portal, attribution, marketplace/API |

**MVP to first paying pilots: about 3–4 months.** Full "beats LeadRat on every axis": about 9–12 months.

### Suggested starting team
- 1 tech lead / architect (full-stack TS)
- 2 full-stack developers
- 1 mobile developer (React Native)
- 1 AI/backend engineer (Python, LLMs)
- 1 product designer (UI/UX, RTL experience)
- 1 QA (can be part-time at first)
- 1 product owner with Dubai real estate domain knowledge. **This is critical, so hire or partner with an ex-broker.**

---

## 6. Brand: PropMate (Brand Identity v1.0)

**Decided.** The product is **PropMate**, a Devmate Solutions product. The full guide is in `PropMate Branding.pdf` (5 pages). The rules below are the short version, and the app already follows them.

### Name and positioning
- **The name:** *Prop* for property. *Mate* as in checkmate: the winning move that closes the game.
- **Positioning:** the AI-ready real estate CRM for UAE brokerages, developers and channel partners.
- **Personality:** simple, friendly, on your side. Easy enough to use from day one.
- **Promise:** no lead left waiting. Portals, ads, calls and WhatsApp in one place.

### Taglines
- **Main:** *"Every lead. Every listing. Checkmate."*
- **Alternates:** *"Checkmate every deal."* · *"Your next move, closed."* · *"Make the winning move."*
- **Long line:** *"Checkmate every deal. The simple real estate CRM: every lead in one place, every follow-up on time."*

### Logo
- **The mark:** a rook (the chess piece shaped like a castle) whose battlements crown a P drawn in one stroke. The coral dot inside the P is the lead you're playing to win.
- **Versions:**
  - Primary: horizontal, on white. Teal crown, ink P, wordmark "Prop" in ink and "Mate" in teal.
  - Reversed: on ink. Mint crown, white P, "Prop" in white and "Mate" in mint.
  - Stacked: with the descriptor "REAL ESTATE CRM", on Sand.
  - App icon and favicon: the mark alone on a teal tile.
  - One-colour: for print, stamps and partner co-branding.
  - Bilingual lockup: Arabic first (بروب ميت), for UAE signage.
- **Clear space:** equal to the height of the rook's crown on every side.
- **Minimum size:** horizontal logo 96 px wide on screen (25 mm in print); mark alone 16 px.
- **Don't:** stretch, rotate, outline, add shadows or gradients, recolour the dot, or put the full-colour logo on busy photos.
- **Files in the app:** `public/brand/propmate-mark.svg`, `propmate-mark-reversed.svg` and `propmate-app-icon.svg`. The React component is `src/components/logo.tsx`.

### Colour: "Gulf teal on deep ink"

| Colour | Hex | Use |
|---|---|---|
| **Ink** | `#0B1B2B` | Backgrounds, headlines, the P |
| **Gulf Teal** | `#0F766E` | Primary brand, buttons, links |
| **Mint** | `#5EEAD4` | Accents on dark, charts, the rook's roof |
| **Sand** | `#F6F1E7` | Warm grounds, print, cards |
| **Lead Coral** | `#F97362` | The lead dot and new-lead alerts **only** |
| Slate (neutral) | `#475569` | Body text |
| Mist (neutral) | `#E2E8F0` | Lines |

**Balance in a typical layout:** Ink 40% · Sand/White 34% · Teal 15% · Mint 7% · Coral 4%. Coral is kept rare so the eye goes where the money is.

### Typography
- **Display:** Space Grotesk 700 / 500.
- **Text and UI:** Inter 400 / 500 / 600.
- **Arabic:** IBM Plex Sans Arabic 500 / 700.

### Voice
- **Chess lives in the logo and the taglines only.** Inside the app we use plain words: New, Follow-up, Site visit, Closed. Any agent should understand them on day one.
- **Simple first:** short sentences and everyday words. If an agent has to think, rewrite it.
- **Outcome first:** lead with deals, speed and site visits, not features.
- **Local and precise:** name the portals, the areas and AED. Agents trust specifics.
- **Say:** *"Your next move: call Ahmed about the Marina 2-bed before 4 pm."*
- **Avoid:** *"Leverage our synergistic AI-powered lead ecosystem."*

### Product principle: simplest to use
PropMate must be the easiest CRM for an agent to pick up. In practice:
- Every screen has **one obvious next action**. The dashboard opens with "Your next move", with one-tap Call and WhatsApp.
- The most-used action, **Add lead**, is always one tap away.
- Plain status words, few choices on screen, no jargon.
- Works on a phone as well as on a desktop.
- No empty links: a page only appears in the menu once it exists.

### Before launch
- Run UAE Ministry of Economy and WIPO trademark searches on "PropMate" and the mark.
- Secure the domains (.com / .ae / .ai) and social handles.
- Avoid names close to Bayut or Property Finder in sub-products and campaigns.

---

## 7. How we win on product (summary)

| | LeadRat | PropMate (us) |
|---|---|---|
| Lead capture and assignment | ✅ | ✅ + SLA reassignment, dedupe |
| Listings to portals | ✅ | ✅ + AI writer, quality check, permit tracking |
| WhatsApp | Share only | Official API inbox, templates, chatbot |
| Calling | ❌ | Cloud calls, recording, AI summaries, voice agent |
| Automation | Assignment rules | Visual workflow builder |
| AI | Report Q&A (MCP) | Scoring, auto-reply, copilot that takes action, voice |
| Dubai compliance | ❌ | Trakheesi, RERA cards, Forms A/B/F, KYC/AML |
| Commissions (UAE) | India-oriented | Agent/co-broker splits, developer claims, VAT |
| Market data | ❌ | DLD comps, valuations, yields |
| Arabic RTL | ? | ✅ native |
| Open API / Zapier | ❌ | ✅ |
| Data residency | AWS (region unstated) | UAE region |

---

## 8. Decisions needed before development starts
1. ~~Pick the brand name.~~ **Done: PropMate** (see section 6). Still to do: trademark and domain checks.
2. First customer: **brokerages first** (faster sales, recommended) or developers first?
3. Build fully in-house, or use a WhatsApp BSP and telephony partner? Recommendation: partner for both.
4. Line up 3–5 friendly Dubai brokerages as design partners for Phase 0 interviews and MVP pilots.
5. Apply early for Property Finder and Bayut partner/API access. **Lead time can be weeks.**

---

*Sources: leadrat.com public pages (homepage, /uae/pricing, /uae/about-us-uae, /builder-crm, privacy policy), read 30 Nov 2026. LeadRat's price figures didn't render and weren't confirmed. "Missing" features mean not shown on their public pages; they could exist in-app, so confirm through a demo.*
