import { useCallback, useEffect, useReducer, useRef } from 'react';
import { freshAccessToken } from '../../lib/api.js';
import { CARD_LOOK } from '../../lib/cardLook.js';
import { noteServerTime } from '../../lib/clock.js';
import { forgetHosting, rememberHosting } from '../../lib/hosting.js';
import { relay } from '../../lib/i18n.js';
import { music } from '../../lib/music.js';
import { listen, onEveryConnect, request } from '../../lib/socket.js';
import { sound } from '../../lib/sound.js';
import { toast, toastError } from '../../store/ui.js';

const RETRY_MS = 1500;

const initial = {
  phase: 'connecting', // connecting | lobby | question | reveal | finished | failed
  error: null, busy: false,
  quiz: null, settings: {}, participants: [],
  question: null, opensAt: 0, startedAt: 0, closing: false, nextImage: '', answeredCount: 0, totalParticipants: 0,
  reveal: null, final: null, revealCount: 0,
};

function reducer(s, a) {
  switch (a.type) {
    case 'joined': {
      const { status, quiz, settings, participants, question, opensAt, startedAt, answeredCount, totalParticipants, reveal, final, nextImage } = a.state;
      return {
        ...s, phase: status, error: null, quiz, settings, participants, question: question || null, opensAt: opensAt || 0, startedAt: startedAt || 0, closing: false, nextImage,
        answeredCount: answeredCount || 0, totalParticipants: totalParticipants || 0, reveal: reveal || null, final: final || null,
      };
    }
    case 'question': return { ...s, phase: 'question', reveal: null, closing: false, ...a.opening };
    case 'reveal': return { ...s, phase: 'reveal', reveal: a.reveal, revealCount: s.revealCount + 1 };
    case 'player': return { ...s, participants: s.participants.map((p) => (p.id === a.id ? { ...p, ...a.change } : p)) };
    case 'patch': return { ...s, ...a.patch };
    default: return s;
  }
}

/** How many got it right, for the size of the cheer. */
function rightAnswers({ correctChoiceIds, breakdown }) {
  if (correctChoiceIds) return correctChoiceIds.reduce((sum, id) => sum + (breakdown[id] || 0), 0);
  if (breakdown.typed) return breakdown.typed.filter((t) => t.correct).reduce((sum, t) => sum + t.count, 0);
  return breakdown.partial?.perfectCount || 0;
}

/** Everything the host's screen knows about the game, plus the host's commands. */
export function useHostGame(pin) {
  const [state, dispatch] = useReducer(reducer, initial);
  const playerCount = useRef(0);
  const patch = (change) => dispatch({ type: 'patch', patch: change });

  useEffect(() => {
    let over = false;
    let finished = false; // the podium stays up, whatever happens to the connection afterwards
    let retry = null;
    let refused = false; // the login we sent was turned down: get a new one, and only then give up
    const cues = [];
    const later = (ms, name, volume) => cues.push(setTimeout(() => sound.play(name, { volume }), ms));

    const join = async () => {
      clearTimeout(retry);
      if (finished) return;
      try {
        const token = await freshAccessToken({ renew: refused });
        const { state: snapshot } = await request('host:join', { pin, token });
        if (over) return;
        refused = false;
        noteServerTime(snapshot.serverNow);
        playerCount.current = snapshot.participants.length;
        finished = snapshot.status === 'finished';
        if (finished) forgetHosting(); else rememberHosting(pin, snapshot.quiz.title);
        dispatch({ type: 'joined', state: snapshot });
      } catch (err) {
        if (over || err.code === 'OFFLINE') return; // the next connect comes back here
        if (err.code === 'AUTH' && !refused) { refused = true; join(); return; }
        // No answer, or the login could not be renewed because the network or the server is having trouble: try again.
        if (['TIMEOUT', 'SERVER'].includes(err.code) || [0, 429].includes(err.status) || err.status >= 500) { retry = setTimeout(join, RETRY_MS); return; }
        if (err.code !== 'AUTH') forgetHosting();
        patch({ phase: 'failed', error: err.message });
      }
    };

    const stopListening = listen({
      'lobby:update': ({ participants }) => {
        if (participants.length > playerCount.current) sound.play('join', { volume: 0.4 });
        playerCount.current = participants.length;
        patch({ participants });
      },
      'question:start': ({ serverNow, ...opening }) => {
        noteServerTime(serverNow);
        dispatch({ type: 'question', opening });
      },
      'question:progress': ({ answeredCount, totalParticipants }) => patch({ answeredCount, totalParticipants }),
      'question:closing': () => patch({ closing: true }),
      'question:reveal': (reveal) => {
        sound.play('reveal', { volume: 0.6 });
        music.stinger();
        const right = rightAnswers(reveal);
        if (right >= 2) later(350, 'cheer', Math.min(0.6, 0.25 + right * 0.06));
        dispatch({ type: 'reveal', reveal });
      },
      // The same results with a corrected grade or name: no fanfare, the boards just move.
      'reveal:update': (reveal) => patch({ reveal }),
      'game:end': (final) => {
        finished = true;
        forgetHosting();
        sound.play('fanfare', { volume: 0.7 });
        later(500, 'applause', 0.6);
        patch({ phase: 'finished', final });
      },
      'power:broadcast': ({ effect, startedAt, cardType, message }) => {
        if (effect === 'extra_time') patch({ startedAt, closing: false });
        toast(relay(message), { Icon: CARD_LOOK[cardType]?.Icon });
      },
    });
    const stopJoining = onEveryConnect(join);
    return () => {
      over = true;
      clearTimeout(retry);
      cues.forEach(clearTimeout);
      stopJoining();
      stopListening();
      request('host:leave').catch(() => {});
    };
  }, [pin]);

  /** Sends a command. One at a time: the buttons stay disabled until the server has answered. Resolves to true if it did what was asked. */
  const send = useCallback(async (event, payload) => {
    patch({ busy: true });
    try { await request(event, payload); return true; } catch (err) { toastError(err); return false; } finally { patch({ busy: false }); }
  }, []);

  /** Renames or moves one player: shown at once, and taken back if the server says no. */
  const editPlayer = useCallback(async (event, { id, nickname, teamId }, change) => {
    dispatch({ type: 'player', id, change });
    try { await request(event, { participantId: id, ...change }); } catch (err) {
      dispatch({ type: 'player', id, change: { nickname, teamId } });
      toastError(err);
    }
  }, []);

  return { ...state, send, editPlayer };
}
