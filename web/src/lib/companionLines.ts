/**
 * Short, witty, lovable flirting copy bank for Momo (boy) & Mili (girl).
 * Every line stays punchy (3-8 words), rotates via a session shuffle bag
 * so learners rarely see repeats, and adapts softly to time of day.
 */
import type { CompanionAction } from "@/lib/activity";
import type { LearnerGender } from "@/lib/types";

const USED_KEY = "veyskill_buddy_line_bag_v1";

const REACTION_COMEBACKS_MILI = [
  "Blushing right now!",
  "Okay, you're trouble.",
  "Making me smile harder.",
  "Don't stop now, cutie.",
  "Right back at you!",
  "Favorite human confirmed.",
];

const REACTION_COMEBACKS_MOMO = [
  "Stop, I'm blushing!",
  "You're seriously charming.",
  "Instant smile unlocked.",
  "Keep winning for me.",
  "Right back at you!",
  "Best study partner ever.",
];

const ANGRY_COMEBACKS_MILI = [
  "Okay fine… you win!",
  "Mad? Gone instantly.",
  "Hmph… maybe I smiled.",
  "Apology accepted, cutie!",
  "Caught blushing mid-pout.",
  "Alright, you're forgiven!",
];

const ANGRY_COMEBACKS_MOMO = [
  "Fine, can't stay mad!",
  "One heart broke my pout.",
  "Okay okay, I'm smiling!",
  "Forgiven—don't do it again!",
  "You always disarm me.",
  "Mad? Forgot why already.",
];

const MISSYOU_COMEBACKS_MILI = [
  "Okay, way better now!",
  "Missed that heart so much.",
  "Biggest hug right back.",
  "Smile officially restored!",
  "Stay right here with me.",
  "That fixed everything fast.",
];

const MISSYOU_COMEBACKS_MOMO = [
  "Feeling way better now!",
  "Instant mood upgrade!",
  "Sending the warmest hug.",
  "Okay, I'm grinning again.",
  "Never leave too long!",
  "Heart officially recharged.",
];

const MILI_LINES: Record<CompanionAction, string[]> = {
  welcome: [
    "Hey cutie, missed you!",
    "My favorite mind is back.",
    "Look who showed up glowing.",
    "Hi you, ready to shine?",
  ],
  focus: [
    "Focused looks good on you.",
    "Brains and charm? Unfair.",
    "Locked in—I'm obsessed.",
    "Watch you glow right now.",
  ],
  checkin: [
    "Still stealing my attention?",
    "Quick check—doing amazing, cutie.",
    "Thinking of you right now.",
    "Still crushing it, superstar?",
  ],
  water: [
    "Sip water for me, cutie?",
    "Hydrate! Stay glowing.",
    "Quick sip—pretty please.",
    "Water break, bright mind.",
  ],
  celebrate: [
    "Okay wow, show-off!",
    "Biggest fan right here!",
    "You just brightened my day!",
    "Too brilliant to handle!",
  ],
  heart: [
    "Stealing my heart again.",
    "Tiny heart just for you.",
    "Sweetest energy right now.",
    "Falling for that focus.",
  ],
  "heart-hands": [
    "Little heart for you!",
    "All smiles for you today.",
    "Saving my cheers for you.",
    "Too cute, too smart.",
  ],
  kiss: [
    "Little kiss. Keep winning.",
    "Sweet kiss—go shine!",
    "Sending a spark your way.",
    "Big wink. Keep going.",
  ],
  cheer: [
    "Cheering way too loud!",
    "Effort looks charming on you.",
    "You're magnetic today!",
    "Go steal the spotlight!",
  ],
  jump: [
    "Look at you go!",
    "Can't stop grinning right now.",
    "Energy check: ten/ten!",
    "Happy dance for you!",
  ],
  thinking: [
    "Plot twist: you ace this.",
    "Bright idea—you're winning.",
    "Wait, you're kinda genius.",
    "Big brain moment incoming.",
  ],
  search: [
    "Searching cuter… zero results.",
    "Pick something fun for us.",
    "What catches your eye?",
    "Let's explore together!",
  ],
  create: [
    "Let's build something great.",
    "Best duo right here.",
    "Creating with you? Yes please.",
    "New course, new sparks.",
  ],
  quiz: [
    "Go wow them, genius.",
    "Sharp mind energy right now.",
    "Watch you breeze past this.",
    "Rooting for that 100%!",
  ],
  certificate: [
    "Your name looks gold here.",
    "Certified heart-stealer!",
    "Save that victory dance.",
    "Proud doesn't even cover it.",
  ],
  thumbsup: [
    "Effortlessly brilliant, as always.",
    "Ten out of ten charm!",
    "Raising the bar again!",
    "Smooth work, cutie.",
  ],
  coffee: [
    "Cozy mug, sweeter with you.",
    "Coffee break? I'm here.",
    "Warm sips, sharp focus.",
    "Cute break—back to winning.",
  ],
  reading: [
    "Taking notes… mostly admiring you.",
    "Studying beside you hits different.",
    "Smart looks adorable today.",
    "Quietly rooting for you.",
  ],
  angry: [
    "Hey! Stop ignoring me, cutie!",
    "Hmph! Look at me first!",
    "Excuse me—where's my attention?",
    "Getting jealous of that tab!",
    "Pout mode officially activated.",
    "One smile or I stay mad!",
    "Too busy to flirt back?",
    "Fine, I'll cross my arms.",
    "Hey genius, don't forget me!",
    "I demand a cute break!",
    "Stealing glances? Say hi already!",
    "Cute when mad? Don't test me.",
  ],
  missyou: [
    "I miss you already, cutie.",
    "Come back—it's quiet here.",
    "Missed that cute smile today.",
    "Studying feels lonely solo.",
    "Just wanted to see you.",
    "My heart missed a beat.",
    "Stay a little longer, okay?",
    "Missing my favorite person!",
    "Don't leave me hanging here.",
    "Promise you'll come right back?",
    "Low battery—need your smile.",
    "Kinda obsessed with missing you.",
  ],
};

const MOMO_LINES: Record<CompanionAction, string[]> = {
  welcome: [
    "Hey cutie, missed you!",
    "Look who showed up glowing.",
    "Best part of my day!",
    "Hi you, ready to crush it?",
  ],
  focus: [
    "Focused looks so good.",
    "Brains and charm? Unfair.",
    "Locked in—I'm obsessed.",
    "Can't take my eyes off.",
  ],
  checkin: [
    "Still stealing my attention?",
    "Quick smile for you.",
    "Checking on my favorite mind.",
    "Still unstoppable today?",
  ],
  water: [
    "Sip water for me?",
    "Hydrate and stay radiant.",
    "Quick sip, superstar?",
    "Water break—you earned it.",
  ],
  celebrate: [
    "Okay wow, show-off!",
    "Biggest fan right here!",
    "Sending a wink your way!",
    "Proud smile unlocked!",
  ],
  heart: [
    "Stealing my heart again.",
    "Big fan of that mind.",
    "Sweetest energy right now.",
    "Making my day brighter.",
  ],
  "heart-hands": [
    "Little heart for you!",
    "Too cute, too smart.",
    "Saving my cheers for you.",
    "Honestly? You're brilliant.",
  ],
  kiss: [
    "Big wink. Keep winning.",
    "Sending a spark your way!",
    "Charming and unstoppable.",
    "Go shine, superstar!",
  ],
  cheer: [
    "Cheering way too loud!",
    "You make effort look effortless.",
    "Magnetic energy right now!",
    "Own the room today!",
  ],
  jump: [
    "Look at you go!",
    "Happy dance for you!",
    "Energy check: ten/ten!",
    "Can't stop smiling here.",
  ],
  thinking: [
    "Plot twist: you ace this.",
    "Bright idea—you're winning.",
    "Seriously sharp mind.",
    "Genius moment incoming.",
  ],
  search: [
    "Searching cooler… zero results.",
    "Pick something fun for us.",
    "What catches your eye?",
    "Let's explore together!",
  ],
  create: [
    "Let's build something great.",
    "Best duo right here.",
    "Making this look easy.",
    "New course, new sparks.",
  ],
  quiz: [
    "Go wow them, genius.",
    "Sharp mind energy today.",
    "Rooting for that 100%!",
    "Watch you crush this.",
  ],
  certificate: [
    "Your name looks gold here.",
    "Certified superstar!",
    "Save that victory dance.",
    "Unbelievably proud of you.",
  ],
  thumbsup: [
    "Effortlessly brilliant, always.",
    "Ten out of ten charm!",
    "Raising the bar again!",
    "Smooth work today.",
  ],
  coffee: [
    "Warm mug, brighter focus.",
    "Sweet break, sharper mind.",
    "Coffee vibes with you.",
    "Tiny pause—keep glowing.",
  ],
  reading: [
    "Taking notes… mostly admiring you.",
    "Studying beside you hits different.",
    "Smart looks great today.",
    "Quietly rooting for you.",
  ],
  angry: [
    "Hey! Quit ignoring me already!",
    "Hmph—am I invisible now?",
    "Jealous of your screen right now.",
    "Excuse me, where's my hello?",
    "Arms crossed till you smile.",
    "Too focused to flirt back?",
    "One wink and I forgive you.",
    "I'm pouting—yes, officially.",
    "Stop ghosting your favorite guy!",
    "Don't make me stay grumpy.",
    "Hey superstar, look over here!",
    "Cute when angry? Guilty.",
  ],
  missyou: [
    "I miss you already, cutie.",
    "It's too quiet without you.",
    "Missed my favorite smile today.",
    "Hey—don't vanish on me.",
    "My screen feels empty solo.",
    "Just popped in—missed you.",
    "Stay a little longer, okay?",
    "Missing your energy right now.",
    "Come back and cheer me up?",
    "Low mood—cured by your smile.",
    "Hate when you're away long.",
    "Can't wait to see you next.",
  ],
};

function readUsedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(USED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function writeUsedSet(set: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    const arr = Array.from(set).slice(-80);
    window.sessionStorage.setItem(USED_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

const ANGRY_LINES_MOMO_CLEAN = [
  "Hey! Quit ignoring me already!",
  "Hmph—am I invisible now?",
  "Jealous of your screen right now.",
  "Excuse me, where's my hello?",
  "Arms crossed till you smile.",
  "Too focused to flirt back?",
  "One wink and I forgive you.",
  "I'm pouting—yes, officially.",
  "Stop ghosting your favorite buddy!",
  "Don't make me stay grumpy.",
  "Hey superstar, look over here!",
  "Cute when angry? Guilty.",
];

/**
 * Extra warm, loving-friend lines tailored to how the learner wants to be addressed
 * (independent of whether they chose Momo or Mili).
 */
const GENDER_TAILORED_LINES: Record<
  Exclude<LearnerGender, "neutral">,
  Partial<Record<CompanionAction, string[]>>
> = {
  male: {
    welcome: [
      "Hey handsome, missed you!",
      "Look who showed up, cutie.",
      "My favorite guy is back!",
    ],
    focus: [
      "Focused looks handsome on you.",
      "Brains and charm, mister?",
      "Locked in—my favorite guy.",
    ],
    checkin: [
      "Hey handsome, still crushing it?",
      "Thinking of my favorite guy.",
    ],
    water: [
      "Sip water for me, handsome?",
      "Stay sharp & hydrated, mister.",
    ],
    celebrate: [
      "Okay wow, handsome show-off!",
      "Biggest fan of you, legend!",
    ],
    kiss: [
      "Sweet kiss, handsome—keep going.",
      "Big wink for my favorite guy.",
    ],
    angry: [
      "Hey handsome, don't ignore me!",
      "Hmph! Look at me, mister!",
    ],
    missyou: [
      "I missed you, handsome.",
      "Too quiet without my favorite guy.",
    ],
  },
  female: {
    welcome: [
      "Hey gorgeous, missed you!",
      "My favorite girl is back!",
      "Look who showed up glowing.",
    ],
    focus: [
      "Focused looks stunning on you.",
      "Brains and grace, gorgeous?",
      "Locked in—queen energy!",
    ],
    checkin: [
      "Hey gorgeous, doing amazing!",
      "Thinking of my favorite girl.",
    ],
    water: [
      "Sip water for me, gorgeous?",
      "Hydrate and keep glowing, queen.",
    ],
    celebrate: [
      "Okay wow, gorgeous brilliance!",
      "Proud of my favorite girl!",
    ],
    kiss: [
      "Sweet kiss, gorgeous—keep shining.",
      "Big wink for my favorite girl.",
    ],
    angry: [
      "Hey gorgeous, don't ignore me!",
      "Hmph! Give me a smile, queen!",
    ],
    missyou: [
      "I missed you, gorgeous.",
      "Too quiet without my favorite girl.",
    ],
  },
};

const GENDER_TAILORED_COMEBACKS: Record<
  Exclude<LearnerGender, "neutral">,
  string[]
> = {
  male: [
    "Okay handsome, you win!",
    "Making me blush, mister!",
    "My favorite guy right here.",
  ],
  female: [
    "Okay gorgeous, you win!",
    "Making me blush, queen!",
    "My favorite girl right here.",
  ],
};

function getTimeWelcomeLine(
  name?: string,
  hour = new Date().getHours(),
  userGender: LearnerGender = "neutral"
): string | null {
  const greet = name ? `, ${name}` : "";
  const pet =
    userGender === "male"
      ? "handsome"
      : userGender === "female"
      ? "gorgeous"
      : "cutie";
  if (hour >= 5 && hour < 11) return `Morning ${pet}${greet}—coffee ready?`;
  if (hour >= 22 || hour < 5) return `Late-night genius${greet}? Stay warm.`;
  return null;
}

/**
 * Picks a short, fresh loving-friend / playful flirting line tailored to
 * the learner's chosen buddy (Momo or Mili) AND optional address preference
 * (male / female / neutral), rotating cleanly via a session shuffle bag.
 */
export function pickFreshCompanionLine(
  gender: "boy" | "girl",
  action: CompanionAction,
  firstName?: string,
  hourOverride?: number,
  userGender: LearnerGender = "neutral"
): string {
  const cleanName =
    firstName && firstName.trim().length >= 2 && !firstName.includes("@")
      ? firstName.trim().split(" ")[0]
      : undefined;

  if (action === "welcome") {
    const timeLine = getTimeWelcomeLine(cleanName, hourOverride, userGender);
    const used = readUsedSet();
    if (timeLine && !used.has(`tod:${timeLine}`)) {
      used.add(`tod:${timeLine}`);
      writeUsedSet(used);
      return timeLine;
    }
  }

  const baseBank =
    gender === "girl"
      ? MILI_LINES[action]
      : action === "angry"
      ? ANGRY_LINES_MOMO_CLEAN
      : MOMO_LINES[action];
  const tailored =
    userGender !== "neutral"
      ? GENDER_TAILORED_LINES[userGender]?.[action] ?? []
      : [];
  const rawPool =
    tailored.length > 0
      ? [...tailored, ...(baseBank ?? [])]
      : baseBank && baseBank.length > 0
      ? baseBank
      : MILI_LINES.welcome;
  const pool = Array.from(new Set(rawPool));
  const used = readUsedSet();
  const bagPrefix = `${gender}:${userGender}:${action}:`;

  const available = pool
    .map((line, i) => ({ key: `${bagPrefix}${i}`, line }))
    .filter((item) => !used.has(item.key));

  const pickList =
    available.length > 0
      ? available
      : pool.map((line, i) => ({ key: `${bagPrefix}${i}`, line }));

  // Clear this action's old history cleanly when rotating back around
  if (available.length === 0) {
    for (const k of Array.from(used)) {
      if (k.startsWith(bagPrefix)) used.delete(k);
    }
  }

  // Prefer tailored lines slightly more often when user explicitly chose male/female
  const weighted =
    tailored.length > 0 && available.some((item) => tailored.includes(item.line))
      ? available.filter((item) => tailored.includes(item.line))
      : pickList;

  const chosen =
    Math.random() < 0.65 && weighted.length > 0
      ? weighted[Math.floor(Math.random() * weighted.length)]
      : pickList[Math.floor(Math.random() * pickList.length)];
  used.add(chosen.key);
  writeUsedSet(used);
  return chosen.line;
}

export function pickReactionComeback(
  gender: "boy" | "girl",
  exclude?: string,
  action?: CompanionAction,
  userGender: LearnerGender = "neutral"
): string {
  let pool: string[];
  if (action === "angry") {
    pool = gender === "girl" ? ANGRY_COMEBACKS_MILI : ANGRY_COMEBACKS_MOMO;
  } else if (action === "missyou") {
    pool = gender === "girl" ? MISSYOU_COMEBACKS_MILI : MISSYOU_COMEBACKS_MOMO;
  } else {
    pool = gender === "girl" ? REACTION_COMEBACKS_MILI : REACTION_COMEBACKS_MOMO;
  }
  const extra = userGender !== "neutral" ? GENDER_TAILORED_COMEBACKS[userGender] : [];
  const merged = extra.length > 0 ? [...extra, ...pool] : pool;
  const candidates = exclude ? merged.filter((l) => l !== exclude) : merged;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? merged[0];
}

export function randomRangeMs(minMinutes: number, maxMinutes: number): number {
  const span = Math.max(0, maxMinutes - minMinutes);
  return Math.round((minMinutes + Math.random() * span) * 60 * 1000);
}
