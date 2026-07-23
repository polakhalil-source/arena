import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, maxlength: 30 },
    color: { type: String, default: '#6366f1' },
  },
  { _id: false }
);

const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    socketId: { type: String, default: null },
    nickname: { type: String, required: true, maxlength: 20 },
    avatarSeed: { type: String, default: () => Math.random().toString(36).slice(2, 10) },
    teamId: { type: String, default: null },
    score: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    joinedAt: { type: Date, default: Date.now },
    disconnected: { type: Boolean, default: false },
  },
  { _id: true }
);

const answerSchema = new mongoose.Schema(
  {
    participantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    questionIndex: { type: Number, required: true },
    response: { type: mongoose.Schema.Types.Mixed, default: null },
    correct: { type: Boolean, default: false },
    responseMs: { type: Number, default: 0 },
    pointsEarned: { type: Number, default: 0 },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const sessionSchema = new mongoose.Schema(
  {
    pin: { type: String, required: true, unique: true, index: true },
    quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['lobby', 'in_progress', 'question', 'reveal', 'finished', 'cancelled'],
      default: 'lobby',
      index: true,
    },
    currentQuestion: { type: Number, default: -1 },
    questionStartedAt: { type: Date, default: null },
    settings: {
      allowLateJoin: { type: Boolean, default: true },
      randomizeQuestions: { type: Boolean, default: false },
      showLeaderboard: { type: Boolean, default: true },
      teamMode: { type: Boolean, default: false },
      teams: { type: [teamSchema], default: [] },
      powerupsEnabled: { type: Boolean, default: true },
    },
    participants: { type: [participantSchema], default: [] },
    answers: { type: [answerSchema], default: [] },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

sessionSchema.methods.publicState = function () {
  return {
    id: this._id.toString(),
    pin: this.pin,
    quizId: this.quiz.toString(),
    status: this.status,
    currentQuestion: this.currentQuestion,
    questionStartedAt: this.questionStartedAt,
    settings: this.settings,
    participants: this.participants.map((p) => ({
      id: p._id.toString(),
      nickname: p.nickname,
      avatarSeed: p.avatarSeed,
      teamId: p.teamId,
      score: p.score,
      streak: p.streak,
      disconnected: p.disconnected,
    })),
  };
};

export const Session = mongoose.model('Session', sessionSchema);
