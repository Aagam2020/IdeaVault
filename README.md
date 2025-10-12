# IdeaVault (No‑Code‑Friendly Next.js Starter)

One‑line idea in → **VC‑style memo** out.  
This is a minimal, **free‑to‑deploy** starter you can host on **Vercel (Hobby)**.

## What’s inside
- Next.js (App Router) + TailwindCSS (clean UI)
- `/api/evaluate` serverless function that calls **OpenAI** Responses API in **JSON mode**
- LocalStorage “library” (so you can save evaluations without a database)
- No sign‑up, no DB required for V1

> V2 idea: add Supabase (free tier) to enable public share links and a real library.

---

## 1) One‑time setup

1. **Clone or upload** this project to your GitHub.
2. Create an **OpenAI API Key** at https://platform.openai.com/ (free trial or paid).
3. On your machine (optional dev):  
   ```bash
   pnpm i    # or npm i / yarn
   pnpm dev  # open http://localhost:3000
   ```

---

## 2) Deploy on Vercel (Free)

1. Go to https://vercel.com/new → **Import Git Repository** → select this repo.
2. When prompted for environment variables, add:
   - `OPENAI_API_KEY` = your key
3. Click **Deploy**. That’s it.

If you missed the env var step:
- Vercel → Project → **Settings** → **Environment Variables** → add `OPENAI_API_KEY` → **Redeploy**.

---

## 3) Use it

- Open your deployed URL.
- Type a one‑line idea and click **Generate Evaluation**.
- You’ll get: Scores, a memo, 3 next steps, comparables, and assumptions.
- Recent evaluations are stored in your browser (**localStorage**) under “Your recent evaluations.”

---

## 4) Customize the UI

- Edit copy in `app/page.tsx` (hero text, placeholders).
- Colors live in `tailwind.config.ts` and `app/globals.css`.
- Score bars are in `components/ScoreBar.tsx`.

---

## 5) Notes & Limits

- Vercel Hobby (free) covers this use case (few thousand requests/month depending on plan).
- OpenAI usage bills to your own key; watch your usage in OpenAI dashboard.
- This starter skips a database to keep it **100% free**. For public share links + multi‑device library, add **Supabase** later.

---

## 6) Troubleshooting

- **“Missing OPENAI_API_KEY”** → Set the env var on Vercel and redeploy.
- **“Please enter at least 8 characters.”** → Add more detail to your idea.
- **JSON parse errors** → Rare; re‑run. The endpoint already requests JSON mode.

---

## 7) License

MIT. Build cool things.

---

## v2 Updates
- Skeleton loader + rotating progress messages (NN/g guidance)
- "View Examples" modal with 3 starter ideas
- Social proof strip placeholder on hero


---

## v3 Updates
- **Shareable public links** without a database (`/view?d=<compressed-payload>` using `lz-string`)
- **Print/PDF** friendly layout + button
- Remains free on Vercel (no DB).

### How to share a memo
After you generate a result, click **Share public link** → the URL is copied. Anyone with the link can view a read-only memo.

### How to print / save a PDF
Click **Print / Save as PDF** on the results or public view.
