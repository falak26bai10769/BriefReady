import type { AuditItem, AuditResult, MissingItem, Owner, Priority, Status } from "./types";

type MockResult = Omit<
  AuditResult,
  "contradictions" | "injectionFlags" | "zeroWidthRemoved" | "mock"
>;

interface Rule {
  re: RegExp;
  req: string | ((m: string) => string);
  status: Status;
  owner: Owner;
  priority: Priority;
  note?: string;
}

const BUDGET_RE =
  /(₹|rs\.?|inr|\$|usd|eur|€)\s*\d[\d,]*(\.\d+)?|\b\d[\d,]*(\.\d+)?\s*(k|lakh|lac|rupees|dollars|usd|inr|rs)\b|(\bbudget\b|बजट)[^.!?\n]{0,25}?\b\d[\d,]{2,}\b|\b\d[\d,]{2,}\b[^.!?\n]{0,15}(\bbudget\b|बजट)/i;

const RULES: Rule[] = [
  // ---- Deliverables (what the builder is asked to make) ----
  { re: /e-?com+erce\s*(website|web site|site|store)?|online (store|shop)/i, req: "Build an e-commerce website", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(\d+\s*[- ]?pages?\s+)?(portfolio |business |company |corporate )?(website|web ?site)\b/i, req: "Build a website", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\blanding page\b/i, req: "Build a landing page", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(mobile|android|ios|iphone)\s+app(lication)?\b|\bapp\b/i, req: "Build a mobile/web app", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(clean |simple |analytics |admin )?dashboard\b/i, req: "Build a dashboard", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\badmin (panel|portal)\b/i, req: "Build an admin panel", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(log ?in|sign ?up|authentication|user accounts?)\b/i, req: "User login / accounts", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\bpayment( gateway)?s?\b|\b(razorpay|stripe|paypal|upi)\b/i, req: "Payment integration", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(blog|cms)\b/i, req: "Blog / content management", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\bseo\b/i, req: "SEO work", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(redesign|revamp|re-?do)\b/i, req: "Redesign an existing product", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(fix|bug|bugs|issue|not working|broken)\b/i, req: "Fix existing bugs or issues", status: "Confirmed", owner: "Builder", priority: "P1" },
  { re: /\b(api|integration|integrate|webhook)\b/i, req: "Third-party integration / API work", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(chatbot|chat bot|whatsapp bot)\b/i, req: "Build a chatbot", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\bai\b[^.!?\n]{0,20}\b(analytics|features?|tools?|integration)\b/i, req: "AI features (scope undefined)", status: "Unclear", owner: "Client", priority: "P2", note: "What exactly should the AI do?" },
  { re: /\b(logo|branding|brand identity)\b(?! files)/i, req: "Logo / branding involved", status: "Confirmed", owner: "Client", priority: "P2" },
  { re: /\b(video|reel|reels|editing)\b/i, req: "Video / editing work", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(content writing|copywriting|blog posts?|articles?)\b/i, req: "Content / copywriting work", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(social media|instagram|facebook|linkedin)\s+(posts?|management|marketing|ads?|campaign)/i, req: "Social media work", status: "Confirmed", owner: "Builder", priority: "P2" },
  { re: /\b(hire|hiring|looking for)\b[^.!?\n]{0,30}\b(developer|designer|freelancer|contractor|editor|writer)\b/i, req: "Hiring a freelancer / contractor", status: "Confirmed", owner: "Builder", priority: "P1" },

  // ---- Vague or subjective wording ----
  { re: /\b(modern|clean|simple|sleek|attractive|professional|user[- ]friendly|premium|beautiful|nice|good[- ]looking|catchy|fancy)\b/i, req: "Subjective style wording (needs a concrete reference)", status: "Unclear", owner: "Client", priority: "P2", note: "Ask for example sites or a style guide" },
  { re: /\b(fast|quick|quickly|scalable|secure|robust|flexible)\b/i, req: "Non-measurable quality wording", status: "Unclear", owner: "Client", priority: "P3", note: "Needs a measurable target" },
  { re: /\b(maybe|might|if possible|optional|shayad|ho sake to|something like)\b[^.!?\n]{0,40}/i, req: "Optional or uncertain request", status: "Unclear", owner: "Client", priority: "P3", note: "Is this in scope?" },
  { re: /\betc\.?|\band so on\b|\band more\b|\band all\b/i, req: "Open-ended list (scope not closed)", status: "Unclear", owner: "Client", priority: "P2", note: "What exactly is included?" },

  // ---- Timing ----
  { re: /\b(asap|urgent(ly)?|immediately|right away|jaldi)\b/i, req: "Urgent timing with no date", status: "Unclear", owner: "Client", priority: "P1", note: "Needs an exact deadline" },
  { re: /\b(next week|this week|tomorrow|next month|this month|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|in \d+\s*(days?|weeks?|months?)|within \d+\s*(days?|weeks?|months?)|(kal|parso|agle hafte|is hafte)( tak| tk)?)\b( tk| tak)?/i, req: "Deadline mentioned but vague or relative", status: "Unclear", owner: "Client", priority: "P1", note: "Relative deadline, confirm the date" },
  { re: /\b(\d{1,2}[\/-]\d{1,2}([\/-]\d{2,4})?|\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/i, req: "A specific date is mentioned", status: "Confirmed", owner: "Client", priority: "P1" },

  // ---- Budget ----
  { re: BUDGET_RE, req: "Budget figure stated", status: "Confirmed", owner: "Client", priority: "P1" },
  { re: /budget\s+(is\s+)?(flexible|open|negotiable|tight|low|limited)(\s+h(ai)?)?|(flexible|tight|low|limited)\s+budget|budget\s+flexible\s+h/i, req: "Budget described but no figure given", status: "Unclear", owner: "Client", priority: "P1", note: "No number given" },

  // ---- Client responsibilities ----
  { re: /\b(products?|logo|photos?|images?|content|text|copy|assets|data)\b[^.!?\n]{0,40}\b(later|baad m(e|ein)?)\b/i, req: "Client will supply materials later", status: "Confirmed", owner: "Client", priority: "P1" },
  { re: /\b(call|meeting|meet|quote|quotation|estimate|proposal)\b/i, req: "Client wants a call or a quote", status: "Confirmed", owner: "Builder", priority: "P2" },

  // ---- Corrections (self-contradiction) ----
  { re: /\b(actually|wait,? no|scratch that|sorry,? i mean|make it)\b[^.!?\n]{0,60}/i, req: "Requirement was changed mid-message", status: "Unclear", owner: "Client", priority: "P1", note: "Confirm which version is final" },
];

const REQUEST_WORDS =
  /\b(need|needs|want|wants|require|required|looking for|please|build|make|create|design|develop|add|setup|set up|should|must|chahiye|chahie|banani|bnani|banana|bnana|karna|karni|krna|banwana)\b/i;

const GREETING = /^(hi|hello|hey|hii+|dear|bhai|bhaiya|sir|madam|namaste|good (morning|evening|afternoon))\b[\s,!.-]*$/i;

const sentencesOf = (text: string): string[] =>
  (text.match(/[^.!?\n]+[.!?]?/g) ?? []).map((s) => s.trim()).filter(Boolean);

export function mockAnalyze(clean: string): MockResult {
  const items: AuditItem[] = [];
  const seen = new Set<string>();

  const addItem = (
    quote: string,
    req: string,
    status: Status,
    owner: Owner,
    priority: Priority,
    note?: string
  ) => {
    const key = quote.toLowerCase();
    if (!quote || seen.has(key) || !clean.includes(quote)) return;
    seen.add(key);
    items.push({
      id: `m${items.length + 1}`,
      status,
      requirement: req,
      owner,
      priority,
      source_quote: quote,
      note,
    });
  };

  // 1) Rule matches
  for (const r of RULES) {
    const m = clean.match(r.re);
    if (!m) continue;
    const quote = m[0].trim();
    const req = typeof r.req === "function" ? r.req(quote) : r.req;
    addItem(quote, req, r.status, r.owner, r.priority, r.note);
  }

  // 2) Fallback: unrecognised request-like sentences are surfaced for review
  const covered = (s: string) => {
    const start = clean.indexOf(s);
    const end = start + s.length;
    return items.some((it) => {
      const i = clean.indexOf(it.source_quote);
      return i >= start && i + it.source_quote.length <= end;
    });
  };

  for (const s of sentencesOf(clean)) {
    if (items.length >= 8) break;
    if (s.length < 12 || GREETING.test(s) || covered(s)) continue;
    if (REQUEST_WORDS.test(s)) {
      addItem(
        s,
        `Request to review: ${s.length > 90 ? s.slice(0, 90) + "…" : s}`,
        "Unclear",
        "Builder",
        "P2",
        "Not matched to a known pattern, check manually"
      );
    }
  }

  if (items.length === 0) {
    const first = sentencesOf(clean)[0] ?? clean.trim();
    addItem(first.slice(0, 160), "Message intent is unclear", "Unclear", "Client", "P1", "No clear request found");
  }

  // 3) Missing information
  const has = (re: RegExp) => re.test(clean);
  const missing: MissingItem[] = [];
  const add = (item: string, owner: Owner, priority: Priority, blocker: boolean) => {
    if (missing.some((m) => m.item === item)) return;
    missing.push({ id: `x${missing.length + 1}`, item, owner, priority, blocker, value: "To be confirmed" });
  };

  const dateRe = /\b\d{1,2}[\/-]\d{1,2}|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i;

  if (!has(BUDGET_RE)) add("Concrete budget figure", "Client", "P1", true);
  if (!has(dateRe)) add("Exact deadline date", "Client", "P1", true);
  if (has(/logo|brand/i)) add("Logo and brand files", "Client", "P2", false);
  if (has(/products?|catalog/i)) add("Product list and images", "Client", "P1", true);
  if (has(/payment|checkout|e-?com+erce|store/i)) add("Preferred payment provider (Razorpay, Stripe, etc.)", "Client", "P1", true);
  if (has(/website|web ?site|landing|blog|portfolio/i)) {
    add("Page list / sitemap", "Client", "P1", true);
    add("Who provides text and photos", "Client", "P2", false);
  }
  if (has(/\bapp\b/i)) add("Target platform (iOS, Android or both)", "Client", "P1", true);
  if (has(/dashboard|analytics|report/i)) add("Data source and key metrics to show", "Client", "P1", true);
  if (has(/log ?in|sign ?up|accounts?/i)) add("User roles and login method", "Client", "P2", false);
  if (has(/redesign|fix|bug|existing/i)) add("Access to the existing code or site", "Client", "P1", true);
  if (has(/\b(modern|clean|simple|premium|professional|nice|beautiful)\b/i)) add("Reference sites or style examples", "Client", "P2", false);
  add("Definition of done / acceptance criteria", "Client", "P2", false);
  if (has(/website|web ?site|app|dashboard|store/i)) add("Hosting and domain ownership", "Client", "P3", false);
  add("Main decision-maker and approval process", "Client", "P3", false);

  // 4) Brief (anything not stated stays exactly "To be confirmed")
  const TBC = "To be confirmed";
  const firstRequest = sentencesOf(clean).find((s) => REQUEST_WORDS.test(s) && !GREETING.test(s));
  const confirmedBuilder = items.filter((i) => i.status === "Confirmed" && i.owner === "Builder");
  const timeMatch =
    clean.match(/\b(asap|urgent(ly)?|next week|this week|tomorrow|next month|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|in \d+\s*(days?|weeks?|months?)|within \d+\s*(days?|weeks?|months?))\b/i) ??
    clean.match(dateRe);
  const budgetMatch = clean.match(BUDGET_RE);
  const techMatches = Array.from(
    new Set(
      (clean.match(/\b(react native|react|next\.?js|node\.?js|wordpress|shopify|woocommerce|flutter|laravel|django|python|php|figma|webflow|wix|stripe|razorpay|firebase|mongodb|mysql|postgres)\b/gi) ?? []).map((t) => t.toLowerCase())
    )
  );

  const brief: MockResult["brief"] = {
    goal: firstRequest ? (firstRequest.length > 160 ? firstRequest.slice(0, 160) + "…" : firstRequest) : TBC,
    deliverables: confirmedBuilder.length ? confirmedBuilder.map((i) => i.requirement).join("; ") : TBC,
    timeline: timeMatch ? timeMatch[0] : TBC,
    budget: budgetMatch ? budgetMatch[0].trim() : TBC,
    tech: techMatches.length ? techMatches.join(", ") : TBC,
    dod: TBC,
  };

  // 5) Questions (4 to 5, most important first)
  const qFor = (m: MissingItem): string => {
    const t = m.item.toLowerCase();
    if (t.includes("budget")) return "What budget range should I plan for?";
    if (t.includes("deadline")) return "What is the exact date you need this delivered by?";
    if (t.includes("payment")) return "Which payment provider do you want to use?";
    if (t.includes("product")) return "Can you share the product list and images, and by when?";
    if (t.includes("page list")) return "Which pages do you need, and roughly how many?";
    if (t.includes("platform")) return "Should this be for iOS, Android, or both?";
    if (t.includes("data source")) return "What data should it show, and where does that data come from?";
    if (t.includes("login") || t.includes("roles")) return "Who will log in, and how (email, phone, Google)?";
    if (t.includes("access")) return "Can you share access to the current site or code?";
    if (t.includes("reference")) return "Can you share two or three examples of the style you like?";
    if (t.includes("logo")) return "Do you already have a logo and brand files?";
    if (t.includes("text and photos")) return "Who will provide the text and photos for the site?";
    if (t.includes("definition")) return "How will we both know the work is finished?";
    if (t.includes("hosting")) return "Who owns the hosting and domain?";
    return `Could you clarify: ${m.item.toLowerCase()}?`;
  };

  const questions = missing.slice(0, 5).map(qFor);
  const fillers = [
    "What is the main goal of this project?",
    "Who will review and approve the final work?",
    "Is there anything you want left out of the first version?",
  ];
  for (const f of fillers) {
    if (questions.length >= 4) break;
    questions.push(f);
  }

  const followups = [
    { title: "Gentle nudge: waiting for answers to the scope questions", hours: 24 },
    { title: "Follow-up: confirm scope and share a summary", hours: 72 },
    { title: "Final check-in before closing the lead", hours: 168 },
  ];

  return { items, missing, brief, questions, followups };
}
