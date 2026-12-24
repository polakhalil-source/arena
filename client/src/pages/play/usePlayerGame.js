import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shuffle } from 'lucide-react';
import { showReactions } from '../../components/Reactions.jsx';
import { freshAccessToken } from '../../lib/api.js';
import { CARD_LOOK } from '../../lib/cardLook.js';
import { noteServerTime } from '../../lib/clock.js';
import { relay, say } from '../../lib/i18n.js';
import { music } from '../../lib/music.js';
import { dropSeat, loadSeat, saveSeat } from '../../lib/seat.js';
import { listen, onEveryConnect, parkSocket, request } from '../../lib/socket.js';
import { sound } from '../../lib/sound.js';
import { teamName } from '../../lib/words.js';
import { toast, toastError } from '../../store/ui.js';

const RETRY_MS = 1500;
const REACT_EVERY_MS = 600;
// Trouble on the way, as opposed to a "no" from the server: worth trying again.
const isTemporary = (err) => ['OFFLINE', 'TIMEOUT', 'SERVER', 'NOT_JOINED'].includes(err.code);

const initial = {
  phase: 'connecting', // connecting | lobby | question | reveal | finished | failed | kicked | replaced
  error: null,
  me: null, team: null, room: null, summary: { count: 0, teams: [], teamCounts: {} }, hostOnline: true,
  question: null, opensAt: 0, startedAt: 0, nextImage: '', answer: null, // answer: { response, sent }
  hiddenChoiceIds: [], frozen: null, powerups: [], shields: 0, doubleNext: false, cards: {},
  reveal: null, final: null, reward: null,
};

function reducer(s, a) {
  switch (a.type) {
    case 'joined': {
      const { res } = a;
      const phase = res.final ? 'finished' : res.reveal ? 'reveal' : res.question ? 'question' : 'lobby';
      const sameQuestion = phase === 'question' && s.question?.index === res.question.index;
      const answer = sameQuestion ? s.answer : null;
      return {
        ...s, phase, error: null, me: res.participant, team: res.participant.team, room: res.state,
        summary: res.summary, hostOnline: res.hostOnline, question: res.question || null, opensAt: res.opensAt || 0, startedAt: res.startedAt || 0, nextImage: res.nextImage,
        answer: res.hasAnswered ? { response: answer?.response, sent: true } : answer,
        hiddenChoiceIds: sameQuestion ? s.hiddenChoiceIds : [],
        frozen: res.frozenMs > 0 ? { until: Date.now() + res.frozenMs } : null,
        powerups: res.powerups, shields: res.shields, doubleNext: res.doubleNext, cards: res.powerCardDefs,
        reveal: res.reveal || null, final: res.final || null,
      };
    }
    case 'failed': return { ...s, phase: 'failed', error: a.error };
    case 'left': return { ...s, phase: a.phase, error: a.reason };
    case 'question':
      return { ...s, phase: 'question', ...a.opening, answer: null, hiddenChoiceIds: [], frozen: null, reveal: null };
    case 'answering': return s.answer ? s : { ...s, answer: { response: a.response, sent: false } };
    case 'answered': return s.answer && s.question?.index === a.index ? { ...s, answer: { ...s.answer, sent: true }, doubleNext: false } : s;
    case 'refused': return s.question?.index === a.index ? { ...s, answer: null } : s;
    case 'reveal': return { ...s, phase: 'reveal', reveal: a.reveal, frozen: null };
    case 'regraded': return s.reveal?.questionIndex === a.change.questionIndex ? { ...s, reveal: { ...s.reveal, ...a.change } } : s;
    case 'final': return { ...s, phase: 'finished', final: a.final, frozen: null };
    case 'patch': return { ...s, ...a.patch };
    case 'renamed': return { ...s, me: { ...s.me, nickname: a.nickname } };
    case 'team': return { ...s, team: a.team, me: { ...s.me, teamId: a.team.id } };
    default: return s;
  }
}

/** Everything a player's phone knows about the game, kept correct across drops, reloads and sleep. */
export function usePlayerGame(pin) {
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(reducer, initial);
  const waiting = useRef(null); // the answer that has not been confirmed by the server yet
  const draft = useRef(null); // asks the input on screen what the player has so far
  const lastReact = useRef(0);
  const rejoin = useRef(null);

  const deliverAnswer = useCallback(async () => {
    const job = waiting.current;
    if (!job || job.busy) return;
    job.busy = true;
    try {
      await request('play:answer', { ...job.response, questionIndex: job.index }, 6000);
      dispatch({ type: 'answered', index: job.index });
      if (waiting.current === job) waiting.current = null;
    } catch (err) {
      job.busy = false;
      if (waiting.current !== job) return; // the next question is already on
      if (err.code === 'TIMEOUT') setTimeout(deliverAnswer, 500);
      else if (!isTemporary(err)) {
        waiting.current = null;
        dispatch({ type: 'refused', index: job.index });
        if (!job.quiet) toastError(err);
      }
      // Otherwise it is sent as soon as we are back in the game.
      if (err.code === 'NOT_JOINED') rejoin.current?.();
    }
  }, []);

  /** `quiet`: sent on the player's behalf, so if it comes too late there is nothing to tell them. */
  const sendAnswer = useCallback((index, response, quiet = false) => {
    if (waiting.current) return;
    waiting.current = { index, response, quiet };
    sound.play('lock', { volume: 0.6 });
    dispatch({ type: 'answering', response });
    deliverAnswer();
  }, [deliverAnswer]);

  useEffect(() => {
    let seat = loadSeat(pin); // taken on the join page
    if (!seat) { navigate(`/join?pin=${pin}`, { replace: true }); return undefined; }
    let out = false; // left, kicked, replaced, or the game is over: do not walk back in
    let retry = null;

    const join = async () => {
      if (out) return;
      clearTimeout(retry);
      try {
        const accessToken = await freshAccessToken().catch(() => undefined);
        const res = await request('play:join', { pin, ...seat, accessToken });
        if (out) return;
        const { nickname, avatarId, teamId } = res.participant;
        seat = { token: res.token, nickname, avatarId, teamId };
        saveSeat(pin, seat);
        noteServerTime(res.serverNow);
        dispatch({ type: 'joined', res });
        deliverAnswer();
      } catch (err) {
        if (out) return;
        if (err.code === 'OFFLINE') return; // the next connect comes back here
        if (isTemporary(err)) { retry = setTimeout(join, RETRY_MS); return; }
        if (err.code !== 'IN_PROGRESS') dropSeat(pin);
        if (err.code === 'REMOVED') { out = true; dispatch({ type: 'left', phase: 'kicked', reason: err.message }); return; }
        dispatch({ type: 'failed', error: { message: err.message, code: err.code } });
      }
    };

    rejoin.current = join;

    const stopListening = listen({
      'room:update': (summary) => dispatch({ type: 'patch', patch: { summary } }),
      'host:presence': ({ online }) => dispatch({ type: 'patch', patch: { hostOnline: online } }),
      'question:start': ({ serverNow, ...opening }) => {
        noteServerTime(serverNow);
        waiting.current = null;
        dispatch({ type: 'question', opening });
      },
      // Last call: what was typed or picked but not submitted yet still counts.
      'question:closing': ({ questionIndex }, done) => {
        const response = draft.current?.();
        if (response) sendAnswer(questionIndex, response, true);
        done?.(); // sent after the answer, so whoever gets this has everything from us
      },
      'question:reveal': (reveal) => {
        waiting.current = null;
        music.stinger();
        if (reveal.isDraw || reveal.isPoll) sound.play('pop', { volume: 0.45 });
        else if (reveal.correct) sound.play('success', { volume: 0.6 });
        else sound.play(reveal.partial > 0 ? 'pop' : 'fail', { volume: 0.5 });
        dispatch({ type: 'reveal', reveal });
      },
      'grade:update': (change) => {
        sound.play(change.correct ? 'success' : 'pop', { volume: 0.4 });
        dispatch({ type: 'regraded', change });
      },
      'game:end': (final) => {
        out = true;
        sound.play('fanfare', { volume: 0.6 });
        dispatch({ type: 'final', final });
      },
      'reward:granted': (reward) => dispatch({ type: 'patch', patch: { reward } }),
      'player:renamed': ({ nickname }) => {
        seat = { ...seat, nickname };
        saveSeat(pin, seat);
        dispatch({ type: 'renamed', nickname });
      },
      'player:teamChanged': ({ team }) => {
        seat = { ...seat, teamId: team.id };
        saveSeat(pin, seat);
        sound.play('pop', { volume: 0.5 });
        toast(say('The host moved you to Team {name}', { name: teamName(team) }), { Icon: Shuffle });
        dispatch({ type: 'team', team });
      },
      'player:kicked': ({ reason }) => {
        out = true;
        dropSeat(pin);
        dispatch({ type: 'left', phase: 'kicked', reason: relay(reason) });
      },
      'player:replaced': ({ reason }) => {
        out = true;
        parkSocket();
        dispatch({ type: 'left', phase: 'replaced', reason: relay(reason) });
      },
      'power:effect': ({ effect, message, startedAt, shields, durationMs, from }) => {
        if (effect === 'extra_time') dispatch({ type: 'patch', patch: { startedAt } });
        if (effect === 'shield_consumed') dispatch({ type: 'patch', patch: { shields } });
        if (effect === 'freeze_target') {
          sound.play('fail', { volume: 0.7 });
          dispatch({ type: 'patch', patch: { frozen: { until: Date.now() + durationMs, from } } });
        }
        if (message) toast(relay(message), { Icon: (CARD_LOOK[effect] || CARD_LOOK.shield).Icon });
      },
    });
    const stopJoining = onEveryConnect(join);
    return () => {
      out = true;
      clearTimeout(retry);
      stopJoining();
      stopListening();
      request('play:leave').catch(() => {});
    };
  }, [pin, navigate, deliverAnswer, sendAnswer]);

  // The freeze lifts by itself.
  useEffect(() => {
    if (!state.frozen) return undefined;
    const timer = setTimeout(() => dispatch({ type: 'patch', patch: { frozen: null } }), Math.max(0, state.frozen.until - Date.now()));
    return () => clearTimeout(timer);
  }, [state.frozen]);

  const index = state.question?.index;
  const submit = useCallback((response) => sendAnswer(index, response), [index, sendAnswer]);

  const react = useCallback((emoji) => {
    if (Date.now() - lastReact.current < REACT_EVERY_MS) return;
    lastReact.current = Date.now();
    showReactions([{ emoji }]);
    request('play:react', { emoji }).catch(() => {}); // decoration: not worth an error message
  }, []);

  const playCard = useCallback(async (card, targetId) => {
    try {
      const res = await request('power:activate', { cardId: card.id, targetId });
      sound.play('whoosh', { volume: 0.5 });
      toast(relay(res.message), { tone: 'success' });
      const patch = { powerups: res.powerups, shields: res.shields, doubleNext: res.doubleNext };
      if (res.hiddenChoiceIds) patch.hiddenChoiceIds = res.hiddenChoiceIds;
      if (res.startedAt) patch.startedAt = res.startedAt;
      dispatch({ type: 'patch', patch });
    } catch (err) { toastError(err); }
  }, []);

  return { ...state, submit, draft, react, playCard };
}
