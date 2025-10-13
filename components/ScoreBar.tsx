'use client';
import React from "react";

export default function ScoreBar({ label, score, note }: { label: string; score: number; note: string }) {
  const pct = Math.max(0, Math.min(100, Math.round((score/10)*100)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-gray-500">{score.toFixed(1)}/10</span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
        <div className="h-full bg-indigo-600" style={{ width: pct + '%' }} />
      </div>
      <div className="text-xs text-gray-500">{note}</div>
    </div>
  );
}
