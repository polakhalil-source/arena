import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Layout } from '../../components/Layout.jsx';
import { Avatar } from '../../components/Avatar.jsx';
import { connectSocket } from '../../lib/socket.js';
import { sound } from '../../lib/sound.js';
import { CountUp, Confetti } from '../../lib/anim.jsx';
import { FlashOverlay, Shake, FloatingScore, FloatingEmojis, EmoteBar } from '../../lib/cinematic.jsx';
import { music } from '../../lib/music.js';
import { randomAvatarId } from '../../lib/avatars.js';
import { CinematicIntro } from '../../components/CinematicIntro.jsx';
import { SlideDisplay } from '../../components/SlideDisplay.jsx';
import { PowerCardBar, PowerEffectToast, FreezeOverlay } from '../../components/PowerCardBar.jsx';

export function PlayRoom() {
  const { pin } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const nickname = searchParams.get('nickname');
  const avatarId = searchParams.get('avatarId') || randomAvatarId();
  const chosenTeamId = searchParams.get('teamId') || null;

  const [state, setState] = useState({
    status: 'connecting', me: null, myTeam: null, teams: [],
    participants: [], quizTitle: '', coverColor: '#6366f1', teamMode: false,
    question: null, startedAt: null,
    submitted: null, submittedAt: null,
    reveal: null, leaderboard: [], teamLeaderboard: [],
    reward: null, error: null,
  });
  const [now, setNow] = useState(Date.now());
  const socketRef = useRef(null);
  const lastTickRef = useRef(99);
  const revealRef = useRef(null);
  const [muted, setMuted] = useState(false);
  const [fx, setFx] = useState({ flash: 0, flashColor: 'rgba(16,185,129,0.35)', shake: 0, floatAmount: 0, floatKey: 0 });
  const [reactions, setReactions] = useState([]);
  const [cinematicShown, setCinematicShown] = useState(false);
  const [powerups, setPowerups] = useState([]);
  const [powerCardDefs, setPowerCardDefs] = useState({});
  const [shields, setShields] = useState(0);
  const [hiddenChoiceIds, setHiddenChoiceIds] = useState([]);
  const [frozenUntil, setFrozenUntil] = useState(0);
  const [frozenBy, setFrozenBy] = useState('');
  const [powerToast, setPowerToast] = useState(null);
  const [flashHidden, setFlashHidden] = useState(false);
  const reactCooldown = useRef(0);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);

  // Memory Flash: hide image after flashDurationSec
  useEffect(() => {
    if (state.status !== 'question' || !state.question) return;
    const flashSec = state.question.flashDurationSec || 0;
    if (flashSec <= 0) return;
    setFlashHidden(false);
    const timer = setTimeout(() => setFlashHidden(true), flashSec * 1000);
    return () => clearTimeout(timer);
  }, [state.status, state.question]);

  // suspense ticks on the player's own screen during the last 5 seconds
  useEffect(() => {
    if (state.status !== 'question' || !state.startedAt || !state.question || state.submitted) return;
    const remaining = state.question.timeLimitSec - (now - state.startedAt) / 1000;
    const sec = Math.ceil(remaining);
    const timeRatio = 1 - Math.max(0, remaining) / state.question.timeLimitSec;
    music.setIntensity(Math.min(1, 0.3 + 0.6 * timeRatio));
    if (remaining <= 5 && music.state !== 'countdown') music.setState('countdown');
    if (sec <= 5 && sec >= 1 && sec !== lastTickRef.current) {
      lastTickRef.current = sec;
      sound.play('tick', { volume: sec <= 3 ? 0.5 : 0.3, rate: sec <= 3 ? 1.15 : 1 });
      if (sec <= 3) sound.play('heartbeat', { volume: 0.25 });
    }
  }, [now, state.status, state.startedAt, state.question, state.submitted]);

  useEffect(() => { revealRef.current = state.reveal; }, [state.reveal]);

  // music follows the broad game phase
  useEffect(() => {
    if (state.status === 'lobby') music.setState('lobby');
    else if (state.status === 'question') music.setState('question');
    else if (state.status === 'reveal') music.setState('reveal');
    else if (state.status === 'finished') music.setState('victory');
  }, [state.status]);

  useEffect(() => {
    if (!nickname) { navigate(`/join?pin=${pin}`, { replace: true }); return undefined; }
    const socket = connectSocket();
    socketRef.current = socket;
    const doJoin = () => {
      socket.emit('play:join', { pin, nickname, avatarId, teamId: chosenTeamId || undefined }, (res) => {
        if (res?.error) return setState((s) => ({ ...s, status: 'error', error: res.error }));
        const initialStatus = res.activeQuestion ? 'question' : (res.state.status === 'lobby' ? 'lobby' : 'lobby');
        setState((s) => ({
          ...s,
          status: initialStatus,
          me: res.participant,
          myTeam: res.participant.team || null,
          quizTitle: res.state.quizTitle,
          coverColor: res.state.coverColor,
          teamMode: !!res.state.teamMode,
          teams: res.state.teams || [],
          question: res.activeQuestion?.question || null,
          startedAt: res.activeQuestion?.startedAt || null,
          submitted: null,
          submittedAt: null,
          reveal: null,
        }));
        setPowerups(res.powerups || []);
        setPowerCardDefs(res.powerCardDefs || {});
        setShields(res.shields || 0);
        if (res.rejoined) {
          sound.play('join', { volume: 0.5 });
        }
      });
    };
    if (socket.connected) doJoin(); else socket.once('connect', doJoin);

    socket.on('lobby:update', ({ participants, teams }) => setState((s) => ({ ...s, participants, teams: teams || s.teams })));
    socket.on('question:start', ({ question, startedAt }) => {
      lastTickRef.current = 99;
      setCinematicShown(false);
      setHiddenChoiceIds([]);
      setFlashHidden(false);
      setState((s) => ({ ...s, status: 'question', question, startedAt, submitted: null, submittedAt: null, reveal: null }));
    });
    socket.on('power:effect', (data) => {
      const def = (powerCardDefs[data.cardType] || {});
      // Specific effect handling
      if (data.effect === 'fifty_fifty' && data.hiddenChoiceIds) {
        setHiddenChoiceIds(data.hiddenChoiceIds);
      } else if (data.effect === 'extra_time' && data.newStartedAt) {
        setState((s) => ({ ...s, startedAt: data.newStartedAt }));
      } else if (data.effect === 'freeze_target') {
        setFrozenUntil(Date.now() + (data.durationMs || 5000));
        setFrozenBy(data.from || '');
        sound.play('fail', { volume: 0.7 });
      } else if (data.effect === 'shield_consumed') {
        setShields((s) => Math.max(0, s - 1));
      }
      // Show toast
      setPowerToast({
        key: Date.now(),
        message: data.message || 'Effect activated',
        byName: data.by !== state.me?.nickname ? data.by : null,
        icon: def.icon || '✨',
        color: def.color || '#fbbf24',
      });
    });
    socket.on('power:broadcast', (data) => {
      const def = (powerCardDefs[data.cardType] || {});
      setPowerToast({
        key: Date.now(),
        message: data.effect === 'steal_points' ? `${data.by} stole ${data.amount} from ${data.targetNickname}!` :
                 data.effect === 'freeze' ? `${data.by} froze ${data.targetNickname}!` :
                 `${data.by} used ${def.name || data.cardType}`,
        icon: def.icon || '✨',
        color: def.color || '#fbbf24',
      });
    });
    socket.on('question:reveal', (data) => {
      music.stinger();
      if (data?.isDraw) sound.play('pop', { volume: 0.5 });
      else if (data?.isPoll) sound.play('pop', { volume: 0.4 });
      else if (data?.correct) { sound.play('success', { volume: 0.6 }); }
      else if (data?.partial > 0) sound.play('pop', { volume: 0.5 });
      else { sound.play('fail', { volume: 0.5 }); }
      setFx((f) => ({
        ...f,
        flash: f.flash + 1,
        flashColor: data?.correct ? 'rgba(16,185,129,0.35)' : (data?.isPoll || data?.isDraw) ? 'rgba(59,130,246,0.3)' : 'rgba(239,68,68,0.35)',
        shake: (!data?.correct && data?.partial <= 0 && !data?.isPoll && !data?.isDraw) ? f.shake + 1 : f.shake,
        floatAmount: data?.pointsEarned || 0,
        floatKey: data?.pointsEarned ? f.floatKey + 1 : f.floatKey,
      }));
      setState((s) => ({ ...s, status: 'reveal', reveal: data }));
    });
    socket.on('game:end', ({ leaderboard, teamLeaderboard }) => { sound.play('fanfare', { volume: 0.6 }); setState((s) => ({ ...s, status: 'finished', leaderboard: leaderboard || [], teamLeaderboard: teamLeaderboard || [] })); });
    socket.on('reward:granted', (reward) => setState((s) => ({ ...s, reward })));
    socket.on('player:kicked', ({ reason }) => setState((s) => ({ ...s, status: 'kicked', error: reason })));
    socket.on('player:renamed', ({ nickname: nn }) => setState((s) => ({ ...s, me: s.me ? { ...s.me, nickname: nn } : s.me })));
    socket.on('player:teamChanged', ({ team }) => {
      sound.play('pop', { volume: 0.5 });
      setPowerToast({ key: Date.now(), message: `The host moved you to Team ${team.name}`, icon: '🔀', color: team.color });
      setState((s) => ({ ...s, myTeam: team, me: s.me ? { ...s.me, teamId: team.id } : s.me }));
    });
    socket.on('reaction:burst', (r) => {
      const item = { id: `${Date.now()}-${Math.random()}`, emoji: r.emoji, nickname: r.nickname, x: 10 + Math.random() * 80, drift: (Math.random() * 2 - 1) * 40 };
      setReactions((rs) => [...rs, item]);
      setTimeout(() => setReactions((rs) => rs.filter((x) => x.id !== item.id)), 2500);
    });
    socket.on('grade:update', (data) => {
      const prev = revealRef.current;
      if (!prev || prev.questionIndex !== data.questionIndex) return;
      const wasCorrect = prev.correct;
      if (data.correct && !wasCorrect) { sound.play('success', { volume: 0.6 }); setFx((f) => ({ ...f, flash: f.flash + 1, flashColor: 'rgba(16,185,129,0.35)', floatAmount: data.pointsEarned || 0, floatKey: f.floatKey + 1 })); }
      else if (!data.correct && wasCorrect) { sound.play('fail', { volume: 0.5 }); setFx((f) => ({ ...f, flash: f.flash + 1, flashColor: 'rgba(239,68,68,0.35)', shake: f.shake + 1 })); }
      else sound.play('pop', { volume: 0.3 });
      setState((s) => (s.reveal && s.reveal.questionIndex === data.questionIndex
        ? { ...s, reveal: { ...s.reveal, correct: data.correct, pointsEarned: data.pointsEarned, totalScore: data.totalScore, placement: data.placement } }
        : s));
    });

    return () => {
      socket.off('lobby:update'); socket.off('question:start');
      socket.off('question:reveal'); socket.off('game:end');
      socket.off('reward:granted'); socket.off('player:kicked'); socket.off('grade:update');
      socket.off('reaction:burst'); socket.off('player:renamed'); socket.off('player:teamChanged');
    };
  }, [pin, nickname, navigate]);

  function submitResponse(response) {
    if (state.submitted) return;
    sound.play('lock', { volume: 0.6 });
    setState((s) => ({ ...s, submitted: response, submittedAt: Date.now() }));
    socketRef.current?.emit('play:answer', response, (res) => {
      if (res?.error) {
        setState((s) => ({ ...s, submitted: null, submittedAt: null }));
        alert(res.error);
      }
    });
  }

  function react(emoji) {
    const now = Date.now();
    if (now < reactCooldown.current) return;
    reactCooldown.current = now + 600;
    socketRef.current?.emit('play:react', { emoji });
  }

  function pickTeam(teamId) {
    socketRef.current?.emit('play:team', { teamId }, (res) => {
      if (res?.error) { setPowerToast({ key: Date.now(), message: res.error, icon: '⚠️', color: '#ef4444' }); return; }
      sound.play('pop', { volume: 0.4 });
      setState((s) => ({ ...s, myTeam: res.team, me: s.me ? { ...s.me, teamId: res.team.id } : s.me }));
    });
  }

  if (state.status === 'connecting') return <Layout hideNav><div className="min-h-screen grid place-items-center text-white/70">Connecting…</div></Layout>;
  if (state.status === 'error' || state.status === 'kicked') {
    return (<Layout hideNav><div className="min-h-screen grid place-items-center px-4"><div className="card p-8 max-w-md text-center"><h2 className="text-2xl font-bold mb-2">{state.status === 'kicked' ? "You've been removed" : 'Could not join'}</h2><p className="text-white/60 mb-4">{state.error}</p><button onClick={() => navigate('/join')} className="btn-primary">Try another game</button></div></div></Layout>);
  }

  return (
    <Layout hideNav>
      <button onClick={() => setMuted((m) => { sound.toggle(m); return !m; })} className="fixed top-3 right-3 z-50 btn-ghost text-sm" title="Toggle sound">{muted ? '🔇' : '🔊'}</button>
      <FlashOverlay trigger={fx.flash} color={fx.flashColor} />
      <FloatingScore trigger={fx.floatKey} amount={fx.floatAmount} />
      <FloatingEmojis items={reactions} />
      <Shake trigger={fx.shake} className="max-w-2xl mx-auto px-4 py-6">
        {state.status === 'lobby' && <PlayerLobby me={state.me} myTeam={state.myTeam} participants={state.participants} quizTitle={state.quizTitle} coverColor={state.coverColor} teamMode={state.teamMode} teams={state.teams} onPickTeam={pickTeam} canPickTeam={!chosenTeamId} />}
        {state.status === 'question' && (
          <>
            {state.question?.type === 'slide' ? (
              <SlideDisplay slideContent={state.question.slideContent} isHost={false} />
            ) : state.question?.multiplier > 1 && !cinematicShown ? (
              <CinematicIntro multiplier={state.question.multiplier} roundType={state.question.roundType} onComplete={() => setCinematicShown(true)} />
            ) : (
              <PlayerQuestion question={state.question} startedAt={state.startedAt} now={now} submitted={state.submitted} submittedAt={state.submittedAt} myTeam={state.myTeam} onSubmit={submitResponse} hiddenChoiceIds={hiddenChoiceIds} flashHidden={flashHidden} />
            )}
          </>
        )}
        {state.status === 'reveal' && <PlayerReveal reveal={state.reveal} question={state.question} />}
        {state.status === 'finished' && <PlayerFinal me={state.me} leaderboard={state.leaderboard} teamLeaderboard={state.teamLeaderboard} teams={state.teams} teamMode={state.teamMode} myTeam={state.myTeam} reward={state.reward} />}
      </Shake>
      {state.status !== 'connecting' && state.status !== 'error' && state.status !== 'kicked' && <EmoteBar onReact={react} />}
      {state.status === 'question' && !state.submitted && (
        <PowerCardBar
          powerups={powerups}
          defs={powerCardDefs}
          participants={state.participants}
          shields={shields}
          me={state.me}
          disabled={frozenUntil > now}
          onActivate={(cardId, targetId) => {
            socketRef.current?.emit('power:activate', { cardId, targetId }, (res) => {
              if (res?.error) {
                setPowerToast({ key: Date.now(), message: res.error, icon: '⚠️', color: '#ef4444' });
                return;
              }
              if (res?.powerups) setPowerups(res.powerups);
              if (res?.cardType === 'shield') setShields((s) => s + 1);
            });
          }}
        />
      )}
      <AnimatePresence>
        {powerToast && (
          <PowerEffectToast key={powerToast.key} message={powerToast.message} byName={powerToast.byName}
            icon={powerToast.icon} color={powerToast.color} onDone={() => setPowerToast(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {frozenUntil > now && <FreezeOverlay remainingMs={frozenUntil - now} from={frozenBy} />}
      </AnimatePresence>
    </Layout>
  );
}

function PlayerLobby({ me, myTeam, participants, quizTitle, coverColor, teamMode, teams = [], onPickTeam, canPickTeam = true }) {
  return (
    <div className="space-y-6 text-center">
      <div className="card p-8" style={teamMode && myTeam ? { background: `linear-gradient(135deg, ${myTeam.color}30, transparent)`, borderColor: myTeam.color } : undefined}>
        <p className="text-white/60 text-sm uppercase tracking-wider">You're in!</p>
        <div className="my-4 flex justify-center"><Avatar seed={me?.avatarSeed} size={80} /></div>
        <h2 className="text-3xl font-extrabold">{me?.nickname}</h2>
        {teamMode && myTeam && <p className="mt-2 inline-block px-3 py-1 rounded-full font-bold" style={{ background: myTeam.color, color: '#fff' }}>Team {myTeam.name}</p>}
        <p className="text-white/60 mt-4">Waiting for the host to start…</p>
        <p className="font-semibold mt-1" style={{ color: coverColor }}>{quizTitle}</p>
      </div>
      {teamMode && teams.length > 0 && canPickTeam && (
        <div className="card p-5 text-left">
          <h3 className="font-bold mb-1">Pick your team</h3>
          <p className="text-xs text-white/50 mb-3">You were auto-assigned — tap a team to switch before the game starts.</p>
          <div className="grid grid-cols-2 gap-2">
            {teams.map((t) => {
              const count = participants.filter((p) => p.teamId === t.id).length;
              const mine = myTeam?.id === t.id;
              return (
                <button key={t.id} onClick={() => !mine && onPickTeam?.(t.id)}
                  className={`p-3 rounded-xl text-left transition ring-2 ${mine ? 'ring-white' : 'ring-transparent hover:ring-white/30 active:scale-95'}`}
                  style={{ background: `${t.color}30` }}>
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded" style={{ background: t.color }} />
                    <span className="font-extrabold" style={{ color: t.color }}>{t.name}</span>
                    {mine && <span className="ml-auto text-xs font-bold text-white/80">✓ You</span>}
                  </div>
                  <p className="text-xs text-white/60 mt-1">{count} player{count === 1 ? '' : 's'}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="text-sm text-white/50">{participants.length} player{participants.length === 1 ? '' : 's'} in the lobby</p>
    </div>
  );
}

function QuestionMedia({ q }) {
  return (
    <>
      {q.imageUrl && q.type !== 'hotspot' && (
        <div className="rounded-xl overflow-hidden bg-ink-800/60 max-h-56 flex items-center justify-center mb-3">
          <img src={q.imageUrl} alt="" className="max-h-56 object-contain" onError={(e) => (e.target.parentElement.style.display = 'none')} />
        </div>
      )}
      {q.audioUrl && <audio src={q.audioUrl} controls autoPlay className="w-full mb-3" />}
      {q.videoUrl && <video src={q.videoUrl} controls autoPlay muted className="w-full max-h-56 mb-3 rounded-xl" />}
    </>
  );
}

function PlayerQuestion({ question, startedAt, now, submitted, submittedAt, myTeam, onSubmit, hiddenChoiceIds = [], flashHidden = false }) {
  if (!question) return null;
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const remaining = Math.max(0, question.timeLimitSec - elapsed);
  const pct = Math.max(0, Math.min(1, remaining / question.timeLimitSec));
  const locked = !!submitted;

  if (locked) {
    return (
      <div className="card p-8 text-center">
        <div className="text-6xl mb-3">✓</div>
        <h2 className="text-2xl font-bold mb-1">Answer locked in</h2>
        <p className="text-white/60">Hang tight — waiting for results.</p>
        <p className="text-sm text-white/40 mt-3">Submitted in {((submittedAt - startedAt) / 1000).toFixed(2)}s</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-white/60">
        <span>Question {question.index + 1} of {question.total}</span>
        <span className="flex items-center gap-2">
          {myTeam && <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: myTeam.color, color: '#fff' }}>{myTeam.name}</span>}
          {Math.ceil(remaining)}s
        </span>
      </div>
      <div className="h-2 bg-white/5 rounded-full overflow-hidden">
        <div className="h-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-200" style={{ width: `${pct * 100}%` }} />
      </div>

      {question.type !== 'fillblank' && (
        <div className="card p-6">
          {!flashHidden && <QuestionMedia q={question} />}
          {flashHidden && question.imageUrl && (
            <div className="bg-ink-800/60 rounded-xl p-8 mb-4 text-center text-white/40 border-2 border-dashed border-white/20">
              <div className="text-4xl mb-2">🧠</div>
              <p className="text-sm">Memorize quickly! Image hidden.</p>
            </div>
          )}
          <h2 className="text-xl sm:text-2xl font-extrabold text-center">{question.prompt}</h2>
        </div>
      )}

      {(question.type === 'mcq' || question.type === 'truefalse') && <McqChoices question={question} hiddenChoiceIds={hiddenChoiceIds} onSubmit={(choiceId) => onSubmit({ choiceId })} />}
      {question.type === 'multi' && <MultiChoices question={question} onSubmit={(choiceIds) => onSubmit({ choiceIds })} />}
      {question.type === 'poll' && <PollChoices question={question} onSubmit={(choiceId) => onSubmit({ choiceId })} />}
      {question.type === 'typing' && <TypingInput question={question} onSubmit={(text) => onSubmit({ text })} />}
      {question.type === 'ordering' && <OrderingInput question={question} onSubmit={(order) => onSubmit({ order })} />}
      {question.type === 'match' && <MatchInput question={question} onSubmit={(matches) => onSubmit({ matches })} />}
      {question.type === 'fillblank' && <FillBlankInput question={question} onSubmit={(blanks) => onSubmit({ blanks })} />}
      {question.type === 'hotspot' && <HotspotInput question={question} onSubmit={(clicks) => onSubmit({ clicks })} />}
      {question.type === 'classify' && <ClassifyInput question={question} onSubmit={(classifications) => onSubmit({ classifications })} />}
      {question.type === 'draw' && <DrawingInput question={question} onSubmit={(strokes) => onSubmit({ strokes })} />}
    </div>
  );
}

function McqChoices({ question, onSubmit, hiddenChoiceIds = [] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {question.choices.map((c, idx) => {
        const hidden = hiddenChoiceIds.includes(c.id);
        return (
          <button key={c.id} onClick={() => !hidden && onSubmit(c.id)}
            disabled={hidden}
            className={`choice-${idx} rounded-2xl p-6 sm:p-8 text-white font-extrabold text-lg sm:text-xl text-left transition shadow-lg min-h-[100px] ${
              hidden ? 'opacity-20 cursor-not-allowed line-through grayscale' : 'active:scale-95 hover:brightness-110'
            }`}>
            {hidden ? '✂️' : c.text}
          </button>
        );
      })}
    </div>
  );
}

function PollChoices({ question, onSubmit }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-2">📊 No wrong answers — just pick yours!</p>
      <div className="grid grid-cols-2 gap-3">
        {question.choices.map((c, idx) => (
          <button key={c.id} onClick={() => onSubmit(c.id)}
            className={`choice-${idx} rounded-2xl p-5 text-white font-extrabold text-lg text-left active:scale-95 transition shadow-lg hover:brightness-110 min-h-[90px]`}>{c.text}</button>
        ))}
      </div>
    </div>
  );
}

function MultiChoices({ question, onSubmit }) {
  const [picked, setPicked] = useState(new Set());
  const toggle = (id) => setPicked((s) => { const ns = new Set(s); if (ns.has(id)) ns.delete(id); else ns.add(id); return ns; });
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Pick all that apply, then submit.</p>
      <div className="grid grid-cols-2 gap-3">
        {question.choices.map((c, idx) => {
          const isPicked = picked.has(c.id);
          return (
            <button key={c.id} onClick={() => toggle(c.id)}
              className={`choice-${idx} rounded-2xl p-5 text-white font-extrabold text-lg text-left transition shadow-lg min-h-[90px] flex items-start gap-3 ${isPicked ? 'ring-4 ring-white' : 'hover:brightness-110'}`}>
              <span className={`w-6 h-6 rounded-md border-2 border-white grid place-items-center flex-shrink-0 mt-0.5 ${isPicked ? 'bg-white' : ''}`}>
                {isPicked && <span className="text-emerald-600 font-black">✓</span>}
              </span>
              <span className="flex-1">{c.text}</span>
            </button>
          );
        })}
      </div>
      <button onClick={() => onSubmit([...picked])} disabled={picked.size === 0} className="btn-primary w-full text-lg">Submit ({picked.size} selected)</button>
    </div>
  );
}

function TypingInput({ question, onSubmit }) {
  const [text, setText] = useState('');
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Type your answer{question.caseSensitive ? ' (case sensitive)' : ''}</p>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && text.trim() && onSubmit(text)}
        className="input text-center text-2xl font-bold h-16" placeholder="Your answer…" maxLength={200} />
      <button onClick={() => onSubmit(text)} disabled={!text.trim()} className="btn-primary w-full text-lg">Submit</button>
    </div>
  );
}

function OrderingInput({ question, onSubmit }) {
  const [order, setOrder] = useState(question.items.map((it) => it));
  const move = (idx, delta) => {
    const j = idx + delta;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[idx], next[j]] = [next[j], next[idx]];
    setOrder(next);
  };
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Put items in the correct order, then submit.</p>
      <div className="space-y-2">
        {order.map((it, idx) => (
          <div key={it.id} className="flex items-center gap-3 p-3 rounded-xl bg-ink-700/60 ring-1 ring-white/10">
            <span className="font-bold text-brand-300 w-7 text-center">{idx + 1}.</span>
            <div className="flex-1">
              <div className="font-semibold">{it.text}</div>
              {it.subtitle && <div className="text-xs text-white/50 mt-0.5">{it.subtitle}</div>}
            </div>
            <div className="flex flex-col gap-1">
              <button onClick={() => move(idx, -1)} disabled={idx === 0} className="w-9 h-7 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 grid place-items-center text-sm">▲</button>
              <button onClick={() => move(idx, 1)} disabled={idx === order.length - 1} className="w-9 h-7 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 grid place-items-center text-sm">▼</button>
            </div>
          </div>
        ))}
      </div>
      <button onClick={() => onSubmit(order.map((it) => it.id))} className="btn-primary w-full text-lg">Submit order</button>
    </div>
  );
}

function MatchInput({ question, onSubmit }) {
  const [pairs, setPairs] = useState({});
  const [selectedLeft, setSelectedLeft] = useState(null);
  const palette = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ec4899'];
  const rightToLeft = {};
  Object.entries(pairs).forEach(([leftId, rightId]) => { rightToLeft[rightId] = leftId; });
  const leftIndex = {};
  question.lefts.forEach((l, i) => { leftIndex[l.id] = i; });

  function tapLeft(leftId) {
    if (pairs[leftId]) {
      const next = { ...pairs }; delete next[leftId]; setPairs(next); setSelectedLeft(null); return;
    }
    setSelectedLeft(leftId === selectedLeft ? null : leftId);
  }
  function tapRight(rightId) {
    const existingLeft = rightToLeft[rightId];
    if (existingLeft) {
      const next = { ...pairs }; delete next[existingLeft]; setPairs(next); return;
    }
    if (!selectedLeft) return;
    setPairs({ ...pairs, [selectedLeft]: rightId });
    setSelectedLeft(null);
  }
  const submit = () => onSubmit(Object.entries(pairs).map(([leftPairId, rightPairId]) => ({ leftPairId, rightPairId })));
  const allMatched = Object.keys(pairs).length === question.lefts.length;

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Tap a left item, then its matching right item.</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          {question.lefts.map((l) => {
            const matched = !!pairs[l.id];
            const isSelected = selectedLeft === l.id;
            const color = matched ? palette[leftIndex[l.id] % palette.length] : null;
            return (
              <button key={l.id} onClick={() => tapLeft(l.id)}
                className={`w-full text-left p-3 rounded-xl font-semibold transition shadow ${matched ? 'text-white' : isSelected ? 'bg-brand-500 text-white ring-2 ring-white' : 'bg-ink-700/60 text-white hover:bg-ink-600'}`}
                style={matched ? { background: color } : undefined}>{l.text}</button>
            );
          })}
        </div>
        <div className="space-y-2">
          {question.rights.map((r) => {
            const leftForThisRight = rightToLeft[r.id];
            const matched = !!leftForThisRight;
            const color = matched ? palette[leftIndex[leftForThisRight] % palette.length] : null;
            return (
              <button key={r.id} onClick={() => tapRight(r.id)} disabled={!matched && !selectedLeft}
                className={`w-full text-left p-3 rounded-xl font-semibold transition shadow ${matched ? 'text-white' : 'bg-ink-700/60 text-white hover:bg-ink-600 disabled:opacity-50'}`}
                style={matched ? { background: color } : undefined}>{r.text}</button>
            );
          })}
        </div>
      </div>
      <button onClick={submit} disabled={Object.keys(pairs).length === 0} className="btn-primary w-full text-lg">Submit {allMatched ? 'all matches' : `(${Object.keys(pairs).length}/${question.lefts.length})`}</button>
    </div>
  );
}

function FillBlankInput({ question, onSubmit }) {
  const segments = question.prompt.split(/_{3,}/g);
  const blankCount = segments.length - 1;
  const [values, setValues] = useState(() => Array(blankCount).fill(''));
  const setVal = (idx, v) => setValues((vs) => vs.map((x, i) => i === idx ? v : x));
  const allFilled = values.every((v) => v.trim());

  return (
    <div className="space-y-3">
      <QuestionMedia q={question} />
      <div className="card p-6 text-lg sm:text-xl leading-relaxed font-semibold">
        {segments.map((seg, idx) => (
          <span key={idx}>
            <span>{seg}</span>
            {idx < blankCount && (
              <input autoFocus={idx === 0} value={values[idx]} onChange={(e) => setVal(idx, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && allFilled) onSubmit(values); }}
                className="mx-1 inline-block min-w-[80px] sm:min-w-[120px] px-2 py-1 rounded bg-brand-500/20 border-b-2 border-brand-400 text-white font-bold text-center focus:outline-none focus:bg-brand-500/30"
                style={{ width: `${Math.max(6, values[idx].length + 2)}ch` }} maxLength={100} placeholder="…" />
            )}
          </span>
        ))}
      </div>
      <p className="text-xs text-center text-white/40">{question.caseSensitive ? 'Case sensitive' : 'Case insensitive'}</p>
      <button onClick={() => onSubmit(values)} disabled={!allFilled} className="btn-primary w-full text-lg">Submit answers</button>
    </div>
  );
}

function HotspotInput({ question, onSubmit }) {
  const imgRef = useRef(null);
  const [clicks, setClicks] = useState([]);

  function onTap(e) {
    e.preventDefault();
    const rect = imgRef.current.getBoundingClientRect();
    const cx = e.clientX || (e.changedTouches?.[0]?.clientX) || 0;
    const cy = e.clientY || (e.changedTouches?.[0]?.clientY) || 0;
    const x = ((cx - rect.left) / rect.width) * 100;
    const y = ((cy - rect.top) / rect.height) * 100;
    if (x < 0 || x > 100 || y < 0 || y > 100) return;
    setClicks((cs) => [...cs, { x, y }]);
  }
  const removeClick = (idx) => setClicks((cs) => cs.filter((_, i) => i !== idx));
  const needed = question.hotspotCount || 1;

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Tap the correct {needed === 1 ? 'spot' : `${needed} spots`} on the image.</p>
      <div className="relative inline-block w-full" style={{ touchAction: 'none' }}>
        <img ref={imgRef} src={question.imageUrl} alt="" draggable={false}
          onClick={onTap} onTouchEnd={onTap}
          className="w-full max-h-[60vh] object-contain rounded-xl select-none cursor-crosshair"
          onError={(e) => (e.target.style.display = 'none')} />
        {clicks.map((c, idx) => (
          <button key={idx} type="button" onClick={(e) => { e.stopPropagation(); removeClick(idx); }}
            className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-red-500 text-white font-bold shadow-lg grid place-items-center ring-4 ring-red-300/50 hover:bg-red-600"
            style={{ left: `${c.x}%`, top: `${c.y}%` }}>{idx + 1}</button>
        ))}
      </div>
      <p className="text-xs text-center text-white/40">{clicks.length} marker{clicks.length === 1 ? '' : 's'} placed · tap a marker to remove it</p>
      <button onClick={() => onSubmit(clicks)} disabled={clicks.length === 0} className="btn-primary w-full text-lg">Submit</button>
    </div>
  );
}

function ClassifyInput({ question, onSubmit }) {
  const [assignments, setAssignments] = useState({});
  const [selectedItem, setSelectedItem] = useState(null);
  function tapItem(itemId) {
    if (assignments[itemId]) {
      const next = { ...assignments }; delete next[itemId]; setAssignments(next);
      setSelectedItem(null); return;
    }
    setSelectedItem(itemId === selectedItem ? null : itemId);
  }
  function tapCategory(categoryId) {
    if (!selectedItem) return;
    setAssignments({ ...assignments, [selectedItem]: categoryId });
    setSelectedItem(null);
  }
  const submit = () => onSubmit(Object.entries(assignments).map(([itemId, categoryId]) => ({ itemId, categoryId })));
  const unassigned = question.classifyItems.filter((it) => !assignments[it.id]);
  const totalCount = question.classifyItems.length;
  const assignedCount = Object.keys(assignments).length;
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">Tap an item, then tap its category.</p>
      {unassigned.length > 0 && (
        <div className="card p-3">
          <p className="text-xs text-white/40 mb-2">Items to sort:</p>
          <div className="flex flex-wrap gap-2">
            {unassigned.map((it) => (
              <button key={it.id} onClick={() => tapItem(it.id)}
                className={`px-3 py-2 rounded-lg font-semibold text-sm transition ${selectedItem === it.id ? 'bg-brand-500 text-white ring-2 ring-white' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                {it.text}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        {question.categories.map((cat) => {
          const items = question.classifyItems.filter((it) => assignments[it.id] === cat.id);
          const isDropTarget = !!selectedItem;
          return (
            <button key={cat.id} onClick={() => tapCategory(cat.id)} disabled={!isDropTarget}
              className={`text-left p-3 rounded-xl transition min-h-[100px] ${isDropTarget ? 'bg-brand-500/20 ring-2 ring-brand-400 hover:bg-brand-500/30' : 'bg-white/5'}`}>
              <h4 className="font-bold text-brand-300 mb-2">{cat.name}</h4>
              {items.length === 0 ? <p className="text-xs text-white/40 italic">(empty)</p> : (
                <div className="flex flex-wrap gap-1">
                  {items.map((it) => (
                    <span key={it.id} onClick={(e) => { e.stopPropagation(); tapItem(it.id); }}
                      className="px-2 py-1 rounded bg-white/10 text-xs font-semibold cursor-pointer hover:bg-white/20">
                      {it.text}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
      <button onClick={submit} disabled={assignedCount === 0} className="btn-primary w-full text-lg">
        Submit ({assignedCount}/{totalCount})
      </button>
    </div>
  );
}

const DRAW_COLORS = ['#ffffff', '#ef4444', '#3b82f6', '#10b981', '#eab308', '#ec4899', '#a855f7', '#f97316'];
const DRAW_SIZES = [2, 5, 10];

function DrawingInput({ question, onSubmit }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const strokesRef = useRef([]);          // committed strokes
  const currentStrokeRef = useRef(null);  // in-progress stroke
  const lastPointRef = useRef(null);       // last pct point added (for throttle)
  const [color, setColor] = useState('#ffffff');
  const [size, setSize] = useState(5);
  const [hasStrokes, setHasStrokes] = useState(false);

  // Setup canvas size + redraw
  function setupCanvas() {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    redraw();
  }

  function redraw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.clearRect(0, 0, w, h);
    const all = [...strokesRef.current];
    if (currentStrokeRef.current) all.push(currentStrokeRef.current);
    for (const s of all) {
      if (!s.points || s.points.length === 0) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const [x0, y0] = s.points[0];
      ctx.moveTo((x0 / 100) * w, (y0 / 100) * h);
      for (let i = 1; i < s.points.length; i += 1) {
        const [x, y] = s.points[i];
        ctx.lineTo((x / 100) * w, (y / 100) * h);
      }
      if (s.points.length === 1) {
        // single point - render as dot
        ctx.arc((x0 / 100) * w, (y0 / 100) * h, s.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }
  }

  useEffect(() => {
    setupCanvas();
    const ro = new ResizeObserver(() => setupCanvas());
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function getRel(e) {
    const rect = wrapRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return [Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y))];
  }

  function onPointerDown(e) {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (strokesRef.current.length >= 60) return;
    const pt = getRel(e);
    currentStrokeRef.current = { color, size, points: [pt] };
    lastPointRef.current = pt;
    redraw();
  }
  function onPointerMove(e) {
    if (!currentStrokeRef.current) return;
    e.preventDefault();
    const pt = getRel(e);
    const last = lastPointRef.current;
    // Throttle: only add point if moved >0.3% in either dim
    if (last && Math.abs(pt[0] - last[0]) < 0.3 && Math.abs(pt[1] - last[1]) < 0.3) return;
    if (currentStrokeRef.current.points.length >= 300) return;
    currentStrokeRef.current.points.push(pt);
    lastPointRef.current = pt;
    redraw();
  }
  function onPointerUp(e) {
    if (!currentStrokeRef.current) return;
    e.preventDefault();
    strokesRef.current.push(currentStrokeRef.current);
    currentStrokeRef.current = null;
    lastPointRef.current = null;
    setHasStrokes(strokesRef.current.length > 0);
    redraw();
  }

  function clear() {
    strokesRef.current = [];
    currentStrokeRef.current = null;
    lastPointRef.current = null;
    setHasStrokes(false);
    redraw();
  }

  function submit() {
    if (strokesRef.current.length === 0) return;
    onSubmit(strokesRef.current);
  }

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-white/60">🎨 Draw your answer — submit when you're done!</p>
      <div ref={wrapRef} className="bg-ink-900 rounded-xl ring-1 ring-white/10 overflow-hidden" style={{ aspectRatio: '4 / 3', touchAction: 'none' }}>
        <canvas ref={canvasRef}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={onPointerUp}
          className="block cursor-crosshair" />
      </div>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5">
          {DRAW_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)}
              className={`w-8 h-8 rounded-full transition ${color === c ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/20'}`}
              style={{ background: c }} aria-label={c} />
          ))}
        </div>
        <div className="flex items-center gap-1">
          {DRAW_SIZES.map((s) => (
            <button key={s} type="button" onClick={() => setSize(s)}
              className={`w-9 h-9 rounded-lg grid place-items-center transition ${size === s ? 'bg-brand-500 ring-2 ring-white' : 'bg-white/10 hover:bg-white/20'}`} aria-label={`Size ${s}`}>
              <span className="rounded-full block" style={{ width: s * 1.5, height: s * 1.5, background: color }} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={clear} disabled={!hasStrokes} className="btn-ghost flex-1">Clear</button>
        <button type="button" onClick={submit} disabled={!hasStrokes} className="btn-primary flex-[2] text-lg">Submit drawing</button>
      </div>
    </div>
  );
}

// Same SVG renderer as host's gallery, for player's own drawing in reveal
function StrokesSvg({ strokes, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className={className} style={{ background: '#0f172a' }}>
      {(strokes || []).map((s, idx) => {
        const pts = (s.points || []).map((p) => {
          const [x, y] = Array.isArray(p) ? p : [p?.x ?? 0, p?.y ?? 0];
          return `${x.toFixed(2)},${y.toFixed(2)}`;
        }).join(' ');
        if (!pts) return null;
        return (
          <polyline key={idx} points={pts}
            stroke={s.color || '#ffffff'} strokeWidth={(s.size || 3) * 0.4}
            fill="none" strokeLinecap="round" strokeLinejoin="round" />
        );
      })}
    </svg>
  );
}

function PlayerReveal({ reveal, question }) {
  if (!reveal) return null;
  const { type, correct, partial, pointsEarned, totalScore, streak, placement, acceptedAnswers, correctOrder, correctPairs, blanks: correctBlanks, hotspots: correctHotspots, categories: correctCats, classifyItems: correctItems, isPoll, isDraw, isFastest, yourResponse } = reveal;
  const partialOnly = !correct && partial > 0;

  return (
    <div className="space-y-4 text-center">
      {correct && !isPoll && <Confetti count={48} run />}
      <motion.div initial={{ opacity: 0, scale: 0.9, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className={`card p-8 ${isPoll || isDraw ? 'ring-2 ring-blue-400' : correct ? 'ring-2 ring-emerald-400' : partialOnly ? 'ring-2 ring-yellow-400' : 'ring-2 ring-red-400'}`}>
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1, type: 'spring', stiffness: 300 }} className="text-6xl mb-3">{isDraw ? '🎨' : isPoll ? '📊' : correct ? '🎉' : partialOnly ? '🟡' : '😬'}</motion.div>
        <h2 className="text-3xl font-extrabold mb-2">
          {isDraw ? (correct ? 'Submitted!' : 'No drawing submitted') : isPoll ? 'Thanks for voting!' : correct ? 'Correct!' : partialOnly ? `Partial credit (${Math.round(partial * 100)}%)` : 'Not quite'}
        </h2>
        {pointsEarned > 0 && <motion.p initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2, type: 'spring' }} className="text-2xl font-bold text-brand-300 mb-3">+<CountUp value={pointsEarned} /> pts</motion.p>}
        {question?.multiplier > 1 && (
          <motion.p initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25, type: 'spring' }}
            className={`inline-block mb-3 px-4 py-2 rounded-full font-bold text-sm ${
              question.multiplier === 2 ? 'bg-yellow-500/30 border border-yellow-400/50 text-yellow-300' :
              question.multiplier === 3 ? 'bg-purple-500/30 border border-purple-400/50 text-purple-300' :
              'bg-orange-500/30 border border-orange-400/50 text-orange-300'
            }`}>
            {question.roundType === 'mystery' ? '🎲' : ''} {question.multiplier}X POINTS MULTIPLIER
          </motion.p>
        )}
        {isFastest && <motion.p initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.35, type: 'spring' }} className="inline-block mb-3 px-3 py-1 rounded-full bg-yellow-400/15 border border-yellow-400/40 text-yellow-200 font-bold text-sm">⚡ Fastest correct answer!</motion.p>}

        {type === 'typing' && !correct && acceptedAnswers?.length > 0 && (
          <p className="text-sm text-white/60 mb-3">
            You typed <span className="font-bold text-white/80">"{yourResponse?.text}"</span><br />
            Accepted: <span className="text-emerald-300 font-semibold">{acceptedAnswers.join(' · ')}</span>
          </p>
        )}

        {type === 'ordering' && correctOrder?.length > 0 && (
          <div className="text-left max-w-sm mx-auto mb-3">
            <p className="text-sm text-white/60 mb-2 text-center">Correct order:</p>
            <ol className="space-y-1">
              {correctOrder.map((it, idx) => (
                <li key={it.id} className="flex items-center gap-2 p-2 rounded bg-emerald-500/10">
                  <span className="font-bold text-emerald-300 w-5">{idx + 1}.</span>
                  <div className="flex-1">
                    <div>{it.text}</div>
                    {it.subtitle && <div className="text-xs text-emerald-200/70">{it.subtitle}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

        {type === 'match' && correctPairs?.length > 0 && (
          <div className="text-left max-w-md mx-auto mb-3">
            <p className="text-sm text-white/60 mb-2 text-center">Correct pairs:</p>
            <div className="space-y-1">
              {correctPairs.map((p) => (
                <div key={p.id} className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center p-2 rounded bg-emerald-500/10 text-sm">
                  <span className="text-right">{p.left}</span><span className="text-emerald-300">↔</span><span>{p.right}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {type === 'fillblank' && correctBlanks?.length > 0 && (
          <div className="text-left max-w-md mx-auto mb-3">
            <p className="text-sm text-white/60 mb-2 text-center">Correct answers:</p>
            <div className="space-y-1">
              {correctBlanks.map((b, idx) => {
                const yours = yourResponse?.blanks?.[idx] || '';
                const ok = (b.acceptedAnswers || []).some((a) => a.toLowerCase().trim() === yours.toLowerCase().trim());
                return (
                  <div key={b.id} className={`p-2 rounded text-sm ${ok ? 'bg-emerald-500/15' : 'bg-red-500/15'}`}>
                    <span className="font-bold">#{idx + 1}</span>: <span className="font-bold text-emerald-300">{(b.acceptedAnswers || []).join(' · ')}</span>
                    {yours && !ok && <span className="ml-2 text-red-300">(you: "{yours}")</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {type === 'hotspot' && correctHotspots?.length > 0 && question?.imageUrl && (
          <div className="mb-3">
            <p className="text-sm text-white/60 mb-2">Correct region{correctHotspots.length === 1 ? '' : 's'}:</p>
            <div className="relative inline-block max-w-full">
              <img src={question.imageUrl} alt="" className="max-h-64 object-contain rounded-xl" />
              {correctHotspots.map((h, idx) => (
                <div key={h.id} className="absolute border-4 border-emerald-400 bg-emerald-400/30"
                  style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }}>
                  <span className="absolute top-0 right-0 text-xs bg-emerald-500 text-black font-bold px-1.5 rounded">{idx + 1}</span>
                </div>
              ))}
              {(yourResponse?.clicks || []).map((c, idx) => (
                <div key={`c${idx}`} className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-red-500 ring-2 ring-white"
                  style={{ left: `${c.x}%`, top: `${c.y}%` }} />
              ))}
            </div>
          </div>
        )}

        {type === 'classify' && correctCats?.length > 0 && (
          <div className="text-left max-w-md mx-auto mb-3">
            <p className="text-sm text-white/60 mb-2 text-center">Correct classification:</p>
            <div className="grid grid-cols-2 gap-2">
              {correctCats.map((cat) => (
                <div key={cat.id} className="p-2 rounded bg-emerald-500/10">
                  <p className="text-xs font-bold text-emerald-300 mb-1">{cat.name}</p>
                  <div className="flex flex-wrap gap-1">
                    {correctItems.filter((it) => it.categoryId === cat.id).map((it) => (
                      <span key={it.id} className="px-1.5 py-0.5 rounded bg-white/10 text-xs">{it.text}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {type === 'draw' && yourResponse?.strokes?.length > 0 && (
          <div className="mb-3">
            <p className="text-sm text-white/60 mb-2">Your drawing:</p>
            <div className="aspect-[4/3] max-w-sm mx-auto rounded-xl overflow-hidden ring-1 ring-white/10">
              <StrokesSvg strokes={yourResponse.strokes} className="w-full h-full block" />
            </div>
            <p className="text-xs text-white/40 mt-2">Check the host screen to see everyone's drawings!</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 mt-4 text-center">
          <Stat label="Score" value={<CountUp value={totalScore} />} />
          <Stat label="Place" value={`#${placement}`} />
          <Stat label="Streak" value={`🔥 ${streak}`} />
        </div>
        <p className="mt-4 text-sm text-white/50">Waiting for next question…</p>
      </motion.div>
    </div>
  );
}

function Stat({ label, value }) {
  return <div className="bg-white/5 rounded-xl p-3"><div className="text-xl font-extrabold">{value}</div><div className="text-xs text-white/60">{label}</div></div>;
}

function PlayerFinal({ me, leaderboard, teamLeaderboard, teams, teamMode, myTeam, reward }) {
  const myEntry = leaderboard.find((p) => p.id === me?.id);
  const myPlace = myEntry ? leaderboard.findIndex((p) => p.id === me?.id) + 1 : null;
  const total = leaderboard.length;
  const winningTeam = teamLeaderboard[0];
  const wonTeam = teamMode && winningTeam && winningTeam.id === myTeam?.id;
  const iWon = teamMode ? wonTeam : myPlace === 1;
  const winColor = teamMode ? winningTeam?.color : '#fbbf24';

  const celebrate = iWon || (myPlace && myPlace <= 3);

  return (
    <div className="space-y-4 text-center">
      {celebrate && <Confetti count={iWon ? 140 : 60} run />}
      <div className="card p-8" style={iWon ? { background: `linear-gradient(135deg, ${winColor}35, transparent)`, borderColor: winColor } : undefined}>
        {iWon ? (
          <>
            <motion.div initial={{ scale: 0, rotate: -15, y: -20 }} animate={{ scale: 1, rotate: 0, y: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 13 }} className="text-7xl mb-3">🏆</motion.div>
            <motion.h1 initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 16, delay: 0.15 }}
              className="text-5xl font-extrabold mb-2" style={{ color: winColor }}>YOU WON!</motion.h1>
            <p className="text-white/80 text-lg">
              {teamMode ? <>Team <span className="font-bold" style={{ color: winColor }}>{winningTeam.name}</span> takes the crown 👑</> : 'Champion of the arena 👑'}
            </p>
            {myEntry && <p className="mt-4 text-lg">You: <span className="font-bold">{myEntry.score.toLocaleString()} pts</span> · #{myPlace} overall</p>}
          </>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold mb-2">🏁 Game Over!</h1>
            {teamMode && winningTeam ? (
              <>
                <p className="text-white/70">
                  Team <span className="font-bold" style={{ color: winningTeam.color }}>{winningTeam.name}</span> won this one — better luck next time!
                </p>
                {myEntry && <p className="mt-4 text-lg">You: <span className="font-bold">{myEntry.score.toLocaleString()} pts</span> · #{myPlace} overall</p>}
              </>
            ) : (
              myEntry && (<>
                <p className="text-white/60 mb-1">You finished</p>
                <p className="text-6xl font-extrabold text-brand-300 mb-2">#{myPlace}</p>
                <p className="text-white/70">of {total} players</p>
                {leaderboard[0] && <p className="text-white/60 text-sm mt-1">🏆 <span className="font-bold text-white/80">{leaderboard[0].nickname}</span> won this one</p>}
                <p className="mt-4 text-2xl font-bold">{myEntry.score.toLocaleString()} pts</p>
              </>)
            )}
          </>
        )}
        {reward && (
          <div className="mt-6 p-4 rounded-xl bg-brand-500/10 border border-brand-500/30">
            <p className="text-sm text-white/60">Rewards</p>
            <p className="font-bold">+{reward.xp} XP · +{reward.coins} 🪙</p>
            {reward.level && <p className="text-xs text-white/50 mt-1">Now Level {reward.level}</p>}
          </div>
        )}
      </div>
      {teamMode && teamLeaderboard.length > 0 && (
        <div className="card p-5 text-left">
          <h3 className="font-bold mb-3">Team standings</h3>
          {(() => {
            const sizes = new Set(teamLeaderboard.filter((t) => t.members > 0).map((t) => t.members));
            if (sizes.size <= 1) return null;
            return (
              <p className="text-xs text-white/40 mb-3">
                ⚖️ Uneven teams — scores are per-player average × {Math.min(...sizes)} (smallest team), so it's fair for everyone.
              </p>
            );
          })()}
          <div className="space-y-2">
            {teamLeaderboard.map((t, idx) => (
              <div key={t.id} className={`flex items-center gap-3 p-2 rounded-lg ${t.id === myTeam?.id ? 'ring-1 ring-brand-400/40 bg-brand-500/10' : 'bg-white/5'}`}>
                <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                <span className="w-3 h-3 rounded" style={{ background: t.color }} />
                <span className="flex-1 font-semibold">{t.name}</span>
                {typeof t.members === 'number' && <span className="text-xs text-white/40">{t.members}p</span>}
                <span className="font-bold tabular-nums">{t.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="card p-5 text-left">
        <h3 className="font-bold mb-3">Top players</h3>
        <ol className="space-y-2">
          {leaderboard.slice(0, 10).map((p, idx) => {
            const team = teams.find((t) => t.id === p.teamId);
            return (
              <li key={p.id} className={`flex items-center gap-3 p-2 rounded-lg ${p.id === me?.id ? 'bg-brand-500/20 ring-1 ring-brand-400/40' : 'bg-white/5'}`}>
                <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                <Avatar seed={p.avatarSeed} size={32} />
                <span className="flex-1 font-semibold truncate">
                  {p.nickname}
                  {team && <span className="ml-2 text-xs px-1.5 py-0.5 rounded" style={{ background: team.color + '30', color: team.color }}>{team.name}</span>}
                </span>
                <span className="font-bold tabular-nums">{p.score.toLocaleString()}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <a href="/join" className="btn-primary inline-block">Play another</a>
    </div>
  );
}
