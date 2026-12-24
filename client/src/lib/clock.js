// Phones are often seconds, sometimes minutes, off. Deadlines come from the server, so every
// countdown has to run on the server's clock and not on the phone's.
let offsetMs = 0;
let bestRoundTrip = Infinity;

export const serverNow = () => Date.now() + offsetMs;

/** A rough reading taken from any message that carries the server time. */
export function noteServerTime(now) {
  if (bestRoundTrip === Infinity && now) offsetMs = now - Date.now();
}

/** Three quick round trips; the fastest one is the most accurate. */
export async function syncClock(ask) {
  bestRoundTrip = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const sentAt = Date.now();
    const { now } = await ask();
    const roundTrip = Date.now() - sentAt;
    if (roundTrip < bestRoundTrip) {
      bestRoundTrip = roundTrip;
      offsetMs = now + roundTrip / 2 - Date.now();
    }
  }
}
