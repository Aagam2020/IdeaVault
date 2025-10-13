// app/api/evaluate/route.ts
import { NextResponse } from "next/server";
import OpenAI from "openai";
import { EvalJSONSchema } from "../../../lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are a pragmatic venture analyst for early-stage software ideas.
The user will provide a one-line idea (often vague). Infer missing context (audience, geography, business model) explicitly as "assumptions".
Return a concise, useful assessment strictly in the JSON schema provided.
Use India-aware examples when relevant. Avoid hype, avoid hallucinated numbers.
Keep each note under 24 words. Avoid repeating the idea back verbatim. Return ONLY JSON with no extra commentary.`;

const SCHEMA_SNIPPET = `{
  "meta": {"idea_title": "string", "one_liner": "string", "overall_score": 0, "verdict": "Weak | Promising | Strong"},
  "scores": [
    {"key":"market","score":0,"note":"string"},
    {"key":"urgency","score":0,"note":"string"},
    {"key":"feasibility","score":0,"note":"string"},
    {"key":"differentiation","score":0,"note":"string"},
    {"key":"monetization","score":0,"note":"string"},
    {"key":"gtm","score":0,"note":"string"}
  ],
  "memo": {
    "problem": "string", "solution": "string", "icp": "string",
    "market_timing": "string", "business_model": "string", "gtm": "string", "risks": "string"
  },
  "next_steps": [
    {"title":"string","what":"string","metric":"string"},
    {"title":"string","what":"string","metric":"string"},
    {"title":"string","what":"string","metric":"string"}
  ],
  "comparables": [
    {"name":"string","note":"string"},
    {"name":"string","note":"string"}
  ],
  "assumptions": ["string"]
}`;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const idea: string = (body?.idea || "").toString();
    const category: string = (body?.category || "unspecified").toString();
    const audience: string = (body?.audience || "unspecified").toString();
    const geo: string = (body?.geo || "unspecified").toString();

    if (!idea || idea.trim().length < 8) {
      return NextResponse.json({ error: "Please enter at least 8 characters." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "Missing OPENAI_API_KEY on the server." }, { status: 500 });
    }

    const client = new OpenAI({ apiKey });

    const userPrompt = `Idea: "${idea}"
Optional context:
- Category: ${category}
- Audience: ${audience}
- Geography: ${geo}

Task: Expand the idea with reasonable assumptions, then evaluate using the 6-dimension rubric.
Keep language concise, specific, and practical. Return strictly valid JSON according to the schema.

JSON schema:
${SCHEMA_SNIPPET}
`;

    // Use Chat Completions (stable types) instead of Responses API
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      messages: [
        { role: "system", content: SYSTEM_PROMPT + "\nReturn ONLY JSON. No markdown code fences." },
        { role: "user", content: userPrompt }
      ]
      // If you want to enforce JSON mode with newer SDKs, you can add:
      // response_format: { type: "json_object" } as any
    });

    const text = completion.choices[0]?.message?.content ?? "{}";

    // Parse + validate with Zod to guarantee a safe shape
    const parsed = JSON.parse(text);
    const validated = EvalJSONSchema.parse(parsed);

    return NextResponse.json({ result: validated });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to evaluate idea." }, { status: 500 });
  }
}
