import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Quiz } from '../models/Quiz.js';
import { Session } from '../models/Session.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/error.js';
import { generatePin } from '../utils/pin.js';

const router = Router();

const DEFAULT_TEAM_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ec4899'];
const DEFAULT_TEAM_NAMES = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Pink'];

const teamSchema = z.object({
  name: z.string().min(1).max(30),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

const createSchema = z.object({
  quizId: z.string().min(1),
  settings: z
    .object({
      allowLateJoin: z.boolean().optional(),
      randomizeQuestions: z.boolean().optional(),
      showLeaderboard: z.boolean().optional(),
      teamMode: z.boolean().optional(),
      teamCount: z.number().int().min(2).max(6).optional(),
      teams: z.array(teamSchema).max(6).optional(),
      powerupsEnabled: z.boolean().optional(),
    })
    .optional(),
});

router.post('/', requireAuth, validate(createSchema), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.body.quizId)) {
      return res.status(400).json({ error: 'Invalid quiz id' });
    }
    const quiz = await Quiz.findById(req.body.quizId);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (quiz.owner.toString() !== req.user._id.toString() && quiz.visibility !== 'public') {
      return res.status(403).json({ error: 'Not allowed' });
    }
    if (!quiz.questions.length) return res.status(400).json({ error: 'Quiz has no questions' });

    let pin;
    for (let i = 0; i < 5; i += 1) {
      pin = generatePin();
      // eslint-disable-next-line no-await-in-loop
      const exists = await Session.exists({
        pin,
        status: { $in: ['lobby', 'in_progress', 'question', 'reveal'] },
      });
      if (!exists) break;
      pin = null;
    }
    if (!pin) return res.status(500).json({ error: 'Could not allocate PIN, try again' });

    // Resolve team settings
    const incoming = req.body.settings || {};
    const settings = {
      allowLateJoin: incoming.allowLateJoin ?? true,
      randomizeQuestions: incoming.randomizeQuestions ?? false,
      showLeaderboard: incoming.showLeaderboard ?? true,
      teamMode: !!incoming.teamMode,
      teams: [],
      powerupsEnabled: incoming.powerupsEnabled ?? true,
    };
    if (settings.teamMode) {
      let teams = incoming.teams || [];
      if (teams.length === 0) {
        const count = Math.max(2, Math.min(6, incoming.teamCount || 2));
        teams = Array.from({ length: count }, (_, i) => ({
          name: DEFAULT_TEAM_NAMES[i],
          color: DEFAULT_TEAM_COLORS[i],
        }));
      }
      settings.teams = teams.map((t, i) => ({
        id: `team_${i}`,
        name: t.name || DEFAULT_TEAM_NAMES[i] || `Team ${i + 1}`,
        color: t.color || DEFAULT_TEAM_COLORS[i] || '#6366f1',
      }));
    }

    const session = await Session.create({
      pin,
      quiz: quiz._id,
      host: req.user._id,
      settings,
    });
    res.status(201).json({ session: session.publicState() });
  } catch (err) {
    next(err);
  }
});

router.get('/by-pin/:pin', async (req, res, next) => {
  try {
    const pin = String(req.params.pin).trim();
    const session = await Session.findOne({ pin }).populate('quiz', 'title coverColor');
    if (!session) return res.status(404).json({ error: 'No active session with that PIN' });
    if (['finished', 'cancelled'].includes(session.status)) {
      return res.status(410).json({ error: 'Session is no longer active' });
    }
    res.json({
      session: {
        ...session.publicState(),
        quizTitle: session.quiz?.title || 'Quiz',
        coverColor: session.quiz?.coverColor || '#6366f1',
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid session id' });
    const session = await Session.findById(req.params.id).populate('quiz');
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.host.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Only the host can view full session data' });
    }
    res.json({ session: session.toObject() });
  } catch (err) {
    next(err);
  }
});

export default router;
