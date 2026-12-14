import { z } from "zod";
import { addCalendarDays, formatIsoUtc, parseIsoUtc } from "../domain/critical-path";
import { formatJurisdictionName } from "../storage/types";

export const ParsedTravelRequestSchema = z.object({
  intent: z.enum(["wfa_remote_stay", "relocation_case"]),
  employeeName: z.string().max(120).nullable().default(null),
  jurisdictionCode: z.string().min(2).max(4),
  jurisdictionName: z.string().min(2).max(80),
  city: z.string().min(1).max(80),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  durationDays: z.number().int().min(1).max(365),
  hasDependents: z.boolean(),
  hasContractSigningAuthority: z.boolean(),
  corridorId: z.string().nullable(),
  summary: z.string().min(5).max(300),
});

export type ParsedTravelRequest = z.infer<typeof ParsedTravelRequestSchema>;

interface LocationLexiconEntry {
  keywords: string[];
  code: string;
  defaultCity: string;
  corridorId: string | null;
}

const LOCATION_LEXICON: LocationLexiconEntry[] = [
  { keywords: ["lisbon", "lisboa", "porto", "portugal", "faro"], code: "PT", defaultCity: "Lisbon", corridorId: null },
  { keywords: ["berlin", "munich", "munchen", "frankfurt", "hamburg", "germany", "deutschland"], code: "DE", defaultCity: "Berlin", corridorId: "DE_BLUE_CARD" },
  { keywords: ["bucharest", "bucuresti", "cluj", "timisoara", "iasi", "romania"], code: "RO", defaultCity: "Bucharest", corridorId: "RO_HIGH_SKILLED" },
  { keywords: ["chisinau", "moldova", "balti"], code: "MD", defaultCity: "Chisinau", corridorId: "MD_IT_PARK_PERMIT" },
  { keywords: ["amsterdam", "rotterdam", "utrecht", "eindhoven", "netherlands", "holland"], code: "NL", defaultCity: "Amsterdam", corridorId: "NL_HSM_SPONSOR" },
  { keywords: ["london", "manchester", "edinburgh", "uk", "united kingdom", "britain", "england"], code: "UK", defaultCity: "London", corridorId: "UK_SKILLED_WORKER" },
  { keywords: ["madrid", "barcelona", "valencia", "malaga", "spain"], code: "ES", defaultCity: "Barcelona", corridorId: null },
  { keywords: ["paris", "lyon", "nice", "france"], code: "FR", defaultCity: "Paris", corridorId: null },
  { keywords: ["tallinn", "estonia"], code: "EE", defaultCity: "Tallinn", corridorId: null },
  { keywords: ["warsaw", "krakow", "poland"], code: "PL", defaultCity: "Warsaw", corridorId: null },
  { keywords: ["dublin", "ireland"], code: "IE", defaultCity: "Dublin", corridorId: null },
  { keywords: ["milan", "rome", "roma", "italy"], code: "IT", defaultCity: "Milan", corridorId: null },
];

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MOBILITY_SIGNAL_RE =
  /\b(remote|wfa|work|travel|stay|days?|weeks?|months?|relocat|visa|permit|blue card|embassy|apostille|passport|spouse|dependent|signing|contract|lisbon|porto|portugal|berlin|munich|germany|madrid|barcelona|spain|amsterdam|netherlands|london|uk|bucharest|romania|chisinau|moldova|paris|france|tallinn|estonia|warsaw|poland|dublin|ireland|milan|rome|italy)\b/i;

export function isMobilityDomainPrompt(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (trimmed.length < 3) return false;
  if (MOBILITY_SIGNAL_RE.test(trimmed)) return true;
  if (/\d{4}-\d{2}-\d{2}/.test(trimmed)) return true;
  return false;
}

function buildIso(year: number, month: number, day: number): string | null {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const iso = `${year}-${mm}-${dd}`;
  try {
    parseIsoUtc(iso);
    return iso;
  } catch {
    return null;
  }
}

function extractNaturalDates(
  text: string,
  referenceDate: string
): { startDate: string; endDate: string; durationDays: number } {
  const ref = parseIsoUtc(referenceDate);
  const refYear = ref.getUTCFullYear();

  // 1. Explicit ISO dates: e.g. 2026-10-05 to 2026-11-01
  const isoMatches = [...text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]);
  if (isoMatches.length >= 2) {
    const start = isoMatches[0];
    const end = isoMatches[1] >= start ? isoMatches[1] : start;
    const diff = Math.max(
      1,
      Math.round((parseIsoUtc(end).getTime() - parseIsoUtc(start).getTime()) / 86_400_000) + 1
    );
    return { startDate: start, endDate: end, durationDays: Math.min(365, diff) };
  }

  // 2. Duration expression: "28 days" / "4 weeks"
  let explicitDuration: number | null = null;
  const daysMatch = text.match(/\b(\d{1,3})\s*(?:remote\s+)?days?\b/i);
  const weeksMatch = text.match(/\b(\d{1,2})\s*weeks?\b/i);
  if (daysMatch) {
    explicitDuration = Math.max(1, Math.min(365, Number(daysMatch[1])));
  } else if (weeksMatch) {
    explicitDuration = Math.max(1, Math.min(365, Number(weeksMatch[1]) * 7));
  }

  // 3. Month-day pairs: "Oct 5" or "5 Oct" optionally with year
  const mdPattern =
    /\b(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(\d{4}))?|(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s*(\d{4}))?)\b/gi;

  const parsedDates: Array<{ month: number; day: number; year?: number }> = [];
  for (const m of text.matchAll(mdPattern)) {
    const monthName = (m[1] ?? m[5] ?? "").toLowerCase();
    const dayNum = Number(m[2] ?? m[4]);
    const yearNum = m[3] ?? m[6] ? Number(m[3] ?? m[6]) : undefined;
    const monthNum = MONTHS[monthName];
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      parsedDates.push({ month: monthNum, day: dayNum, year: yearNum });
    }
  }

  if (parsedDates.length >= 2) {
    const first = parsedDates[0];
    const second = parsedDates[1];
    const startYear = first.year ?? refYear;
    let endYear = second.year ?? startYear;
    const startIso = buildIso(startYear, first.month, first.day) ?? referenceDate;
    let endIso = buildIso(endYear, second.month, second.day) ?? startIso;
    if (endIso < startIso && !second.year) {
      endYear += 1;
      endIso = buildIso(endYear, second.month, second.day) ?? startIso;
    }
    const diff = Math.max(
      1,
      Math.round((parseIsoUtc(endIso).getTime() - parseIsoUtc(startIso).getTime()) / 86_400_000) + 1
    );
    return { startDate: startIso, endDate: endIso, durationDays: Math.min(365, diff) };
  }

  if (isoMatches.length === 1) {
    const startDate = isoMatches[0];
    const durationDays = explicitDuration ?? 21;
    return {
      startDate,
      endDate: addCalendarDays(startDate, durationDays - 1),
      durationDays,
    };
  }

  if (parsedDates.length === 1) {
    const first = parsedDates[0];
    const year = first.year ?? refYear;
    const candidate = buildIso(year, first.month, first.day) ?? referenceDate;
    const startDate = candidate < referenceDate && !first.year
      ? (buildIso(year + 1, first.month, first.day) ?? candidate)
      : candidate;
    const durationDays = explicitDuration ?? 21;
    return {
      startDate,
      endDate: addCalendarDays(startDate, durationDays - 1),
      durationDays,
    };
  }

  // Fallback to referenceDate + 7 days with parsed or default 21-day window
  const defaultStart = formatIsoUtc(new Date(ref.getTime() + 7 * 86_400_000));
  const durationDays = explicitDuration ?? 21;
  return {
    startDate: defaultStart,
    endDate: addCalendarDays(defaultStart, durationDays - 1),
    durationDays,
  };
}

function capitalizeWord(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word;
}

function extractEmployeeName(prompt: string): string | null {
  const relocateMatch = prompt.match(
    /\b[Rr]elocate\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s+(?:to|from|for)\b/
  );
  if (relocateMatch) return relocateMatch[1].trim();

  const leadMatch = prompt.match(
    /^([A-Z][a-z]+\s+[A-Z][a-z]+)\s+(?:needs?|wants?|requests?|requesting|working|travels?|traveling)\b/
  );
  if (leadMatch) return leadMatch[1].trim();

  const forMatch = prompt.match(
    /\b[Ff]or\s+([A-Z][a-z]+\s+[A-Z][a-z]+)\b/
  );
  if (forMatch && !/^(Blue Card|Opportunity Card|Skilled Worker|Moldova|Germany|Portugal|Spain|Romania|Netherlands|United Kingdom)$/i.test(forMatch[1])) {
    return forMatch[1].trim();
  }
  return null;
}

export function parseTravelRequestDeterministic(
  prompt: string,
  referenceDate: string
): ParsedTravelRequest {
  const lower = prompt.toLowerCase();

  let matchedLoc: LocationLexiconEntry = LOCATION_LEXICON[0];
  let matchedCity = matchedLoc.defaultCity;

  for (const loc of LOCATION_LEXICON) {
    const hit = loc.keywords.find((kw) => new RegExp(`\\b${kw}\\b`, "i").test(lower));
    if (hit) {
      matchedLoc = loc;
      const isCountry = [
        "portugal",
        "germany",
        "deutschland",
        "romania",
        "moldova",
        "netherlands",
        "holland",
        "uk",
        "united kingdom",
        "britain",
        "england",
        "spain",
        "france",
        "estonia",
        "poland",
        "ireland",
        "italy",
      ].includes(hit.toLowerCase());
      matchedCity = isCountry ? loc.defaultCity : capitalizeWord(hit);
      break;
    }
  }

  const { startDate, endDate, durationDays } = extractNaturalDates(prompt, referenceDate);

  const hasDependents = /\b(dependent|spouse|wife|husband|partner|family|children|kids)\b/i.test(
    prompt
  );
  const hasContractSigningAuthority =
    /\b(signing\s+authority|sign\s+contracts?|contract\s+signing|executive|vp|vice\s+president|director|sales\s+lead|general\s+counsel|board)\b/i.test(
      prompt
    );

  const isRelocation = /\b(relocat|blue\s*card|chancenkarte|work\s*permit|visa|embassy|chisinau\s+to)\b/i.test(
    prompt
  );

  const intent = isRelocation && matchedLoc.corridorId ? "relocation_case" : "wfa_remote_stay";
  const jurisdictionName = formatJurisdictionName(matchedLoc.code);
  const employeeName = extractEmployeeName(prompt);

  return ParsedTravelRequestSchema.parse({
    intent,
    employeeName,
    jurisdictionCode: matchedLoc.code,
    jurisdictionName,
    city: matchedCity,
    startDate,
    endDate,
    durationDays,
    hasDependents,
    hasContractSigningAuthority,
    corridorId: matchedLoc.corridorId,
    summary: `Parsed ${durationDays}-day ${intent === "relocation_case" ? "relocation" : "WFA stay"} in ${matchedCity}, ${jurisdictionName} (${startDate} to ${endDate}).`,
  });
}
