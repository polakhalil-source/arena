import { createHmac } from 'node:crypto';
import { env } from '../config/env.js';

export const idOf = (doc) => doc._id.toString();

/**
 * The id of something whose own id would give the answer away: the items of an ordering question
 * are numbered in the right order, and both halves of a pair are one document. It is the same after
 * a restart, so an answer from a phone that was offline in the meantime still fits.
 */
export const sealedIdOf = (doc) => createHmac('sha256', env.JWT_ACCESS_SECRET).update(`part:${idOf(doc)}`).digest('base64url').slice(0, 12);
