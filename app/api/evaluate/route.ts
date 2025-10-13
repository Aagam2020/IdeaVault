import { NextResponse } from "next/server";

/**
 * Minimal JSON the UI expects. Keep this in sync with the frontend.
 */
const JSON_SHAPE = `
Return ONLY valid JSON with this shape:
{
  "idea": string,
  "summary": string,
  "overall_score": number,
  "scores": { "market": number, "product": number, "moat": number, "timing": number },
  "pros": string[],
  "cons": string[],
  "gtm": string,
  "risks": string[],
  "verdict": "green" | "yellow" | "red"
}
`;

const SYSTEM_RULES = `You are a pragmatic early-stage VC analyst.
Be concise but specific. Use realistic ranges where helpful. If input is vague, make reasonable assumptions.
${JSON_SHAPE}
`;

type ReqBody = {
  idea?: string;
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

    const userText = `Idea: ${idea}${details ? `\nDetails: ${details}` : ""}`;

    const payload = {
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

    // Try v1 first, then v1beta as a fallback (some older keys/projects still route only via v1beta).
    const urls = [
      "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash-latest:generateContent",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent",
    ];

    let data: any = null;
    let lastErrorDetail = "";
    for (const base of urls) {
      const url = `${base}?key=${apiKey}`;

      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Provide the API key in both places (query + header) for maximum compatibility
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (resp.ok) {
        data = await resp.json();
        break;
      }

      // collect error text and try the next endpoint
      const txt = await safeText(resp);
      lastErrorDetail = `Status ${resp.status} ${resp.statusText}: ${txt}`;
    }

    if (!data) {
      return NextResponse.json(
        {
          error:
            "Gemini error: endpoint/model not found or not enabled for your key (tried v1 and v1beta).",
          detail: lastErrorDetail,
        },
        { status: 502 }
      );
    }

    // Extract model output text:
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ??
      data?.candidates?.[0]?.content?.parts?.[0]?.stringValue;

    if (!text) {
      return NextResponse.json(
        { error: "No content returned from Gemini.", detail: JSON.stringify(data) },
        { status: 502 }
      );
    }

    // Parse JSON. Strip markdown fences if present.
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

async function safeText(r: Response) {
  try {
    return await r.text();
  } catch {
    return "";
  }
}
