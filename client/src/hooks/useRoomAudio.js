import { useEffect } from 'react';
import { audioContext, sleepAudio, wakeAudio } from '../lib/audio.js';
import { music } from '../lib/music.js';
import { sound } from '../lib/sound.js';

const MOOD = { lobby: 'lobby', question: 'question', reveal: 'reveal', finished: 'victory' };

/**
 * Music and effects for as long as a game room is open. On a phone everything goes quiet when
 * the player switches away; the host's screen keeps playing behind other windows.
 */
export function useRoomAudio(phase, { quietInBackground = false } = {}) {
  useEffect(() => {
    if (!audioContext()) return undefined;
    sound.preload();
    music.start();
    wakeAudio();
    const onVisibility = () => { if (document.hidden) sleepAudio(); else wakeAudio(); };
    window.addEventListener('pointerdown', wakeAudio);
    window.addEventListener('keydown', wakeAudio);
    if (quietInBackground) document.addEventListener('visibilitychange', onVisibility);
    return () => {
      music.stop();
      setTimeout(() => { if (!music.started) sleepAudio(); }, 700); // after the fade; an idle engine still costs battery
      window.removeEventListener('pointerdown', wakeAudio);
      window.removeEventListener('keydown', wakeAudio);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [quietInBackground]);

  useEffect(() => {
    if (MOOD[phase]) music.setState(MOOD[phase]);
    else if (phase !== 'connecting') music.stop(); // removed, replaced, or never got in: the party is somewhere else
  }, [phase]);
}
