'use client';
import React, { useState } from "react";
import ScoreBar from "@/components/ScoreBar";
import Skeleton from "@/components/Skeleton";

import { compressToEncodedURIComponent } from "lz-string";
import PrintButton from "@/components/PrintButton";


type EvalJSON = {
  meta: { idea_title: string; one_liner: string; overall_score: number; verdict: "Weak"|"Promising"|"Strong" };
  scores: { key: "market"|"urgency"|"feasibility"|"differentiation"|"monetization"|"gtm"; score: number; note: string; }[];
  memo: { problem: string; solution: string; icp: string; market_timing: string; business_model: string; gtm: string; risks: string; };
  next_steps: { title: string; what: string; metric: string; }[];
  comparables: { name: string; note: string; }[];
  assumptions: string[];
};

export default function HomePage() {
  const [idea, setIdea] = useState("");
  const [category, setCategory] = useState("");
  const [audience, setAudience] = useState("");
  const [geo, setGeo] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<EvalJSON | null>(null);
  const [showExamples, setShowExamples] = useState(false);
  const [progressMsg, setProgressMsg] = useState("Thinking like an analyst…");
  const [err, setErr] = useState<string | null>(null);

  const canSubmit = idea.trim().length >= 8 && !loading;

  async function onSubmit() {
    const msgs = ["Thinking like an analyst…","Sizing the market…","Evaluating feasibility…","Drafting your memo…"]; 
    let i = 0; const id = setInterval(()=>{ i=(i+1)%msgs.length; setProgressMsg(msgs[i]); }, 1500);
    setLoading(true);
    setErr(null);
    setData(null);
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, category, audience, geo })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed");
      setData(json.result as EvalJSON);
      // Save to localStorage library
      const lib = JSON.parse(localStorage.getItem("iv_library") || "[]");
      lib.unshift({ ts: Date.now(), idea, result: json.result });
      localStorage.setItem("iv_library", JSON.stringify(lib).slice(0, 5000000));
    } catch (e: any) {
      setErr(e.message || "Something went wrong");
    } finally {
      // stop rotating messages
      try { clearInterval(id as any); } catch {}

      setLoading(false);
    }
  }

  const labels: Record<EvalJSON["scores"][number]["key"], string> = {
    market: "Market Potential",
    urgency: "Problem Urgency",
    feasibility: "Feasibility",
    differentiation: "Differentiation",
    monetization: "Monetization",
    gtm: "GTM Clarity",
  };

  return (
    <div className="container py-12">
      <header className="mb-10">
        <div className="mb-4 flex items-center justify-between">
          <div></div>
          <button onClick={()=>setShowExamples(true)} className="text-sm underline underline-offset-4">View examples</button>
        </div>
        <h1 className="text-3xl font-semibold">Turn any raw idea into a VC‑style memo.</h1>
        <p className="text-gray-600 mt-2">Type your idea. We’ll infer the rest. No signup required.</p>

      <div className="mt-6 text-xs text-gray-500">
        Trusted by early-stage builders & students. As seen on <span className="font-medium">Product Hunt</span> beta lists. (Placeholder logos)
      </div>

      </header>

      <div className="card p-6 space-y-4">
        <label className="block text-sm font-medium">Describe your idea in one line</label>
        <textarea
          value={idea}
          onChange={(e)=>setIdea(e.target.value)}
          placeholder={`e.g., "Tinder for pet owners" or "AI app that writes investor emails"`}
          className="w-full rounded-xl border border-gray-300 p-3 min-h-[90px] focus:outline-none focus:ring-2 focus:ring-indigo"
        />
        <details className="text-sm text-gray-600">
          <summary className="cursor-pointer select-none">Advanced (optional)</summary>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
            <select className="border rounded-lg p-2" value={category} onChange={e=>setCategory(e.target.value)}>
              <option value="">Category</option>
              <option>AI</option><option>SaaS</option><option>Fintech</option><option>Consumer</option><option>Health</option><option>Other</option>
            </select>
            <select className="border rounded-lg p-2" value={audience} onChange={e=>setAudience(e.target.value)}>
              <option value="">Audience</option>
              <option>Consumers</option><option>SMB</option><option>Enterprise</option><option>Developers</option>
            </select>
            <select className="border rounded-lg p-2" value={geo} onChange={e=>setGeo(e.target.value)}>
              <option value="">Geography</option>
              <option>India</option><option>Global</option>
            </select>
          </div>
        </details>

        <button
          disabled={!canSubmit}
          onClick={onSubmit}
          className={`rounded-xl px-4 py-2 font-medium ${canSubmit ? "bg-indigo text-white hover:opacity-90" : "bg-gray-300 text-gray-600 cursor-not-allowed"}`}
        >
          {loading ? "Drafting your memo…" : "⚡ Generate Evaluation"}
        </button>

        {err && <div className="text-sm text-red-600">{err}</div>}
      </div>

      {loading && (
        <div className="mt-10">
          <Skeleton />
          <div className="mt-2 text-sm text-gray-600">{progressMsg}</div>
        </div>
      )}

      </div>

      {!loading && data && (
        <div className="mt-10 space-y-8">
          <div className="card p-6">
            <div className="print:hidden flex justify-end mb-2"><PrintButton /></div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">{data.meta.idea_title}</h2>
                <p className="text-gray-600">{data.meta.one_liner}</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">{data.meta.overall_score.toFixed(1)} / 10</div>
                <div className="text-xs uppercase tracking-wide text-indigo">{data.meta.verdict}</div>
              </div>
            </div>
          </div>

          <div className="print:hidden flex gap-2 mt-2">
            <button
              className="rounded-xl px-3 py-2 border text-sm hover:bg-gray-50"
              onClick={()=>{
                try {
                  const payload = compressToEncodedURIComponent(JSON.stringify(data));
                  const url = `${window.location.origin}/view?d=${payload}`;
                  navigator.clipboard.writeText(url);
                  alert("Public link copied to clipboard!");
                } catch(e) { alert("Could not create share link"); }
              }}
            >
              Share public link
            </button>
          </div>


          <div className="card p-6">
            <div className="print:hidden flex justify-end mb-2"><PrintButton /></div>
            <div className="grid md:grid-cols-2 gap-4">
              {data.scores.map((s, idx) => (
                <ScoreBar key={idx} label={labels[s.key]} score={s.score} note={s.note} />
              ))}
            </div>
          </div>

          <div className="card p-6 space-y-4">
            <Section title="Problem" body={data.memo.problem} />
            <Section title="Solution" body={data.memo.solution} />
            <Section title="Target Audience" body={data.memo.icp} />
            <Section title="Market & Timing" body={data.memo.market_timing} />
            <Section title="Business Model" body={data.memo.business_model} />
            <Section title="Go‑to‑Market" body={data.memo.gtm} />
            <Section title="Risks" body={data.memo.risks} />
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {data.next_steps.map((n, i) => (
              <div key={i} className="card p-4">
                <div className="text-sm font-semibold">{n.title}</div>
                <div className="text-sm text-gray-600 mt-1">{n.what}</div>
                <div className="text-xs text-gray-500 mt-2">Metric: {n.metric}</div>
              </div>
            ))}
          </div>

          <div className="print:hidden flex gap-2 mt-2">
            <button
              className="rounded-xl px-3 py-2 border text-sm hover:bg-gray-50"
              onClick={()=>{
                try {
                  const payload = compressToEncodedURIComponent(JSON.stringify(data));
                  const url = `${window.location.origin}/view?d=${payload}`;
                  navigator.clipboard.writeText(url);
                  alert("Public link copied to clipboard!");
                } catch(e) { alert("Could not create share link"); }
              }}
            >
              Share public link
            </button>
          </div>


          <div className="card p-6">
            <div className="print:hidden flex justify-end mb-2"><PrintButton /></div>
            <h3 className="font-semibold mb-3">Comparable Companies</h3>
            <div className="grid md:grid-cols-2 gap-3">
              {data.comparables.map((c, i) => (
                <div key={i} className="border rounded-xl p-3">
                  <div className="text-sm font-medium">{c.name}</div>
                  <div className="text-xs text-gray-600">{c.note}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-sm text-gray-500">
            Assumptions: {data.assumptions.join(" · ")}
          </div>
        </div>
      )}

      <Library />
    </div>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <div className="text-sm font-semibold">{title}</div>
      <div className="text-gray-700">{body}</div>
    </div>
  );
}

function Library() {
  const [items, setItems] = React.useState<any[]>([]);
  React.useEffect(()=>{
    try {
      const lib = JSON.parse(localStorage.getItem("iv_library") || "[]");
      setItems(lib);
    } catch {}
  }, []);
  if (!items.length) return null;
  return (
    <div className="mt-16">
      <h3 className="text-lg font-semibold mb-4">Your recent evaluations (this browser)</h3>
      <div className="grid md:grid-cols-2 gap-4">
        {items.slice(0,6).map((it, idx)=> (
          <div key={idx} className="card p-4">
            <div className="text-sm font-medium truncate">{it.result?.meta?.idea_title || "Untitled"}</div>
            <div className="text-xs text-gray-500 mt-1">{new Date(it.ts).toLocaleString()}</div>
            <div className="text-xs text-gray-600 mt-2">{it.result?.meta?.one_liner}</div>
            <div className="text-xs text-indigo mt-2 font-semibold">{(it.result?.meta?.overall_score ?? 0).toFixed(1)} / 10 — {it.result?.meta?.verdict}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
