import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Quiz } from '../models/Quiz.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/error.js';

const router = Router();

const choiceInput = z.object({ text: z.string().min(1).max(200), correct: z.boolean() });
const orderingItemInput = z.object({ text: z.string().min(1).max(200), subtitle: z.string().max(100).optional().default('') });
const matchPairInput = z.object({ left: z.string().min(1).max(200), right: z.string().min(1).max(200) });
const blankInput = z.object({ acceptedAnswers: z.array(z.string().max(200)).max(10) });
const hotspotInput = z.object({
  label: z.string().max(100).optional().default(''),
  x: z.number().min(0).max(100), y: z.number().min(0).max(100),
  w: z.number().min(1).max(100), h: z.number().min(1).max(100),
});
const categoryInput = z.object({ name: z.string().min(1).max(60) });
const classifyItemInput = z.object({ text: z.string().min(1).max(200), categoryIdx: z.number().int().min(0) });

const questionInput = z
  .object({
    type: z.enum(['mcq', 'truefalse', 'multi', 'typing', 'poll', 'ordering', 'match', 'fillblank', 'hotspot', 'classify', 'draw', 'slide']).default('mcq'),
    prompt: z.string().max(800).optional().default(''),
    imageUrl: z.string().max(500).optional().default(''),
    audioUrl: z.string().max(500).optional().default(''),
    videoUrl: z.string().max(500).optional().default(''),
    choices: z.array(choiceInput).max(6).default([]),
    acceptedAnswers: z.array(z.string().max(200)).max(20).default([]),
    caseSensitive: z.boolean().default(false),
    items: z.array(orderingItemInput).max(8).default([]),
    pairs: z.array(matchPairInput).max(6).default([]),
    blanks: z.array(blankInput).max(6).default([]),
    hotspots: z.array(hotspotInput).max(6).default([]),
    categories: z.array(categoryInput).max(5).default([]),
    classifyItems: z.array(classifyItemInput).max(12).default([]),
    timeLimitSec: z.number().int().min(5).max(180).default(20),
    points: z.number().int().min(0).max(2000).default(1000),
    multiplier: z.number().int().min(1).max(10).optional().default(1),
    roundType: z.string().max(50).optional().default(''),
    flashDurationSec: z.number().int().min(0).max(60).optional().default(0),
    slideContent: z.object({ text: z.string().max(200), imageUrl: z.string().max(500).optional().default(''), autoplayDurationSec: z.number().int().min(0).max(60).optional().default(0) }).optional().default({ text: '', imageUrl: '', autoplayDurationSec: 0 }),
  })
  .superRefine((q, ctx) => {
    // Skip validation for slide cards (no correct answers needed)
    if (q.type === 'slide') return;
    
    if (['mcq', 'truefalse', 'multi', 'poll'].includes(q.type)) {
      if (q.choices.length < 2) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Need at least 2 choices', path: ['choices'] });
      if (q.type === 'truefalse' && q.choices.length !== 2) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'True/False needs exactly 2 choices', path: ['choices'] });
      if (q.type !== 'poll' && !q.choices.some((c) => c.correct)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Mark at least one correct answer', path: ['choices'] });
      if (q.type === 'mcq' && q.choices.filter((c) => c.correct).length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MCQ should have exactly one correct answer', path: ['choices'] });
    } else if (q.type === 'typing') {
      if (q.acceptedAnswers.filter((a) => a.trim()).length === 0)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'At least one accepted answer required', path: ['acceptedAnswers'] });
    } else if (q.type === 'ordering') {
      if (q.items.filter((it) => it.text.trim()).length < 2)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Ordering needs at least 2 items', path: ['items'] });
    } else if (q.type === 'match') {
      if (q.pairs.filter((p) => p.left.trim() && p.right.trim()).length < 2)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Match needs at least 2 complete pairs', path: ['pairs'] });
    } else if (q.type === 'fillblank') {
      const placeholders = (q.prompt.match(/_{3,}/g) || []).length;
      if (placeholders < 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Use ___ in prompt to mark each blank', path: ['prompt'] });
      else if (placeholders > 6) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Max 6 blanks', path: ['prompt'] });
      else if (q.blanks.length !== placeholders)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Provide accepted answers for all ${placeholders} blank(s)`, path: ['blanks'] });
      else {
        for (let i = 0; i < q.blanks.length; i += 1) {
          if (q.blanks[i].acceptedAnswers.filter((a) => a.trim()).length === 0)
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Blank ${i + 1}: at least one accepted answer required`, path: ['blanks', i] });
        }
      }
    } else if (q.type === 'hotspot') {
      if (!q.imageUrl) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Hotspot requires an image URL', path: ['imageUrl'] });
      if (q.hotspots.length < 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Add at least one hotspot region', path: ['hotspots'] });
    } else if (q.type === 'classify') {
      if (q.categories.filter((c) => c.name.trim()).length < 2)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Classify needs at least 2 categories', path: ['categories'] });
      if (q.classifyItems.filter((it) => it.text.trim()).length < 2)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Classify needs at least 2 items', path: ['classifyItems'] });
      for (let i = 0; i < q.classifyItems.length; i += 1) {
        if (q.classifyItems[i].categoryIdx >= q.categories.length)
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Item ${i + 1}: invalid category`, path: ['classifyItems', i] });
      }
    }
    // 'draw' only needs a prompt
  });

const quizCreateSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional().default(''),
  visibility: z.enum(['private', 'public']).default('private'),
  coverColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
  tags: z.array(z.string().max(24)).max(10).default([]),
  questions: z.array(questionInput).default([]),
});

const quizUpdateSchema = quizCreateSchema.partial();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const quizzes = await Quiz.find({ owner: req.user._id }).sort({ updatedAt: -1 }).limit(100);
    res.json({ quizzes: quizzes.map((q) => q.toPublicJSON()) });
  } catch (err) { next(err); }
});

router.get('/public', async (req, res, next) => {
  try {
    const q = (req.query.q || '').toString().trim();
    const filter = { visibility: 'public' };
    if (q) filter.$text = { $search: q };
    const quizzes = await Quiz.find(filter).sort({ playCount: -1, updatedAt: -1 }).limit(50);
    res.json({ quizzes: quizzes.map((x) => x.toPublicJSON()) });
  } catch (err) { next(err); }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid quiz id' });
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (quiz.visibility !== 'public' && quiz.owner.toString() !== req.user._id.toString())
      return res.status(403).json({ error: 'Not allowed' });
    res.json({ quiz: quiz.toPublicJSON() });
  } catch (err) { next(err); }
});

router.post('/', requireAuth, validate(quizCreateSchema), async (req, res, next) => {
  try {
    const quiz = await Quiz.create({ ...req.body, owner: req.user._id });
    res.status(201).json({ quiz: quiz.toPublicJSON() });
  } catch (err) { next(err); }
});

router.put('/:id', requireAuth, validate(quizUpdateSchema), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid quiz id' });
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (quiz.owner.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Not allowed' });
    Object.assign(quiz, req.body);
    await quiz.save();
    res.json({ quiz: quiz.toPublicJSON() });
  } catch (err) { next(err); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid quiz id' });
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (quiz.owner.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Not allowed' });
    await quiz.deleteOne();
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Duplicate a quiz — owner can dup their own, anyone can dup a public one
router.post('/:id/duplicate', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid quiz id' });
    const original = await Quiz.findById(req.params.id);
    if (!original) return res.status(404).json({ error: 'Quiz not found' });
    if (original.visibility !== 'public' && original.owner.toString() !== req.user._id.toString())
      return res.status(403).json({ error: 'Not allowed' });

    const data = original.toObject();
    delete data._id; delete data.__v;
    delete data.createdAt; delete data.updatedAt;
    data.owner = req.user._id;
    data.title = `${original.title} (copy)`;
    data.visibility = 'private';
    data.playCount = 0;
    // strip _id from nested questions and subdocs so new IDs are generated
    data.questions = (data.questions || []).map((q) => {
      const { _id, ...rest } = q;
      const strip = (arr) => (arr || []).map(({ _id, ...r }) => r);
      return {
        ...rest,
        choices: strip(rest.choices),
        items: strip(rest.items),
        pairs: strip(rest.pairs),
        blanks: strip(rest.blanks),
        hotspots: strip(rest.hotspots),
        categories: strip(rest.categories),
        classifyItems: strip(rest.classifyItems),
      };
    });
    const copy = await Quiz.create(data);
    res.status(201).json({ quiz: copy.toPublicJSON() });
  } catch (err) { next(err); }
});

export default router;
