import { ParsedTravelRequest, ParsedTravelRequestSchema, parseTravelRequestDeterministic } from "./fallback";

export type RequestedAiProvider = "auto" | "gemini" | "openai" | "anthropic" | "deterministic";
export type ResolvedAiSource = "gemini" | "openai" | "anthropic" | "deterministic";

export interface ParseTravelOptions {
  referenceDate: string;
  providerOverride?: RequestedAiProvider;
  byokApiKey?: string;
}

export interface ParseTravelResult {
  parsed: ParsedTravelRequest;
  source: ResolvedAiSource;
  model: string | null;
  fallbackReason: string | null;
}

export function getAvailableAiProviders() {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    deterministic: true,
  };
}

export function resolveAiProviderAndKey(options: {
  providerOverride?: RequestedAiProvider;
  byokApiKey?: string;
}): { provider: ResolvedAiSource; apiKey: string | null } {
  const envPref = (process.env.RELOCPILOT_AI_PROVIDER?.trim().toLowerCase() ??
    "auto") as RequestedAiProvider;
  const preferred =
    options.providerOverride && options.providerOverride !== "auto"
      ? options.providerOverride
      : envPref;

  const byok = options.byokApiKey?.trim() || "";
  const geminiKey =
    preferred === "gemini" && byok ? byok : process.env.GEMINI_API_KEY?.trim() || "";
  const openaiKey =
    preferred === "openai" && byok ? byok : process.env.OPENAI_API_KEY?.trim() || "";
  const anthropicKey =
    preferred === "anthropic" && byok ? byok : process.env.ANTHROPIC_API_KEY?.trim() || "";

  if (preferred === "deterministic") return { provider: "deterministic", apiKey: null };
  if (preferred === "gemini")
    return geminiKey ? { provider: "gemini", apiKey: geminiKey } : { provider: "deterministic", apiKey: null };
  if (preferred === "openai")
    return openaiKey ? { provider: "openai", apiKey: openaiKey } : { provider: "deterministic", apiKey: null };
  if (preferred === "anthropic")
    return anthropicKey
      ? { provider: "anthropic", apiKey: anthropicKey }
      : { provider: "deterministic", apiKey: null };

  if (geminiKey || (byok && byok.startsWith("AIza"))) {
    return { provider: "gemini", apiKey: byok.startsWith("AIza") ? byok : geminiKey };
  }
  if (openaiKey || (byok && byok.startsWith("sk-") && !byok.startsWith("sk-ant-"))) {
    return {
      provider: "openai",
      apiKey: byok.startsWith("sk-") && !byok.startsWith("sk-ant-") ? byok : openaiKey,
    };
  }
  if (anthropicKey || (byok && byok.startsWith("sk-ant-"))) {
    return { provider: "anthropic", apiKey: byok.startsWith("sk-ant-") ? byok : anthropicKey };
  }
  return { provider: "deterministic", apiKey: null };
}

const SYSTEM_PROMPT = `You are a Global Mobility and Cross-Border Tax Compliance parser.
Extract structured mobility request fields and return ONLY valid JSON matching:
{
  "intent": "wfa_remote_stay" | "relocation_case",
  "employeeName": "Full name if mentioned, otherwise null",
  "jurisdictionCode": "2-letter ISO code (PT, DE, RO, MD, NL, UK, ES, FR, EE, PL, IE, IT)",
  "jurisdictionName": "Country name in English",
  "city": "City name",
  "startDate": "YYYY-MM-DD",
  "endDate": "YYYY-MM-DD",
  "durationDays": integer >= 1,
  "hasDependents": boolean,
  "hasContractSigningAuthority": boolean,
  "corridorId": "DE_BLUE_CARD" | "DE_CHANCENKARTE" | "RO_HIGH_SKILLED" | "MD_IT_PARK_PERMIT" | "NL_HSM_SPONSOR" | "UK_SKILLED_WORKER" | null,
  "summary": "Short factual summary without em-dashes"
}`;

function extractJson(rawText: string): unknown {
  const trimmed = rawText.trim();
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = match ? match[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function callGemini(apiKey: string, userPrompt: string): Promise<{ text: string; model: string }> {
  const model = "gemini-2.5-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini error ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  if (!text) throw new Error("Empty Gemini response");
  return { text, model };
}

async function callOpenAi(apiKey: string, userPrompt: string): Promise<{ text: string; model: string }> {
  const model = "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("Empty OpenAI response");
  return { text, model };
}

async function callAnthropic(apiKey: string, userPrompt: string): Promise<{ text: string; model: string }> {
  const model = "claude-3-5-haiku-latest";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 512,
      temperature: 0.1,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
  const data = (await res.json()) as {
    content?: Array<{ text?: string }>;
  };
  const text = data.content?.[0]?.text ?? "";
  if (!text) throw new Error("Empty Anthropic response");
  return { text, model };
}

export async function parseTravelRequestWithAi(
  prompt: string,
  options: ParseTravelOptions
): Promise<ParseTravelResult> {
  const { provider, apiKey } = resolveAiProviderAndKey(options);

  if (provider === "deterministic" || !apiKey) {
    return {
      parsed: parseTravelRequestDeterministic(prompt, options.referenceDate),
      source: "deterministic",
      model: null,
      fallbackReason: null,
    };
  }

  const fullPrompt = `Reference Date: ${options.referenceDate}\nUser Request: ${prompt}`;
  try {
    let raw: { text: string; model: string };
    if (provider === "gemini") raw = await callGemini(apiKey, fullPrompt);
    else if (provider === "openai") raw = await callOpenAi(apiKey, fullPrompt);
    else raw = await callAnthropic(apiKey, fullPrompt);

    const json = extractJson(raw.text);
    const validated = ParsedTravelRequestSchema.parse(json);
    return {
      parsed: validated,
      source: provider,
      model: raw.model,
      fallbackReason: null,
    };
  } catch (err) {
    return {
      parsed: parseTravelRequestDeterministic(prompt, options.referenceDate),
      source: "deterministic",
      model: null,
      fallbackReason: err instanceof Error ? err.message : "Provider unavailable",
    };
  }
}
