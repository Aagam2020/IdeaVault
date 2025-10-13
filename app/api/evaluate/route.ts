// app/api/evaluate/route.ts
import { NextResponse } from "next/server";

function buildPrompt(oneLiner: string, adv?: { category?: string; audience?: string; geo?: string }) {
  const bullets: string[] = [];
  if (adv?.category) bullets.push(`Category: ${adv.category}`);
  if (adv?.audience) bullets.push(`Audience: ${adv.audience}`);
  if (adv?.geo) bullets.push(`Region: ${adv.geo}`);

  return [
    "You are a pragmatic VC analyst. Evaluate the idea and produce a crisp VC-style memo.",
    "",
    `One-liner: ${oneLiner}`,
    bullets.length ? `Context:\n- ${bullets.join("\n- ")}` : "",
    "",
    "Return sections: Problem, Solution, Market, Competition, GTM, Risks, Verdict.",
  ]
    .filter(Boolean)
    .join("\n");
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callHF(prompt: string) {
  const hfKey = process.env.HUGGINGFACE_API_KEY;
  if (!hfKey) throw new Error("Server missing HUGGINGFACE_API_KEY");

  const model = process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";
  const url = `https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`;
  const inputs = `<s>[INST] ${prompt} [/INST]`;

  // Retry for cold starts & rate limits
  const waits = [0, 1500, 3000, 6000];
  let last = "";

  for (let i = 0; i < waits.length; i++) {
    if (i > 0) await sleep(waits[i]);

    const res = await fetch(url, {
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
    });

    last = await res.text().catch(() => "");

    if (res.ok) {
      let data: any;
      try {
        data = JSON.parse(last);
      } catch {
        throw new Error(`HF non-JSON: ${last.slice(0, 300)}`);
      }
      const text: string = Array.isArray(data)
        ? data[0]?.generated_text ?? JSON.stringify(data)
        : data?.generated_text ?? JSON.stringify(data);
      return text;
    }

    if (res.status === 503 || res.status === 429) continue; // retry
    throw new Error(`HF error ${res.status} ${res.statusText}: ${last.slice(0, 300)}`);
  }

  throw new Error(`HF still not ready after retries. Last body: ${last.slice(0, 300)}`);
}

export async function POST(req: Request) {
  try {
    // Accept both shapes:
    // 1) { oneLiner, advanced?: { category, audience, geo } }
    // 2) { idea, category?, audience?, geo? }
    const body = await req.json().catch(() => ({}));

    const oneLiner: string | undefined =
      body.oneLiner ?? body.idea ?? body.text ?? body.prompt;

    const advanced: { category?: string; audience?: string; geo?: string } =
      body.advanced ?? {
        category: body.category,
        audience: body.audience,
        geo: body.geo,
      };

    if (!oneLiner || typeof oneLiner !== "string" || !oneLiner.trim()) {
      return NextResponse.json(
        {
          error: "Bad Request",
          details:
            "Missing required field. Send either { oneLiner } or { idea } in the request body.",
        },
        { status: 400 }
      );
    }

    const prompt = buildPrompt(oneLiner.trim(), advanced);
    const memo = await callHF(prompt);

    return NextResponse.json(
      {
        memo,
        raw: { prompt, model: process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2" },
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        error: "Failed to evaluate idea.",
        details: err?.message ?? String(err),
      },
      { status: 500 }
    );
  }
}
