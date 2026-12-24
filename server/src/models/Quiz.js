import mongoose from 'mongoose';

const choiceSchema = new mongoose.Schema(
  { text: { type: String, required: true, maxlength: 200 }, correct: { type: Boolean, default: false } },
  { _id: true }
);

const orderingItemSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, maxlength: 200 },
    subtitle: { type: String, default: '', maxlength: 100 },
  },
  { _id: true }
);

const matchPairSchema = new mongoose.Schema(
  { left: { type: String, required: true, maxlength: 200 }, right: { type: String, required: true, maxlength: 200 } },
  { _id: true }
);

const blankSchema = new mongoose.Schema(
  { acceptedAnswers: { type: [String], default: [] } },
  { _id: true }
);

const hotspotSchema = new mongoose.Schema(
  {
    label: { type: String, default: '', maxlength: 100 },
    x: { type: Number, required: true, min: 0, max: 100 },
    y: { type: Number, required: true, min: 0, max: 100 },
    w: { type: Number, required: true, min: 1, max: 100 },
    h: { type: Number, required: true, min: 1, max: 100 },
  },
  { _id: true }
);

const categorySchema = new mongoose.Schema(
  { name: { type: String, required: true, maxlength: 60 } },
  { _id: true }
);

const classifyItemSchema = new mongoose.Schema(
  { text: { type: String, required: true, maxlength: 200 }, categoryIdx: { type: Number, required: true, min: 0 } },
  { _id: true }
);

const QUESTION_TYPES = [
  'mcq', 'truefalse', 'multi', 'typing', 'poll',
  'ordering', 'match', 'fillblank', 'hotspot', 'classify', 'draw', 'slide',
];

const questionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: QUESTION_TYPES, default: 'mcq' },
    prompt: { type: String, maxlength: 800, default: '' },
    imageUrl: { type: String, default: '', maxlength: 500 },
    audioUrl: { type: String, default: '', maxlength: 500 },
    videoUrl: { type: String, default: '', maxlength: 500 },
    choices: { type: [choiceSchema], default: [] },
    acceptedAnswers: { type: [String], default: [] },
    caseSensitive: { type: Boolean, default: false },
    items: { type: [orderingItemSchema], default: [] },
    pairs: { type: [matchPairSchema], default: [] },
    blanks: { type: [blankSchema], default: [] },
    hotspots: { type: [hotspotSchema], default: [] },
    categories: { type: [categorySchema], default: [] },
    classifyItems: { type: [classifyItemSchema], default: [] },
    timeLimitSec: { type: Number, default: 20, min: 5, max: 180 },
    points: { type: Number, default: 1000, min: 0, max: 2000 },
    multiplier: { type: Number, default: 1, min: 1, max: 10 },
    roundType: { type: String, default: '', maxlength: 50 },
    flashDurationSec: { type: Number, default: 0, min: 0, max: 60 },
    slideContent: {
      text: { type: String, default: '', maxlength: 200 },
      imageUrl: { type: String, default: '', maxlength: 500 },
      autoplayDurationSec: { type: Number, default: 0, min: 0, max: 60 },
    },
  },
  { _id: true }
);

questionSchema.pre('validate', function (next) {
  // Skip validation for slide cards
  if (this.type === 'slide') return next();
  
  if (['mcq', 'truefalse', 'multi', 'poll'].includes(this.type)) {
    if (!Array.isArray(this.choices) || this.choices.length < 2) return next(new Error('Choice-based questions need at least 2 choices'));
    if (this.choices.length > 6) return next(new Error('At most 6 choices'));
    if (this.type !== 'poll' && !this.choices.some((c) => c.correct)) return next(new Error('At least one choice must be correct'));
    if (this.type === 'truefalse' && this.choices.length !== 2) return next(new Error('True/False must have exactly 2 choices'));
    if (this.type === 'mcq' && this.choices.filter((c) => c.correct).length > 1) return next(new Error('MCQ allows only one correct answer'));
  } else if (this.type === 'typing') {
    if (!Array.isArray(this.acceptedAnswers) || this.acceptedAnswers.filter((a) => a.trim()).length === 0)
      return next(new Error('Typing questions need at least 1 accepted answer'));
  } else if (this.type === 'ordering') {
    if (!Array.isArray(this.items) || this.items.length < 2) return next(new Error('Ordering needs at least 2 items'));
    if (this.items.length > 8) return next(new Error('Ordering supports at most 8 items'));
  } else if (this.type === 'match') {
    if (!Array.isArray(this.pairs) || this.pairs.length < 2) return next(new Error('Match needs at least 2 pairs'));
    if (this.pairs.length > 6) return next(new Error('Match supports at most 6 pairs'));
  } else if (this.type === 'fillblank') {
    const placeholders = (this.prompt.match(/_{3,}/g) || []).length;
    if (placeholders < 1) return next(new Error('Fill-in-blank: prompt must contain at least one ___ placeholder'));
    if (placeholders > 6) return next(new Error('Fill-in-blank: maximum 6 blanks'));
    if (!Array.isArray(this.blanks) || this.blanks.length !== placeholders)
      return next(new Error(`Fill-in-blank: provide accepted answers for all ${placeholders} blank(s)`));
    for (let i = 0; i < this.blanks.length; i += 1) {
      const valid = (this.blanks[i].acceptedAnswers || []).filter((a) => a.trim()).length;
      if (valid === 0) return next(new Error(`Blank ${i + 1}: at least one accepted answer required`));
    }
  } else if (this.type === 'hotspot') {
    if (!this.imageUrl) return next(new Error('Hotspot questions require an image URL'));
    if (!Array.isArray(this.hotspots) || this.hotspots.length < 1) return next(new Error('Hotspot needs at least 1 region'));
    if (this.hotspots.length > 6) return next(new Error('Hotspot supports at most 6 regions'));
  } else if (this.type === 'classify') {
    if (!Array.isArray(this.categories) || this.categories.length < 2) return next(new Error('Classify needs at least 2 categories'));
    if (this.categories.length > 5) return next(new Error('Classify supports at most 5 categories'));
    if (!Array.isArray(this.classifyItems) || this.classifyItems.length < 2) return next(new Error('Classify needs at least 2 items'));
    if (this.classifyItems.length > 12) return next(new Error('Classify supports at most 12 items'));
    for (const it of this.classifyItems) {
      if (it.categoryIdx < 0 || it.categoryIdx >= this.categories.length)
        return next(new Error(`Item "${it.text}" has invalid categoryIdx`));
    }
  }
  // 'draw' needs only a prompt — anything goes
  next();
});

const quizSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 500 },
    visibility: { type: String, enum: ['private', 'public'], default: 'private' },
    coverColor: { type: String, default: '#4a1a9e' },
    questions: { type: [questionSchema], default: [] },
    playCount: { type: Number, default: 0 },
    tags: [{ type: String, lowercase: true, trim: true, maxlength: 24 }],
    savedBy: { type: String, default: '' }, // the name of the last Save, see changedMeanwhile() in quiz.routes.js
  },
  { timestamps: true }
);

quizSchema.index({ title: 'text', description: 'text', tags: 'text' });

quizSchema.methods.toPublicJSON = function () {
  return {
    id: this._id.toString(),
    owner: this.owner.toString?.() || this.owner,
    title: this.title, description: this.description,
    visibility: this.visibility, coverColor: this.coverColor,
    questions: this.questions.map((q) => {
      const categoryIds = (q.categories || []).map((c) => c._id.toString());
      return {
        id: q._id.toString(), type: q.type, prompt: q.prompt,
        imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
        choices: (q.choices || []).map((c) => ({ id: c._id.toString(), text: c.text, correct: c.correct })),
        acceptedAnswers: q.acceptedAnswers || [], caseSensitive: q.caseSensitive || false,
        items: (q.items || []).map((it) => ({ id: it._id.toString(), text: it.text, subtitle: it.subtitle || '' })),
        pairs: (q.pairs || []).map((p) => ({ id: p._id.toString(), left: p.left, right: p.right })),
        blanks: (q.blanks || []).map((b) => ({ id: b._id.toString(), acceptedAnswers: b.acceptedAnswers || [] })),
        hotspots: (q.hotspots || []).map((h) => ({ id: h._id.toString(), label: h.label || '', x: h.x, y: h.y, w: h.w, h: h.h })),
        categories: (q.categories || []).map((c) => ({ id: c._id.toString(), name: c.name })),
        classifyItems: (q.classifyItems || []).map((it) => ({
          id: it._id.toString(), text: it.text,
          categoryId: categoryIds[it.categoryIdx], categoryIdx: it.categoryIdx,
        })),
        timeLimitSec: q.timeLimitSec, points: q.points,
        multiplier: q.multiplier || 1,
        roundType: q.roundType || '',
        flashDurationSec: q.flashDurationSec || 0,
        slideContent: {
          text: q.slideContent?.text || '',
          imageUrl: q.slideContent?.imageUrl || '',
          autoplayDurationSec: q.slideContent?.autoplayDurationSec || 0,
        },
      };
    }),
    playCount: this.playCount, tags: this.tags, savedBy: this.savedBy,
    createdAt: this.createdAt, updatedAt: this.updatedAt,
  };
};

export const Quiz = mongoose.model('Quiz', quizSchema);
export { QUESTION_TYPES };
