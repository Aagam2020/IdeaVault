import { NextResponse } from "next/server";

const HF_MODEL = process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;

export const dynamic = "force-dynamic";

function buildPrompt(oneLiner: string, adv?: { category?: string; audience?: string; geo?: string }) {
  const extras: string[] = [];
  if (adv?.category) extras.push(`Category: ${adv.category}`);
  if (adv?.audience) extras.push(`Audience: ${adv.audience}`);
  if (adv?.geo) extras.push(`Geo: ${adv.geo}`);

  return [
    "[INST] You are a helpful VC analyst. Analyze the user's idea.",
    `Idea: ${oneLiner}`,
    extras.length ? extras.join(" | ") : "",
    "",
    "Return a concise 4-5 sentence evaluation. [/INST]"
  ].join("\n");
}

export async function POST(req: Request) {
  try {
    if (!HF_API_KEY) {
      return NextResponse.json(
        { error: "Server missing HUGGINGFACE_API_KEY" },
        { status: 500 }
      );
    }

    // Accept both shapes
    const body = await req.json().catch(() => ({} as any));
    const oneLiner = body.oneLiner || body.idea;
    const advanced = body.advanced || {
      category: body.category,
      audience: body.audience,
      geo: body.geo,
    };

    if (!oneLiner || typeof oneLiner !== "string") {
      return NextResponse.json(
        { error: "Missing 'oneLiner' (or 'idea') in request body." },
        { status: 400 }
      );
    }

    const prompt = buildPrompt(oneLiner, advanced);

    const hfRes = await fetch(
      `https://api-inference.huggingface.co/models/${encodeURIComponent(HF_MODEL)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: `[INST] ${prompt} [/INST]`,
          parameters: {
            max_new_tokens: 400,
            temperature: 0.7,
            return_full_text: false,
          },
          options: {
            wait_for_model: true, // force cold-start wait on free tier
          },
        }),
      }
    );

    const text = await hfRes.text(); // <-- capture raw body for diagnostics

    if (!hfRes.ok) {
      return NextResponse.json(
        {
          error: "Hugging Face request failed",
          status: hfRes.status,
          details: text, // shows loading/overloaded/invalid key/model, etc.
          model: HF_MODEL,
        },
        { status: 502 }
      );
    }

    // Expected successful shape is an array with generated_text
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Non-JSON response from Hugging Face", raw: text },
        { status: 502 }
      );
    }

    let content = "";
    if (Array.isArray(data) && data[0]?.generated_text) {
      content = String(data[0].generated_text).trim();
    } else if (data?.generated_text) {
      content = String(data.generated_text).trim();
    } else {
      return NextResponse.json(
        { error: "Unexpected HF response shape", raw: data },
        { status: 502 }
      );
    }

    return NextResponse.json({
      oneLiner,
      model: HF_MODEL,
      content,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: "Unhandled error in /api/evaluate", message: err?.message || String(err) },
      { status: 500 }
    );
  }
}
