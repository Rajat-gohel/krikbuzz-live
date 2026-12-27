
import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { prisma } from './db.js';

import {
  signup,
  login,
  authRequired,
  adminRequired,
  logActivity
} from './auth.js';

import {
  attachWebSocket,
  publishChat
} from './realtime.js';

import {
  ensureDemoMatch,
  startSimulator,
  createDelivery
} from './simulator.js';

import { startReminderDispatcher } from './notifications.js';
import { getScore } from './match.js';
import { moderate, askMatchAssistant } from './ai.js';
import { getCurrentCricketMatches } from './cricketData.js';
import { computeMatchSummary } from './cricketEngine.js';
import { runSeed } from './seed.js';

import { analyticsRouter } from './routes/analytics.js';
import { engagementRouter } from './routes/engagement.js';
import { gamingRouter } from './routes/gaming.js';
import { aiRouter } from './routes/aiRoutes.js';
import { adminRouter } from './routes/admin.js';

// --------------------------------------------------
// APP CONFIGURATION
// --------------------------------------------------

const app = express();

app.disable('x-powered-by');

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Referrer-Policy',
    'strict-origin-when-cross-origin'
  );

  next();
});

// CORS
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map(origin => origin.trim())
  : true;

app.use(cors({
  origin: allowedOrigins
}));

// JSON body parser
app.use(express.json({
  limit: '64kb'
}));

// --------------------------------------------------
// RATE LIMITING
// --------------------------------------------------

const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: req => req.path === '/health'
});

app.use('/api', apiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please try again later.'
  }
});

const chatLimiter = rateLimit({
  windowMs: 10_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Maximum 5 messages per 10 seconds'
  }
});

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: 'ok',
      service: 'Krikbuzz Live API',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Health check failed:', error.message);

    res.status(503).json({
      status: 'error',
      service: 'Krikbuzz Live API',
      database: 'disconnected'
    });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok'
  });
});

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

app.post('/api/auth/signup', authLimiter, signup);
app.post('/api/auth/login', authLimiter, login);

// --------------------------------------------------
// MATCHES
// --------------------------------------------------

app.get('/api/matches', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').toLowerCase();
    const format = String(req.query.format || '');
    const category = String(req.query.category || '').toLowerCase();
    const sort = String(req.query.sort || 'newest');

    const where = {};

    if (q) {
      where.OR = [
        {
          teamA: {
            contains: q,
            mode: 'insensitive'
          }
        },
        {
          teamB: {
            contains: q,
            mode: 'insensitive'
          }
        },
        {
          venue: {
            contains: q,
            mode: 'insensitive'
          }
        },
        {
          seriesName: {
            contains: q,
            mode: 'insensitive'
          }
        }
      ];
    }

    if (['live', 'upcoming', 'completed'].includes(status)) {
      where.status = status;
    }

    if (['T20', 'ODI', 'Test'].includes(format)) {
      where.format = format;
    }

    if (['international', 'domestic'].includes(category)) {
      where.category = category;
    }

    const orderBy = sort === 'oldest'
      ? { createdAt: 'asc' }
      : { createdAt: 'desc' };

    const matches = await prisma.match.findMany({
      where,
      orderBy
    });

    const result = await Promise.all(
      matches.map(async match => ({
        ...match,
        score: await getScore(match.id)
      }))
    );

    // Feature the selected match and prioritize live matches.
    if (!req.query.sort) {
      const rank = status =>
        status === 'live' ? 0 :
        status === 'upcoming' ? 1 : 2;

      result.sort((a, b) => {
        if (a.id === 'ind-aus-t20') return -1;
        if (b.id === 'ind-aus-t20') return 1;

        return rank(a.status) - rank(b.status);
      });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// MATCH BALLS
// --------------------------------------------------

app.get('/api/matches/:id/balls', async (req, res, next) => {
  try {
    const since = Math.max(
      0,
      Number.parseInt(req.query.since || '0', 10) || 0
    );

    const limit = Math.min(
      2000,
      Math.max(
        1,
        Number.parseInt(req.query.limit || '1000', 10) || 1000
      )
    );

    const balls = await prisma.ball.findMany({
      where: {
        matchId: req.params.id,
        seq: {
          gt: since
        }
      },
      orderBy: {
        seq: 'asc'
      },
      take: limit
    });

    res.json({
      balls
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// LEADERBOARD
// --------------------------------------------------

app.get('/api/matches/:id/leaderboard', async (req, res, next) => {
  try {
    const rows = await prisma.prediction.groupBy({
      by: ['userId'],
      where: {
        matchId: req.params.id
      },
      _sum: {
        points: true
      },
      orderBy: {
        _sum: {
          points: 'desc'
        }
      },
      take: 50
    });

    const users = await prisma.user.findMany({
      where: {
        id: {
          in: rows.map(row => row.userId)
        }
      },
      select: {
        id: true,
        name: true,
        avatarUrl: true
      }
    });

    res.json({
      leaderboard: rows.map((row, index) => ({
        rank: index + 1,
        user: users.find(user => user.id === row.userId),
        points: row._sum.points || 0
      }))
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// PREDICTIONS
// --------------------------------------------------

app.post(
  '/api/matches/:id/predictions',
  authRequired,
  async (req, res, next) => {
    try {
      const parsed = z.object({
        innings: z.number().int().positive(),
        over: z.number().int().nonnegative(),
        bucket: z.enum(['0-5', '6-10', '11+'])
      }).safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid prediction',
          details: parsed.error.flatten()
        });
      }

      const { innings, over, bucket } = parsed.data;

      const match = await prisma.match.findUnique({
        where: {
          id: req.params.id
        }
      });

      if (!match) {
        return res.status(404).json({
          error: 'Match not found'
        });
      }

      if (match.status === 'completed') {
        return res.status(409).json({
          error: 'Match is already completed'
        });
      }

      const ballsAtOver = await prisma.ball.count({
        where: {
          matchId: req.params.id,
          innings,
          over
        }
      });

      if (ballsAtOver > 0) {
        return res.status(409).json({
          error: 'Prediction is locked because the over has started'
        });
      }

      try {
        const prediction = await prisma.prediction.create({
          data: {
            userId: req.user.id,
            matchId: req.params.id,
            innings,
            over,
            bucket
          }
        });

        await logActivity(
          req.user.id,
          'over_prediction',
          {
            matchId: req.params.id,
            innings,
            over,
            bucket
          }
        );

        res.status(201).json({
          prediction
        });
      } catch (error) {
        if (error.code === 'P2002') {
          return res.status(409).json({
            error: 'You already predicted this over'
          });
        }

        throw error;
      }
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// LIVE CHAT
// --------------------------------------------------

app.post(
  '/api/matches/:id/chat',
  authRequired,
  chatLimiter,
  async (req, res, next) => {
    try {
      const parsed = z.object({
        text: z.string().trim().min(1).max(500)
      }).safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          error: 'Message must be 1–500 characters'
        });
      }

      if (!(await moderate(parsed.data.text))) {
        return res.status(422).json({
          error: 'Message blocked by moderation'
        });
      }

      const message = await prisma.chatMessage.create({
        data: {
          userId: req.user.id,
          matchId: req.params.id,
          text: parsed.data.text
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              role: true
            }
          }
        }
      });

      const payload = {
        ...message,
        reactions: []
      };

      publishChat(req.params.id, payload);

      await logActivity(
        req.user.id,
        'chat_message',
        {
          matchId: req.params.id
        }
      );

      res.status(201).json({
        message: payload
      });
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// ASK THE MATCH - AI
// --------------------------------------------------

app.post('/api/matches/:id/ask', async (req, res, next) => {
  try {
    const parsed = z.object({
      question: z.string().trim().min(3).max(300)
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Please enter a valid question'
      });
    }

    const match = await prisma.match.findUnique({
      where: {
        id: req.params.id
      }
    });

    if (!match) {
      return res.status(404).json({
        error: 'Match not found'
      });
    }

    const balls = await prisma.ball.findMany({
      where: {
        matchId: req.params.id
      },
      orderBy: {
        seq: 'asc'
      }
    });

    if (!balls.length) {
      return res.json({
        answer: 'There is not enough stored match data to answer that yet.',
        source: 'database-fallback',
        aiGenerated: false
      });
    }

    const summary = computeMatchSummary(match, balls);

    const result = await askMatchAssistant({
      question: parsed.data.question,
      match,
      summary
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// ADMIN: SIMULATE DELIVERY
// --------------------------------------------------

app.post(
  '/api/matches/:id/simulate',
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const parsed = z.object({
        runs: z.number().int().min(0).max(7).optional(),
        batRuns: z.number().int().min(0).max(6).optional(),
        extras: z.number().int().min(0).max(7).optional(),
        extraType: z.enum([
          'wide',
          'no-ball',
          'bye',
          'leg-bye'
        ]).nullable().optional(),
        isWicket: z.boolean().optional(),
        wicketType: z.string().max(40).optional(),
        innings: z.number().int().min(1).max(2).optional(),
        force: z.boolean().optional()
      }).safeParse(req.body || {});

      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid delivery data'
        });
      }

      const ball = await createDelivery(
        req.params.id,
        parsed.data
      );

      if (!ball) {
        return res.status(409).json({
          error: 'Match is completed. Reset the match or pass force: true.'
        });
      }

      res.status(201).json({
        ball
      });
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// EXTERNAL CRICKET MATCHES
// --------------------------------------------------

app.get('/api/cricket/matches', async (req, res, next) => {
  try {
    const force = req.query.refresh === 'true';

    const result = await getCurrentCricketMatches(force);

    res.json({
      success: true,
      matches: result.matches,
      cached: result.cached,
      stale: result.stale || false,
      fetchedAt: result.fetchedAt || null,
      info: result.info || null
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// MODULAR ROUTERS
// --------------------------------------------------

app.use('/api', analyticsRouter);
app.use('/api', engagementRouter);
app.use('/api', gamingRouter);
app.use('/api', aiRouter);
app.use('/api', adminRouter);

// --------------------------------------------------
// 404 HANDLER
// --------------------------------------------------

app.use('/api', (_req, res) => {
  res.status(404).json({
    error: 'API endpoint not found'
  });
});

// --------------------------------------------------
// GLOBAL ERROR HANDLER
// --------------------------------------------------

app.use((err, _req, res, _next) => {
  console.error('API Error:', err?.message || err);

  if (err?.code === 'P2025') {
    return res.status(404).json({
      error: 'Record not found'
    });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({
      error: 'Duplicate record'
    });
  }

  res.status(500).json({
    error: err?.message?.includes('CRICKET_API_KEY')
      ? err.message
      : 'Internal server error'
  });
});

// --------------------------------------------------
// HTTP SERVER + WEBSOCKET
// --------------------------------------------------

const server = http.createServer(app);

attachWebSocket(server);

// --------------------------------------------------
// SERVER STARTUP
// --------------------------------------------------

const port = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    console.log('Starting Krikbuzz Live API...');

    // Initialize demo match.
    await ensureDemoMatch();

    // Seed database without stopping server for seed warnings.
    await runSeed().catch(error => {
      console.error('Seed warning:', error.message);
    });

    server.listen(port, '0.0.0.0', () => {
      console.log(`Krikbuzz API listening on port ${port}`);
      console.log('WebSocket server attached at /ws');

      startSimulator();
      startReminderDispatcher();
    });
  } catch (error) {
    console.error('Server startup failed:', error);

    await prisma.$disconnect().catch(() => {});

    process.exit(1);
  }
}

// --------------------------------------------------
// GRACEFUL SHUTDOWN
// --------------------------------------------------

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(
    `${signal} received; shutting down Krikbuzz API...`
  );

  const forceExit = setTimeout(() => {
    console.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 10000);

  forceExit.unref();

  server.close(async () => {
    try {
      await prisma.$disconnect();

      clearTimeout(forceExit);

      console.log('Krikbuzz API shut down successfully.');

      process.exit(0);
    } catch (error) {
      console.error('Shutdown error:', error.message);

      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// --------------------------------------------------
// START APPLICATION
// --------------------------------------------------

startServer();


// >>>>>>> 4fbc163 (Initial commit - Krikbuzz Live)



// import 'dotenv/config';
// import http from 'node:http';
// import express from 'express';
// import cors from 'cors';
// import rateLimit from 'express-rate-limit';
// import { z } from 'zod';

// import { prisma } from './db.js';
// import {
//   signup,
//   login,
//   authRequired,
//   adminRequired,
//   logActivity
// } from './auth.js';

// import { attachWebSocket, publishChat } from './realtime.js';
// import {
//   ensureDemoMatch,
//   startSimulator,
//   createDelivery
// } from './simulator.js';

// import { startReminderDispatcher } from './notifications.js';
// import { getScore } from './match.js';
// import { moderate, askMatchAssistant } from './ai.js';
// import { getCurrentCricketMatches } from './cricketData.js';
// import { computeMatchSummary } from './cricketEngine.js';
// import { runSeed } from './seed.js';

// import { analyticsRouter } from './routes/analytics.js';
// import { engagementRouter } from './routes/engagement.js';
// import { gamingRouter } from './routes/gaming.js';
// import { aiRouter } from './routes/aiRoutes.js';
// import { adminRouter } from './routes/admin.js';

// const app = express();

// // ========================================
// // CONFIGURATION
// // ========================================

// const PORT = Number(process.env.PORT || 5000);

// const allowedOrigins = (
//   process.env.CLIENT_ORIGIN ||
//   'http://localhost:5173'
// )
//   .split(',')
//   .map(origin => origin.trim().replace(/\/$/, ''))
//   .filter(Boolean);

// console.log('Starting Krikbuzz Live API...');
// console.log('Environment:', process.env.NODE_ENV || 'development');

// // ========================================
// // SECURITY HEADERS
// // ========================================

// app.use((_req, res, next) => {
//   res.setHeader('X-Content-Type-Options', 'nosniff');
//   res.setHeader('X-Frame-Options', 'DENY');
//   res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
//   next();
// });

// // ========================================
// // CORS - VERCEL + LOCALHOST
// // ========================================

// app.use(cors({
//   origin(origin, callback) {
//     // Allow server-to-server requests and non-browser clients
//     if (!origin) return callback(null, true);

//     const normalizedOrigin = origin.replace(/\/$/, '');

//     if (allowedOrigins.includes(normalizedOrigin)) {
//       return callback(null, true);
//     }

//     return callback(new Error('Origin not allowed by CORS'));
//   },
//   credentials: true,
//   methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
//   allowedHeaders: ['Content-Type', 'Authorization']
// }));

// app.use(express.json({ limit: '64kb' }));

// // ========================================
// // HEALTH CHECK
// // ========================================

// app.get('/health', async (_req, res) => {
//   try {
//     await prisma.$queryRaw`SELECT 1`;

//     res.status(200).json({
//       status: 'ok',
//       service: 'Krikbuzz Live API',
//       database: 'connected',
//       timestamp: new Date().toISOString()
//     });
//   } catch (error) {
//     console.error('Health check failed:', error.message);

//     res.status(503).json({
//       status: 'error',
//       service: 'Krikbuzz Live API',
//       database: 'disconnected'
//     });
//   }
// });

// app.get('/api/health', (_req, res) => {
//   res.json({
//     status: 'ok',
//     service: 'Krikbuzz Live API'
//   });
// });

// // ========================================
// // RATE LIMITING
// // ========================================

// const apiLimiter = rateLimit({
//   windowMs: 60_000,
//   limit: 300,
//   standardHeaders: true,
//   legacyHeaders: false,
//   skip: req => req.path === '/health'
// });

// app.use('/api', apiLimiter);

// const authLimiter = rateLimit({
//   windowMs: 15 * 60_000,
//   limit: 40,
//   standardHeaders: true,
//   legacyHeaders: false,
//   message: {
//     error: 'Too many authentication attempts. Please try again later.'
//   }
// });

// // ========================================
// // AUTHENTICATION
// // ========================================

// app.post('/api/auth/signup', authLimiter, signup);
// app.post('/api/auth/login', authLimiter, login);

// // ========================================
// // MATCHES
// // ========================================

// app.get('/api/matches', async (req, res, next) => {
//   try {
//     const q = String(req.query.q || '').trim();
//     const status = String(req.query.status || '').toLowerCase();
//     const format = String(req.query.format || '');
//     const category = String(req.query.category || '').toLowerCase();
//     const sort = String(req.query.sort || 'newest');

//     const where = {};

//     if (q) {
//       where.OR = [
//         { teamA: { contains: q, mode: 'insensitive' } },
//         { teamB: { contains: q, mode: 'insensitive' } },
//         { venue: { contains: q, mode: 'insensitive' } },
//         { seriesName: { contains: q, mode: 'insensitive' } }
//       ];
//     }

//     if (['live', 'upcoming', 'completed'].includes(status)) {
//       where.status = status;
//     }

//     if (['T20', 'ODI', 'Test'].includes(format)) {
//       where.format = format;
//     }

//     if (['international', 'domestic'].includes(category)) {
//       where.category = category;
//     }

//     const orderBy = sort === 'oldest'
//       ? { createdAt: 'asc' }
//       : { createdAt: 'desc' };

//     const matches = await prisma.match.findMany({
//       where,
//       orderBy
//     });

//     const result = await Promise.all(
//       matches.map(async match => ({
//         ...match,
//         score: await getScore(match.id)
//       }))
//     );

//     if (!req.query.sort) {
//       const rank = status =>
//         status === 'live' ? 0 :
//         status === 'upcoming' ? 1 : 2;

//       result.sort((a, b) => {
//         if (a.id === 'ind-aus-t20') return -1;
//         if (b.id === 'ind-aus-t20') return 1;

//         return rank(a.status) - rank(b.status);
//       });
//     }

//     res.json(result);

//   } catch (error) {
//     next(error);
//   }
// });

// // ========================================
// // BALLS
// // ========================================

// app.get('/api/matches/:id/balls', async (req, res, next) => {
//   try {
//     const since = Math.max(
//       0,
//       Number.parseInt(req.query.since || '0', 10) || 0
//     );

//     const limit = Math.min(
//       2000,
//       Math.max(
//         1,
//         Number.parseInt(req.query.limit || '1000', 10) || 1000
//       )
//     );

//     const balls = await prisma.ball.findMany({
//       where: {
//         matchId: req.params.id,
//         seq: { gt: since }
//       },
//       orderBy: { seq: 'asc' },
//       take: limit
//     });

//     res.json({ balls });

//   } catch (error) {
//     next(error);
//   }
// });

// // ========================================
// // LEADERBOARD
// // ========================================

// app.get('/api/matches/:id/leaderboard', async (req, res, next) => {
//   try {
//     const rows = await prisma.prediction.groupBy({
//       by: ['userId'],
//       where: { matchId: req.params.id },
//       _sum: { points: true },
//       orderBy: { _sum: { points: 'desc' } },
//       take: 50
//     });

//     const users = await prisma.user.findMany({
//       where: {
//         id: { in: rows.map(row => row.userId) }
//       },
//       select: {
//         id: true,
//         name: true,
//         avatarUrl: true
//       }
//     });

//     res.json({
//       leaderboard: rows.map((row, index) => ({
//         rank: index + 1,
//         user: users.find(user => user.id === row.userId),
//         points: row._sum.points || 0
//       }))
//     });

//   } catch (error) {
//     next(error);
//   }
// });

// // ========================================
// // PREDICTIONS
// // ========================================

// app.post(
//   '/api/matches/:id/predictions',
//   authRequired,
//   async (req, res, next) => {
//     try {
//       const parsed = z.object({
//         innings: z.number().int().positive(),
//         over: z.number().int().nonnegative(),
//         bucket: z.enum(['0-5', '6-10', '11+'])
//       }).safeParse(req.body);

//       if (!parsed.success) {
//         return res.status(400).json({
//           error: 'Invalid prediction',
//           details: parsed.error.flatten()
//         });
//       }

//       const { innings, over, bucket } = parsed.data;

//       const match = await prisma.match.findUnique({
//         where: { id: req.params.id }
//       });

//       if (!match) {
//         return res.status(404).json({ error: 'Match not found' });
//       }

//       if (match.status === 'completed') {
//         return res.status(409).json({
//           error: 'Match is already completed'
//         });
//       }

//       const ballsAtOver = await prisma.ball.count({
//         where: {
//           matchId: req.params.id,
//           innings,
//           over
//         }
//       });

//       if (ballsAtOver > 0) {
//         return res.status(409).json({
//           error: 'Prediction is locked because the over has started'
//         });
//       }

//       try {
//         const prediction = await prisma.prediction.create({
//           data: {
//             userId: req.user.id,
//             matchId: req.params.id,
//             innings,
//             over,
//             bucket
//           }
//         });

//         await logActivity(req.user.id, 'over_prediction', {
//           matchId: req.params.id,
//           innings,
//           over,
//           bucket
//         });

//         res.status(201).json({ prediction });

//       } catch (error) {
//         if (error.code === 'P2002') {
//           return res.status(409).json({
//             error: 'You already predicted this over'
//           });
//         }

//         throw error;
//       }

//     } catch (error) {
//       next(error);
//     }
//   }
// );

// // ========================================
// // CHAT
// // ========================================

// const chatLimiter = rateLimit({
//   windowMs: 10_000,
//   limit: 5,
//   standardHeaders: true,
//   legacyHeaders: false,
//   message: {
//     error: 'Maximum 5 messages per 10 seconds'
//   }
// });

// app.post(
//   '/api/matches/:id/chat',
//   authRequired,
//   chatLimiter,
//   async (req, res, next) => {
//     try {
//       const parsed = z.object({
//         text: z.string().trim().min(1).max(500)
//       }).safeParse(req.body);

//       if (!parsed.success) {
//         return res.status(400).json({
//           error: 'Message must be 1–500 characters'
//         });
//       }

//       if (!(await moderate(parsed.data.text))) {
//         return res.status(422).json({
//           error: 'Message blocked by moderation'
//         });
//       }

//       const message = await prisma.chatMessage.create({
//         data: {
//           userId: req.user.id,
//           matchId: req.params.id,
//           text: parsed.data.text
//         },
//         include: {
//           user: {
//             select: {
//               id: true,
//               name: true,
//               avatarUrl: true,
//               role: true
//             }
//           }
//         }
//       });

//       const payload = {
//         ...message,
//         reactions: []
//       };

//       publishChat(req.params.id, payload);

//       await logActivity(req.user.id, 'chat_message', {
//         matchId: req.params.id
//       });

//       res.status(201).json({
//         message: payload
//       });

//     } catch (error) {
//       next(error);
//     }
//   }
// );

// // ========================================
// // AI MATCH ASSISTANT
// // ========================================

// app.post('/api/matches/:id/ask', async (req, res, next) => {
//   try {
//     const parsed = z.object({
//       question: z.string().trim().min(3).max(300)
//     }).safeParse(req.body);

//     if (!parsed.success) {
//       return res.status(400).json({
//         error: 'Please enter a valid question'
//       });
//     }

//     const match = await prisma.match.findUnique({
//       where: { id: req.params.id }
//     });

//     if (!match) {
//       return res.status(404).json({
//         error: 'Match not found'
//       });
//     }

//     const balls = await prisma.ball.findMany({
//       where: { matchId: req.params.id },
//       orderBy: { seq: 'asc' }
//     });

//     if (!balls.length) {
//       return res.json({
//         answer: 'There is not enough stored match data to answer that yet.',
//         source: 'database-fallback',
//         aiGenerated: false
//       });
//     }

//     const summary = computeMatchSummary(match, balls);

//     const result = await askMatchAssistant({
//       question: parsed.data.question,
//       match,
//       summary
//     });

//     res.json(result);

//   } catch (error) {
//     next(error);
//   }
// });

// // ========================================
// // ADMIN SIMULATION
// // ========================================

// app.post(
//   '/api/matches/:id/simulate',
//   authRequired,
//   adminRequired,
//   async (req, res, next) => {
//     try {
//       const parsed = z.object({
//         runs: z.number().int().min(0).max(7).optional(),
//         batRuns: z.number().int().min(0).max(6).optional(),
//         extras: z.number().int().min(0).max(7).optional(),
//         extraType: z.enum([
//           'wide',
//           'no-ball',
//           'bye',
//           'leg-bye'
//         ]).nullable().optional(),
//         isWicket: z.boolean().optional(),
//         wicketType: z.string().max(40).optional(),
//         innings: z.number().int().min(1).max(2).optional(),
//         force: z.boolean().optional()
//       }).safeParse(req.body || {});

//       if (!parsed.success) {
//         return res.status(400).json({
//           error: 'Invalid delivery data'
//         });
//       }

//       const ball = await createDelivery(
//         req.params.id,
//         parsed.data
//       );

//       if (!ball) {
//         return res.status(409).json({
//           error: 'Match is completed. Reset the match or pass force: true.'
//         });
//       }

//       res.status(201).json({ ball });

//     } catch (error) {
//       next(error);
//     }
//   }
// );

// // ========================================
// // EXTERNAL CRICKET MATCHES
// // ========================================

// app.get('/api/cricket/matches', async (req, res, next) => {
//   try {
//     const force = req.query.refresh === 'true';

//     const result = await getCurrentCricketMatches(force);

//     res.json({
//       success: true,
//       matches: result.matches,
//       cached: result.cached,
//       stale: result.stale || false,
//       fetchedAt: result.fetchedAt || null,
//       info: result.info || null
//     });

//   } catch (error) {
//     next(error);
//   }
// });

// // ========================================
// // MODULAR ROUTERS
// // ========================================

// app.use('/api', analyticsRouter);
// app.use('/api', engagementRouter);
// app.use('/api', gamingRouter);
// app.use('/api', aiRouter);
// app.use('/api', adminRouter);

// // ========================================
// // API 404
// // ========================================

// app.use('/api', (_req, res) => {
//   res.status(404).json({
//     error: 'API endpoint not found'
//   });
// });

// // ========================================
// // GLOBAL ERROR HANDLER
// // ========================================

// app.use((err, _req, res, _next) => {
//   console.error('API Error:', err?.message || err);

//   if (err?.message === 'Origin not allowed by CORS') {
//     return res.status(403).json({
//       error: 'Origin not allowed'
//     });
//   }

//   if (err?.code === 'P2025') {
//     return res.status(404).json({
//       error: 'Record not found'
//     });
//   }

//   if (err?.code === 'P2002') {
//     return res.status(409).json({
//       error: 'Duplicate record'
//     });
//   }

//   res.status(500).json({
//     error: err?.message?.includes('CRICKET_API_KEY')
//       ? err.message
//       : 'Internal server error'
//   });
// });

// // ========================================
// // HTTP + WEBSOCKET
// // ========================================

// const server = http.createServer(app);

// attachWebSocket(server);

// // ========================================
// // START APPLICATION
// // ========================================

// await ensureDemoMatch();

// await runSeed().catch(error => {
//   console.error('Seed warning:', error.message);
// });

// server.listen(PORT, '0.0.0.0', () => {
//   console.log(`Krikbuzz API running on port ${PORT}`);
//   console.log('WebSocket server attached');

//   startSimulator();
//   startReminderDispatcher();
// });

// // ========================================
// // GRACEFUL SHUTDOWN
// // ========================================

// let shuttingDown = false;

// const shutdown = signal => {
//   if (shuttingDown) return;

//   shuttingDown = true;

//   console.log(`${signal} received. Shutting down...`);

//   // Prevent the process from hanging indefinitely
//   const forceExit = setTimeout(() => {
//     console.error('Forced shutdown after timeout');
//     process.exit(1);
//   }, 10_000);

//   forceExit.unref();

//   server.close(async () => {
//     try {
//       await prisma.$disconnect();
//       console.log('Database disconnected.');
//       clearTimeout(forceExit);
//       process.exit(0);
//     } catch (error) {
//       console.error('Shutdown error:', error);
//       process.exit(1);
//     }
//   });
// };

// process.on('SIGTERM', () => shutdown('SIGTERM'));
// process.on('SIGINT', () => shutdown('SIGINT'));
