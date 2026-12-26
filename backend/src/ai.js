const apiKey = () => process.env.GEMINI_API_KEY;

async function askGemini(prompt, { maxOutputTokens = 320, temperature = 0.25 } = {}) {
  if (!apiKey()) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey()}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature, maxOutputTokens }
      })
    }
  );
  if (!response.ok) throw new Error(`Gemini request failed: ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim() || null;
}

function buildContextBlock(match, summary) {
  const inn1 = summary.innings1;
  const inn2 = summary.innings2;
  const topBat = [...(inn2?.batting || []), ...(inn1?.batting || [])]
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 6)
    .map(b => `${b.name}: ${b.runs} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6, SR ${b.strikeRate}${b.isOut ? ', out' : ', not out'})`)
    .join('; ');
  const topBowl = [...(inn2?.bowling || []), ...(inn1?.bowling || [])]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 6)
    .map(b => `${b.name}: ${b.wickets}/${b.runs} (${b.overs} ov, Econ ${b.economy})`)
    .join('; ');

  return [
    `Match: ${match.teamA} vs ${match.teamB} (${match.format}, ${match.category}, ${match.status})`,
    `Venue: ${match.venue || 'N/A'} | Series: ${match.seriesName || 'N/A'}`,
    match.tossWinner ? `Toss: ${match.tossWinner} elected to ${match.tossDecision || 'bat'}` : '',
    match.resultText ? `Result: ${match.resultText}` : '',
    `Innings 1 (${match.teamA}): ${inn1.runs}/${inn1.wickets} in ${inn1.overs} overs (RR ${inn1.runRate}, Extras ${inn1.extras.total})`,
    inn1.phases ? `Innings 1 Phases -> Powerplay: ${inn1.phases.powerplay.runs}/${inn1.phases.powerplay.wickets}, Middle: ${inn1.phases.middle.runs}/${inn1.phases.middle.wickets}, Death: ${inn1.phases.death.runs}/${inn1.phases.death.wickets}` : '',
    inn2 ? `Innings 2 (${match.teamB}): ${inn2.runs}/${inn2.wickets} in ${inn2.overs} overs (RR ${inn2.runRate}, Target ${summary.target}, Remaining ${summary.remainingRuns} off ${summary.remainingBalls} balls, RRR ${summary.requiredRunRate})` : 'Innings 2: Not started',
    `Current Striker: ${summary.innings2?.striker?.name || inn1.striker?.name || 'N/A'} | Non-striker: ${summary.innings2?.nonStriker?.name || inn1.nonStriker?.name || 'N/A'} | Bowler: ${summary.innings2?.currentBowler?.name || inn1.currentBowler?.name || 'N/A'}`,
    `Top Batters (stored DB data): ${topBat || 'No player data yet'}`,
    `Top Bowlers (stored DB data): ${topBowl || 'No player data yet'}`,
    `Win Probability (model estimate): ${summary.winProbability.teamA.name} ${summary.winProbability.teamA.probability}% vs ${summary.winProbability.teamB.name} ${summary.winProbability.teamB.probability}%`
  ].filter(Boolean).join('\n');
}

export async function commentaryFor(ball) {
  const who = ball.strikerName ? `${ball.strikerName}` : 'The batter';
  const bowler = ball.bowlerName ? `off ${ball.bowlerName}` : '';
  const fallback = ball.isWicket
    ? `WICKET! ${ball.dismissedName || who} is out (${ball.wicketType || 'caught'}) ${bowler}.`
    : ball.extraType === 'wide'
      ? `Wide ball ${bowler}. ${ball.extras} extra run(s) added.`
      : ball.extraType === 'no-ball'
        ? `No-ball ${bowler}! ${ball.runs} total run(s) added.`
        : ball.batRuns === 6
          ? `SIX! ${who} sends it soaring ${bowler}!`
          : ball.batRuns === 4
            ? `FOUR! ${who} crunches a boundary ${bowler}.`
            : `${ball.runs} run(s) taken ${bowler}.`;

  try {
    const line = await askGemini(
      `Write ONE punchy cricket commentary sentence using ONLY these exact facts. Never invent names or details.
Striker: ${ball.strikerName || 'batter'}
Bowler: ${ball.bowlerName || 'bowler'}
Total runs: ${ball.runs}
Bat runs: ${ball.batRuns}
Extras: ${ball.extras} (${ball.extraType || 'none'})
Wicket: ${ball.isWicket} ${ball.wicketType || ''}`,
      { maxOutputTokens: 70, temperature: 0.4 }
    );
    return line || fallback;
  } catch {
    return fallback;
  }
}

export async function moderate(text) {
  const blocked = /\b(kill yourself|racial slur|rape threat|threaten to kill)\b/i.test(text);
  if (blocked) return false;
  if (!apiKey()) return true;
  try {
    const result = await askGemini(
      `Classify this cricket fan chat message for targeted harassment, threats, hate speech, or explicit abuse. Reply EXACTLY with SAFE or BLOCK.\nMessage: ${JSON.stringify(text)}`,
      { maxOutputTokens: 10, temperature: 0 }
    );
    return !/^BLOCK\b/i.test(result || '');
  } catch {
    // Allow benign messages if Gemini rate-limits or times out, after keyword filter passed.
    return true;
  }
}

export async function askMatchAssistant({ question, match, summary }) {
  const ctx = buildContextBlock(match, summary);
  const innActive = summary.innings2 || summary.innings1;
  const q = String(question || '').toLowerCase();

  let fallback;
  if (q.includes('wicket')) {
    fallback = `${match.teamA} lost ${summary.innings1.wickets} wicket(s)${summary.innings2 ? ` and ${match.teamB} lost ${summary.innings2.wickets} wicket(s)` : ''} in the stored match data.`;
  } else if (q.includes('run rate') || q.includes('rrr')) {
    fallback = `Current run rate is ${innActive.runRate}${summary.requiredRunRate ? ` and required run rate is ${summary.requiredRunRate}` : ''}.`;
  } else if (q.includes('highest') || q.includes('top batter') || q.includes('most runs')) {
    const allBat = [...(summary.innings1.batting || []), ...(summary.innings2?.batting || [])].sort((a, b) => b.runs - a.runs);
    fallback = allBat[0]
      ? `${allBat[0].name} leads with ${allBat[0].runs} runs off ${allBat[0].balls} balls (SR ${allBat[0].strikeRate}).`
      : `Stored score is ${innActive.runs}/${innActive.wickets} in ${innActive.overs} overs.`;
  } else if (q.includes('bowler') || q.includes('bowling')) {
    const allBowl = [...(summary.innings1.bowling || []), ...(summary.innings2?.bowling || [])].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
    fallback = allBowl[0]
      ? `${allBowl[0].name} has the best figures with ${allBowl[0].wickets}/${allBowl[0].runs} in ${allBowl[0].overs} overs (Econ ${allBowl[0].economy}).`
      : 'No bowler data recorded yet.';
  } else {
    fallback = `${match.teamA} vs ${match.teamB}: Innings 1 is ${summary.innings1.runs}/${summary.innings1.wickets} (${summary.innings1.overs} ov)${summary.innings2 ? `. Innings 2 is ${summary.innings2.runs}/${summary.innings2.wickets} (${summary.innings2.overs} ov), needing ${summary.remainingRuns} runs off ${summary.remainingBalls} balls` : ''}.`;
  }

  try {
    const prompt = `You are Krikbuzz AI, a precise cricket analyst. Answer the user's question strictly using ONLY the verified PostgreSQL match data below. NEVER invent statistics, player names, or scores not present in the context. If something is not available, clearly say it is unavailable. Clearly note when citing model-estimated win probability.

MATCH CONTEXT:
${ctx}

QUESTION: ${question}

Answer concisely in 2-4 crisp sentences:`;
    const reply = await askGemini(prompt, { maxOutputTokens: 260, temperature: 0.2 });
    return { answer: reply || fallback, source: reply ? 'gemini' : 'database-fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { answer: fallback, source: 'database-fallback', aiGenerated: false };
  }
}

export async function generateMatchSummary({ match, summary, postMatch = false }) {
  const ctx = buildContextBlock(match, summary);
  const inn1 = summary.innings1;
  const inn2 = summary.innings2;
  const fallback = postMatch
    ? `Post-Match Summary: ${match.teamA} posted ${inn1.runs}/${inn1.wickets} (${inn1.overs} ov). ${inn2 ? `${match.teamB} reached ${inn2.runs}/${inn2.wickets} (${inn2.overs} ov). ` : ''}${match.resultText || 'Match outcome pending.'}`
    : `Live Summary: ${match.teamA} scored ${inn1.runs}/${inn1.wickets} in ${inn1.overs} overs (RR ${inn1.runRate}). ${inn2 ? `${match.teamB} are ${inn2.runs}/${inn2.wickets} in ${inn2.overs} overs, needing ${summary.remainingRuns} off ${summary.remainingBalls} balls (RRR ${summary.requiredRunRate}).` : `Projected score (est.): ${inn1.projectedScore.currentRate}.`}`;

  try {
    const prompt = `Write a sharp ${postMatch ? 'post-match analysis' : 'live match summary'} for Krikbuzz Live using ONLY the facts below. Do NOT invent any stat. Keep it structured in 3 concise bullet points (Current State, Key Performers, Momentum/What's Next).

${ctx}`;
    const reply = await askGemini(prompt, { maxOutputTokens: 320, temperature: 0.25 });
    return { content: reply || fallback, source: reply ? 'gemini' : 'database-fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { content: fallback, source: 'database-fallback', aiGenerated: false };
  }
}

export async function generatePlayerAnalysis({ playerName, battingStats, bowlingStats, match }) {
  const fallback = `${playerName} in ${match.teamA} vs ${match.teamB}: ${battingStats ? `Batting ${battingStats.runs}(${battingStats.balls}), ${battingStats.fours}x4, ${battingStats.sixes}x6, SR ${battingStats.strikeRate}. ` : ''}${bowlingStats ? `Bowling ${bowlingStats.wickets}/${bowlingStats.runs} in ${bowlingStats.overs} ov, Econ ${bowlingStats.economy}.` : ''}`.trim() || `No recorded match deliveries yet for ${playerName}.`;

  try {
    const prompt = `Provide a concise AI performance analysis for ${playerName} strictly using these verified stats from ${match.teamA} vs ${match.teamB}. Do NOT invent external career stats.
Batting: ${JSON.stringify(battingStats || null)}
Bowling: ${JSON.stringify(bowlingStats || null)}
Write 3 crisp sentences focusing on impact, strike rate/economy, and match role.`;
    const reply = await askGemini(prompt, { maxOutputTokens: 220, temperature: 0.25 });
    return { content: reply || fallback, source: reply ? 'gemini' : 'database-fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { content: fallback, source: 'database-fallback', aiGenerated: false };
  }
}

export async function generateTeamComparison({ match, summary }) {
  const ctx = buildContextBlock(match, summary);
  const inn1 = summary.innings1;
  const inn2 = summary.innings2;
  const fallback = `${match.teamA} posted ${inn1.runs}/${inn1.wickets} (Powerplay ${inn1.phases.powerplay.runs}/${inn1.phases.powerplay.wickets}, RR ${inn1.runRate}). ${inn2 ? `${match.teamB} are ${inn2.runs}/${inn2.wickets} (Powerplay ${inn2.phases.powerplay.runs}/${inn2.phases.powerplay.wickets}, RR ${inn2.runRate}).` : `${match.teamB} are yet to bat.`}`;

  try {
    const prompt = `Compare ${match.teamA} and ${match.teamB} using ONLY these verified match figures (phases, run rates, wickets, top performers). Do NOT invent stats. Format in 3 crisp bullet points.
${ctx}`;
    const reply = await askGemini(prompt, { maxOutputTokens: 280, temperature: 0.25 });
    return { content: reply || fallback, source: reply ? 'gemini' : 'database-fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { content: fallback, source: 'database-fallback', aiGenerated: false };
  }
}

export async function generateMatchInsights({ match, summary }) {
  const ctx = buildContextBlock(match, summary);
  const innActive = summary.innings2 || summary.innings1;
  const fallback = [
    `• Current scoring tempo sits at ${innActive.runRate} RPO${summary.requiredRunRate ? ` vs ${summary.requiredRunRate} RRR` : ''}.`,
    `• Powerplay yielded ${summary.innings1.phases.powerplay.runs}/${summary.innings1.phases.powerplay.wickets} for ${match.teamA}.`,
    `• Model win probability (estimate): ${summary.winProbability.teamA.name} ${summary.winProbability.teamA.probability}% | ${summary.winProbability.teamB.name} ${summary.winProbability.teamB.probability}%.`
  ].join('\n');

  try {
    const prompt = `Generate 4 crisp tactical cricket insights from ONLY this match data. Label any projection or win probability as an estimate. Do NOT invent numbers.
${ctx}`;
    const reply = await askGemini(prompt, { maxOutputTokens: 280, temperature: 0.3 });
    return { content: reply || fallback, source: reply ? 'gemini' : 'database-fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { content: fallback, source: 'database-fallback', aiGenerated: false };
  }
}

export async function answerGeneralCricketQuestion(question) {
  const fallback = 'Gemini AI is currently unavailable. Try asking about a specific match score, wickets, run rate, or cricket rules in the Match Centre.';
  try {
    const prompt = `You are Krikbuzz AI, a helpful cricket rules, tactics, and general knowledge assistant. Answer concisely in 2-4 sentences. If asked for live scores without match context, note that you should be queried via Ask the Match.
Question: ${question}`;
    const reply = await askGemini(prompt, { maxOutputTokens: 240, temperature: 0.3 });
    return { answer: reply || fallback, source: reply ? 'gemini' : 'fallback', aiGenerated: Boolean(reply) };
  } catch {
    return { answer: fallback, source: 'fallback', aiGenerated: false };
  }
}
