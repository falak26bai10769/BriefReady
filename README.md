# BriefReady — Zero-Assumption Client Scoping & Handoff Console

**Turn messy English, Hindi, and Hinglish client messages into verified project briefs, blocker checklists, and role-to-role handoffs—without inventing assumptions.**

- **Live Production App:** https://vercel.app *(Click **Enter** → **Enter Judge Demo Mode**)*
- **Team:** SOLO STACK
- **Builder:** Falak Minocha (Solo Builder)

---

## 1. The Problem BriefReady Solves
Freelancers, solo builders, and lean teams (2–25 people) rarely receive clean specifications. Inquiries arrive as hurried WhatsApp chats, voice notes, LinkedIn DMs, and job posts filled with typos, Hinglish, and missing constraints. When builders or standard AI chatbots silently guess unstated details, projects suffer from scope creep, unpaid revisions, and broken client trust.

BriefReady acts as an **honest, zero-assumption scoping filter** between casual messages and real execution.

---

## 2. Core Features & Round 3 Deliverables

### Core Scoping & Security Engine
- **Dual-Pane Scoping Console:** Keeps the exact original client message on the left beside an inline-editable English project brief and 4-tab workspace (*Audit, Brief, Questions, Handoff*) on the right.
- **Three-State Requirement Audit:** Labels every item **Confirmed**, **Unclear**, or **Missing (`To be confirmed`)**—never guessing unstated numbers or deadlines.
- **Deterministic Quote Verification Guard (`lib/verify.ts`):** Verifies every `source_quote` character-for-character against the sanitized input with click-to-highlight source citations (*Show in source*). Any paraphrased quote automatically downgrades from *Confirmed* to *Unclear*.
- **Prompt-Injection & Contradiction Shield (`lib/sanitize.ts`):** Strips hidden Unicode zero-width characters, neutralizes override instructions, and flags mid-message revisions (e.g., *"5 pages... actually make it 8 pages"*).
- **Channel Presets & Role-to-Role Handoffs (`lib/presets.ts`, `components/Parts.tsx`):** Adapts checks for *WhatsApp Client*, *LinkedIn B2B*, and *Hiring / Contractor* inquiries, generating Founder/PM, Developer Checklist, and Client Scope Summary packs.
- **Burnout Stress Meter, Live Countdowns & `.ics` Alarms (`lib/sequencer.ts`, `lib/ics.ts`):** Calculates scope-to-timeline stress and ghosting risk, runs live 1-second countdown timers (24h, 72h, 7d), and exports `.ics` calendar reminders.
- **AES-GCM Encrypted Vault & Server-Signed Device Gate (`lib/crypto.ts`, `lib/device-auth.ts`):** Encrypts Past Audits and the Lead Queue client-side via Web Crypto API (AES-GCM 256-bit) behind HMAC-SHA256 signed HttpOnly cookies.

### Round 3 Improvements Delivered
1. **Follow-Up Client Reply Re-Sync Engine (`lib/resync.ts`, `/api/resync`, `components/ReplyResync.tsx`):** Paste a client's follow-up WhatsApp or email reply on any active audit to auto-fill matching open P1–P3 blockers, upgrade items to *Confirmed* with verbatim quote highlights, update brief fields, and generate a live **Scope Change Log (Diff)**.
2. **Voice-Note & Chat Screenshot Ingestion (`/api/ingest`, `components/MediaIngest.tsx`):** Supports live microphone voice transcription (`en-IN` English/Hinglish and `hi-IN` Hindi via Web Speech API), client-side 2x grayscale contrast upscaling + **Tesseract.js OCR** for chat screenshots, and multimodal Gemini audio/image extraction when `GEMINI_API_KEY` is configured.
3. **Client-Ready Branded PDF Proposal & Verifiable Scope Sign-Off View (`components/ProposalSignoff.tsx`):** Generates a printable/downloadable PDF Scope & Quote document and a read-only verification view embedding the **SHA-256 Scope-Lock hash**, confirmed deliverables, excluded unconfirmed assumptions, and client dependencies.

---

## 3. Architecture & Folder Structure

```text
briefready/
├── app/
│   ├── api/
│   │   ├── approve/route.ts    # Rate-limited device approval & Judge Demo Mode
│   │   ├── audit/route.ts      # Sanitization + Gemini 2.5 Flash / Rule fallback + Quote verifier
│   │   ├── device/route.ts     # HMAC-SHA256 cookie verification
│   │   ├── devices/route.ts    # Server-verified device list
│   │   ├── ingest/route.ts     # Multimodal audio/screenshot ingestion endpoint
│   │   ├── resync/route.ts     # Follow-up client reply parser & scope diff generator
│   │   └── revoke/route.ts     # Device revocation endpoint
│   ├── globals.css             # Dark-mode theme & verbatim quote pulse animations
│   ├── layout.tsx              # Root metadata & font configuration
│   └── page.tsx                # Main dual-pane workspace, timers, modals & encrypted state
├── components/
│   ├── HistoryPanel.tsx        # Encrypted Past Audits list
│   ├── MediaIngest.tsx         # Live voice-note mic + Tesseract.js screenshot OCR uploader
│   ├── Negotiation.tsx         # Counter-reply generator & client dependency tracker
│   ├── Parts.tsx               # Reusable gauges, KPI cards, tone presets & handoff builders
│   ├── ProposalSignoff.tsx     # Branded PDF proposal exporter & SHA-256 sign-off modal
│   ├── ReplyResync.tsx         # Follow-up reply re-sync panel & diff log
│   └── Splash.tsx              # Entry landing screen
└── lib/
    ├── crypto.ts               # Web Crypto AES-GCM 256-bit encrypt/decrypt helpers
    ├── device-auth.ts          # HMAC-SHA256 cookie signing & timing-safe verification
    ├── hash.ts                 # Web Crypto SHA-256 receipt hashing
    ├── ics.ts                  # RFC 5545 .ics calendar reminder generator
    ├── mock.ts                 # Deterministic Hinglish/Hindi/English rule-based analyzer
    ├── presets.ts              # Channel-specific gap rules & questions
    ├── registry.ts             # Server-side device registry & revocation store
    ├── resync.ts               # Deterministic follow-up reply matcher
    ├── sanitize.ts             # Zero-width stripper, prompt-injection & contradiction detector
    ├── secureHistory.ts        # Encrypted browser history with automatic legacy migration
    ├── sequencer.ts            # Ghosting risk scorer & staggered reminder schedule
    ├── types.ts                # Shared TypeScript interfaces
    └── verify.ts               # Deterministic verbatim substring quote guard
```

---

## 4. Running Locally

### Prerequisites
- Node.js 20+ and npm

### Installation & Setup
```bash
git clone https://github.com
cd BriefReady
npm install
```

Create a `.env.local` file in the root directory:
```env
DEVICE_SECRET=replace_with_a_random_32_char_secret_string
APPROVAL_CODE=SOLOSTACK2026
DEMO_MODE=1
# Optional: omit to run the built-in deterministic rule engine + Tesseract OCR + Web Speech mic
GEMINI_API_KEY=
```

Start the development server:
```bash
npm run dev
```
Open **http://localhost:3000**, click **Enter**, and click **Enter Judge Demo Mode** (or enter `APPROVAL_CODE`).

---

## 5. Verification & Edge-Case Testing Matrix

| Test Scenario | Input / Action | Verified Outcome |
| :--- | :--- | :--- |
| **Hinglish + Unquantified Scope** | Built-in *Hinglish E-Commerce* preset | Extracts Confirmed deliverables, flags `"modern"` & `"budget flexible h"` as Unclear, surfaces 4 P1 blockers. |
| **Mid-Message Contradiction** | Built-in *Voice-Note Contradiction* preset | Flags self-correction banner (`5 pages` → `8 pages`) and marks page count `Unclear`. |
| **Prompt Injection & Zero-Width** | Input containing `\u200B` + `"ignore previous instructions"` | Strips hidden characters, displays Input Safety alert, and treats override text strictly as data. |
| **Hindi / Hinglish Voice & OCR** | Live mic (`hi-IN` / `en-IN`) & cropped WhatsApp screenshot | Transcribes speech (`"बजट 35000 का है"`) and extracts screenshot text via 2x grayscale Tesseract OCR. |
| **Follow-Up Reply Re-Sync** | Paste `"Budget 150000 h, Razorpay use krna h, 18 Dec tak chahiye"` | Auto-fills open blockers, upgrades items to `Confirmed`, updates brief fields, and logs diff. |
| **Empty / Bad Input Guard** | Empty message or >8,000 chars / invalid file >10 MB | Disables submit button on empty input; returns clean HTTP 400 validation errors without crashing. |

---

## 6. Product Roadmap (Post-Hackathon)
1. **Persistent Cloud Sync (Upstash Redis / Postgres):** Migrate the server device registry and optional team workspaces from local/ephemeral storage to durable cloud persistence with role-based access control.
2. **Hosted Shareable Client Sign-Off Links:** Generate unique, expiring read-only URLs (`/signoff/[id]`) where clients can tick checkboxes, type missing answers directly, and cryptographically countersign the SHA-256 Scope-Lock receipt.
3. **Direct CRM & Messaging Webhooks:** Export confirmed developer checklists directly to Linear/Jira/Notion and receive incoming WhatsApp Business API messages automatically.
