import { BallRow } from "./scorecard";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";

async function callGemini(prompt: string, systemInstruction: string): Promise<string | null> {
  if (!GEMINI_API_KEY) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 250 },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === "string" ? text.trim() : null;
  } catch {
    return null;
  }
}

export async function generateBallCommentary(ball: BallRow): Promise<string> {
  const fallback = ball.is_wicket
    ? `WICKET! ${ball.bowler} removes ${ball.batter} (${ball.wicket_type || "dismissed"}).`
    : ball.runs === 6
    ? `Massive six! ${ball.batter} launches ${ball.bowler} into the stands.`
    : ball.runs === 4
    ? `Cracking four by ${ball.batter} off ${ball.bowler}.`
    : !ball.is_legal
    ? `Extra delivery by ${ball.bowler} (${ball.extras} run(s)).`
    : `${ball.bowler} to ${ball.batter}: ${ball.runs} run(s).`;

  const ai = await callGemini(
    JSON.stringify({
      over: ball.over_num + 1,
      ball: ball.ball_in_over,
      batter: ball.batter,
      bowler: ball.bowler,
      runs: ball.runs,
      extras: ball.extras,
      is_legal: ball.is_legal,
      is_wicket: ball.is_wicket,
      wicket_type: ball.wicket_type,
    }),
    "Write ONE crisp cricket commentary sentence using ONLY the provided ball JSON. Never invent scores, crowd details, or players."
  );
  return ai || fallback;
}

export async function generateInningsSummary(facts: Record<string, unknown>): Promise<string[]> {
  const sc = facts.scorecard as { runs: number; wickets: number; overs: string; runRate: number };
  const batters = (facts.batters as Array<{ batter: string; runs: number }>) || [];
  const bowlers = (facts.bowlers as Array<{ bowler: string; wickets: number }>) || [];
  const fallback = [
    `Innings finished at ${sc.runs}/${sc.wickets} in ${sc.overs} overs (RR ${sc.runRate}).`,
    batters.length ? `Top scorer: ${batters[0].batter} (${batters[0].runs} runs).` : "Batters shared the scoring load.",
    bowlers.length ? `Pick of the bowlers: ${bowlers[0].bowler} (${bowlers[0].wickets} wkts).` : "Tight bowling spell with few chances.",
  ];

  const ai = await callGemini(
    JSON.stringify(facts),
    'Return ONLY a JSON array of 3 concise bullet-point highlights based strictly on the provided innings JSON. Example: ["highlight 1", "highlight 2", "highlight 3"]'
  );
  if (ai) {
    try {
      const cleaned = ai.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 3).map(String);
    } catch {}
  }
  return fallback;
}

export async function moderateChatMessage(text: string): Promise<{ flagged: boolean; reason?: string }> {
  const lower = text.toLowerCase();
  const banned = ["idiot", "stupid", "trash", "kill", "slur", "scum", "moron"];
  if (banned.some((w) => lower.includes(w))) {
    return { flagged: true, reason: "Abusive language detected" };
  }

  const ai = await callGemini(
    text,
    'Classify if this sports chat message contains hate speech, abuse, harassment, or threats. Return ONLY JSON: {"flagged": boolean, "reason": string}'
  );
  if (ai) {
    try {
      const cleaned = ai.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      return { flagged: Boolean(parsed.flagged), reason: parsed.reason };
    } catch {
      return { flagged: false };
    }
  }
  return { flagged: false };
}

export async function answerMatchQuestion(question: string, facts: Record<string, unknown>): Promise<string> {
  const refusal = "I cannot answer that from the current match data.";
  const ai = await callGemini(
    `FACTS_JSON: ${JSON.stringify(facts)}\nQUESTION: ${question}`,
    `You are Krikbuzz AI. Answer using ONLY FACTS_JSON. Never calculate or invent numbers. If the question cannot be answered from FACTS_JSON, reply exactly: ${refusal}`
  );
  if (ai) return ai;

  const q = question.toLowerCase();
  const batters = (facts.batters as Array<{ batter: string; runs: number }>) || [];
  const bowlers = (facts.bowlers as Array<{ bowler: string; wickets: number }>) || [];
  const scorecard = facts.scorecard as { runs: number; wickets: number; overs: string; runRate: number } | undefined;

  if (q.includes("top scorer") || q.includes("most runs")) {
    if (!batters.length) return refusal;
    const top = batters[0];
    return `${top.batter} is the top scorer with ${top.runs} runs.`;
  }
  if (q.includes("wicket") && (q.includes("most") || q.includes("bowler") || q.includes("top"))) {
    if (!bowlers.length) return refusal;
    const top = bowlers[0];
    return `${top.bowler} has the most wickets with ${top.wickets}.`;
  }
  if (q.includes("score") || q.includes("run rate")) {
    if (!scorecard) return refusal;
    return `Current score is ${scorecard.runs}/${scorecard.wickets} in ${scorecard.overs} overs (RR ${scorecard.runRate}).`;
  }
  return refusal;
}
