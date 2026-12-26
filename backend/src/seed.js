import { prisma } from './db.js';
import { computeBallTotals, shouldRotateStrike, isLegalBall, eventTagFor } from './cricketEngine.js';

export const TEAMS = [
  { id: 'ind', name: 'India', shortName: 'IND', category: 'international', country: 'India', color: '#2563eb', ranking: 1, coach: 'Gautam Gambhir', captain: 'Suryakumar Yadav' },
  { id: 'aus', name: 'Australia', shortName: 'AUS', category: 'international', country: 'Australia', color: '#eab308', ranking: 2, coach: 'Andrew McDonald', captain: 'Mitchell Marsh' },
  { id: 'eng', name: 'England', shortName: 'ENG', category: 'international', country: 'England', color: '#ef4444', ranking: 3, coach: 'Brendon McCullum', captain: 'Jos Buttler' },
  { id: 'sa', name: 'South Africa', shortName: 'SA', category: 'international', country: 'South Africa', color: '#10b981', ranking: 4, coach: 'Rob Walter', captain: 'Aiden Markram' },
  { id: 'mi', name: 'Mumbai Indians', shortName: 'MI', category: 'domestic', country: 'India', color: '#0ea5e9', ranking: 1, coach: 'Mahela Jayawardene', captain: 'Hardik Pandya' },
  { id: 'csk', name: 'Chennai Super Kings', shortName: 'CSK', category: 'domestic', country: 'India', color: '#f59e0b', ranking: 2, coach: 'Stephen Fleming', captain: 'Ruturaj Gaikwad' }
];

export const PLAYERS = [
  // India
  { id: 'ind-1', name: 'Rohit Sharma', teamId: 'ind', teamName: 'India', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 45, basePrice: 10.5 },
  { id: 'ind-2', name: 'Yashasvi Jaiswal', teamId: 'ind', teamName: 'India', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Legbreak', jerseyNo: 64, basePrice: 9.0 },
  { id: 'ind-3', name: 'Virat Kohli', teamId: 'ind', teamName: 'India', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNo: 18, basePrice: 11.0 },
  { id: 'ind-4', name: 'Suryakumar Yadav', teamId: 'ind', teamName: 'India', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNo: 63, basePrice: 10.0, isCaptain: true },
  { id: 'ind-5', name: 'Rishabh Pant', teamId: 'ind', teamName: 'India', role: 'Wicketkeeper', battingStyle: 'Left-hand bat', bowlingStyle: null, jerseyNo: 17, basePrice: 9.5 },
  { id: 'ind-6', name: 'Hardik Pandya', teamId: 'ind', teamName: 'India', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNo: 33, basePrice: 9.5 },
  { id: 'ind-7', name: 'Ravindra Jadeja', teamId: 'ind', teamName: 'India', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNo: 8, basePrice: 9.0 },
  { id: 'ind-8', name: 'Axar Patel', teamId: 'ind', teamName: 'India', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNo: 20, basePrice: 8.5 },
  { id: 'ind-9', name: 'Jasprit Bumrah', teamId: 'ind', teamName: 'India', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 93, basePrice: 10.5 },
  { id: 'ind-10', name: 'Arshdeep Singh', teamId: 'ind', teamName: 'India', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNo: 2, basePrice: 8.5 },
  { id: 'ind-11', name: 'Kuldeep Yadav', teamId: 'ind', teamName: 'India', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm wrist-spin', jerseyNo: 23, basePrice: 8.5 },

  // Australia
  { id: 'aus-1', name: 'Travis Head', teamId: 'aus', teamName: 'Australia', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 62, basePrice: 10.0 },
  { id: 'aus-2', name: 'Mitchell Marsh', teamId: 'aus', teamName: 'Australia', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNo: 8, basePrice: 9.5, isCaptain: true },
  { id: 'aus-3', name: 'Steve Smith', teamId: 'aus', teamName: 'Australia', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Legbreak googly', jerseyNo: 49, basePrice: 9.5 },
  { id: 'aus-4', name: 'Glenn Maxwell', teamId: 'aus', teamName: 'Australia', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 32, basePrice: 9.5 },
  { id: 'aus-5', name: 'Josh Inglis', teamId: 'aus', teamName: 'Australia', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 48, basePrice: 8.5 },
  { id: 'aus-6', name: 'Marcus Stoinis', teamId: 'aus', teamName: 'Australia', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNo: 17, basePrice: 8.5 },
  { id: 'aus-7', name: 'Tim David', teamId: 'aus', teamName: 'Australia', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 85, basePrice: 8.0 },
  { id: 'aus-8', name: 'Pat Cummins', teamId: 'aus', teamName: 'Australia', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 30, basePrice: 10.0 },
  { id: 'aus-9', name: 'Mitchell Starc', teamId: 'aus', teamName: 'Australia', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast', jerseyNo: 56, basePrice: 9.5 },
  { id: 'aus-10', name: 'Josh Hazlewood', teamId: 'aus', teamName: 'Australia', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNo: 38, basePrice: 9.0 },
  { id: 'aus-11', name: 'Adam Zampa', teamId: 'aus', teamName: 'Australia', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Legbreak googly', jerseyNo: 88, basePrice: 8.5 },

  // England
  { id: 'eng-1', name: 'Phil Salt', teamId: 'eng', teamName: 'England', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 61, basePrice: 9.5 },
  { id: 'eng-2', name: 'Jos Buttler', teamId: 'eng', teamName: 'England', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 63, basePrice: 10.5, isCaptain: true },
  { id: 'eng-3', name: 'Harry Brook', teamId: 'eng', teamName: 'England', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNo: 88, basePrice: 9.5 },
  { id: 'eng-4', name: 'Ben Stokes', teamId: 'eng', teamName: 'England', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNo: 55, basePrice: 10.0 },
  { id: 'eng-5', name: 'Jofra Archer', teamId: 'eng', teamName: 'England', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 22, basePrice: 9.5 },
  { id: 'eng-6', name: 'Adil Rashid', teamId: 'eng', teamName: 'England', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Legbreak', jerseyNo: 95, basePrice: 8.5 },

  // South Africa
  { id: 'sa-1', name: 'Quinton de Kock', teamId: 'sa', teamName: 'South Africa', role: 'Wicketkeeper', battingStyle: 'Left-hand bat', bowlingStyle: null, jerseyNo: 12, basePrice: 9.5 },
  { id: 'sa-2', name: 'Aiden Markram', teamId: 'sa', teamName: 'South Africa', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 4, basePrice: 9.0, isCaptain: true },
  { id: 'sa-3', name: 'Heinrich Klaasen', teamId: 'sa', teamName: 'South Africa', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 45, basePrice: 10.0 },
  { id: 'sa-4', name: 'David Miller', teamId: 'sa', teamName: 'South Africa', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: null, jerseyNo: 10, basePrice: 8.5 },
  { id: 'sa-5', name: 'Kagiso Rabada', teamId: 'sa', teamName: 'South Africa', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 25, basePrice: 9.5 },
  { id: 'sa-6', name: 'Anrich Nortje', teamId: 'sa', teamName: 'South Africa', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 20, basePrice: 8.5 },

  // Mumbai Indians
  { id: 'mi-1', name: 'Rohit Sharma', teamId: 'mi', teamName: 'Mumbai Indians', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 45, basePrice: 10.5 },
  { id: 'mi-2', name: 'Suryakumar Yadav', teamId: 'mi', teamName: 'Mumbai Indians', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 63, basePrice: 10.0 },
  { id: 'mi-3', name: 'Tilak Varma', teamId: 'mi', teamName: 'Mumbai Indians', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNo: 9, basePrice: 8.5 },
  { id: 'mi-4', name: 'Hardik Pandya', teamId: 'mi', teamName: 'Mumbai Indians', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNo: 33, basePrice: 9.5, isCaptain: true },
  { id: 'mi-5', name: 'Jasprit Bumrah', teamId: 'mi', teamName: 'Mumbai Indians', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 93, basePrice: 10.5 },
  { id: 'mi-6', name: 'Trent Boult', teamId: 'mi', teamName: 'Mumbai Indians', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNo: 18, basePrice: 9.0 },

  // Chennai Super Kings
  { id: 'csk-1', name: 'Ruturaj Gaikwad', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 31, basePrice: 9.5, isCaptain: true },
  { id: 'csk-2', name: 'Devon Conway', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: null, jerseyNo: 88, basePrice: 9.0 },
  { id: 'csk-3', name: 'MS Dhoni', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: null, jerseyNo: 7, basePrice: 9.5 },
  { id: 'csk-4', name: 'Ravindra Jadeja', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNo: 8, basePrice: 9.5 },
  { id: 'csk-5', name: 'Matheesha Pathirana', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNo: 99, basePrice: 8.5 },
  { id: 'csk-6', name: 'Shivam Dube', teamId: 'csk', teamName: 'Chennai Super Kings', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNo: 25, basePrice: 8.5 }
];

const QUIZZES = [
  { question: 'How many legal deliveries make up a standard cricket over?', options: ['4', '5', '6', '8'], correctOption: 2, category: 'Rules', difficulty: 'easy', points: 10, explanation: 'A standard over consists of 6 legal deliveries; wides and no-balls do not count.' },
  { question: 'Which delivery grants the batting side a Free Hit on the next ball in white-ball cricket?', options: ['Wide ball', 'No-ball', 'Leg bye', 'Bouncer'], correctOption: 1, category: 'Rules', difficulty: 'easy', points: 10, explanation: 'In T20 and ODI cricket, a no-ball awards a Free Hit on the following delivery.' },
  { question: 'What is the maximum number of overs per bowler in a T20 International innings?', options: ['2 overs', '4 overs', '5 overs', '10 overs'], correctOption: 1, category: 'T20', difficulty: 'easy', points: 10, explanation: 'Each bowler can bowl a maximum of 4 overs in a standard 20-over T20 match.' },
  { question: 'How many overs constitute the first mandatory Powerplay in a T20 match?', options: ['4 overs', '5 overs', '6 overs', '10 overs'], correctOption: 2, category: 'T20', difficulty: 'easy', points: 10, explanation: 'Overs 1 to 6 form the Powerplay in T20 cricket with only 2 fielders allowed outside the 30-yard circle.' },
  { question: 'Which wicket type is NOT credited to the bowler?', options: ['Bowled', 'LBW', 'Stumped', 'Run out'], correctOption: 3, category: 'Rules', difficulty: 'medium', points: 15, explanation: 'Run outs, timed out, obstructing the field, and hit the ball twice are not credited to the bowler.' },
  { question: 'How is Bowling Economy Rate calculated?', options: ['Runs ÷ Wickets', 'Runs ÷ Overs bowled', 'Balls ÷ Wickets', 'Wickets × 6'], correctOption: 1, category: 'Stats', difficulty: 'medium', points: 15, explanation: 'Economy rate equals total runs conceded divided by overs bowled (balls / 6).' },
  { question: 'In ODI cricket, how many overs are in the first Powerplay?', options: ['6', '8', '10', '15'], correctOption: 2, category: 'ODI', difficulty: 'easy', points: 10, explanation: 'In ODIs, Powerplay 1 lasts for the first 10 overs.' },
  { question: 'What does a Strike Rate of 150 mean for a batter?', options: ['150 runs per match', '1.5 runs per ball faced', '150% boundary rate', '15 runs per over'], correctOption: 1, category: 'Stats', difficulty: 'medium', points: 15, explanation: 'Batting SR = (Runs ÷ Balls faced) × 100, so 150 equals 1.5 runs per ball.' },
  { question: 'In a Test match, how many days is a standard fixture scheduled for?', options: ['3 days', '4 days', '5 days', '6 days'], correctOption: 2, category: 'Test', difficulty: 'easy', points: 10, explanation: 'Standard Test matches are scheduled across 5 days with up to 4 innings.' },
  { question: 'When a ball hits the batter’s pads without contacting the bat and they run, what extra is awarded?', options: ['Bye', 'Leg bye', 'Wide', 'Penalty run'], correctOption: 1, category: 'Rules', difficulty: 'easy', points: 10, explanation: 'Runs taken off the batter’s body (other than bat/gloves holding bat) after a shot attempt or evasion are leg byes.' },
  { question: 'In Fantasy XI cricket, what multiplier does a Captain typically earn?', options: ['1.25x', '1.5x', '2.0x', '3.0x'], correctOption: 2, category: 'Fantasy', difficulty: 'easy', points: 10, explanation: 'The Captain receives 2x points and the Vice-Captain receives 1.5x points.' },
  { question: 'Who holds the record for the most Test wickets in men’s cricket history?', options: ['Shane Warne', 'James Anderson', 'Muttiah Muralitharan', 'Anil Kumble'], correctOption: 2, category: 'History', difficulty: 'medium', points: 15, explanation: 'Muttiah Muralitharan finished his Test career with 800 wickets.' }
];

const getTodayKey = () => new Date().toISOString().slice(0, 10);

function generateScriptedInnings({ matchId, startSeq, innings, battingTeam, bowlingTeam, script }) {
  const rows = [];
  let seq = startSeq;
  let legal = 0;
  let batIdx = 2;
  let striker = battingTeam[0];
  let nonStriker = battingTeam[1];

  for (const item of script) {
    const totals = computeBallTotals(item);
    const over = Math.floor(legal / 6);
    const ballNo = (legal % 6) + 1;
    const bowler = bowlingTeam[(over % 4) + 7] || bowlingTeam[bowlingTeam.length - 1];
    const isWicket = Boolean(item.isWicket);
    const dismissedName = isWicket ? striker : null;

    const tag = eventTagFor({ ...totals, isWicket });
    const commentary = item.commentary || (
      isWicket
        ? `OUT! ${bowler} dismisses ${striker} (${item.wicketType || 'caught'}). Big breakthrough!`
        : totals.extraType === 'wide'
          ? `Wide ball down leg from ${bowler}. Extra run added.`
          : totals.extraType === 'no-ball'
            ? `No-ball! ${bowler} oversteps. ${totals.batRuns ? `${totals.batRuns} run(s) off the bat too.` : ''}`
            : totals.batRuns === 6
              ? `SIX! ${striker} launches ${bowler} high over the boundary!`
              : totals.batRuns === 4
                ? `FOUR! Crisp shot from ${striker} racing away to the fence.`
                : totals.runs === 0
                  ? `Dot ball. Good length from ${bowler}, ${striker} defends.`
                  : `${totals.runs} run(s) taken by ${striker} off ${bowler}.`
    );

    rows.push({
      matchId,
      seq,
      innings,
      over,
      ball: ballNo,
      runs: totals.runs,
      batRuns: totals.batRuns,
      extras: totals.extras,
      extraType: totals.extraType,
      isWicket,
      wicketType: isWicket ? (item.wicketType || 'caught') : null,
      strikerName: striker,
      nonStrikerName: nonStriker,
      bowlerName: bowler,
      dismissedName,
      eventTag: tag,
      commentary
    });

    const legalBall = isLegalBall(totals);
    if (isWicket) {
      striker = battingTeam[batIdx] || `Batter ${batIdx + 1}`;
      batIdx += 1;
    }
    if (shouldRotateStrike(totals, ballNo)) {
      [striker, nonStriker] = [nonStriker, striker];
    }
    if (legalBall) legal += 1;
    seq += 1;
  }

  return { rows, nextSeq: seq };
}

export async function runSeed() {
  // 1. Teams
  for (const t of TEAMS) {
    await prisma.team.upsert({ where: { id: t.id }, update: t, create: t });
  }

  // 2. Players
  for (const p of PLAYERS) {
    await prisma.player.upsert({ where: { id: p.id }, update: p, create: p });
  }

  // 3. Quizzes
  for (const q of QUIZZES) {
    await prisma.quizQuestion.upsert({
      where: { question: q.question },
      update: { options: q.options, correctOption: q.correctOption, category: q.category, difficulty: q.difficulty, points: q.points, explanation: q.explanation },
      create: q
    });
  }

  // 4. Daily Challenges
  const today = getTodayKey();
  const challenges = [
    { title: 'Matchday Predictor', description: 'Submit at least 1 prediction (over runs, winner, toss, or player) today.', challengeType: 'prediction', targetCount: 1, points: 25, activeDate: today },
    { title: 'Cricket Scholar', description: 'Answer at least 2 cricket quiz questions correctly.', challengeType: 'quiz', targetCount: 2, points: 30, activeDate: today },
    { title: 'Squad Strategist', description: 'Build and save your Fantasy XI with Captain & Vice-Captain.', challengeType: 'fantasy', targetCount: 1, points: 40, activeDate: today },
    { title: 'Community Voice', description: 'Join the live fan chat and cheer your team.', challengeType: 'chat', targetCount: 1, points: 15, activeDate: today }
  ];
  for (const c of challenges) {
    await prisma.dailyChallenge.upsert({ where: { title: c.title }, update: { activeDate: today }, create: c });
  }

  // 5. Matches (preserving existing `demo` match untouched!)
  const now = new Date();
  const in2Hours = new Date(now.getTime() + 2 * 3600 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  const in2Days = new Date(now.getTime() + 48 * 3600 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);

  const matchDefs = [
    {
      id: 'ind-aus-t20',
      teamA: 'India',
      teamB: 'Australia',
      status: 'live',
      format: 'T20',
      category: 'international',
      seriesName: 'Border-Gavaskar T20 Series',
      venue: 'Wankhede Stadium, Mumbai',
      maxOvers: 20,
      currentInnings: 2,
      target: 185,
      tossWinner: 'India',
      tossDecision: 'bat',
      source: 'local',
      scheduledAt: new Date(now.getTime() - 2 * 3600 * 1000)
    },
    {
      id: 'mi-csk-t20',
      teamA: 'Mumbai Indians',
      teamB: 'Chennai Super Kings',
      status: 'upcoming',
      format: 'T20',
      category: 'domestic',
      seriesName: 'Indian Premier League',
      venue: 'MA Chidambaram Stadium, Chennai',
      maxOvers: 20,
      currentInnings: 1,
      source: 'local',
      scheduledAt: in2Hours
    },
    {
      id: 'eng-sa-odi',
      teamA: 'England',
      teamB: 'South Africa',
      status: 'upcoming',
      format: 'ODI',
      category: 'international',
      seriesName: 'Champions Cup ODI Series',
      venue: "Lord's Cricket Ground, London",
      maxOvers: 50,
      currentInnings: 1,
      source: 'local',
      scheduledAt: tomorrow
    },
    {
      id: 'ind-eng-test',
      teamA: 'India',
      teamB: 'England',
      status: 'upcoming',
      format: 'Test',
      category: 'international',
      seriesName: 'Five-Match Test Championship',
      venue: 'Eden Gardens, Kolkata',
      maxOvers: 90,
      currentInnings: 1,
      source: 'local',
      scheduledAt: in2Days
    },
    {
      id: 'aus-sa-t20-done',
      teamA: 'Australia',
      teamB: 'South Africa',
      status: 'completed',
      format: 'T20',
      category: 'international',
      seriesName: 'Southern Hemisphere T20 Cup',
      venue: 'Melbourne Cricket Ground (MCG)',
      maxOvers: 20,
      currentInnings: 2,
      target: 171,
      tossWinner: 'Australia',
      tossDecision: 'bat',
      winner: 'Australia',
      resultText: 'Australia won by 14 runs',
      source: 'local',
      scheduledAt: yesterday,
      completedAt: new Date(yesterday.getTime() + 3.5 * 3600 * 1000)
    }
  ];

  for (const m of matchDefs) {
    await prisma.match.upsert({ where: { id: m.id }, update: {}, create: m });
  }

  // Seed rich ball-by-ball for ind-aus-t20 ONLY if empty
  const existingIndAus = await prisma.ball.count({ where: { matchId: 'ind-aus-t20' } });
  if (existingIndAus === 0) {
    const indNames = PLAYERS.filter(p => p.teamId === 'ind').map(p => p.name);
    const ausNames = PLAYERS.filter(p => p.teamId === 'aus').map(p => p.name);

    // 20 overs of exciting India innings -> 184/5
    const inn1Base = [
      { batRuns: 0 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 6 }, { batRuns: 0 }, { batRuns: 2 },
      { batRuns: 1 }, { batRuns: 4 }, { extraType: 'wide', extras: 1 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 2 },
      { batRuns: 1 }, { batRuns: 0 }, { batRuns: 6 }, { isWicket: true, wicketType: 'caught' }, { batRuns: 1 }, { batRuns: 0 },
      { batRuns: 4 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 0 },
      { batRuns: 1 }, { batRuns: 1 }, { batRuns: 2 }, { batRuns: 0 }, { batRuns: 4 }, { batRuns: 1 },
      { batRuns: 6 }, { batRuns: 1 }, { isWicket: true, wicketType: 'bowled' }, { batRuns: 0 }, { batRuns: 2 }, { batRuns: 1 },
      { batRuns: 1 }, { batRuns: 2 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 1 },
      { batRuns: 1 }, { batRuns: 0 }, { extraType: 'leg-bye', extras: 1 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 1 },
      { batRuns: 0 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 6 },
      { batRuns: 1 }, { batRuns: 2 }, { isWicket: true, wicketType: 'lbw' }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 1 },
      { batRuns: 1 }, { batRuns: 4 }, { batRuns: 2 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 1 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 1 },
      { batRuns: 2 }, { batRuns: 1 }, { batRuns: 6 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 1 }, { isWicket: true, wicketType: 'caught' }, { batRuns: 4 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 1 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 4 }, { batRuns: 2 },
      { batRuns: 6 }, { batRuns: 1 }, { extraType: 'no-ball', extras: 1, batRuns: 1 }, { batRuns: 2 }, { batRuns: 4 }, { batRuns: 0 }, { batRuns: 1 },
      { batRuns: 4 }, { batRuns: 2 }, { batRuns: 1 }, { isWicket: true, wicketType: 'run out' }, { batRuns: 6 }, { batRuns: 1 },
      { batRuns: 2 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 6 }, { batRuns: 0 },
      { batRuns: 1 }, { batRuns: 4 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 2 }, { batRuns: 4 },
      { batRuns: 6 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 6 }
    ];

    const inn1 = generateScriptedInnings({
      matchId: 'ind-aus-t20',
      startSeq: 1,
      innings: 1,
      battingTeam: indNames,
      bowlingTeam: ausNames,
      script: inn1Base
    });
    const inn1Runs = inn1.rows.reduce((s, r) => s + r.runs, 0);

    // 10 overs of Australia chase in progress
    const inn2Base = [
      { batRuns: 4 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 6 }, { batRuns: 1 }, { batRuns: 0 },
      { batRuns: 2 }, { batRuns: 4 }, { batRuns: 1 }, { extraType: 'wide', extras: 1 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 4 },
      { batRuns: 1 }, { isWicket: true, wicketType: 'bowled' }, { batRuns: 0 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 6 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 0 },
      { batRuns: 4 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 4 },
      { batRuns: 1 }, { batRuns: 1 }, { isWicket: true, wicketType: 'caught' }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 1 }, { batRuns: 4 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 1 }, { batRuns: 2 },
      { batRuns: 6 }, { batRuns: 1 }, { batRuns: 0 }, { extraType: 'bye', extras: 1 }, { batRuns: 1 }, { batRuns: 4 }, { batRuns: 1 },
      { batRuns: 1 }, { batRuns: 2 }, { isWicket: true, wicketType: 'lbw' }, { batRuns: 0 }, { batRuns: 2 }, { batRuns: 1 },
      { batRuns: 4 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 6 }, { batRuns: 1 }, { batRuns: 2 }
    ];

    const inn2 = generateScriptedInnings({
      matchId: 'ind-aus-t20',
      startSeq: inn1.nextSeq,
      innings: 2,
      battingTeam: ausNames,
      bowlingTeam: indNames,
      script: inn2Base
    });

    await prisma.ball.createMany({ data: [...inn1.rows, ...inn2.rows] });
    await prisma.match.update({
      where: { id: 'ind-aus-t20' },
      data: { target: inn1Runs + 1, currentInnings: 2 }
    });
  }

  // Seed completed match aus-sa-t20-done if empty
  const existingDone = await prisma.ball.count({ where: { matchId: 'aus-sa-t20-done' } });
  if (existingDone === 0) {
    const ausNames = PLAYERS.filter(p => p.teamId === 'aus').map(p => p.name);
    const saNames = PLAYERS.filter(p => p.teamId === 'sa').map(p => p.name);
    const quickScript = (base) => {
      const out = [];
      for (let i = 0; i < 120; i++) out.push(base[i % base.length]);
      return out;
    };
    const inn1 = generateScriptedInnings({
      matchId: 'aus-sa-t20-done',
      startSeq: 1,
      innings: 1,
      battingTeam: ausNames,
      bowlingTeam: saNames,
      script: quickScript([{ batRuns: 1 }, { batRuns: 4 }, { batRuns: 0 }, { batRuns: 2 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 6 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 2 }, { isWicket: true, wicketType: 'caught' }])
    });
    const inn1Runs = inn1.rows.reduce((s, r) => s + r.runs, 0);
    const inn2 = generateScriptedInnings({
      matchId: 'aus-sa-t20-done',
      startSeq: inn1.nextSeq,
      innings: 2,
      battingTeam: saNames,
      bowlingTeam: ausNames,
      script: quickScript([{ batRuns: 1 }, { batRuns: 2 }, { batRuns: 0 }, { batRuns: 4 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 1 }, { batRuns: 0 }, { batRuns: 2 }, { batRuns: 1 }, { isWicket: true, wicketType: 'bowled' }, { batRuns: 1 }])
    });
    const inn2Runs = inn2.rows.reduce((s, r) => s + r.runs, 0);
    await prisma.ball.createMany({ data: [...inn1.rows, ...inn2.rows] });
    const diff = inn1Runs - inn2Runs;
    const winner = diff > 0 ? 'Australia' : diff < 0 ? 'South Africa' : 'Tie';
    const resultText = diff > 0 ? `Australia won by ${diff} runs` : diff < 0 ? `South Africa won by ${Math.abs(diff)} runs` : 'Match Tied';
    await prisma.match.update({
      where: { id: 'aus-sa-t20-done' },
      data: { target: inn1Runs + 1, winner, resultText, status: 'completed', currentInnings: 2 }
    });
  }

  // Ensure demo match exists and has proper metadata without deleting any existing balls
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: { format: 'T20', category: 'international', seriesName: 'Live Simulator Demo', venue: 'Krikbuzz Arena (Simulator)', source: 'local' },
    create: { id: 'demo', teamA: 'India', teamB: 'Australia', status: 'live', format: 'T20', category: 'international', seriesName: 'Live Simulator Demo', venue: 'Krikbuzz Arena (Simulator)', source: 'local' }
  });

  console.log('Seed completed cleanly.');
}

// Run directly if executed as CLI
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  import('dotenv/config')
    .then(() => runSeed())
    .then(() => prisma.$disconnect())
    .catch(async (err) => {
      console.error('Seed error:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
