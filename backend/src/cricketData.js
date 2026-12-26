import { prisma } from './db.js';

const API_URL = 'https://api.cricapi.com/v1/currentMatches';
const CACHE_KEY = 'current_matches_v1';
const CACHE_DURATION = 25 * 60 * 1000; // 25 minutes to protect daily 100-hit free quota

let memoryCache = {
  data: null,
  info: null,
  fetchedAt: 0
};

function classifyStatus(statusText = '') {
  const s = String(statusText).toLowerCase();
  if (s.includes('won by') || s.includes('match tied') || s.includes('no result') || s.includes('drawn') || s.includes('abandoned') || s.includes('completed')) {
    return 'completed';
  }
  if (s.includes('not started') || s.includes('match starts at') || s.includes('upcoming') || s.includes('starts in')) {
    return 'upcoming';
  }
  return 'live';
}

function classifyCategory(name = '') {
  const n = String(name).toLowerCase();
  const intlTokens = ['t20i', 'odi', 'test', 'tour of', 'world cup', 'icc', 'champions trophy', 'ashes'];
  return intlTokens.some(t => n.includes(t)) ? 'international' : 'domestic';
}

function normalizeMatch(match) {
  const scores = Array.isArray(match.score) ? match.score : [];
  const teams = Array.isArray(match.teams) ? match.teams : [];
  const matchStatus = classifyStatus(match.status);
  const rawType = String(match.matchType || 't20').toUpperCase();

  return {
    id: match.id,
    name: match.name || 'Cricket Match',
    matchType: rawType,
    format: rawType === 'T20I' ? 'T20' : rawType,
    category: classifyCategory(match.name),
    teams,
    teamA: teams[0] || 'Team A',
    teamB: teams[1] || 'Team B',
    venue: match.venue || 'Venue unavailable',
    date: match.date || null,
    dateTimeGMT: match.dateTimeGMT || null,
    status: match.status || 'Status unavailable',
    matchState: matchStatus,
    seriesId: match.series_id || null,
    fantasyEnabled: Boolean(match.fantasyEnabled),
    score: scores.map(item => ({
      team: item.r || item.w || item.o ? item.inning || '' : '',
      inning: item.inning || '',
      runs: item.r ?? null,
      wickets: item.w ?? null,
      overs: item.o ?? null
    })),
    source: 'cricketdata'
  };
}

export async function getCurrentCricketMatches(force = false) {
  const now = Date.now();

  // 1. Check in-memory cache first
  if (!force && memoryCache.data && now - memoryCache.fetchedAt < CACHE_DURATION) {
    return {
      matches: memoryCache.data,
      cached: true,
      stale: false,
      fetchedAt: new Date(memoryCache.fetchedAt).toISOString(),
      info: memoryCache.info
    };
  }

  // 2. Check PostgreSQL cache before spending a CricAPI hit
  try {
    const dbCache = await prisma.externalMatchCache.findUnique({ where: { key: CACHE_KEY } });
    if (dbCache && !force) {
      const age = now - new Date(dbCache.fetchedAt).getTime();
      if (age < CACHE_DURATION && Array.isArray(dbCache.payload)) {
        memoryCache = {
          data: dbCache.payload,
          info: dbCache.info || null,
          fetchedAt: new Date(dbCache.fetchedAt).getTime()
        };
        return {
          matches: dbCache.payload,
          cached: true,
          stale: false,
          fetchedAt: new Date(dbCache.fetchedAt).toISOString(),
          info: dbCache.info || null
        };
      }
    }
  } catch { /* fall through to fetch */ }

  const apiKey = process.env.CRICKET_API_KEY;
  if (!apiKey) {
    // Return stale DB cache if available
    const fallback = await prisma.externalMatchCache.findUnique({ where: { key: CACHE_KEY } }).catch(() => null);
    if (fallback && Array.isArray(fallback.payload)) {
      return {
        matches: fallback.payload,
        cached: true,
        stale: true,
        fetchedAt: new Date(fallback.fetchedAt).toISOString(),
        info: { note: 'CRICKET_API_KEY not configured; showing cached data.' }
      };
    }
    throw new Error('CRICKET_API_KEY is not configured');
  }

  try {
    const url = new URL(API_URL);
    url.searchParams.set('apikey', apiKey);
    url.searchParams.set('offset', '0');

    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Cricket provider HTTP error: ${response.status}`);

    const result = await response.json();
    if (result.status !== 'success') {
      throw new Error(result.reason || 'Cricket provider request failed');
    }

    const matches = Array.isArray(result.data) ? result.data.map(normalizeMatch) : [];
    const info = {
      hitsToday: result.info?.hitsToday ?? null,
      hitsLimit: result.info?.hitsLimit ?? null
    };

    memoryCache = { data: matches, info, fetchedAt: now };

    await prisma.externalMatchCache.upsert({
      where: { key: CACHE_KEY },
      update: { payload: matches, info, fetchedAt: new Date(now) },
      create: { key: CACHE_KEY, payload: matches, info, fetchedAt: new Date(now) }
    }).catch(() => {});

    return {
      matches,
      cached: false,
      stale: false,
      fetchedAt: new Date(now).toISOString(),
      info
    };
  } catch (err) {
    // Graceful stale fallback if provider fails or quota hit
    const fallback = memoryCache.data
      ? { payload: memoryCache.data, info: memoryCache.info, fetchedAt: new Date(memoryCache.fetchedAt) }
      : await prisma.externalMatchCache.findUnique({ where: { key: CACHE_KEY } }).catch(() => null);

    if (fallback && Array.isArray(fallback.payload)) {
      return {
        matches: fallback.payload,
        cached: true,
        stale: true,
        fetchedAt: new Date(fallback.fetchedAt).toISOString(),
        info: { ...(fallback.info || {}), note: `Showing cached data (${err.message})` }
      };
    }
    throw err;
  }
}
