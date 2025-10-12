
'use client';
export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-xl px-3 py-2 border text-sm hover:bg-gray-50"
    >
      Print / Save as PDF
    </button>
  );
}
