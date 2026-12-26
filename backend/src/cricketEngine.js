// Pure cricket scoring, analytics, and fantasy calculation engine.
// All formulas follow standard ICC cricket scoring rules.

export const NON_LEGAL_EXTRAS = new Set(['wide', 'no-ball']);

export function normalizeExtraType(extraType) {
  if (!extraType) return null;
  const t = String(extraType).toLowerCase().trim();
  if (t === 'wd' || t === 'wide') return 'wide';
  if (t === 'nb' || t === 'no-ball' || t === 'noball') return 'no-ball';
  if (t === 'b' || t === 'bye') return 'bye';
  if (t === 'lb' || t === 'leg-bye' || t === 'legbye') return 'leg-bye';
  return null;
}

export function isLegalBall(ball) {
  const t = normalizeExtraType(ball?.extraType);
  return !t || !NON_LEGAL_EXTRAS.has(t);
}

export function formatOvers(legalBalls) {
  const n = Math.max(0, Math.floor(legalBalls || 0));
  return `${Math.floor(n / 6)}.${n % 6}`;
}

export function computeBallTotals({ runs, batRuns, extras, extraType }) {
  const normExtra = normalizeExtraType(extraType);
  let finalBat = Number.isFinite(batRuns) ? Math.max(0, Math.floor(batRuns)) : 0;
  let finalExtras = Number.isFinite(extras) ? Math.max(0, Math.floor(extras)) : 0;

  if (normExtra === 'wide') {
    // Wide adds at least 1 extra run; no runs credited to batter.
    finalBat = 0;
    finalExtras = Math.max(1, finalExtras || Number(runs || 0) || 1);
  } else if (normExtra === 'no-ball') {
    finalExtras = Math.max(1, finalExtras || 1);
    if (!Number.isFinite(batRuns) && Number.isFinite(runs)) {
      finalBat = Math.max(0, Math.floor(runs) - finalExtras);
    }
  } else if (normExtra === 'bye' || normExtra === 'leg-bye') {
    finalBat = 0;
    finalExtras = Math.max(0, finalExtras || Number(runs || 0));
  } else if (!Number.isFinite(batRuns) && Number.isFinite(runs)) {
    finalBat = Math.max(0, Math.floor(runs) - finalExtras);
  }

  const totalRuns = finalBat + finalExtras;
  return { batRuns: finalBat, extras: finalExtras, extraType: normExtra, runs: totalRuns };
}

export function computeRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number((runs / (legalBalls / 6)).toFixed(2));
}

export function computeRequiredRunRate(target, currentRuns, remainingBalls) {
  if (!target || remainingBalls <= 0) return 0;
  const needed = Math.max(0, target - currentRuns);
  return Number((needed / (remainingBalls / 6)).toFixed(2));
}

export function computeProjectedScore(runs, legalBalls, maxOvers = 20, wickets = 0) {
  if (!legalBalls || legalBalls <= 0) return { estimated: true, currentRate: 0, atSix: 0, atEight: 0, atTen: 0 };
  const remainingOvers = Math.max(0, maxOvers - legalBalls / 6);
  const crr = runs / (legalBalls / 6);
  // Damp slightly if many wickets have fallen to keep projection realistic.
  const wicketFactor = wickets >= 8 ? 0.72 : wickets >= 6 ? 0.85 : wickets >= 4 ? 0.94 : 1.0;
  const currentRate = Math.round(runs + crr * remainingOvers * wicketFactor);
  return {
    estimated: true,
    currentRate: Math.max(runs, currentRate),
    atSix: Math.round(runs + 6 * remainingOvers),
    atEight: Math.round(runs + 8 * remainingOvers),
    atTen: Math.round(runs + 10 * remainingOvers),
    atTwelve: Math.round(runs + 12 * remainingOvers)
  };
}

export function bucketFor(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function eventTagFor(ball) {
  if (ball.isWicket) return 'W';
  const ext = normalizeExtraType(ball.extraType);
  if (ext === 'wide') return ball.extras > 1 ? `${ball.extras}wd` : 'wd';
  if (ext === 'no-ball') return ball.batRuns > 0 ? `${ball.batRuns}nb` : 'nb';
  if (ext === 'bye') return `${ball.extras}b`;
  if (ext === 'leg-bye') return `${ball.extras}lb`;
  return String(ball.runs ?? 0);
}

export function getPhaseBounds(format = 'T20') {
  const f = String(format).toUpperCase();
  if (f === 'ODI') return { maxOvers: 50, powerplayEnd: 10, deathStart: 40 };
  if (f === 'TEST') return { maxOvers: 90, powerplayEnd: 10, deathStart: 75 };
  return { maxOvers: 20, powerplayEnd: 6, deathStart: 15 };
}

export function shouldRotateStrike(ball, legalBallInOver) {
  // Runs run between wickets cause strike swap on odd values.
  const ext = normalizeExtraType(ball.extraType);
  const runBetweenWickets = ext === 'wide'
    ? Math.max(0, (ball.extras || 0) - 1)
    : ext === 'no-ball'
      ? (ball.batRuns || 0) + Math.max(0, (ball.extras || 0) - 1)
      : (ext === 'bye' || ext === 'leg-bye')
        ? (ball.extras || 0)
        : (ball.batRuns || 0);
  let swap = (runBetweenWickets % 2 === 1);
  if (isLegalBall(ball) && legalBallInOver === 6) {
    swap = !swap;
  }
  return swap;
}

export function computeInningsData(balls, { format = 'T20', maxOvers = null } = {}) {
  const bounds = getPhaseBounds(format);
  const effectiveMaxOvers = maxOvers || bounds.maxOvers;
  const sorted = [...(balls || [])].sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const overMap = new Map();
  const fow = [];
  const partnerships = [];
  const timeline = [];
  const runProgression = [];
  const wicketProgression = [];

  let currentPartnerRuns = 0;
  let currentPartnerBalls = 0;
  let partnerA = null;
  let partnerB = null;
  let lastStriker = null;
  let lastNonStriker = null;
  let lastBowler = null;

  const ensureBatter = (name) => {
    const key = name || 'Batter';
    if (!battersMap.has(key)) {
      battersMap.set(key, {
        name: key,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dots: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: 'not out',
        order: battersMap.size + 1
      });
    }
    return battersMap.get(key);
  };

  const ensureBowler = (name) => {
    const key = name || 'Bowler';
    if (!bowlersMap.has(key)) {
      bowlersMap.set(key, {
        name: key,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runs: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        dots: 0,
        economy: 0,
        order: bowlersMap.size + 1
      });
    }
    return bowlersMap.get(key);
  };

  const bowlerRunsPerOver = new Map();

  for (const b of sorted) {
    const ext = normalizeExtraType(b.extraType);
    const legal = isLegalBall(b);
    const ballRuns = Number(b.runs || 0);
    const batRuns = Number(b.batRuns || 0);
    const extraRuns = Number(b.extras || 0);

    runs += ballRuns;
    if (extraRuns > 0 || ext) {
      extras.total += extraRuns;
      if (ext === 'wide') extras.wides += extraRuns;
      else if (ext === 'no-ball') extras.noBalls += extraRuns;
      else if (ext === 'bye') extras.byes += extraRuns;
      else if (ext === 'leg-bye') extras.legByes += extraRuns;
    }

    const overNo = Number.isFinite(b.over) ? b.over : Math.floor(legalBalls / 6);
    if (legal) legalBalls += 1;

    // Track current crease players
    if (b.strikerName) lastStriker = b.strikerName;
    if (b.nonStrikerName) lastNonStriker = b.nonStrikerName;
    if (b.bowlerName) lastBowler = b.bowlerName;

    // Batter stats (only if named or fallback)
    if (b.strikerName) {
      const striker = ensureBatter(b.strikerName);
      if (b.nonStrikerName) ensureBatter(b.nonStrikerName);
      if (ext !== 'wide') striker.balls += 1;
      if (ext !== 'wide' && ext !== 'bye' && ext !== 'leg-bye') {
        striker.runs += batRuns;
        if (batRuns === 4) striker.fours += 1;
        if (batRuns === 6) striker.sixes += 1;
        if (batRuns === 0 && legal) striker.dots += 1;
      } else if (legal && batRuns === 0) {
        striker.dots += 1;
      }
      if (!partnerA) partnerA = b.strikerName;
      if (!partnerB && b.nonStrikerName) partnerB = b.nonStrikerName;
    }

    // Bowler stats
    if (b.bowlerName) {
      const bowler = ensureBowler(b.bowlerName);
      const chargedToBowler = (ext === 'bye' || ext === 'leg-bye') ? 0 : ballRuns;
      bowler.runs += chargedToBowler;
      if (legal) bowler.legalBalls += 1;
      if (ext === 'wide') bowler.wides += extraRuns;
      if (ext === 'no-ball') bowler.noBalls += 1;
      if (legal && chargedToBowler === 0) bowler.dots += 1;

      const overKey = `${overNo}:${b.bowlerName}`;
      const entry = bowlerRunsPerOver.get(overKey) || { runs: 0, legal: 0, bowlerName: b.bowlerName };
      entry.runs += chargedToBowler;
      if (legal) entry.legal += 1;
      bowlerRunsPerOver.set(overKey, entry);

      if (b.isWicket && !String(b.wicketType || '').toLowerCase().includes('run out')) {
        bowler.wickets += 1;
      }
    }

    // Over-by-over summary
    if (!overMap.has(overNo)) {
      overMap.set(overNo, {
        over: overNo,
        displayOver: overNo + 1,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        fours: 0,
        sixes: 0,
        extras: 0,
        balls: [],
        bowlerName: b.bowlerName || null,
        cumulativeRuns: 0,
        cumulativeWickets: 0
      });
    }
    const ov = overMap.get(overNo);
    ov.runs += ballRuns;
    ov.extras += extraRuns;
    if (batRuns === 4 && !ext) ov.fours += 1;
    if (batRuns === 6 && !ext) ov.sixes += 1;
    if (legal) ov.legalBalls += 1;
    if (b.bowlerName) ov.bowlerName = b.bowlerName;
    ov.balls.push({
      seq: b.seq,
      ball: b.ball,
      tag: eventTagFor(b),
      runs: ballRuns,
      isWicket: Boolean(b.isWicket),
      extraType: ext
    });

    currentPartnerRuns += ballRuns;
    if (legal) currentPartnerBalls += 1;

    // Notable timeline events
    if (b.isWicket) {
      wickets += 1;
      ov.wickets += 1;
      const outName = b.dismissedName || b.strikerName || `Batter ${wickets}`;
      const dismissal = b.wicketType
        ? `${b.wicketType}${b.bowlerName && !String(b.wicketType).toLowerCase().includes('run out') ? ` b ${b.bowlerName}` : ''}`
        : (b.bowlerName ? `out b ${b.bowlerName}` : 'out');
      if (b.strikerName && battersMap.has(outName)) {
        const outBatter = battersMap.get(outName);
        outBatter.isOut = true;
        outBatter.dismissal = dismissal;
      }
      fow.push({
        wicketNo: wickets,
        runs,
        overs: formatOvers(legalBalls),
        batter: outName,
        bowler: b.bowlerName || null,
        wicketType: b.wicketType || 'caught'
      });
      partnerships.push({
        wicketNo: wickets,
        batterA: partnerA || b.strikerName || 'Batter A',
        batterB: partnerB || b.nonStrikerName || 'Batter B',
        runs: currentPartnerRuns,
        balls: currentPartnerBalls,
        runRate: computeRunRate(currentPartnerRuns, currentPartnerBalls),
        active: false
      });
      timeline.push({
        type: 'wicket',
        seq: b.seq,
        over: formatOvers(legalBalls),
        label: `Wicket #${wickets}: ${outName} (${runs}/${wickets})`,
        detail: dismissal
      });
      wicketProgression.push({ over: Number((legalBalls / 6).toFixed(2)), displayOver: overNo + 1, wickets, runs });
      currentPartnerRuns = 0;
      currentPartnerBalls = 0;
      if (outName === partnerA) partnerA = null;
      else if (outName === partnerB) partnerB = null;
    } else if (batRuns === 6 && !ext) {
      timeline.push({
        type: 'six',
        seq: b.seq,
        over: formatOvers(legalBalls),
        label: `SIX! ${b.strikerName || 'Batter'} clears the rope`,
        detail: `Score moves to ${runs}/${wickets}`
      });
    } else if (batRuns === 4 && !ext) {
      timeline.push({
        type: 'four',
        seq: b.seq,
        over: formatOvers(legalBalls),
        label: `FOUR! ${b.strikerName || 'Batter'} finds the boundary`,
        detail: `Score moves to ${runs}/${wickets}`
      });
    }

    ov.cumulativeRuns = runs;
    ov.cumulativeWickets = wickets;
  }

  // Finalize maidens
  for (const entry of bowlerRunsPerOver.values()) {
    if (entry.legal === 6 && entry.runs === 0 && bowlersMap.has(entry.bowlerName)) {
      bowlersMap.get(entry.bowlerName).maidens += 1;
    }
  }

  // Finalize active partnership
  if (currentPartnerRuns > 0 || currentPartnerBalls > 0) {
    partnerships.push({
      wicketNo: wickets + 1,
      batterA: partnerA || lastStriker || 'Striker',
      batterB: partnerB || lastNonStriker || 'Non-striker',
      runs: currentPartnerRuns,
      balls: currentPartnerBalls,
      runRate: computeRunRate(currentPartnerRuns, currentPartnerBalls),
      active: true
    });
  }

  const batting = [...battersMap.values()].map(b => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0
  }));

  const bowling = [...bowlersMap.values()].map(b => ({
    ...b,
    overs: formatOvers(b.legalBalls),
    economy: b.legalBalls > 0 ? Number((b.runs / (b.legalBalls / 6)).toFixed(2)) : 0
  }));

  const overSummaries = [...overMap.values()].sort((a, b) => a.over - b.over);
  for (const ov of overSummaries) {
    runProgression.push({
      over: ov.displayOver,
      runs: ov.cumulativeRuns,
      overRuns: ov.runs,
      wickets: ov.cumulativeWickets,
      runRate: Number((ov.cumulativeRuns / ov.displayOver).toFixed(2))
    });
  }

  // Powerplay, Middle, Death phases
  const calcPhase = (filterFn) => {
    const overs = overSummaries.filter(filterFn);
    const pRuns = overs.reduce((s, o) => s + o.runs, 0);
    const pWickets = overs.reduce((s, o) => s + o.wickets, 0);
    const pLegal = overs.reduce((s, o) => s + o.legalBalls, 0);
    const pFours = overs.reduce((s, o) => s + o.fours, 0);
    const pSixes = overs.reduce((s, o) => s + o.sixes, 0);
    return {
      runs: pRuns,
      wickets: pWickets,
      overs: formatOvers(pLegal),
      legalBalls: pLegal,
      runRate: computeRunRate(pRuns, pLegal),
      fours: pFours,
      sixes: pSixes
    };
  };

  const powerplay = calcPhase(o => o.over < bounds.powerplayEnd);
  const middle = calcPhase(o => o.over >= bounds.powerplayEnd && o.over < bounds.deathStart);
  const death = calcPhase(o => o.over >= bounds.deathStart);

  // Team milestone timeline markers
  for (const milestone of [50, 100, 150, 200]) {
    const hit = overSummaries.find(o => o.cumulativeRuns >= milestone);
    if (hit) {
      timeline.push({
        type: 'milestone',
        seq: hit.balls.at(-1)?.seq || 0,
        over: `${hit.displayOver}.0`,
        label: `Team ${milestone} reached`,
        detail: `${milestone}+ in ${hit.displayOver} overs`
      });
    }
  }
  timeline.sort((a, b) => a.seq - b.seq);

  const currentPartnership = partnerships.at(-1) || {
    wicketNo: wickets + 1,
    batterA: lastStriker,
    batterB: lastNonStriker,
    runs: 0,
    balls: 0,
    runRate: 0,
    active: true
  };

  const striker = batting.find(b => b.name === lastStriker) || null;
  const nonStriker = batting.find(b => b.name === lastNonStriker) || null;
  const currentBowler = bowling.find(b => b.name === lastBowler) || null;

  const recentOver = overSummaries.at(-1) || null;
  const recentBalls = sorted.slice(-12).map(b => ({
    seq: b.seq,
    innings: b.innings,
    over: b.over,
    ball: b.ball,
    tag: eventTagFor(b),
    runs: b.runs,
    batRuns: b.batRuns,
    extras: b.extras,
    extraType: normalizeExtraType(b.extraType),
    isWicket: Boolean(b.isWicket)
  }));

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    extras,
    batting,
    bowling,
    striker,
    nonStriker,
    currentBowler,
    partnerships,
    currentPartnership,
    fallOfWickets: fow,
    overSummaries,
    recentOver,
    recentBalls,
    runProgression,
    wicketProgression,
    phases: { powerplay, middle, death },
    timeline,
    projectedScore: computeProjectedScore(runs, legalBalls, effectiveMaxOvers, wickets)
  };
}

export function estimateWinProbability({ match, innings1, innings2 }) {
  // Transparent heuristic model — ALWAYS marked estimated/model-based.
  const maxBalls = (match?.maxOvers || 20) * 6;
  const teamA = match?.teamA || 'Team A';
  const teamB = match?.teamB || 'Team B';

  if (match?.status === 'completed' && match?.winner) {
    return {
      estimated: true,
      label: 'Final Result',
      teamA: { name: teamA, probability: match.winner === teamA ? 100 : 0 },
      teamB: { name: teamB, probability: match.winner === teamB ? 100 : 0 },
      note: 'Match completed'
    };
  }

  let probA = 50;
  if (!innings2 || innings2.legalBalls === 0) {
    // First innings heuristic: compare current projection vs par score (165 for T20, 275 for ODI)
    const par = (match?.maxOvers || 20) >= 40 ? 275 : 165;
    const proj = innings1?.projectedScore?.currentRate || par;
    const wicketsPenalty = (innings1?.wickets || 0) * 3.2;
    const delta = ((proj - par) / par) * 42 - wicketsPenalty * 0.6;
    probA = Math.min(88, Math.max(12, 50 + delta));
  } else {
    const target = match?.target || ((innings1?.runs || 0) + 1);
    const needed = Math.max(0, target - innings2.runs);
    const remBalls = Math.max(0, maxBalls - innings2.legalBalls);
    const wktsInHand = Math.max(0, 10 - innings2.wickets);
    if (needed === 0) {
      probA = 0;
    } else if (remBalls === 0 || wktsInHand === 0) {
      probA = 100;
    } else {
      const rrr = needed / (remBalls / 6);
      const baseParRR = (match?.maxOvers || 20) >= 40 ? 6.0 : 8.5;
      const pressure = (rrr - baseParRR) * 7.5;
      const wicketBoost = (wktsInHand - 5) * 4.5;
      const probB = Math.min(96, Math.max(4, 50 - pressure + wicketBoost));
      probA = 100 - probB;
    }
  }

  const roundedA = Math.round(probA);
  return {
    estimated: true,
    label: 'Model-based estimate (not official)',
    teamA: { name: teamA, probability: roundedA },
    teamB: { name: teamB, probability: 100 - roundedA },
    note: 'Derived from current run rate, required rate, wickets in hand, and par score.'
  };
}

export function computeMatchSummary(match, allBalls) {
  const format = match?.format || 'T20';
  const maxOvers = match?.maxOvers || getPhaseBounds(format).maxOvers;
  const maxBalls = maxOvers * 6;
  const balls1 = (allBalls || []).filter(b => b.innings === 1);
  const balls2 = (allBalls || []).filter(b => b.innings === 2);

  const innings1 = computeInningsData(balls1, { format, maxOvers });
  const innings2 = balls2.length > 0 ? computeInningsData(balls2, { format, maxOvers }) : null;

  const currentInningsNo = innings2 ? 2 : 1;
  const activeInnings = innings2 || innings1;
  const target = innings2 ? (match?.target || innings1.runs + 1) : (match?.target || null);
  const remainingRuns = target ? Math.max(0, target - (innings2?.runs || 0)) : null;
  const remainingBalls = innings2 ? Math.max(0, maxBalls - innings2.legalBalls) : Math.max(0, maxBalls - innings1.legalBalls);
  const requiredRunRate = innings2 ? computeRequiredRunRate(target, innings2.runs, remainingBalls) : 0;

  const winProbability = estimateWinProbability({ match, innings1, innings2 });

  return {
    currentInnings: currentInningsNo,
    maxOvers,
    maxBalls,
    target,
    remainingRuns,
    remainingBalls,
    requiredRunRate,
    score: {
      runs: activeInnings.runs,
      wickets: activeInnings.wickets,
      legalBalls: activeInnings.legalBalls,
      overs: activeInnings.overs,
      runRate: activeInnings.runRate,
      requiredRunRate,
      target,
      remainingRuns,
      remainingBalls,
      innings: currentInningsNo
    },
    innings1,
    innings2,
    winProbability,
    totalDeliveries: (allBalls || []).length
  };
}

export function computeFantasyPlayerPoints({ batting, bowling, playerName, isCaptain = false, isViceCaptain = false }) {
  const bat = (batting || []).find(b => b.name === playerName);
  const bowl = (bowling || []).find(b => b.name === playerName);
  let pts = 0;

  if (bat) {
    pts += bat.runs * 1;
    pts += bat.fours * 1;
    pts += bat.sixes * 2;
    if (bat.runs >= 100) pts += 16;
    else if (bat.runs >= 50) pts += 8;
    else if (bat.runs >= 30) pts += 4;
    if (bat.isOut && bat.runs === 0) pts -= 2;
    if (bat.balls >= 10) {
      if (bat.strikeRate >= 170) pts += 6;
      else if (bat.strikeRate >= 150) pts += 4;
      else if (bat.strikeRate < 70) pts -= 4;
    }
  }

  if (bowl) {
    pts += bowl.wickets * 25;
    pts += bowl.maidens * 12;
    if (bowl.wickets >= 5) pts += 16;
    else if (bowl.wickets >= 3) pts += 8;
    if (bowl.legalBalls >= 12) {
      if (bowl.economy < 5) pts += 6;
      else if (bowl.economy < 6) pts += 4;
      else if (bowl.economy > 11) pts -= 4;
    }
  }

  const multiplier = isCaptain ? 2 : isViceCaptain ? 1.5 : 1;
  return Number((pts * multiplier).toFixed(1));
}
