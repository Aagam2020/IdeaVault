// app/layout.tsx
import "./globals.css";

export const metadata = {
  title: "IdeaVault",
  description: "One-line idea → VC-style memo",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
