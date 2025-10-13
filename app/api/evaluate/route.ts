// app/api/evaluate/route.ts
import { NextResponse } from "next/server";

// If you already have a schema / type file, you can import it here and validate.
// import { IdeaEvaluationZod } from "@/lib/schema"; // optional

// Minimal schema instruction we’ll enforce via prompt.
// If your UI expects specific fields, list them here.
const JSON_SHAPE = `
Return ONLY valid JSON with this shape:
{
  "idea": string,
  "summary": string,
  "overall_score": number,            // 0-100
  "scores": {
    "market": number,                 // 0-10
    "product": number,                // 0-10
    "moat": number,                   // 0-10
    "timing": number                  // 0-10
  },
  "pros": string[],                   // 3-6 bullets
  "cons": string[],                   // 3-6 bullets
  "gtm": string,                      // brief go-to-market
  "risks": string[],                  // top risks
  "verdict": "green" | "yellow" | "red"
}
`;

const SYSTEM_RULES = `You are a pragmatic early-stage VC analyst.
Be concise but specific. No fluff. Use realistic numbers/ranges when helpful.
If the user input is too short or vague, make reasonable assumptions.
${JSON_SHAPE}`;

type ReqBody = {
  idea?: string;
  details?: string; // optional extra fields from your UI (if you have them)
};

export async function POST(req: Request) {
  try {
    const { idea, details }: ReqBody = await req.json();

    if (!idea || idea.trim().length === 0) {
      return NextResponse.json({ error: "Missing 'idea'." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY not set." }, { status: 500 });
    }

    // Gemini endpoint (v1beta) with JSON response enforced
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=" +
      apiKey;

    const userText = `Idea: ${idea}${details ? `\nDetails: ${details}` : ""}`;

    const body = {
      system_instruction: { parts: [{ text: SYSTEM_RULES }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: {
        // Ask Gemini to return strict JSON
        response_mime_type: "application/json",
      },
    };

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return NextResponse.json(
        { error: `Gemini error: ${resp.status} ${resp.statusText}`, detail: errText },
        { status: 502 }
      );
    }

    const data = await resp.json();

    // Gemini JSON is in candidates[0].content.parts[0].text
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ??
      data?.candidates?.[0]?.content?.parts?.[0]?.stringValue;

    if (!text) {
      return NextResponse.json(
        { error: "No content returned from Gemini." },
        { status: 502 }
      );
    }

    // Parse the model's JSON
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      // If the model returned markdown fences, try to strip them
      const cleaned = text
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "");
      parsed = JSON.parse(cleaned);
    }

    // Optional: validate with Zod if you have a schema
    // const result = IdeaEvaluationZod.safeParse(parsed);
    // if (!result.success) {
    //   return NextResponse.json({ error: "Invalid JSON shape", issues: result.error.issues }, { status: 422 });
    // }

    // Return to the UI (keep the top-level key if your UI expects it)
    return NextResponse.json({ data: parsed }, { status: 200 });
  } catch (err: any) {
    const msg = (err?.message || "").toLowerCase();
    if (msg.includes("quota") || msg.includes("429")) {
      return NextResponse.json(
        { error: "Gemini quota exceeded. Try again later." },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: "Failed to evaluate idea.", detail: String(err?.message || err) },
      { status: 500 }
    );
  }
}
