import type { Answers } from "@/lib/concierge";

export const TRAITS = [
  { id: "recoil", label: "Low recoil" },
  { id: "cheap", label: "Cheap practice" },
  { id: "simple", label: "Easy to learn" },
  { id: "compact", label: "Compact to store" },
  { id: "home", label: "Home defense" },
  { id: "versatile", label: "Versatility" },
] as const;

export type TraitId = (typeof TRAITS)[number]["id"];
export type PlatformId = "rimfire" | "handgun" | "shotgun12" | "shotgun20" | "semiauto" | "pcc";

export interface Platform {
  role: string;
  /** 1 to 5, where higher is always better for the buyer. Editorial judgment, not measured data. */
  ratings: Record<TraitId, number>;
  strengths: string[];
  weaknesses: string[];
  /** Why a shotgun must be aimed; opens the buckshot spread dialog. */
  callout?: string;
}

const SHOTGUN: Platform = {
  role: "The all-rounder",
  ratings: { recoil: 1, cheap: 2, simple: 2, compact: 1, home: 4, versatile: 5 },
  strengths: ["Covers clays, bird hunting and home defense", "Different loads suit different jobs"],
  weaknesses: ["Strong recoil, and takes a lot of practice", "Long, so hard to store"],
  callout: "It must be aimed, even at 10 yards and in.",
};

export const PLATFORMS: Record<PlatformId, Platform> = {
  rimfire: {
    role: "The trainer",
    ratings: { recoil: 5, cheap: 5, simple: 5, compact: 2, home: 1, versatile: 3 },
    strengths: ["Gentle enough for long practice", "Low-cost ammunition"],
    weaknesses: ["Not usually a first choice for home defense", "Long, so it needs more storage space"],
  },
  handgun: {
    role: "The compact one",
    ratings: { recoil: 3, cheap: 3, simple: 2, compact: 5, home: 4, versatile: 2 },
    strengths: ["Fits in a small lock box", "Easier to control than a small pistol"],
    weaknesses: ["Takes a lot of practice to shoot well", "Limited use for clays or hunting"],
  },
  shotgun12: SHOTGUN,
  shotgun20: {
    ...SHOTGUN,
    ratings: { ...SHOTGUN.ratings, recoil: 2 },
    strengths: ["Less recoil than a 12-gauge", ...SHOTGUN.strengths],
    weaknesses: ["Still kicks, and takes a lot of practice", "Long, so hard to store"],
  },
  semiauto: {
    role: "The modern rifle",
    ratings: { recoil: 4, cheap: 2, simple: 3, compact: 2, home: 4, versatile: 3 },
    strengths: ["Light recoil for a centerfire rifle", "Easier to aim than a handgun"],
    weaknesses: ["Very loud indoors", "Strict rules on parts and features"],
  },
  pcc: {
    role: "The in-between",
    ratings: { recoil: 4, cheap: 3, simple: 4, compact: 3, home: 4, versatile: 2 },
    strengths: ["Easier to aim than a handgun", "Fires handgun ammunition, usually 9mm"],
    weaknesses: ["Bigger to store than a handgun", "Strict rules on parts and features"],
  },
};

const asList = (value: Answers[string]) => (Array.isArray(value) ? value : value ? [value] : []);

/** The traits a user's earlier answers point to. Beginners also get the ones that make learning easier. */
export function traitsFromAnswers(a: Answers): TraitId[] {
  const priorities = asList(a.priorities);
  const uses = asList(a.use).filter((u) => u !== "unsure");
  const beginner = a.experience === "none";
  return TRAITS.map((t) => t.id).filter((id) => {
    if (beginner && (id === "recoil" || id === "simple")) return true;
    if (id === "home") return uses.includes("home");
    if (id === "versatile") return uses.length > 1;
    return priorities.includes(id);
  });
}

/** How well a platform fits the chosen traits: the sum of its ratings for them. */
export function matchScore(platform: PlatformId, traits: TraitId[]) {
  return traits.reduce((sum, id) => sum + PLATFORMS[platform].ratings[id], 0);
}
