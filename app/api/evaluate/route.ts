import { NextResponse } from "next/server";

/**
 * Minimal JSON contract your UI can consume.
 * Adjust fields if your frontend expects different names.
 */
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
${JSON_SHAPE}
`;

type ReqBody = {
  idea?: string;
  // Add any extra optional fields from your UI here:
  details?: string;
};

export async function POST(req: Request) {
  try {
    const { idea, details }: ReqBody = await req.json();

    if (!idea || idea.trim().length === 0) {
      return NextResponse.json({ error: "Missing 'idea'." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not set on the server." },
        { status: 500 }
      );
    }

    // Stable v1 endpoint + latest model alias
    const url =
      "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash-latest:generateContent?key=" +
      apiKey;

    const userText = `Idea: ${idea}${details ? `\nDetails: ${details}` : ""}`;

    // Compose a single user message that includes the system-style guidance,
    // then force JSON output via response_mime_type.
    const body = {
      contents: [
        {
          role: "user",
          parts: [{ text: SYSTEM_RULES + "\n\n" + userText }],
        },
      ],
      generationConfig: {
        response_mime_type: "application/json",
      },
    };

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const detail = await safeText(resp);
      const status = resp.status;

      // Helpful messages for common issues
      if (status === 404) {
        return NextResponse.json(
          {
            error:
              "Gemini 404: Not Found. Check the endpoint and model name (use v1/models/gemini-1.5-flash-latest).",
            detail,
          },
          { status }
        );
      }
      if (status === 401 || status === 403) {
        return NextResponse.json(
          {
            error:
              "Gemini auth/permission error. Verify your API key and that the project has Gemini enabled.",
            detail,
          },
          { status }
        );
      }

      return NextResponse.json(
        {
          error: `Gemini error: ${status} ${resp.statusText}`,
          detail,
        },
        { status: 502 }
      );
    }

    const data = await resp.json();

    // Gemini returns the JSON string in candidates[0].content.parts[0].text
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ??
      data?.candidates?.[0]?.content?.parts?.[0]?.stringValue;

    if (!text) {
      return NextResponse.json(
        { error: "No content returned from Gemini." },
        { status: 502 }
      );
    }

    // Try to parse as JSON. Also strip Markdown fences if present.
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      const cleaned = text
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "");
      parsed = JSON.parse(cleaned);
    }

    // If you have a Zod schema, you can validate here
    // const result = IdeaEvaluationZod.safeParse(parsed);
    // if (!result.success) {
    //   return NextResponse.json(
    //     { error: "Invalid JSON shape", issues: result.error.issues },
    //     { status: 422 }
    //   );
    // }

    // Keep the server response shape the same your UI expects:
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

/** Safely read response text without throwing */
async function safeText(r: Response) {
  try {
    return await r.text();
  } catch {
    return "";
  }
}
