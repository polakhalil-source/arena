export function calculateScore({ type, correct, partial = 1, responseMs, timeLimitSec, basePoints, streak, multiplier = 1 }) {
  if (!correct) return 0;
  const mult = Math.max(1, Math.floor(Number(multiplier)) || 1);
  if (type === 'draw' || type === 'poll') {
    // Participation-based: flat points * partial, no speed bonus, no streak
    return Math.max(0, Math.round(basePoints * partial * mult));
  }
  const limit = Math.max(1, timeLimitSec) * 1000;
  const t = Math.min(Math.max(0, responseMs), limit);
  const speedFactor = 0.5 + 0.5 * (1 - t / limit);
  const streakBonus = 1 + Math.min(0.5, streak * 0.1);
  return Math.max(0, Math.round(basePoints * speedFactor * streakBonus * partial * mult));
}

export function calculateXp({ correctAnswers, isWinner }) {
  return 100 + correctAnswers * 50 + (isWinner ? 200 : 0);
}

export function levelFromXp(xp) {
  let level = 1;
  while (250 * Math.pow(level, 1.5) <= xp) level += 1;
  return level;
}

export function normaliseTyped(s, caseSensitive) {
  let v = String(s || '').trim().replace(/\s+/g, ' ');
  if (!caseSensitive) v = v.toLowerCase();
  return v;
}

function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

// Validate + sanitize a drawing payload. Returns the sanitized strokes, or [] if junk.
function sanitizeStrokes(raw) {
  if (!Array.isArray(raw)) return [];
  const strokes = [];
  for (const s of raw.slice(0, 60)) {
    if (!s || !Array.isArray(s.points) || s.points.length < 1) continue;
    const color = typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : '#ffffff';
    const size = Number.isFinite(s.size) ? Math.max(1, Math.min(20, Number(s.size))) : 3;
    const points = [];
    for (const p of s.points.slice(0, 300)) {
      const x = Number(Array.isArray(p) ? p[0] : p?.x);
      const y = Number(Array.isArray(p) ? p[1] : p?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push([Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y))]);
    }
    if (points.length === 0) continue;
    strokes.push({ color, size, points });
  }
  return strokes;
}

/** Grade response. Returns { correct, partial, plus echo fields }. */
export function gradeAnswer(question, response) {
  if (question.type === 'mcq' || question.type === 'truefalse') {
    const choiceId = response?.choiceId;
    const choice = question.choices.find((c) => c._id.toString() === String(choiceId));
    return { correct: !!choice?.correct, partial: 1, choiceIds: choiceId ? [String(choiceId)] : [] };
  }
  if (question.type === 'poll') {
    const choiceId = response?.choiceId;
    const valid = question.choices.some((c) => c._id.toString() === String(choiceId));
    return { correct: valid, partial: valid ? 0.5 : 0, choiceIds: valid ? [String(choiceId)] : [], isPoll: true };
  }
  if (question.type === 'multi') {
    const picked = new Set((response?.choiceIds || []).map(String));
    const correctIds = new Set(question.choices.filter((c) => c.correct).map((c) => c._id.toString()));
    const wrongIds = new Set(question.choices.filter((c) => !c.correct).map((c) => c._id.toString()));
    if (picked.size === 0) return { correct: false, partial: 0, choiceIds: [] };
    let pickedCorrect = 0, pickedWrong = 0;
    for (const id of picked) {
      if (correctIds.has(id)) pickedCorrect += 1;
      else if (wrongIds.has(id)) pickedWrong += 1;
    }
    const exact = pickedCorrect === correctIds.size && pickedWrong === 0;
    if (exact) return { correct: true, partial: 1, choiceIds: [...picked] };
    const partial = Math.max(0, pickedCorrect / Math.max(1, correctIds.size) - pickedWrong / Math.max(1, wrongIds.size));
    return { correct: partial > 0, partial, choiceIds: [...picked] };
  }
  if (question.type === 'typing') {
    const submitted = normaliseTyped(response?.text, question.caseSensitive);
    if (!submitted) return { correct: false, partial: 0, text: '' };
    const accepted = (question.acceptedAnswers || []).map((a) => normaliseTyped(a, question.caseSensitive));
    const ok = accepted.includes(submitted);
    return { correct: ok, partial: ok ? 1 : 0, text: response?.text || '' };
  }
  if (question.type === 'ordering') {
    const submitted = (response?.order || []).map(String);
    const correctOrder = question.items.map((it) => it._id.toString());
    if (submitted.length !== correctOrder.length) return { correct: false, partial: 0, order: submitted };
    let matches = 0;
    for (let i = 0; i < correctOrder.length; i += 1) if (submitted[i] === correctOrder[i]) matches += 1;
    const partial = matches / correctOrder.length;
    return { correct: partial === 1, partial, order: submitted };
  }
  if (question.type === 'match') {
    const sub = response?.matches || [];
    const validPairIds = new Set(question.pairs.map((p) => p._id.toString()));
    const usedLeft = new Set(), usedRight = new Set();
    let correctCount = 0;
    for (const m of sub) {
      const L = String(m?.leftPairId || ''), R = String(m?.rightPairId || '');
      if (!validPairIds.has(L) || !validPairIds.has(R)) continue;
      if (usedLeft.has(L) || usedRight.has(R)) continue;
      usedLeft.add(L); usedRight.add(R);
      if (L === R) correctCount += 1;
    }
    const partial = correctCount / question.pairs.length;
    return { correct: partial === 1, partial, matches: sub };
  }
  if (question.type === 'fillblank') {
    const submitted = response?.blanks || [];
    let matches = 0;
    const echo = [];
    for (let i = 0; i < question.blanks.length; i += 1) {
      const text = normaliseTyped(submitted[i], question.caseSensitive);
      const accepted = (question.blanks[i].acceptedAnswers || []).map((a) => normaliseTyped(a, question.caseSensitive));
      const ok = !!text && accepted.includes(text);
      if (ok) matches += 1;
      echo.push(submitted[i] || '');
    }
    const partial = matches / Math.max(1, question.blanks.length);
    return { correct: partial === 1, partial, blanks: echo };
  }
  if (question.type === 'hotspot') {
    const clicks = (response?.clicks || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y));
    const hitHotspotIds = new Set();
    for (const c of clicks) {
      for (const h of question.hotspots) {
        if (pointInRect(c.x, c.y, h)) hitHotspotIds.add(h._id.toString());
      }
    }
    const partial = hitHotspotIds.size / Math.max(1, question.hotspots.length);
    return { correct: partial === 1, partial, clicks };
  }
  if (question.type === 'classify') {
    const sub = response?.classifications || [];
    const correctMap = new Map();
    const categoryIds = question.categories.map((c) => c._id.toString());
    for (const it of question.classifyItems) correctMap.set(it._id.toString(), categoryIds[it.categoryIdx]);
    let matches = 0;
    const usedItems = new Set();
    for (const c of sub) {
      const itemId = String(c?.itemId || ''), categoryId = String(c?.categoryId || '');
      if (!correctMap.has(itemId) || usedItems.has(itemId)) continue;
      usedItems.add(itemId);
      if (correctMap.get(itemId) === categoryId) matches += 1;
    }
    const partial = matches / Math.max(1, question.classifyItems.length);
    return { correct: partial === 1, partial, classifications: sub };
  }
  if (question.type === 'draw') {
    const strokes = sanitizeStrokes(response?.strokes);
    if (strokes.length === 0) return { correct: false, partial: 0, strokes: [] };
    // Participation: full credit for any non-empty drawing
    return { correct: true, partial: 1, strokes, isDraw: true };
  }
  return { correct: false, partial: 0 };
}
