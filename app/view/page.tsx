'use client';
import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { decompressFromEncodedURIComponent } from 'lz-string';
import ScoreBar from '../../components/ScoreBar';
import PrintButton from '../../components/PrintButton';

// Ensure this page is rendered dynamically (no SSG/prerender)
export const dynamic = 'force-dynamic';

type EvalJSON = {
  meta: { idea_title: string; one_liner: string; overall_score: number; verdict: 'Weak'|'Promising'|'Strong' };
  scores: { key: 'market'|'urgency'|'feasibility'|'differentiation'|'monetization'|'gtm'; score: number; note: string }[];
  memo: { problem: string; solution: string; icp: string; market_timing: string; business_model: string; gtm: string; risks: string };
  next_steps: { title: string; what: string; metric: string }[];
  comparables: { name: string; note: string }[];
  assumptions: string[];
};

function ViewInner() {
  const params = useSearchParams();
  const d = params.get('d') || '';
  let data: EvalJSON | null = null;
  try {
    const json = decompressFromEncodedURIComponent(d || '') || '';
    data = json ? (JSON.parse(json) as EvalJSON) : null;
  } catch {}

  if (!data) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-semibold">Invalid or missing link</h1>
        <p className="text-gray-600 mt-2">This public memo link appears to be broken.</p>
      </div>
    );
  }

  const labels: Record<EvalJSON['scores'][number]['key'], string> = {
    market: 'Market Potential', urgency: 'Problem Urgency', feasibility: 'Feasibility',
    differentiation: 'Differentiation', monetization: 'Monetization', gtm: 'GTM Clarity'
  };

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10 print:py-0">
      <div className="flex items-center justify-between mb-6 print:hidden">
        <h1 className="text-xl font-semibold">IdeaVault — Public Memo</h1>
        <PrintButton />
      </div>

      <div className="rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">{data.meta.idea_title}</h2>
            <p className="text-gray-600">{data.meta.one_liner}</p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold">{data.meta.overall_score.toFixed(1)} / 10</div>
            <div className="text-xs uppercase tracking-wide text-indigo-600">{data.meta.verdict}</div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border p-6 mt-6">
        <div className="grid md:grid-cols-2 gap-4">
          {data.scores.map((s, i) => (
            <ScoreBar key={i} label={labels[s.key]} score={s.score} note={s.note} />
          ))}
        </div>
      </div>

      <div className="rounded-2xl border p-6 mt-6 space-y-4">
        <Section title="Problem" body={data.memo.problem} />
        <Section title="Solution" body={data.memo.solution} />
        <Section title="Target Audience" body={data.memo.icp} />
        <Section title="Market & Timing" body={data.memo.market_timing} />
        <Section title="Business Model" body={data.memo.business_model} />
        <Section title="Go-to-Market" body={data.memo.gtm} />
        <Section title="Risks" body={data.memo.risks} />
      </div>

      <div className="grid md:grid-cols-3 gap-4 mt-6">
        {data.next_steps.map((n, i) => (
          <div key={i} className="rounded-2xl border p-4">
            <div className="text-sm font-semibold">{n.title}</div>
            <div className="text-sm text-gray-600 mt-1">{n.what}</div>
            <div className="text-xs text-gray-500 mt-2">Metric: {n.metric}</div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border p-6 mt-6">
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

      <div className="text-xs text-gray-400 mt-6 print:mt-2">
        Assumptions: {data.assumptions.join(' · ')}
      </div>
    </div>
  );
}

export default function PublicView() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading…</div>}>
      <ViewInner />
    </Suspense>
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
