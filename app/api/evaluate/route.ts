// app/api/evaluate/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";

// If you already have a schema in lib/schema.ts keep this import.
// Otherwise, this local fallback schema matches the UI we made.
let IdeaSchema: z.ZodTypeAny;
try {
  // @ts-ignore – your project already has this in /lib/schema.ts
  ({ IdeaSchema } = await import("@/lib/schema"));
} catch {
  IdeaSchema = z.object({
    headline: z.string(),
    summary: z.string(),
    score: z.number().min(0).max(100),
    pros: z.array(z.string()),
    cons: z.array(z.string()),
    demand_signals: z.array(z.string()),
    risks: z.array(z.string()),
    suggested_mvp: z.string(),
  });
}

// --- CONFIG ----
const HF_MODEL =
  process.env.HF_MODEL || "HuggingFaceH4/zephyr-7b-beta"; // safe public instruct model
const HF_URL = `https://api-inference.huggingface.co/models/${HF_MODEL}`;

export const runtime = "nodejs"; // safest for external fetch

type BodyIn = {
  oneLiner: string;
  // advanced fields are optional; keep as string or undefined
  audience?: string;
  market?: string;
  constraints?: string;
};

function buildPrompt(input: BodyIn) {
  const { oneLiner, audience, market, constraints } = input;

  return `
You are a pragmatic product strategist. Evaluate the idea and return ONLY a strict JSON object that matches this TypeScript schema:

{
  "headline": string,
  "summary": string,
  "score": number, // 0-100
  "pros": string[],
  "cons": string[],
  "demand_signals": string[],
  "risks": string[],
  "suggested_mvp": string
}

Rules:
- Return valid JSON only (no backticks or extra text).
- Keep it concise but useful.
- "score" must be a number 0..100.

Idea (one-line): "${oneLiner}"
${audience ? `Target audience: ${audience}` : ""}
${market ? `Market: ${market}` : ""}
${constraints ? `Constraints: ${constraints}` : ""}
`.trim();
}

function extractJson(text: string) {
  // Try raw first
  try {
    return JSON.parse(text);
  } catch {}

  // Try to extract the first JSON object in the text
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {}
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const token = process.env.HUGGINGFACE_API_KEY;
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Missing HUGGINGFACE_API_KEY" },
        { status: 500 }
      );
    }

    const body = (await req.json()) as BodyIn;
   const idea = body?.oneLiner || body?.oneLine; // support both
if (!idea?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Missing 'oneLiner' in request body" },
        { status: 400 }
      );
    }

const prompt = buildPrompt({ oneLiner: idea, ...body });

    const hfRes = await fetch(HF_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        // Disable caching to reduce "cold" model surprises
        "x-use-cache": "false",
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          max_new_tokens: 900,
          temperature: 0.25,
          return_full_text: false,
        },
      }),
    });

    if (!hfRes.ok) {
      const errText = await hfRes.text();
      return NextResponse.json(
        { ok: false, error: `HF error: ${hfRes.status} ${errText}` },
        { status: 502 }
      );
    }

    // HF inference responses can be:
    // - an array like [{ generated_text: "..." }]
    // - a string (rare)
    const data = await hfRes.json();

    let txt: string =
      Array.isArray(data) && data.length && data[0]?.generated_text
        ? data[0].generated_text
        : typeof data === "string"
        ? data
        : JSON.stringify(data);

    const parsed = extractJson(txt);
    if (!parsed) {
      return NextResponse.json(
        { ok: false, error: "Model did not return valid JSON", raw: txt },
        { status: 500 }
      );
    }

    const check = IdeaSchema.safeParse(parsed);
    if (!check.success) {
      return NextResponse.json(
        { ok: false, error: "JSON failed validation", issues: check.error.issues, raw: parsed },
        { status: 422 }
      );
    }

    return NextResponse.json({ ok: true, data: check.data });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Unknown server error" },
      { status: 500 }
    );
    }
}
