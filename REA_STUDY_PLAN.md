# Using REA to Study LeadRat: Theory and Plan

*Devmate Solutions · 30 Nov 2026 · Status: **awaiting approval**, nothing run against LeadRat yet*

---

## 1. What REA is

**REA ("Reverse Engineer Anything")** is an open-source tool (MIT licence, github.com/morluto/rea, npm package `rea-agents`). It plugs into AI agents like Claude Code through MCP, or runs from the terminal. Analysis runs **on your own machine** and every conclusion comes with evidence.

What it can inspect:

| Target | What REA extracts | Useful for LeadRat? |
|---|---|---|
| **Websites** | Page structure, scripts, network calls seen, screenshots (needs Chrome) | ✅ Their marketing site and public property microsites |
| **JavaScript web bundles** | Modules, imports, **route list** (which screens/pages exist), API endpoints referenced | ✅ Their web app's screen map, *if* we have a legitimate account |
| **Recorded sessions** (Playwright traces, network captures) | Every click, page and request in a recorded session | ✅ Records our walkthrough of a demo/trial to document workflows |
| **Android APKs** | Manifest, permissions, SDKs, framework (Flutter/React Native), decompiled code | ⚠️ Manifest/SDK level only, see §3 |
| **API contracts** | Inventory from OpenAPI / GraphQL files | ✅ For designing *our own* API later |
| Native binaries, .NET, firmware | Decompiled code | ❌ Not relevant here |

**Installed so far:** the source is cloned to `tools/rea` for review only. I have **not** installed or set it up, for two reasons:
1. Your Node.js is **v24.21.0**, and REA needs **≥ 24.22.1**, so we need a small Node upgrade first.
2. `rea setup` changes your agent configuration (adds an MCP server and skill), so it should run with your OK.

---

## 2. What REA would add to our blueprint

The first report came from reading LeadRat's **marketing pages**, which show what they *say*. REA lets us see what the product actually *is*:

1. **Full screen and feature map.** The route inventory from the web app bundle lists every page/module (e.g. `/leads`, `/listings`, `/reports/agent`, `/settings/automation`…). That confirms or rules out the "missing" features from report #1 (calling, automations, AI scoring, Arabic).
2. **Workflow documentation.** We record a walkthrough of their demo/trial (add lead → assign → follow-up → site visit → deal) as a Playwright trace. REA turns it into a clean, step-by-step map of their UX, including where they need too many clicks, which is where we can beat them.
3. **Integration landscape.** Network observations show which third parties the product talks to: portals, WhatsApp provider, maps, analytics, payment gateway. That tells us which partners we need too.
4. **Mobile app tech facts.** The APK manifest and SDKs show framework, permissions (call logs? location for attendance?), push provider, crash/analytics tools. That reveals how their field features (attendance, call tracking) probably work.
5. **Microsite teardown.** Their shareable property microsites are public. REA shows how they're built, how fast they load, and what tracking they use, so ours can be faster and better.
6. **Performance and quality baseline.** Page weight, request counts and load behaviour become the numbers our product must beat.

**Output:** a "LeadRat Teardown" report with a feature map, workflow diagrams, integration list, gap list (confirmed rather than guessed), and a "how we do it better" note for each item. It feeds straight into the Phase 0 design.

---

## 3. Legal and ethical boundaries (important)

REA's own disclaimer forbids copying proprietary code, bypassing logins, or breaking terms of service. Our lawyer and investors will apply the same test. So we use three zones:

**🟢 Green: OK to do**
- Analyse LeadRat's **public** website and public microsites (anyone can open them).
- Record **our own** use of a demo or trial we legitimately signed up for, to document *features and workflows* (features and ideas aren't protected).
- Read the **manifest/permissions/SDK list** of their public app. This is the same information the Play Store shows.

**🟡 Amber: check LeadRat's Terms of Service first**
- Static analysis of their logged-in web app JavaScript (route list). Many SaaS terms ban "reverse engineering", and signing up means we accepted them. We should read their ToS. If it's banned, we skip this and rely on recorded walkthroughs.
- Decompiling their APK code beyond the manifest.

**🔴 Red: we won't do this**
- Copying any of their code, UI designs, text, images or database structure into our product.
- Calling their private APIs, scraping customer data, bypassing logins/limits, or using someone else's account.
- Signing up under a false identity, if their terms forbid competitors.

**Rule for the team:** REA output is **research notes**. Engineers who build Orqad AI CRM (formerly PropMate) write everything fresh from *our* spec ("clean-room" approach). This keeps Devmate's IP clean.

---

## 4. Proposed execution plan (after approval)

| Step | What | Zone |
|---|---|---|
| 1 | Upgrade Node.js to 24.22+ (via nvm), then `npm install -g rea-agents` and `rea setup` for Claude Code | — |
| 2 | Run REA browser analysis on leadrat.com and 3–5 public property microsites | 🟢 |
| 3 | Book a LeadRat demo / trial; read their Terms of Service | 🟢 |
| 4 | Record a full walkthrough (lead → deal) as a Playwright trace; REA analyses it | 🟢 |
| 5 | Download their Android app from the Play Store; REA reads manifest, permissions, SDKs | 🟢 |
| 6 | Only if ToS allows: web bundle route inventory | 🟡 |
| 7 | Write the **LeadRat Teardown** report and update BUILD_BLUEPRINT.md with confirmed gaps | — |

**Estimated time:** 2–4 days of work once we have demo/trial access.

---

## 5. What I need from you
1. **Approve** the install (Node upgrade + REA setup).
2. **Approve the zones**: green only, or green plus amber after a ToS check.
3. **Demo/trial access:** someone at Devmate books a LeadRat demo or trial under the company name.
