/** Whole numbers the way people read them: 12,340. */
export const whole = (n = 0) => Math.round(n).toLocaleString('en-US');

/** "1 player", "12 players". */
export const counted = (n, word) => `${whole(n)} ${word}${n === 1 ? '' : 's'}`;
