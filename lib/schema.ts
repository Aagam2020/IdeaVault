import { z } from "zod";

export const EvalJSONSchema = z.object({
  meta: z.object({
    idea_title: z.string(),
    one_liner: z.string(),
    overall_score: z.number(),
    verdict: z.enum(["Weak","Promising","Strong"]),
  }),
  scores: z.array(z.object({
    key: z.enum(["market","urgency","feasibility","differentiation","monetization","gtm"]),
    score: z.number(),
    note: z.string(),
  })).length(6),
  memo: z.object({
    problem: z.string(),
    solution: z.string(),
    icp: z.string(),
    market_timing: z.string(),
    business_model: z.string(),
    gtm: z.string(),
    risks: z.string(),
  }),
  next_steps: z.array(z.object({
    title: z.string(),
    what: z.string(),
    metric: z.string(),
  })).length(3),
  comparables: z.array(z.object({
    name: z.string(),
    note: z.string(),
  })).min(2).max(4),
  assumptions: z.array(z.string()).min(2),
});

export type EvalJSON = z.infer<typeof EvalJSONSchema>;
