// app/layout.tsx
import "./globals.css";

export const metadata = {
  title: "IdeaVault",
  description: "One-line idea → VC-style venture memo",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-black">
        {children}
      </body>
    </html>
  );
}
