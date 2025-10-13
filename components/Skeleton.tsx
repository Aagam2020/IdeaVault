'use client';
export default function Skeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="rounded-2xl border p-6 h-28" />
      <div className="rounded-2xl border p-6 h-44" />
      <div className="rounded-2xl border p-6 h-96" />
      <div className="grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl border p-6 h-32" />
        <div className="rounded-2xl border p-6 h-32" />
        <div className="rounded-2xl border p-6 h-32" />
      </div>
    </div>
  );
}
