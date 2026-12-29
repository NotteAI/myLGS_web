import type { ExampleGroup } from "@/lib/platform-examples";
import { matchScore, traitsFromAnswers, type PlatformId } from "@/lib/platforms";

/**
 * Concierge content: the questions asked in each section and the rules that turn
 * answers into recommendations. Pure data and functions, no UI or I/O, so every
 * reply can be reviewed (and tested) in one place.
 *
 * Legal content covers California only. Sources (checked December 2026):
 * - Buying process, fees, ages: California DOJ FAQ, https://oag.ca.gov/firearms/pubfaqs
 * - Lawful presence and "Federal Limits Apply" IDs: 11 CCR § 4045.1
 * - Nonimmigrant visas and exceptions: 18 U.S.C. § 922(d)(5), (g)(5) and (y)
 * - Current address on ID: 27 CFR §§ 478.11, 478.124; ATF Ruling 2001-5
 */

export type SectionId = "eligibility" | "process" | "decision" | "training" | "storage";

export interface Option {
  value: string;
  label: string;
  /** Stands in for the label in the "You said" recap, where "No" alone is unclear. */
  summary?: string;
  /** Shown but can't be picked. */
  disabled?: boolean;
}

export interface Question {
  id: string;
  text: string;
  help?: string;
  multi?: boolean;
  /** Set for long lists: renders a dropdown, with this as its empty choice. */
  selectPlaceholder?: string;
  options: Option[];
  /** Ask only when another question in the section has this answer. */
  showIf?: { question: string; value: string };
}

export interface Section {
  id: SectionId;
  name: string;
  ask: string;
  intro: string;
  questions: Question[];
}

/** Question id → selected option value(s). Multi-select answers are arrays. */
export type Answers = Record<string, string | string[] | undefined>;

export type Action =
  | { kind: "section"; label: string; section: SectionId }
  | { kind: "link"; label: string; href: string }
  /** Offered only when the inventory search has matches; otherwise links to shops. */
  | { kind: "stock"; term: string }
  | { kind: "shops"; label: string }
  /** Every licensed dealer nearby, not just shops in the network. */
  | { kind: "ffls"; label: string }
  | { kind: "ranges"; label: string };

/** Ammo for a firearm type, and its page on ammoseek.com/ammo/. */
export interface AmmoType {
  label: string;
  ammoSeekSlug: string;
}

const AMMO = {
  rimfire: { label: ".22 LR", ammoSeekSlug: "22lr" },
  nineMm: { label: "9mm", ammoSeekSlug: "9mm-luger" },
  gauge12: { label: "12-gauge", ammoSeekSlug: "12-gauge" },
  gauge20: { label: "20-gauge", ammoSeekSlug: "20-gauge" },
  nato556: { label: "5.56 NATO", ammoSeekSlug: "5.56x45mm-nato" },
} satisfies Record<string, AmmoType>;

export interface ReplyItem {
  tag: string;
  title: string;
  /** For a platform, follows "Pick it if:". */
  body: string;
  /** Ratings and pros and cons to show with it. */
  platform?: PlatformId;
  /** A firearm type to browse in the carousel, instead of a list row. */
  inCarousel?: boolean;
  /** Which rows of the platform_examples table to show, and for shotguns, in which gauge. */
  examples?: { group: ExampleGroup; gauge?: number };
  /** What it shoots, for comparing ammo prices. Left out when it depends on the model. */
  ammo?: AmmoType[];
  /** Legal warning, shown prominently. */
  warning?: { title: string; body: string };
  action?: Action;
}

export interface Reply {
  title: string;
  lead: string;
  items: ReplyItem[];
  note: string;
}

const opts = (o: Record<string, string>): Option[] =>
  Object.entries(o).map(([value, label]) => ({ value, label }));

/** States whose rules the replies cover. The rest are listed but can't be picked. */
const SUPPORTED_STATES = ["CA"];

const US_STATES_AND_TERRITORIES = {
  AL: "Alabama",
  AK: "Alaska",
  AS: "American Samoa",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  GU: "Guam",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  MP: "Northern Mariana Islands",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  PR: "Puerto Rico",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  VI: "U.S. Virgin Islands",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

export const SECTIONS: Section[] = [
  {
    id: "eligibility",
    name: "Eligibility",
    ask: "Am I legally eligible to buy?",
    intro:
      "A quick self-check against California and federal rules. The official answer comes from the background check at the shop.",
    questions: [
      {
        id: "state",
        text: "Where do you live?",
        help: "We only cover California right now. If you live somewhere else, ask a licensed dealer there about your state’s rules.",
        selectPlaceholder: "Select a state or territory",
        options: opts(US_STATES_AND_TERRITORIES).map((o) => ({
          ...o,
          disabled: !SUPPORTED_STATES.includes(o.value),
        })),
      },
      {
        id: "age",
        text: "How old are you?",
        options: opts({ minor: "Under 18", young: "18 to 20", adult: "21 or older" }),
      },
      {
        id: "idCard",
        text: "Which ID do you have?",
        options: opts({ ca: "California license or ID", other: "Out-of-state ID", none: "Neither" }),
      },
      {
        id: "idType",
        showIf: { question: "idCard", value: "ca" },
        text: "What’s printed at the top of your California ID?",
        help: "This decides whether you need a second document to show lawful presence in the U.S.",
        options: opts({
          real: "A gold bear with a star (REAL ID)",
          limits: "“Federal Limits Apply”",
          unsure: "Neither, or not sure",
        }),
      },
      {
        id: "idAddress",
        showIf: { question: "idCard", value: "ca" },
        text: "Does your California ID show the address where you live now?",
        help: "It has to be your home address, not a P.O. box.",
        options: [
          { value: "yes", label: "Yes", summary: "ID address is current" },
          { value: "no", label: "No", summary: "ID address is out of date" },
          { value: "unsure", label: "Not sure", summary: "Not sure of ID address" },
        ],
      },
      {
        id: "status",
        text: "What’s your citizenship or immigration status?",
        help: "Federal law treats these differently. We don’t send this to anyone, and it’s forgotten when you close the tab.",
        options: opts({
          citizen: "U.S. citizen or national",
          resident: "Permanent resident (green card)",
          visa: "Nonimmigrant visa, such as student, work or visitor",
          other: "Something else",
          private: "Rather not say",
        }),
      },
      {
        id: "history",
        text: "Could anything in your history block a purchase?",
        help: "For example: a felony or certain misdemeanor convictions, a restraining order, or an involuntary mental health hold. We don’t need to know which.",
        options: [
          { value: "no", label: "No", summary: "Nothing in my history" },
          { value: "maybe", label: "Maybe, I’m not sure", summary: "Not sure about my history" },
          { value: "private", label: "Rather not say", summary: "Rather not say about my history" },
        ],
      },
    ],
  },
  {
    id: "process",
    name: "Process",
    ask: "What does buying look like?",
    intro:
      "Tell us where you’re starting from and we’ll lay out the steps, the waiting time and the state fees.",
    questions: [
      {
        id: "before",
        text: "Have you bought a firearm before?",
        options: opts({ no: "No, this is my first", ca: "Yes, in California", other: "Yes, in another state" }),
      },
      {
        id: "fsc",
        text: "Do you have a Firearm Safety Certificate (FSC)?",
        options: opts({ yes: "Yes, it’s current", no: "No", unsure: "What’s an FSC?" }),
      },
      {
        id: "how",
        text: "How do you plan to buy?",
        options: opts({
          shop: "In stock at a local shop",
          online: "Online, shipped to a shop",
          person: "From another person",
          unsure: "Not sure yet",
        }),
      },
    ],
  },
  {
    id: "decision",
    name: "Purchase decision",
    ask: "What should I buy?",
    intro: "We suggest types to compare. A shop can help you choose a specific model.",
    questions: [
      {
        id: "use",
        multi: true,
        text: "What will you use it for?",
        help: "Pick any that apply.",
        options: [
          ...opts({
            home: "Home defense",
            target: "Target shooting",
            hunting: "Hunting",
            clays: "Clay sports",
          }),
          { value: "unsure", label: "Not sure yet", summary: "Not sure how I’ll use it" },
        ],
      },
      {
        id: "experience",
        text: "How much shooting have you done?",
        options: opts({ none: "None", some: "A few times", regular: "I shoot regularly" }),
      },
      {
        id: "budget",
        text: "What’s your total budget?",
        help: "Include storage, training and ammunition.",
        options: [
          ...opts({ low: "Under $500", mid: "$500 to $1,000", high: "Over $1,000" }),
          { value: "unsure", label: "Not sure yet", summary: "Not sure of my budget" },
        ],
      },
      {
        id: "priorities",
        multi: true,
        text: "What matters most to you?",
        help: "Pick any that apply.",
        options: opts({
          recoil: "Low recoil",
          simple: "Simple to operate",
          compact: "Compact to store",
          cheap: "Cheap to practice with",
        }),
      },
    ],
  },
  {
    id: "training",
    name: "Training",
    ask: "Where can I get training?",
    intro: "We’ll suggest a type of class and show you ranges close by.",
    questions: [
      {
        id: "goals",
        multi: true,
        text: "What do you want from training?",
        help: "Pick any that apply.",
        options: opts({
          basics: "Learn the basics",
          fsc: "Prepare for the FSC test",
          improve: "Improve my shooting",
          hunter: "Hunter education",
          ccw: "Concealed carry permit",
        }),
      },
      {
        id: "format",
        text: "How do you like to learn?",
        options: opts({
          solo: "One on one",
          group: "Small group",
          online: "Online first",
          any: "No preference",
        }),
      },
      {
        id: "distance",
        text: "How far will you travel?",
        options: opts({ "10": "10 miles", "25": "25 miles", "50": "50 miles" }),
      },
    ],
  },
  {
    id: "storage",
    name: "Safe storage",
    ask: "How do I store it safely?",
    intro: "Your home shapes the right setup. Plan it before pickup day.",
    questions: [
      {
        id: "household",
        multi: true,
        text: "Who lives in or visits your home?",
        help: "Pick any that apply.",
        options: opts({
          self: "Just me",
          adults: "Other adults",
          kids: "Children or teens",
          crisis: "Someone going through a hard time",
        }),
      },
      {
        id: "count",
        text: "How many firearms will you store?",
        options: opts({ one: "One firearm", few: "2 to 4 firearms", many: "5 or more firearms" }),
      },
      {
        id: "storagePriority",
        text: "What matters most?",
        options: opts({
          access: "Quick access for me",
          security: "Strongest protection",
          cost: "Lowest cost",
        }),
      },
      {
        id: "anchor",
        text: "Can you bolt a safe to the floor or wall?",
        options: [
          { value: "yes", label: "Yes", summary: "Can bolt a safe down" },
          { value: "rent", label: "No, I rent" },
          { value: "unsure", label: "Not sure", summary: "Not sure about bolting a safe" },
        ],
      },
    ],
  },
];

export const SECTION_IDS = SECTIONS.map((s) => s.id);

export function getSection(id: SectionId): Section {
  return SECTIONS.find((s) => s.id === id)!;
}

export function isAnswered(value: Answers[string]): boolean {
  return Array.isArray(value) ? value.length > 0 : !!value;
}

/** The questions to ask given the answers so far. */
export function visibleQuestions(section: Section, answers: Answers): Question[] {
  return section.questions.filter(
    (q) => !q.showIf || answers[q.showIf.question] === q.showIf.value
  );
}

/** Drops saved answers that are no longer offered, e.g. after a question changes. */
export function keepValidAnswers(answers: Answers): Answers {
  const valid: Answers = {};
  for (const q of SECTIONS.flatMap((s) => s.questions)) {
    const offered = (v: string) => q.options.some((o) => o.value === v && !o.disabled);
    const a = answers[q.id];
    if (q.multi && Array.isArray(a)) valid[q.id] = a.filter(offered);
    else if (!q.multi && typeof a === "string" && offered(a)) valid[q.id] = a;
  }
  return valid;
}

/** Labels of everything the user picked in a section, in question order. */
export function answerLabels(section: Section, answers: Answers): string[] {
  return visibleQuestions(section, answers).flatMap((q) => {
    const a = answers[q.id];
    return q.options
      .filter((o) => (Array.isArray(a) ? a.includes(o.value) : a === o.value))
      .map((o) => o.summary ?? o.label);
  });
}

const LEGAL_NOTE =
  "General information for California, not legal advice. Check current rules with the California DOJ or your dealer.";

const URLS = {
  dojForms: "https://oag.ca.gov/firearms/forms",
  fscStudyGuide: "https://oag.ca.gov/system/files/media/fsc-study-guide.pdf",
  hunterEducation: "https://wildlife.ca.gov/Hunter-Education",
  federalVisaRule: "https://www.law.cornell.edu/uscode/text/18/922",
  dmvId: "https://www.dmv.ca.gov/portal/driver-licenses-identification-cards/",
};

const toSection = (section: SectionId, label: string): Action => ({ kind: "section", section, label });
const toLink = (href: string, label: string): Action => ({ kind: "link", href, label });

function includes(a: Answers, question: string, value: string): boolean {
  const v = a[question];
  return Array.isArray(v) && v.includes(value);
}

function eligibilityReply(a: Answers): Reply {
  if (a.age === "minor") {
    return {
      title: "You can’t buy a firearm yet",
      lead: "Dealers can’t sell to anyone under 18. You can still learn safe handling with a parent or guardian.",
      items: [
        {
          tag: "Meanwhile",
          title: "Take a youth safety or hunter education class",
          body: "Go with a parent or guardian and check the class’s age rules.",
          action: toSection("training", "Go to training"),
        },
      ],
      note: LEGAL_NOTE,
    };
  }

  const items: ReplyItem[] = [];
  let title = "You look ready to start";
  let lead =
    "Nothing you told us would stop you from starting a purchase. The state background check makes the final call.";

  const hasCaliforniaId = a.idCard === "ca";
  const needsPresenceProof = hasCaliforniaId && a.idType === "limits";
  const needsAddressProof = hasCaliforniaId && a.idAddress === "no";

  if (needsPresenceProof || needsAddressProof) {
    title =
      needsPresenceProof && needsAddressProof
        ? "Bring two extra documents with your ID"
        : "Bring one extra document with your ID";
    lead = "Your California ID isn’t enough on its own. Have these ready before you go to a shop.";
  }
  const unanswered = visibleQuestions(getSection("eligibility"), a).some((q) => !isAnswered(a[q.id]));
  if (unanswered || a.status === "private") {
    title = "Here’s what we can tell so far";
    lead = "This covers only what you told us. The background check looks at everything.";
  }

  // Later checks take over the headline, so they run from least to most limiting.
  if (a.idCard === "other" || a.idCard === "none") {
    title = "Get your California ID first";
    lead = "Dealers need a California driver license or DMV-issued ID to start a sale.";
    items.push({
      tag: "Do first",
      title: "Apply for a California license or ID",
      body: "Do this before you go to a shop. If you already own firearms, ask about new-resident reporting.",
      action: toLink(URLS.dmvId, "See DMV requirements"),
    });
  }
  if (a.history === "maybe" || a.history === "private") {
    title = "Check your record before you buy";
    lead = "You can find out privately where you stand, without starting a purchase.";
    items.push({
      tag: "Do first",
      title: "Request a personal eligibility check",
      body: "The California DOJ can tell you whether you’re eligible to possess firearms. A firearms attorney can explain the result.",
      action: toLink(URLS.dojForms, "Find the DOJ form"),
    });
  }
  if (a.age === "young") {
    title = "Your options are limited until you’re 21";
    lead = "Dealers generally can’t sell to anyone under 21, with a few exceptions.";
    items.push({
      tag: "Exception",
      title: "Long guns with a valid hunting license",
      body: "At 18 to 20, a valid, unexpired California hunting license can allow some rifle and shotgun purchases. Handguns stay off the list.",
      action: toSection("training", "Go to hunter education"),
    });
  }

  if (a.status === "other") {
    title = "Get legal advice before you buy";
    lead = "Whether you can buy depends on your exact immigration status.";
    items.unshift({
      tag: "Do first",
      title: "Talk to an immigration or firearms attorney",
      body: "Federal law bars anyone who is in the U.S. unlawfully from having a firearm, and trying to buy one can have serious consequences. Get advice before you visit a shop.",
    });
  }
  if (a.status === "visa") {
    title = "Federal law generally bars you from buying";
    lead = "People admitted on a nonimmigrant visa can’t buy or have a firearm unless an exception applies.";
    items.unshift({
      tag: "Do first",
      title: "Find out whether you fit an exception",
      body: "Exceptions include holding a valid U.S. hunting license, being admitted for lawful hunting or sport shooting, certain foreign officials and police, and a waiver from the U.S. Attorney General. The dealer has to see proof and keep a copy. Talk to an attorney first.",
      action: toLink(URLS.federalVisaRule, "Read the federal law"),
    });
  }

  items.push({
    tag: "Bring",
    title: "Your California license or ID",
    body: "It must be valid and unexpired. The dealer uses it to confirm your identity, age and address.",
  });
  if (needsAddressProof || (hasCaliforniaId && a.idAddress === "unsure")) {
    items.push({
      tag: "Bring",
      title: needsAddressProof
        ? "A government document with your current address"
        : "If your ID’s address is out of date, a second document",
      body: "It must be issued by a government agency and show your name and current home address, such as a vehicle registration or property tax bill. A lease or a private company’s bill won’t work for this.",
    });
  }
  if (a.idType !== "real" || !hasCaliforniaId) {
    items.push({
      tag: "Bring",
      title: needsPresenceProof
        ? "Proof of lawful presence in the U.S."
        : "Proof of lawful presence, unless you have a REAL ID",
      body: "An ID marked “Federal Limits Apply” needs a second document, such as an unexpired U.S. passport, a certified U.S. birth certificate, a naturalization certificate or an unexpired green card. If the names don’t match, bring proof of the name change too.",
    });
  } else {
    items.push({
      tag: "Covered",
      title: "Proof of lawful presence",
      body: "Your REAL ID already shows this, so you don’t need a separate document for it.",
    });
  }
  if (a.status === "resident" || a.status === "visa") {
    items.push({
      tag: "Bring",
      title: a.status === "resident" ? "Your green card" : "Your I-94 record",
      body: "Buyers who aren’t U.S. citizens must give the dealer their alien registration number or I-94 number.",
    });
  }
  items.push(
    {
      tag: "For handguns",
      title: "Proof of California residency",
      body: "Handgun buyers also need a document such as a utility bill, a lease or a property deed.",
    },
    {
      tag: "You’ll need",
      title: "A Firearm Safety Certificate",
      body: "It’s a written test you can take at many gun shops. The fee is up to $25 and it lasts five years.",
      action: toSection("process", "See the full process"),
    }
  );
  return { title, lead, items, note: LEGAL_NOTE };
}

function processReply(a: Answers): Reply {
  const steps: Omit<ReplyItem, "tag">[] = [];

  if (a.fsc !== "yes") {
    steps.push({
      title: "Get your Firearm Safety Certificate",
      body: "Pass a written safety test with a DOJ Certified Instructor, often at the shop. Up to $25, with a second try included.",
      action: toLink(URLS.fscStudyGuide, "Open the DOJ study guide"),
    });
  }
  if (a.how === "online") {
    steps.push({
      title: "Choose a shop to receive it",
      body: "Before you order, confirm the shop accepts transfers, what it charges, and that the item is legal in California.",
      action: { kind: "ffls", label: "See FFLs near me" },
    });
  } else if (a.how === "person") {
    steps.push({
      title: "Meet the seller at a licensed dealer",
      body: "Private sales go through a dealer too. The dealer may add up to $10 per firearm. Call ahead to confirm they handle these.",
      action: { kind: "ffls", label: "See FFLs near me" },
    });
  } else {
    steps.push({
      title: "Choose at a local shop",
      body: "Compare in person and ask to handle a few.",
      action: { kind: "shops", label: "See shops near me" },
    });
  }
  steps.push(
    {
      title: "Fill out the paperwork",
      body: "The dealer submits your background check, called a DROS. State fees are $37.19.",
    },
    {
      title: "Wait 10 days",
      body: "The dealer keeps the firearm while the state runs the check. Use the time to set up storage.",
      action: toSection("storage", "Plan my storage"),
    },
    {
      title: "Show safe handling and pick up",
      body: "You’ll do a short handling demonstration, then take it home with an approved safety device.",
    }
  );

  return {
    title:
      a.before === "other"
        ? "California adds a few steps"
        : "Expect two shop visits, at least 10 days apart",
    lead:
      a.before === "no"
        ? "First-time buyers can often do most of this at one shop."
        : "Here’s the order things happen in, based on where you’re starting.",
    items: steps.map((s, i) => ({ tag: `Step ${i + 1}`, ...s })),
    note: `Fees and rules are from the California DOJ’s public FAQ. Shops may charge their own fees. ${LEGAL_NOTE}`,
  };
}

/** Penal Code 30515 covers semi-automatic centerfire rifles, including pistol caliber carbines. */
const COMPLIANCE_WARNING = {
  title: "Must be California-compliant",
  body: "California and some other states restrict these firearms. You must buy one in a compliant configuration and keep it that way. Swapping parts such as the grip, stock, muzzle device or magazine can turn it into an illegal assault weapon. Rules can change, so ask the shop what’s compliant before you buy or modify one.",
};

function decisionReply(a: Answers): Reply {
  if (a.age === "minor") {
    return {
      title: "Hold off on choosing for now",
      lead: "You told us you’re under 18, so dealers can’t sell to you yet.",
      items: [
        {
          tag: "Meanwhile",
          title: "Take a class with a parent or guardian",
          body: "You’ll learn safe handling and find out what you enjoy.",
          action: toSection("training", "Go to training"),
        },
      ],
      note: LEGAL_NOTE,
    };
  }

  const uses = (v: string) => includes(a, "use", v);
  const lowRecoil = includes(a, "priorities", "recoil");
  const longGunsOnly = a.age === "young";
  const types: ReplyItem[] = [];

  if (
    !isAnswered(a.use) ||
    uses("target") ||
    uses("unsure") ||
    lowRecoil ||
    includes(a, "priorities", "cheap") ||
    a.experience === "none"
  ) {
    types.push({
      tag: "Compare",
      title: ".22 LR rifle",
      inCarousel: true,
      platform: "rimfire",
      body: "You’re new, or you want to practice a lot.",
      examples: { group: "rimfire" },
      ammo: [AMMO.rimfire],
      action: { kind: "stock", term: "22 LR" },
    });
  }
  if (!longGunsOnly && (uses("home") || includes(a, "priorities", "compact"))) {
    types.push({
      tag: "Compare",
      title: "Full-size 9mm handgun",
      inCarousel: true,
      platform: "handgun",
      body: "Storage space is tight and you’ll keep training.",
      examples: { group: "handgun" },
      ammo: [AMMO.nineMm],
      action: { kind: "stock", term: "9mm" },
    });
  }
  if (uses("home") || uses("clays") || uses("hunting")) {
    types.push({
      tag: "Compare",
      title: lowRecoil ? "20-gauge shotgun" : "12 or 20-gauge shotgun",
      inCarousel: true,
      platform: lowRecoil ? "shotgun20" : "shotgun12",
      body: "You want one firearm for several uses.",
      examples: { group: "shotgun", gauge: lowRecoil ? 20 : undefined },
      ammo: lowRecoil ? [AMMO.gauge20] : [AMMO.gauge12, AMMO.gauge20],
      action: { kind: "stock", term: "shotgun" },
    });
  }
  // Semi-automatic centerfire rifles, like handguns, are 21 and over in California (Penal Code 27510).
  if (!longGunsOnly && (uses("home") || uses("target"))) {
    types.push({
      tag: "Compare",
      title: "Modern semi-auto rifle",
      inCarousel: true,
      platform: "semiauto",
      body: "You want a rifle for home and range, and you’ll keep it compliant.",
      examples: { group: "semiauto" },
      ammo: [AMMO.nato556],
      warning: COMPLIANCE_WARNING,
      action: { kind: "stock", term: "AR-15" },
    });
  }
  if (
    !longGunsOnly &&
    (uses("home") || (uses("target") && (lowRecoil || includes(a, "priorities", "cheap"))))
  ) {
    types.push({
      tag: "Compare",
      title: "Pistol caliber carbine",
      inCarousel: true,
      platform: "pcc",
      body: "You want a rifle that’s easy to shoot, with handgun ammunition.",
      examples: { group: "pcc" },
      ammo: [AMMO.nineMm],
      warning: COMPLIANCE_WARNING,
      action: { kind: "stock", term: "carbine" },
    });
  }
  if (uses("hunting")) {
    types.push({
      tag: "Compare",
      title: "Bolt-action hunting rifle",
      inCarousel: true,
      body: "The right caliber depends on what you hunt, so ask a shop that serves local hunters. You’ll need a hunting license too.",
      examples: { group: "bolt" },
      action: { kind: "stock", term: "bolt action" },
    });
  }
  if (types.length === 0) {
    types.push({
      tag: "Compare",
      title: "Ask a shop to show you a few types",
      body: "Tell them what you told us, and handle several before you decide.",
      action: { kind: "shops", label: "See shops near me" },
    });
  }

  // Closest match first. Ties keep the order above, which starts with the easiest to learn.
  const traits = traitsFromAnswers(a);
  const score = (t: ReplyItem) => (t.platform ? matchScore(t.platform, traits) : -1);
  types.sort((x, y) => score(y) - score(x));
  if (types.length > 1) types[0].tag = "Closest match";

  const items = [...types];
  if (a.experience !== "regular") {
    items.push({
      tag: "Try first",
      title: "Rent before you buy",
      body: "Call a range to ask what it rents, then shoot each type. What fits your hands matters more than what’s popular.",
      action: { kind: "ranges", label: "See ranges near me" },
    });
  }
  if (a.budget === "low") {
    items.push({
      tag: "Budget",
      title: "Set money aside for a lock box first",
      body: "Storage, a class and practice ammunition can use up much of this budget. Ask shops about used options.",
    });
  } else if (a.budget === "mid" || a.budget === "high") {
    items.push({
      tag: "Budget",
      title: "Leave room for the rest",
      body: "Set aside part of your budget for storage, a class and practice ammunition.",
    });
  }

  let lead = "This fits what you told us.";
  if (types.length > 1) lead = "These fit what you told us, starting with the closest match.";
  if (uses("home") && uses("target")) {
    lead =
      "You want something practical at home and enjoyable at the range. We start with the closest match.";
  }
  if (longGunsOnly) {
    lead = "We left out handguns and semi-automatic centerfire rifles because you’re under 21. Other rifles and shotguns generally need a hunting license at your age.";
  }

  return {
    title: "Start here",
    lead,
    items,
    note: "Suggestions are general. Handle and try a firearm before you decide, and confirm that the model can be sold in California.",
  };
}

function trainingReply(a: Answers): Reply {
  const wants = (v: string) => includes(a, "goals", v);
  const basics = wants("basics") || !isAnswered(a.goals);
  const format =
    a.format === "solo"
      ? " Ask for a one-on-one lesson."
      : a.format === "group"
        ? " Ask for a small group class."
        : a.format === "online"
          ? " Some providers let you do the classroom part online."
          : "";
  const items: ReplyItem[] = [];

  if (basics) {
    items.push({
      tag: "Start with",
      title: "Intro to firearm safety",
      body: `Safe handling, loading and unloading, and your first supervised shots. Ask whether equipment is included.${format}`,
      action: { kind: "ranges", label: "Ask a range near me" },
    });
  }
  if (wants("fsc")) {
    items.push({
      tag: "Prepare",
      title: "FSC study guide and test",
      body: "Read the free DOJ study guide, then take the test at a shop with a certified instructor.",
      action: toLink(URLS.fscStudyGuide, "Open the study guide"),
    });
  }
  if (wants("improve")) {
    items.push({
      tag: "Build skill",
      title: "Coached range session",
      body: `Get feedback on grip, stance and trigger control.${basics ? "" : format}`,
      action: { kind: "ranges", label: "Ask a range near me" },
    });
  }
  if (wants("hunter")) {
    items.push({
      tag: "Required",
      title: "California hunter education",
      body: "You need this before your first hunting license. Online and in-person options exist.",
      action: toLink(URLS.hunterEducation, "See course options"),
    });
  }
  if (wants("ccw")) {
    items.push({
      tag: "Check first",
      title: "Your county’s approved course list",
      body: "The agency that issues your permit, usually the sheriff, decides which courses count. Check its website before you pay.",
    });
  }

  return {
    title: basics ? "Take an intro class before you buy" : "Here’s where to start",
    lead: "An instructor can also help you work out what suits you.",
    items,
    note: "Confirm schedules, prices and age limits with the provider.",
  };
}

function storageReply(a: Answers): Reply {
  const kids = includes(a, "household", "kids");
  const crisis = includes(a, "household", "crisis");
  const rents = a.anchor === "rent";
  const items: ReplyItem[] = [];

  if (crisis) {
    items.push({
      tag: "Do first",
      title: "Store firearms away from home for now",
      body: "Putting distance between a person in crisis and a firearm saves lives. Ask a local shop or range whether it offers temporary storage. Call or text 988 for support at any hour.",
      action: { kind: "shops", label: "See shops near me" },
    });
  }

  if (a.count === "many" || a.storagePriority === "security") {
    items.push({
      tag: "Best fit",
      title: "Full-size gun safe",
      body: `Choose one with room to grow. ${
        rents
          ? "Check with your landlord before you anchor it."
          : "Bolt it down so it can’t be tipped or carried off."
      }`,
      action: { kind: "stock", term: "gun safe" },
    });
  } else if (a.storagePriority === "access") {
    items.push({
      tag: "Best fit",
      title: "Quick-access lock box",
      body: `Opens fast for you with a keypad or fingerprint and stays locked for everyone else. ${
        rents ? "A security cable holds it in place without drilling." : "Bolt it down if you can."
      }`,
      action: { kind: "stock", term: "lock box" },
    });
  } else {
    items.push({
      tag: "Best fit",
      title: "Locking steel box or cabinet",
      body: `A lower-cost way to keep firearms locked and out of sight.${
        rents ? " Use a security cable if you can’t drill." : ""
      }`,
      action: { kind: "stock", term: "lock box" },
    });
  }

  items.push(
    {
      tag: "Add",
      title: "A cable or trigger lock",
      body: "It’s a second barrier inside the box. Ask your shop which ones are on the state’s approved list.",
    },
    kids
      ? {
          tag: "Habit",
          title: "Keep it locked, and keep the code to yourself",
          body: "Assume children know where it is. Store ammunition locked separately and change the code if anyone sees it.",
        }
      : {
          tag: "Habit",
          title: "Lock it whenever it’s not on you",
          body: "Store ammunition locked separately, and check the lock before you leave home.",
        }
  );

  return {
    title: crisis
      ? "Consider storing it outside your home"
      : kids
        ? "Lock it up before it comes home"
        : "Set up storage before pickup day",
    lead: crisis
      ? "While someone at home is struggling, the safest place for a firearm is somewhere else."
      : kids
      ? "With children or teens around, every firearm needs to be locked whenever it isn’t in your control."
      : "The 10-day wait gives you time to have this ready.",
    items,
    note: LEGAL_NOTE,
  };
}

const REPLIES: Record<SectionId, (a: Answers) => Reply> = {
  eligibility: eligibilityReply,
  process: processReply,
  decision: decisionReply,
  training: trainingReply,
  storage: storageReply,
};

export function getReply(id: SectionId, answers: Answers): Reply {
  return REPLIES[id](answers);
}
