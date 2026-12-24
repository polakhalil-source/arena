import mongoose from 'mongoose';
import argon2 from 'argon2';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      index: true,
    },
    displayName: { type: String, trim: true, maxlength: 40 },
    passwordHash: { type: String, required: true },
    avatarSeed: { type: String, default: () => Math.random().toString(36).slice(2, 10) },
    xp: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1 },
    coins: { type: Number, default: 0, min: 0 },
    stats: {
      gamesPlayed: { type: Number, default: 0 },
      gamesWon: { type: Number, default: 0 },
      correctAnswers: { type: Number, default: 0 },
      totalAnswers: { type: Number, default: 0 },
    },
    refreshTokens: [{ jti: String, createdAt: Date, expiresAt: Date, replacedAt: Date }],
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function (plain) {
  this.passwordHash = await argon2.hash(plain, { type: argon2.argon2id });
};

userSchema.methods.verifyPassword = function (plain) {
  return argon2.verify(this.passwordHash, plain);
};

userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id.toString(),
    email: this.email,
    username: this.username,
    displayName: this.displayName || this.username,
    avatarSeed: this.avatarSeed,
    xp: this.xp,
    level: this.level,
    coins: this.coins,
    stats: this.stats,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
