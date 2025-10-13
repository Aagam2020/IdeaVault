// app/api/evaluate/route.ts
import { NextResponse } from "next/server";

/** A small shape for the structured result we want to return to the UI */
type EvalResult = {
  oneLiner: string;
  summary: string;
  market: string;
  strengths: string[];
  risks: string[];
  nextSteps: string[];
  score: number; // 0-100
  verdict: "green" | "yellow" | "red";
};

const DEFAULT_MODEL = process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";

/** Build a crisp JSON-only instruction for the model */
function buildPrompt({
  oneLiner,
  audience,
  price,
  extras,
}: {
  oneLiner: string;
  audience?: string;
  price?: string;
  extras?: string;
}) {
  return `
You are a pragmatic VC analyst. Evaluate the startup idea below and output **only valid JSON** that matches the schema. 
Do not add explanations, markdown, or code fences.

Idea (one line): "${oneLiner}"
Target audience (optional): "${audience || ""}"
Pricing (optional): "${price || ""}"
Extra context (optional): "${extras || ""}"

Return JSON with this exact shape and keys:

{
  "oneLiner": string,
  "summary": string,
  "market": string,
  "strengths": [string, ...],
  "risks": [string, ...],
  "nextSteps": [string, ...],
  "score": number,          // 0-100
  "verdict": "green" | "yellow" | "red"
}

Guidelines:
- "summary": 3–5 sentences, plain text.
- "market": 1–2 sentences on user & market sizing/urgency.
- "strengths": 3–6 crisp bullets.
- "risks": 3–6 crisp bullets with concrete concerns.
- "nextSteps": 3–6 specific, actionable steps.
- "score": be realistic; average ideas ~50–65, exceptional >80.
- "verdict": 
    green   => score >= 75
    yellow  => 55–74
    red     => <55
`;
}

/** Robustly pull JSON out of a model response string */
function extractJson(text: string): any {
  // Try the whole string first
  try {
    return JSON.parse(text);
  } catch {}

  // Try to find the outermost {...} block
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    const slice = text.slice(start, end + 1);
    try {
      return JSON.parse(slice);
    } catch {}
  }
  throw new Error("Model did not return valid JSON.");
}

export async function POST(req: Request) {
  try {
    const hfKey = process.env.HUGGINGFACE_API_KEY;
    if (!hfKey) {
      return NextResponse.json(
        { error: "Server missing HUGGINGFACE_API_KEY." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({} as any));

    // Accept both "oneLiner" and the legacy "oneLine" from the UI
    const idea: string | undefined = body?.oneLiner || body?.oneLine;

    if (!idea || !idea.trim()) {
      return NextResponse.json(
        { error: "Missing 'oneLiner' in request body" },
        { status: 400 }
      );
    }

    // Optional extra fields from your UI (safe to omit)
    const audience: string | undefined = body?.audience;
    const price: string | undefined = body?.price;
    const extras: string | undefined = body?.extras;

    const prompt = buildPrompt({
      oneLiner: idea.trim(),
      audience,
      price,
      extras,
    });

    // Mistral-style chat formatting via Inference API
    // We ask the model to output ONLY JSON (enforced above)
    const inputs = `<s>[INST] ${prompt} [/INST]`;

    const response = await fetch(
      `https://api-inference.huggingface.co/models/${encodeURIComponent(
        DEFAULT_MODEL
      )}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${hfKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs,
          parameters: {
            max_new_tokens: 800,
            temperature: 0.5,
            return_full_text: false,
          },
        }),
        // HF free tier can be a bit slow at cold start
        // you can bump this if you see timeouts on first run
        // @ts-ignore
        next: { revalidate: 0 },
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Hugging Face API error: ${response.status} ${response.statusText}`,
          details: errText,
        },
        { status: 502 }
      );
    }

    // The Inference API often returns an array like:
    // [{ generated_text: "...response..." }]
    const data = await response.json();

    const text: string =
      Array.isArray(data)
        ? data[0]?.generated_text ?? JSON.stringify(data)
        : data?.generated_text ?? JSON.stringify(data);

    const parsed = extractJson(text) as EvalResult;

    // Minimal sanity checks to avoid crashing the UI
    if (!parsed?.oneLiner) parsed.oneLiner = idea;
    if (typeof parsed?.score !== "number") parsed.score = 60;
    if (!["green", "yellow", "red"].includes(parsed?.verdict)) {
      parsed.verdict = parsed.score >= 75 ? "green" : parsed.score >= 55 ? "yellow" : "red";
    }
    if (!Array.isArray(parsed.strengths)) parsed.strengths = [];
    if (!Array.isArray(parsed.risks)) parsed.risks = [];
    if (!Array.isArray(parsed.nextSteps)) parsed.nextSteps = [];
    if (!parsed.summary) parsed.summary = "";
    if (!parsed.market) parsed.market = "";

    return NextResponse.json(
      {
        ok: true,
        model: DEFAULT_MODEL,
        data: parsed,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        error: "Failed to evaluate idea.",
        details: err?.message || String(err),
      },
      { status: 500 }
    );
  }
}

// Optional: allow OPTIONS for CORS if you ever call this from another origin
export async function OPTIONS() {
  return NextResponse.json({}, { status: 200 });
}
