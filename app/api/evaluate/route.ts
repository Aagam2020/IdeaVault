// app/api/evaluate/route.ts
import { NextResponse } from "next/server";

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

const DEFAULT_MODEL =
  process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";

/** Try to pull the idea text from many possible keys + GET ?q= */
async function getIdeaFromRequest(req: Request): Promise<string | undefined> {
  // Handle GET ?q= idea
  if (req.method === "GET") {
    const url = new URL(req.url);
    const q = url.searchParams.get("q");
    if (q && q.trim()) return q.trim();
    return undefined;
  }

  // POST/OPTIONS/etc with body
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const CANDIDATE_KEYS = [
    "oneLiner",
    "oneLine",
    "oneliner",
    "one_liner",
    "line",
    "idea",
    "prompt",
    "text",
    "input",
    "query",
    "q",
  ];

  for (const k of CANDIDATE_KEYS) {
    const v = body?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }

  return undefined;
}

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

function extractJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {}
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

async function callHF(prompt: string) {
  const hfKey = process.env.HUGGINGFACE_API_KEY;
  if (!hfKey) throw new Error("Server missing HUGGINGFACE_API_KEY.");

  const inputs = `<s>[INST] ${prompt} [/INST]`;

  const res = await fetch(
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
      // @ts-ignore
      next: { revalidate: 0 },
    }
  );

  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(
      `Hugging Face API error: ${res.status} ${res.statusText} ${t}`
    );
  }

  const data = await res.json();
  const text: string = Array.isArray(data)
    ? data[0]?.generated_text ?? JSON.stringify(data)
    : data?.generated_text ?? JSON.stringify(data);

  return text;
}

function sanitize(parsed: any, fallbackOneLiner: string): EvalResult {
  const out: EvalResult = {
    oneLiner: parsed?.oneLiner || fallbackOneLiner,
    summary: parsed?.summary || "",
    market: parsed?.market || "",
    strengths: Array.isArray(parsed?.strengths) ? parsed.strengths : [],
    risks: Array.isArray(parsed?.risks) ? parsed.risks : [],
    nextSteps: Array.isArray(parsed?.nextSteps) ? parsed.nextSteps : [],
    score:
      typeof parsed?.score === "number"
        ? parsed.score
        : 60,
    verdict:
      ["green", "yellow", "red"].includes(parsed?.verdict)
        ? parsed.verdict
        : (parsed?.score ?? 60) >= 75
        ? "green"
        : (parsed?.score ?? 60) >= 55
        ? "yellow"
        : "red",
  };
  return out;
}

export async function POST(req: Request) {
  try {
    const idea = await getIdeaFromRequest(req);
    if (!idea) {
      return NextResponse.json(
        {
          error:
            "Missing 'oneLiner' in request body (accepted keys: oneLiner, oneLine, oneliner, idea, prompt, text, input, query, q).",
        },
        { status: 400 }
      );
    }

    // optional extras if the UI sends them (safe to ignore if absent)
    let extras: any = {};
    try {
      extras = await req.json();
    } catch {}
    const prompt = buildPrompt({
      oneLiner: idea,
      audience: extras?.audience,
      price: extras?.price,
      extras: extras?.extras,
    });

    const raw = await callHF(prompt);
    const parsed = extractJson(raw);
    const clean = sanitize(parsed, idea);

    return NextResponse.json(
      { ok: true, model: DEFAULT_MODEL, data: clean },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: "Failed to evaluate idea.", details: err?.message || String(err) },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  // Allow GET /api/evaluate?q=Your+idea
  return POST(req);
}

export async function OPTIONS() {
  return NextResponse.json({}, { status: 200 });
}
