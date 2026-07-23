import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Layout } from '../../components/Layout.jsx';
import { Avatar } from '../../components/Avatar.jsx';
import { connectSocket } from '../../lib/socket.js';
import { api } from '../../lib/api.js';
import { useAuthStore } from '../../store/auth.js';
import { sound } from '../../lib/sound.js';
import { CountUp, Confetti, revealContainer, revealItem } from '../../lib/anim.jsx';
import { FlashOverlay, FloatingEmojis } from '../../lib/cinematic.jsx';
import { music } from '../../lib/music.js';
import { CinematicIntro } from '../../components/CinematicIntro.jsx';
import { SlideDisplay } from '../../components/SlideDisplay.jsx';

export function HostRoom() {
  const { pin } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({
    status: 'connecting', quiz: null, settings: null, teams: [],
    participants: [], question: null, startedAt: null,
    answeredCount: 0, totalParticipants: 0,
    breakdown: {}, answerers: {}, correctChoiceIds: [], acceptedAnswers: [],
    correctOrder: [], correctPairs: [], correctBlanks: [],
    correctHotspots: [], correctCategories: [], correctClassifyItems: [],
    isPoll: false, isDraw: false, drawings: [],
    leaderboard: [], teamLeaderboard: [], error: null, revealKey: 0,
    fastest: null, flash: 0, correctTexts: [],
  });
  const socketRef = useRef(null);
  const [now, setNow] = useState(Date.now());
  const lastTickRef = useRef(99);
  const [muted, setMuted] = useState(false);
  const [reactions, setReactions] = useState([]);
  const [cinematicShown, setCinematicShown] = useState(false);

  useEffect(() => { const tick = setInterval(() => setNow(Date.now()), 150); return () => clearInterval(tick); }, []);

  // suspense countdown ticks during the last 5 seconds + adaptive music
  useEffect(() => {
    if (state.status !== 'question' || !state.startedAt || !state.question) return;
    const remaining = state.question.timeLimitSec - (now - state.startedAt) / 1000;
    const sec = Math.ceil(remaining);
    // intensity rises as the clock runs down and as more players lock in
    const answeredRatio = state.totalParticipants ? state.answeredCount / state.totalParticipants : 0;
    const timeRatio = 1 - Math.max(0, remaining) / state.question.timeLimitSec;
    music.setIntensity(Math.min(1, 0.3 + 0.4 * timeRatio + 0.3 * answeredRatio));
    if (remaining <= 5 && music.state !== 'countdown') music.setState('countdown');
    if (sec <= 5 && sec >= 1 && sec !== lastTickRef.current) {
      lastTickRef.current = sec;
      sound.play('tick', { volume: sec <= 3 ? 0.6 : 0.35, rate: sec <= 3 ? 1.15 : 1 });
      if (sec <= 3) sound.play('heartbeat', { volume: 0.3 });
    }
  }, [now, state.status, state.startedAt, state.question, state.answeredCount, state.totalParticipants]);

  // music follows the broad game phase
  useEffect(() => {
    if (state.status === 'lobby') music.setState('lobby');
    else if (state.status === 'question') music.setState('question');
    else if (state.status === 'reveal') music.setState('reveal');
    else if (state.status === 'finished') music.setState('victory');
  }, [state.status]);

  useEffect(() => {
    const socket = connectSocket();
    socketRef.current = socket;
    const join = async () => {
      // Access tokens are short-lived and the socket handshake may hold a stale
      // one. Ping an authed endpoint first (the axios interceptor refreshes the
      // token if expired), then hand the fresh token to host:join directly.
      try { await api.get('/auth/me'); } catch { /* refresh failed → store cleared */ }
      const token = useAuthStore.getState().accessToken;
      if (!token) {
        return setState((s) => ({ ...s, status: 'error', error: 'Your session expired — please log in again.' }));
      }
      socket.emit('host:join', { pin, token }, (res) => {
        if (res?.error) return setState((s) => ({ ...s, status: 'error', error: res.error }));
        setState((s) => ({
          ...s, status: res.state.status === 'lobby' ? 'lobby' : res.state.status,
          quiz: res.state.quiz, settings: res.state.settings,
          teams: res.state.settings?.teams || [], participants: res.state.participants,
        }));
      });
    };
    if (socket.connected) join();
    socket.on('connect', join); // also re-joins the host room after any reconnect

    socket.on('lobby:update', ({ participants, teams }) => {
      setState((s) => {
        if (participants.length > s.participants.length) sound.play('join', { volume: 0.4 });
        return { ...s, participants, teams: teams || s.teams };
      });
    });
    socket.on('question:start', ({ question, startedAt, answeredCount, totalParticipants }) => {
      lastTickRef.current = 99;
      setCinematicShown(false);
      setState((s) => ({
        ...s, status: 'question', question, startedAt,
        answeredCount: answeredCount ?? 0,
        totalParticipants: totalParticipants ?? s.participants.length,
        breakdown: {}, answerers: {}, correctChoiceIds: [], acceptedAnswers: [],
        correctOrder: [], correctPairs: [], correctBlanks: [],
        correctHotspots: [], correctCategories: [], correctClassifyItems: [],
        isPoll: false, isDraw: false, drawings: [],
      }));
    });
    socket.on('question:progress', ({ answeredCount, totalParticipants }) => setState((s) => ({ ...s, answeredCount, totalParticipants })));
    socket.on('question:reveal', (data) => {
      sound.play('reveal', { volume: 0.6 });
      music.stinger();
      setTimeout(() => sound.play('whoosh', { volume: 0.5 }), 700);
      // crowd reaction scaled to how many got it right
      const bd = data.breakdown || {};
      let success = 0;
      if (data.correctChoiceIds?.length) {
        success = data.correctChoiceIds.reduce((acc, id) => acc + (bd[id] || 0), 0);
      } else if (bd.partial) success = bd.partial.perfectCount || 0;
      if (success >= 2) setTimeout(() => sound.play('cheer', { volume: Math.min(0.6, 0.25 + success * 0.06) }), 350);
      setState((s) => ({
        ...s, status: 'reveal', revealKey: s.revealKey + 1, flash: s.flash + 1,
        correctChoiceIds: data.correctChoiceIds || [],
        acceptedAnswers: data.acceptedAnswers || [],
        correctOrder: data.correctOrder || [],
        correctPairs: data.correctPairs || [],
        correctBlanks: data.blanks || [],
        correctHotspots: data.hotspots || [],
        correctCategories: data.categories || [],
        correctClassifyItems: data.classifyItems || [],
        isPoll: !!data.isPoll, isDraw: !!data.isDraw,
        drawings: data.drawings || [],
        breakdown: data.breakdown || {},
        answerers: data.answerers || {},
        fastest: data.fastest || null,
        correctTexts: (data.breakdown?.typed || []).filter((r) => r.correct).map((r) => r.text),
        leaderboard: data.leaderboard || [],
        teamLeaderboard: data.teamLeaderboard || [],
      }));
    });
    socket.on('game:end', ({ leaderboard, teamLeaderboard }) => {
      sound.play('fanfare', { volume: 0.7 });
      setTimeout(() => sound.play('applause', { volume: 0.6 }), 500);
      setState((s) => ({ ...s, status: 'finished', leaderboard: leaderboard || [], teamLeaderboard: teamLeaderboard || [] }));
    });
    socket.on('grade:update', (data) => {
      sound.play('pop', { volume: 0.4 });
      setState((s) => ({
        ...s,
        correctTexts: data.correctTexts ?? s.correctTexts,
        leaderboard: data.leaderboard ?? s.leaderboard,
        teamLeaderboard: data.teamLeaderboard ?? s.teamLeaderboard,
      }));
    });
    socket.on('reaction:burst', (r) => {
      const item = { id: `${Date.now()}-${Math.random()}`, emoji: r.emoji, nickname: r.nickname, x: 5 + Math.random() * 90, drift: (Math.random() * 2 - 1) * 50 };
      setReactions((rs) => [...rs.slice(-30), item]);
      setTimeout(() => setReactions((rs) => rs.filter((x) => x.id !== item.id)), 2500);
    });
    return () => {
      socket.off('connect', join);
      socket.off('lobby:update'); socket.off('question:start');
      socket.off('question:progress'); socket.off('question:reveal'); socket.off('game:end'); socket.off('grade:update'); socket.off('reaction:burst');
    };
  }, [pin]);

  const startGame = () => socketRef.current?.emit('host:start', null, (r) => r?.error && alert(r.error));
  const nextQuestion = () => socketRef.current?.emit('host:next', null, (r) => r?.error && alert(r.error));
  const revealNow = () => socketRef.current?.emit('host:reveal', null, (r) => r?.error && alert(r.error));
  const endGame = () => confirm('End the game now?') && socketRef.current?.emit('host:end', null, (r) => r?.error && alert(r.error));
  const kick = (id) => socketRef.current?.emit('host:kick', { participantId: id }, (r) => r?.error && alert(r.error));
  const assignTeam = (participantId, teamId) => socketRef.current?.emit('host:assignTeam', { participantId, teamId }, (r) => r?.error && alert(r.error));
  const gradeTyping = (text, correct) => socketRef.current?.emit('host:gradeTyping', { text, correct }, (r) => r?.error && alert(r.error));
  const renamePlayer = (id, current) => {
    const name = window.prompt('Rename player:', current);
    if (name && name.trim() && name.trim() !== current) socketRef.current?.emit('host:rename', { participantId: id, nickname: name.trim() }, (r) => r?.error && alert(r.error));
  };
  const toggleMute = () => setMuted((m) => { sound.toggle(m); return !m; });

  if (state.status === 'connecting') return <Layout><div className="max-w-2xl mx-auto px-4 py-16 text-center text-white/70">Connecting…</div></Layout>;
  if (state.status === 'error') {
    return (<Layout><div className="max-w-2xl mx-auto px-4 py-16 text-center"><div className="card p-8"><h2 className="text-xl font-bold mb-2">Something went wrong</h2><p className="text-white/60 mb-4">{state.error}</p><button onClick={() => navigate('/dashboard')} className="btn-primary">Back to dashboard</button></div></div></Layout>);
  }

  return (
    <Layout>
      <button onClick={toggleMute} className="fixed top-4 right-4 z-50 btn-ghost text-sm" title="Toggle sound">{muted ? '🔇' : '🔊'}</button>
      <FlashOverlay trigger={state.flash} color="rgba(59,130,246,0.30)" />
      <FloatingEmojis items={reactions} />
      <div className="max-w-5xl mx-auto px-4 py-6">
        {state.status === 'lobby' && <Lobby pin={pin} quiz={state.quiz} settings={state.settings} teams={state.teams} participants={state.participants} onStart={startGame} onKick={kick} onRename={renamePlayer} onAssignTeam={assignTeam} />}
        {state.status === 'question' && (
          <>
            {state.question?.type === 'slide' ? (
              <SlideDisplay slideContent={state.question.slideContent} isHost={true} onNext={() => socketRef.current?.emit('host:next')} />
            ) : state.question?.multiplier > 1 && !cinematicShown ? (
              <CinematicIntro multiplier={state.question.multiplier} roundType={state.question.roundType} onComplete={() => setCinematicShown(true)} />
            ) : (
              <QuestionView question={state.question} startedAt={state.startedAt} now={now} answeredCount={state.answeredCount} totalParticipants={state.totalParticipants} onReveal={revealNow} />
            )}
          </>
        )}
        {state.status === 'reveal' && (
          <RevealView key={state.revealKey} revealKey={state.revealKey} question={state.question} breakdown={state.breakdown} answerers={state.answerers} fastest={state.fastest}
            correctChoiceIds={state.correctChoiceIds} acceptedAnswers={state.acceptedAnswers}
            correctTexts={state.correctTexts} onGradeTyping={gradeTyping}
            correctOrder={state.correctOrder} correctPairs={state.correctPairs}
            correctBlanks={state.correctBlanks} correctHotspots={state.correctHotspots}
            correctCategories={state.correctCategories} correctClassifyItems={state.correctClassifyItems}
            isPoll={state.isPoll} isDraw={state.isDraw} drawings={state.drawings}
            leaderboard={state.leaderboard} teamLeaderboard={state.teamLeaderboard}
            teams={state.teams} teamMode={!!state.settings?.teamMode}
            onNext={nextQuestion} onEnd={endGame} isLast={state.question?.index + 1 >= state.question?.total} />
        )}
        {state.status === 'finished' && <FinalView leaderboard={state.leaderboard} teamLeaderboard={state.teamLeaderboard} teamMode={!!state.settings?.teamMode} />}
      </div>
    </Layout>
  );
}

function Lobby({ pin, quiz, settings, teams, participants, onStart, onKick, onRename, onAssignTeam }) {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverTeamId, setDragOverTeamId] = useState(null);
  const [selectedId, setSelectedId] = useState(null); // touch fallback: tap player, then tap a team

  const grouped = useMemo(() => {
    if (!settings?.teamMode) return null;
    const m = new Map(teams.map((t) => [t.id, []]));
    for (const p of participants) if (p.teamId && m.has(p.teamId)) m.get(p.teamId).push(p);
    return [...m.entries()].map(([tid, members]) => ({ team: teams.find((t) => t.id === tid), members }));
  }, [settings, teams, participants]);

  function dropOnTeam(teamId, participantId) {
    setDragOverTeamId(null); setDraggingId(null); setSelectedId(null);
    if (participantId) onAssignTeam?.(participantId, teamId);
  }

  const joinUrl = `${window.location.origin}/join?pin=${pin}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(joinUrl)}&bgcolor=ffffff&color=1e1b4b&margin=10`;

  return (
    <div className="space-y-6">
      <div className="card p-8">
        <div className="grid md:grid-cols-2 gap-6 items-center">
          <div className="text-center md:text-left">
            <p className="text-white/60 text-sm uppercase tracking-wider mb-2">Join with PIN</p>
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200 }}
              className="text-6xl sm:text-7xl font-extrabold tracking-widest text-brand-300 mb-2">{pin}</motion.div>
            <p className="text-white/50">at <span className="text-white">{window.location.host}/join</span></p>
            {quiz && <p className="mt-4 text-lg font-bold">{quiz.title} · {quiz.questionCount} questions{settings?.teamMode && ` · ${teams.length} teams`}</p>}
          </div>
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, delay: 0.1 }}
            className="flex flex-col items-center gap-2">
            <div className="bg-white p-3 rounded-xl shadow-2xl">
              <img src={qrSrc} alt="Scan to join" className="w-48 h-48 sm:w-56 sm:h-56" loading="lazy" />
            </div>
            <p className="text-xs text-white/50">📱 Scan to join</p>
          </motion.div>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{participants.length} player{participants.length === 1 ? '' : 's'} in the lobby</h2>
        <button onClick={onStart} disabled={participants.length === 0} className="btn-primary">Start game →</button>
      </div>
      {participants.length === 0 ? <div className="card p-12 text-center text-white/50">Waiting for players to join…</div> :
        grouped ? (
          <>
            <p className="text-xs text-white/40 -mt-3">
              🖐️ Drag a player onto another team to move them — or tap a player, then tap their new team.
              {selectedId && <span className="ml-2 font-bold text-brand-300">Now tap the team for {participants.find((p) => p.id === selectedId)?.nickname}…</span>}
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              {grouped.map(({ team, members }) => {
                const isDropTarget = dragOverTeamId === team.id;
                return (
                  <div key={team.id}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverTeamId !== team.id) setDragOverTeamId(team.id); }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverTeamId(null); }}
                    onDrop={(e) => { e.preventDefault(); dropOnTeam(team.id, e.dataTransfer.getData('text/plain') || draggingId); }}
                    onClick={() => { if (selectedId) dropOnTeam(team.id, selectedId); }}
                    className={`card p-4 transition ${isDropTarget ? 'ring-2 ring-white/80 scale-[1.01]' : selectedId ? 'cursor-pointer hover:ring-2 hover:ring-white/40' : ''}`}
                    style={isDropTarget ? { background: `${team.color}18` } : undefined}>
                    <div className="flex items-center justify-between mb-3 pb-2 border-b" style={{ borderColor: `${team.color}40` }}>
                      <h3 className="font-bold flex items-center gap-2"><span className="w-4 h-4 rounded" style={{ background: team.color }} />{team.name}</h3>
                      <span className="text-xs text-white/50">{members.length} player{members.length === 1 ? '' : 's'}</span>
                    </div>
                    {members.length === 0 ? (
                      <p className={`text-xs italic rounded-lg p-3 border-2 border-dashed transition ${isDropTarget ? 'border-white/50 text-white/70' : 'border-transparent text-white/40'}`}>
                        {isDropTarget ? 'Drop here!' : 'Waiting… drop players here'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        <AnimatePresence>
                          {members.map((p) => (
                            <motion.div key={p.id} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}>
                              <div draggable
                                onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; setDraggingId(p.id); setSelectedId(null); }}
                                onDragEnd={() => { setDraggingId(null); setDragOverTeamId(null); }}
                                onClick={(e) => { e.stopPropagation(); setSelectedId((cur) => (cur === p.id ? null : p.id)); }}
                                className={`text-center group relative rounded-xl p-1 cursor-grab active:cursor-grabbing transition ${draggingId === p.id ? 'opacity-30' : ''} ${selectedId === p.id ? 'ring-2 ring-brand-400 bg-brand-500/15' : 'hover:bg-white/5'}`}>
                                <Avatar seed={p.avatarSeed} avatarId={p.avatarId} size={40} className="mx-auto pointer-events-none" />
                                <p className="mt-1 text-xs font-semibold truncate pointer-events-none">{p.nickname}</p>
                                <div className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition flex gap-1">
                                  <button onClick={(e) => { e.stopPropagation(); onRename(p.id, p.nickname); }} className="text-xs text-white/60 hover:text-white" title="Rename">✏️</button>
                                  <button onClick={(e) => { e.stopPropagation(); onKick(p.id); }} className="text-xs text-red-300" title="Kick">×</button>
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            <AnimatePresence>
              {participants.map((p) => (
                <motion.div key={p.id} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
                  className="card p-4 text-center group relative">
                  <Avatar seed={p.avatarSeed} avatarId={p.avatarId} size={56} className="mx-auto" />
                  <p className="mt-2 font-semibold truncate">{p.nickname}</p>
                  <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition flex gap-1">
                    <button onClick={() => onRename(p.id, p.nickname)} className="text-xs text-white/60 hover:text-white" title="Rename">✏️</button>
                    <button onClick={() => onKick(p.id)} className="text-xs text-red-300" title="Kick">×</button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
    </div>
  );
}

function QuestionMedia({ q }) {
  return (
    <>
      {q.imageUrl && q.type !== 'hotspot' && (
        <div className="mb-4 rounded-xl overflow-hidden bg-ink-800/60 max-h-72 flex items-center justify-center">
          <img src={q.imageUrl} alt="" className="max-h-72 object-contain" onError={(e) => (e.target.parentElement.style.display = 'none')} />
        </div>
      )}
      {q.audioUrl && <audio src={q.audioUrl} controls autoPlay className="w-full mb-4" />}
      {q.videoUrl && <video src={q.videoUrl} controls autoPlay muted className="w-full max-h-72 mb-4 rounded-xl" />}
    </>
  );
}

// ============ QUESTION PHASE (answer-free — nothing here reveals the answer) ============
function QuestionView({ question, startedAt, now, answeredCount, totalParticipants, onReveal }) {
  if (!question) return null;
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const remaining = Math.max(0, question.timeLimitSec - elapsed);
  const pct = Math.max(0, Math.min(1, remaining / question.timeLimitSec));
  const urgent = remaining <= 5;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-white/60">
        <div className="flex items-center gap-2">
          <span>Question {question.index + 1} of {question.total} · <span className="capitalize">{labelForType(question.type)}</span></span>
          {question.multiplier > 1 && (
            <span className={`px-3 py-1 rounded-full font-bold text-white text-xs ${
              question.multiplier === 2 ? 'bg-yellow-500/30 text-yellow-300 border border-yellow-400/50' :
              question.multiplier === 3 ? 'bg-purple-500/30 text-purple-300 border border-purple-400/50' :
              'bg-orange-500/30 text-orange-300 border border-orange-400/50'
            }`}>
              {question.multiplier}X POINTS
            </span>
          )}
        </div>
        <span>{answeredCount} / {totalParticipants} answered</span>
      </div>
      <div className="card p-8">
        <QuestionMedia q={question} />
        <h2 className="text-3xl sm:text-4xl font-extrabold text-center mb-6">{question.prompt}</h2>
        <div className="h-3 bg-white/5 rounded-full overflow-hidden mb-6">
          <motion.div className={`h-full ${urgent ? 'bg-gradient-to-r from-red-400 to-red-600' : 'bg-gradient-to-r from-brand-400 to-brand-600'}`}
            animate={{ width: `${pct * 100}%` }} transition={{ ease: 'linear', duration: 0.15 }} />
        </div>
        <motion.div key={Math.ceil(remaining)} initial={{ scale: 1.4, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }}
          className={`text-center text-6xl font-extrabold mb-6 ${urgent ? 'text-red-400' : ''}`}>{Math.ceil(remaining)}</motion.div>

        {question.type === 'typing' && (
          <div className="bg-ink-700/60 rounded-xl p-6 text-center"><p className="text-white/50">⌨️ Players are typing their answers…</p></div>
        )}
        {question.type === 'draw' && (
          <div className="bg-ink-700/60 rounded-xl p-8 text-center">
            <div className="text-6xl mb-3">🎨</div>
            <p className="text-white/60">Players are drawing…</p>
            <p className="text-xs text-white/40 mt-1">Drawings appear here at reveal.</p>
          </div>
        )}
        {['mcq', 'truefalse', 'multi', 'poll'].includes(question.type) && (
          <div className="grid sm:grid-cols-2 gap-3">
            {question.choices.map((c, idx) => (
              <div key={c.id} className={`choice-${idx} rounded-xl p-5 text-white font-bold flex items-center gap-3`}>
                <span className="w-7 h-7 rounded-md bg-white/25 grid place-items-center text-sm">{String.fromCharCode(65 + idx)}</span>
                <span className="text-xl">{c.text}</span>
              </div>
            ))}
          </div>
        )}
        {question.type === 'ordering' && (
          <div>
            <p className="text-white/40 text-sm mb-2 text-center">Players are putting these in order:</p>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {question.items.map((it) => (
                <span key={it.id} className="px-4 py-2 rounded-lg bg-white/5 font-semibold">{it.text}{it.subtitle && <span className="text-white/40 text-xs ml-1">({it.subtitle})</span>}</span>
              ))}
            </div>
          </div>
        )}
        {question.type === 'match' && (
          <div className="grid grid-cols-2 gap-3 max-w-xl mx-auto">
            <div className="space-y-2">{question.lefts.map((l) => <div key={l.id} className="p-3 rounded-lg bg-white/5 font-semibold text-center">{l.text}</div>)}</div>
            <div className="space-y-2">{question.rights.map((r) => <div key={r.id} className="p-3 rounded-lg bg-white/5 font-semibold text-center">{r.text}</div>)}</div>
          </div>
        )}
        {question.type === 'fillblank' && (
          <div className="bg-ink-700/60 rounded-xl p-6 text-center text-xl font-semibold">
            {question.prompt.split(/_{3,}/g).map((seg, i, arr) => (
              <span key={i}>{seg}{i < arr.length - 1 && <span className="inline-block mx-1 px-6 py-1 rounded bg-brand-500/30 border-b-2 border-brand-400">?</span>}</span>
            ))}
          </div>
        )}
        {question.type === 'hotspot' && (
          <div className="text-center">
            <p className="text-white/40 text-sm mb-2">Players are tapping the image…</p>
            <img src={question.imageUrl} alt="" className="max-h-96 object-contain rounded-xl mx-auto" />
          </div>
        )}
        {question.type === 'classify' && (
          <div>
            <div className="flex flex-wrap justify-center gap-2 mb-4">
              {question.classifyItems.map((it) => <span key={it.id} className="px-3 py-1.5 rounded-lg bg-white/10 font-semibold text-sm">{it.text}</span>)}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {question.categories.map((cat) => (
                <div key={cat.id} className="card p-3 bg-white/5 min-h-[80px]"><h4 className="font-bold text-brand-300">{cat.name}</h4></div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex justify-end"><button onClick={onReveal} className="btn-secondary">Reveal now</button></div>
    </div>
  );
}

function StrokesSvg({ strokes, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className={className} style={{ background: '#0f172a' }}>
      {(strokes || []).map((s, idx) => {
        const pts = (s.points || []).map((p) => { const [x, y] = Array.isArray(p) ? p : [p?.x ?? 0, p?.y ?? 0]; return `${x.toFixed(2)},${y.toFixed(2)}`; }).join(' ');
        if (!pts) return null;
        return <polyline key={idx} points={pts} stroke={s.color || '#ffffff'} strokeWidth={(s.size || 3) * 0.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      })}
    </svg>
  );
}

function AnswerAvatars({ list = [], max = 10 }) {
  if (!list.length) return null;
  const shown = list.slice(0, max);
  const extra = list.length - shown.length;
  return (
    <div className="flex items-center mt-2 flex-wrap gap-y-1">
      {shown.map((a, i) => (
        <motion.div key={i} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3 + i * 0.04, type: 'spring', stiffness: 400 }}
          title={a.nickname} className="-ml-1 first:ml-0 ring-2 ring-ink-800 rounded-full">
          <Avatar seed={a.avatarSeed} size={26} />
        </motion.div>
      ))}
      {extra > 0 && <span className="ml-2 text-xs text-white/60 font-semibold">+{extra}</span>}
    </div>
  );
}

// ============ REVEAL PHASE (answers now allowed) ============
function RevealView({ revealKey, question, breakdown, answerers, fastest, correctChoiceIds, acceptedAnswers, correctTexts, onGradeTyping, correctOrder, correctPairs, correctBlanks, correctHotspots, correctCategories, correctClassifyItems, isPoll, isDraw, drawings, leaderboard, teamLeaderboard, teams, teamMode, onNext, onEnd, isLast }) {
  if (!question) return null;
  return (
    <div className="space-y-4">
      <Confetti key={`cf-${revealKey}`} count={36} run={!isPoll} />

      {/* Controls pinned on top (and sticky) so the host never scrolls to advance */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="sticky top-2 z-30 card px-4 py-3 flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-white/60 truncate">
          Question {question.index + 1} / {question.total} · Results
        </span>
        <div className="flex gap-2 shrink-0">
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
            onClick={onEnd} className="btn-ghost text-red-300 hover:text-red-200">End game</motion.button>
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
            onClick={onNext} className="btn-primary">{isLast ? 'See final results' : 'Next question →'}</motion.button>
        </div>
      </motion.div>
      {fastest && (
        <motion.div initial={{ opacity: 0, y: -12, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.35, type: 'spring', stiffness: 420, damping: 18 }}
          className="flex items-center justify-center gap-2 text-sm">
          <span className="px-3 py-1.5 rounded-full bg-yellow-400/15 border border-yellow-400/40 text-yellow-200 font-bold flex items-center gap-2">
            ⚡ Fastest: <Avatar seed={fastest.avatarSeed} size={20} /> {fastest.nickname}
            <span className="text-yellow-300/70">{(fastest.responseMs / 1000).toFixed(2)}s</span>
          </span>
        </motion.div>
      )}
      {question.roundType === 'mystery' && question.multiplier > 1 && (
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 300 }}
          className="flex items-center justify-center">
          <div className={`px-6 py-4 rounded-xl border-2 text-center font-bold text-lg ${
            question.multiplier === 2 ? 'bg-yellow-500/20 border-yellow-400 text-yellow-300' :
            question.multiplier === 3 ? 'bg-purple-500/20 border-purple-400 text-purple-300' :
            'bg-red-500/20 border-red-400 text-red-300'
          }`}>
            🎲 Mystery Multiplier Revealed:
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="text-4xl mt-2">
              {question.multiplier}X POINTS!
            </motion.div>
          </div>
        </motion.div>
      )}
      <motion.div className="card p-8" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 26 }}>
        <QuestionMedia q={question} />
        <h2 className="text-2xl sm:text-3xl font-extrabold text-center mb-6">{question.prompt}</h2>

        {question.type === 'typing' && <TypingReveal breakdown={breakdown} acceptedAnswers={acceptedAnswers} correctTexts={correctTexts} onGrade={onGradeTyping} />}
        {['mcq', 'truefalse', 'multi'].includes(question.type) && <ChoiceReveal question={question} breakdown={breakdown} answerers={answerers} correctChoiceIds={correctChoiceIds} />}
        {question.type === 'poll' && <PollReveal question={question} breakdown={breakdown} answerers={answerers} />}
        {question.type === 'ordering' && <OrderingReveal correctOrder={correctOrder} breakdown={breakdown} />}
        {question.type === 'match' && <MatchReveal correctPairs={correctPairs} breakdown={breakdown} />}
        {question.type === 'fillblank' && <FillBlankReveal correctBlanks={correctBlanks} breakdown={breakdown} />}
        {question.type === 'hotspot' && <HotspotReveal question={question} correctHotspots={correctHotspots} breakdown={breakdown} />}
        {question.type === 'classify' && <ClassifyReveal correctCategories={correctCategories} correctClassifyItems={correctClassifyItems} breakdown={breakdown} />}
        {question.type === 'draw' && <DrawReveal drawings={drawings} breakdown={breakdown} teams={teams} />}
      </motion.div>

      {/* Side by side in team mode so both boards stay visible on the big screen */}
      <div className={teamMode && teamLeaderboard.length > 0 ? 'grid md:grid-cols-2 gap-4 items-start' : ''}>
        {teamMode && teamLeaderboard.length > 0 && (
          <motion.div initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.15 }} className="card p-6">
            <h3 className="font-bold mb-3">Team standings</h3>
            <FairScoringNote teamLeaderboard={teamLeaderboard} />
            <motion.div layout className="space-y-2">
              {teamLeaderboard.map((t, idx) => (
                <motion.div key={t.id} layout
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32, delay: 0.25 + idx * 0.07 }}
                  className={`flex items-center gap-3 p-3 rounded-lg ${idx === 0 ? 'bg-gradient-to-r from-white/10 to-transparent ring-1 ring-white/15' : 'bg-white/5'}`}>
                  <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                  <span className="w-4 h-4 rounded" style={{ background: t.color }} />
                  <span className="flex-1 font-semibold">{idx === 0 && '👑 '}{t.name}</span>
                  <span className="text-xs text-white/40">{t.members} player{t.members === 1 ? '' : 's'}</span>
                  <CountUp value={t.score} className="font-bold tabular-nums text-lg" />
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        )}

        <motion.div initial={teamMode && teamLeaderboard.length > 0 ? { opacity: 0, x: 28 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.2 }} className="card p-6">
          <h3 className="font-bold mb-3">{teamMode ? 'Top individuals' : 'Leaderboard'}</h3>
          {leaderboard.length === 0 ? <p className="text-white/50 text-sm">No scores yet.</p> : (
            <motion.ol layout className="space-y-2">
              <AnimatePresence>
                {leaderboard.slice(0, 10).map((p, idx) => {
                  const team = teams.find((t) => t.id === p.teamId);
                  const isFirst = idx === 0;
                  return (
                    <motion.li key={p.id} layout initial={{ opacity: 0, x: -20, scale: 0.95 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 40, delay: idx * 0.08 }}
                      className={`flex items-center gap-3 p-2 rounded-lg ${
                        isFirst ? 'bg-gradient-to-r from-yellow-500/20 to-orange-500/20 border border-yellow-400/30' : 'bg-white/5'
                      }`}
                      whileHover={{ scale: 1.02 }}>
                      <motion.span layout className="w-6 text-center font-bold text-white/60">{idx + 1}</motion.span>
                      <Avatar seed={p.avatarSeed} size={32} />
                      <span className="flex-1 font-semibold truncate">
                        {isFirst && <motion.span title="MVP" animate={{ rotate: [0, -5, 5, 0] }} transition={{ repeat: Infinity, duration: 2 }}>👑</motion.span>} {p.nickname}
                        {team && <span className="ml-2 text-xs px-1.5 py-0.5 rounded" style={{ background: team.color + '30', color: team.color }}>{team.name}</span>}
                      </span>
                      {p.streak > 1 && <motion.span animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.5 }} className="text-xs text-orange-300">🔥 {p.streak}</motion.span>}
                      <CountUp value={p.score} className="font-bold tabular-nums" />
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ol>
          )}
        </motion.div>
      </div>

    </div>
  );
}

function ChoiceReveal({ question, breakdown, answerers, correctChoiceIds }) {
  const maxCount = Math.max(1, ...Object.values(breakdown || {}).filter((v) => typeof v === 'number'));
  return (
    <motion.div className="grid sm:grid-cols-2 gap-3" variants={revealContainer} initial="hidden" animate="show">
      {question.choices.map((c, idx) => {
        const count = breakdown?.[c.id] || 0;
        const isCorrect = correctChoiceIds.includes(c.id);
        const who = answerers?.[c.id] || [];
        return (
          <motion.div key={c.id} variants={revealItem}
            animate={isCorrect ? { scale: [1, 1.04, 1], transition: { delay: 0.35, duration: 0.5 } } : {}}
            className={`choice-${idx} rounded-xl p-4 text-white font-bold transition ${!isCorrect ? 'opacity-40' : 'ring-4 ring-emerald-300 shadow-xl'}`}>
            <div className="flex items-center justify-between">
              <span className="text-lg flex items-center gap-2">{isCorrect && <span>✓</span>}{c.text}</span>
              <span className="text-xl tabular-nums">{count}</span>
            </div>
            <div className="h-2 bg-black/30 rounded-full mt-2 overflow-hidden">
              <motion.div className="h-full bg-white/80" initial={{ width: 0 }} animate={{ width: `${(count / maxCount) * 100}%` }} transition={{ delay: 0.3, duration: 0.6 }} />
            </div>
            <AnswerAvatars list={who} />
          </motion.div>
        );
      })}
    </motion.div>
  );
}

function PollReveal({ question, breakdown, answerers }) {
  const total = Object.values(breakdown || {}).filter((v) => typeof v === 'number').reduce((a, b) => a + b, 0) || 1;
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">📊 Poll results — no right or wrong!</p>
      <motion.div className="space-y-2 max-w-xl mx-auto" variants={revealContainer} initial="hidden" animate="show">
        {question.choices.map((c, idx) => {
          const count = breakdown?.[c.id] || 0;
          const pct = Math.round((count / total) * 100);
          return (
            <motion.div key={c.id} variants={revealItem} className={`choice-${idx} rounded-xl p-4 text-white font-bold`}>
              <div className="flex justify-between mb-1"><span>{c.text}</span><span>{count} · {pct}%</span></div>
              <div className="h-2 bg-black/30 rounded-full overflow-hidden"><motion.div className="h-full bg-white/80" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ delay: 0.2, duration: 0.6 }} /></div>
              <AnswerAvatars list={answerers?.[c.id] || []} />
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}

function TypingReveal({ breakdown, acceptedAnswers, correctTexts = [], onGrade }) {
  const top = breakdown?.typed || [];
  const correctSet = new Set(correctTexts);
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-2">Accepted: <span className="text-emerald-300 font-semibold">{(acceptedAnswers || []).join(' · ')}</span></p>
      <p className="text-center text-xs text-white/40 mb-3">Tap ✓ / ✗ to grade any answer manually — scores update live.</p>
      {top.length === 0 ? <p className="text-center text-white/40">No answers submitted.</p> : (
        <motion.div className="space-y-2 max-w-lg mx-auto" variants={revealContainer} initial="hidden" animate="show">
          {top.map((row) => {
            const isCorrect = correctSet.has(row.text);
            return (
              <motion.div key={row.text} variants={revealItem}
                className={`px-3 py-2 rounded-lg flex items-center gap-3 ${isCorrect ? 'bg-emerald-500/20 ring-1 ring-emerald-400/40' : 'bg-red-500/10 ring-1 ring-red-400/20'}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold truncate">{isCorrect ? '✓ ' : ''}{row.text}</span>
                    <span className="text-white/60 text-sm ml-2">{row.count}</span>
                  </div>
                  <AnswerAvatars list={row.avatars || []} max={8} />
                </div>
                {onGrade && (
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => onGrade(row.text, true)}
                      className={`w-9 h-9 rounded-lg grid place-items-center font-bold transition ${isCorrect ? 'bg-emerald-500 text-white' : 'bg-white/10 text-emerald-300 hover:bg-emerald-500/30'}`}
                      title="Mark correct">✓</button>
                    <button onClick={() => onGrade(row.text, false)}
                      className={`w-9 h-9 rounded-lg grid place-items-center font-bold transition ${!isCorrect ? 'bg-red-500 text-white' : 'bg-white/10 text-red-300 hover:bg-red-500/30'}`}
                      title="Mark wrong">✗</button>
                  </div>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}

function PartialStats({ breakdown }) {
  const stats = breakdown?.partial || { perfectCount: 0, averagePartial: 0, submittedCount: 0 };
  return (
    <div className="grid grid-cols-3 gap-3 max-w-md mx-auto text-center">
      <Stat label="Submitted" value={stats.submittedCount} />
      <Stat label="Perfect" value={stats.perfectCount} />
      <Stat label="Avg accuracy" value={`${Math.round((stats.averagePartial || 0) * 100)}%`} />
    </div>
  );
}

function OrderingReveal({ correctOrder, breakdown }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">Correct order:</p>
      <motion.div className="space-y-2 max-w-md mx-auto mb-4" variants={revealContainer} initial="hidden" animate="show">
        {correctOrder.map((it, idx) => (
          <motion.div key={it.id} variants={revealItem} className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/20 ring-1 ring-emerald-400/40">
            <span className="font-bold text-emerald-300 w-6">{idx + 1}.</span>
            <div className="flex-1"><div className="font-semibold">{it.text}</div>{it.subtitle && <div className="text-xs text-emerald-200/70 mt-0.5">{it.subtitle}</div>}</div>
          </motion.div>
        ))}
      </motion.div>
      <PartialStats breakdown={breakdown} />
    </div>
  );
}

function MatchReveal({ correctPairs, breakdown }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">Correct pairs:</p>
      <motion.div className="space-y-2 max-w-xl mx-auto mb-4" variants={revealContainer} initial="hidden" animate="show">
        {correctPairs.map((p) => (
          <motion.div key={p.id} variants={revealItem} className="grid grid-cols-[1fr_auto_1fr] gap-3 items-center p-3 rounded-lg bg-emerald-500/20 ring-1 ring-emerald-400/40">
            <span className="font-semibold text-right">{p.left}</span><span className="text-emerald-300">↔</span><span className="font-semibold">{p.right}</span>
          </motion.div>
        ))}
      </motion.div>
      <PartialStats breakdown={breakdown} />
    </div>
  );
}

function FillBlankReveal({ correctBlanks, breakdown }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">Accepted answers per blank:</p>
      <div className="space-y-2 max-w-md mx-auto mb-4">
        {correctBlanks.map((b, idx) => (
          <div key={b.id} className="flex items-baseline gap-3 p-3 rounded-lg bg-emerald-500/20 ring-1 ring-emerald-400/40">
            <span className="font-bold text-emerald-300">#{idx + 1}</span>
            <span className="font-semibold">{(b.acceptedAnswers || []).join(' · ')}</span>
          </div>
        ))}
      </div>
      <PartialStats breakdown={breakdown} />
    </div>
  );
}

function HotspotReveal({ question, correctHotspots, breakdown }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">Correct region{correctHotspots.length === 1 ? '' : 's'}:</p>
      <div className="relative inline-block max-w-full mx-auto mb-4">
        <img src={question.imageUrl} alt="" className="max-h-96 object-contain rounded-xl" />
        {correctHotspots.map((h, idx) => (
          <motion.div key={h.id} initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 + idx * 0.1 }}
            className="absolute border-4 border-emerald-400 bg-emerald-400/30 flex items-start justify-end p-1"
            style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }}>
            <span className="text-xs bg-emerald-500 text-black font-bold px-1.5 rounded">{idx + 1}{h.label ? ` ${h.label}` : ''}</span>
          </motion.div>
        ))}
      </div>
      <PartialStats breakdown={breakdown} />
    </div>
  );
}

function ClassifyReveal({ correctCategories, correctClassifyItems, breakdown }) {
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-3">Correct classification:</p>
      <motion.div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4" variants={revealContainer} initial="hidden" animate="show">
        {correctCategories.map((cat) => (
          <motion.div key={cat.id} variants={revealItem} className="card p-3 bg-emerald-500/10 ring-1 ring-emerald-400/40">
            <h4 className="font-bold mb-2 text-emerald-300">{cat.name}</h4>
            <div className="space-y-1">
              {correctClassifyItems.filter((it) => it.categoryId === cat.id).map((it) => (
                <div key={it.id} className="text-sm p-1.5 rounded bg-white/5">{it.text}</div>
              ))}
            </div>
          </motion.div>
        ))}
      </motion.div>
      <PartialStats breakdown={breakdown} />
    </div>
  );
}

function DrawReveal({ drawings, breakdown, teams }) {
  const submitted = breakdown?.draw?.submittedCount ?? drawings?.length ?? 0;
  const total = breakdown?.draw?.totalParticipants ?? submitted;
  if (!drawings || drawings.length === 0) return <p className="text-center text-white/50 py-8">No drawings submitted yet.</p>;
  return (
    <div>
      <p className="text-center text-sm text-white/60 mb-4">🎨 {submitted} of {total} players submitted</p>
      <motion.div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto pr-1" variants={revealContainer} initial="hidden" animate="show">
        {drawings.map((d) => {
          const team = teams?.find((t) => t.id === d.teamId);
          return (
            <motion.div key={d.participantId} variants={revealItem} className="rounded-xl overflow-hidden bg-ink-800/70 ring-1 ring-white/10">
              <div className="flex items-center gap-2 p-2 bg-ink-700/60">
                <Avatar seed={d.avatarSeed} size={24} />
                <span className="text-xs font-semibold truncate flex-1">{d.nickname}</span>
                {team && <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: team.color + '40', color: team.color }}>{team.name}</span>}
              </div>
              <div className="aspect-[4/3]"><StrokesSvg strokes={d.strokes} className="w-full h-full block" /></div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}

function Stat({ label, value }) {
  return <div className="bg-white/5 rounded-xl p-3"><div className="text-2xl font-extrabold">{value}</div><div className="text-xs text-white/60">{label}</div></div>;
}

// Shown when team sizes differ: totals are normalized (avg per player × smallest team size).
function FairScoringNote({ teamLeaderboard }) {
  const sizes = new Set(teamLeaderboard.filter((t) => t.members > 0).map((t) => t.members));
  if (sizes.size <= 1) return null;
  const minSize = Math.min(...sizes);
  return (
    <p className="text-xs text-white/40 mb-3">
      ⚖️ Uneven teams — each team scores its per-player average × {minSize} (smallest team), so extra members don't add an advantage.
    </p>
  );
}

function FinalView({ leaderboard, teamLeaderboard, teamMode }) {
  if (teamMode && teamLeaderboard.length > 0) return <FinalTeams teamLeaderboard={teamLeaderboard} leaderboard={leaderboard} />;
  const top3 = leaderboard.slice(0, 3);
  return (
    <div className="space-y-6">
      <Confetti count={120} run />
      <motion.h1 initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 180 }}
        className="text-4xl font-extrabold text-center">
        {top3[0] ? <>🏆 <span className="text-yellow-300">{top3[0].nickname}</span> Wins!</> : '🏁 Game Over!'}
      </motion.h1>
      {top3.length > 0 && (
        <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto items-end">
          {[1, 0, 2].map((rank, i) => {
            const p = top3[rank];
            if (!p) return <div key={rank} />;
            const heights = { 0: 'h-44', 1: 'h-32', 2: 'h-24' };
            const colors = { 0: 'bg-yellow-500', 1: 'bg-slate-300', 2: 'bg-orange-400' };
            const medals = { 0: '🥇', 1: '🥈', 2: '🥉' };
            return (
              <motion.div key={rank} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.2, type: 'spring' }} className="text-center">
                <Avatar seed={p.avatarSeed} size={56} className="mx-auto mb-2" />
                <p className="font-bold truncate">{p.nickname}</p>
                <p className="text-sm text-white/60 mb-2"><CountUp value={p.score} /> pts</p>
                <motion.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
                  transition={{ delay: 0.5 + i * 0.2, type: 'spring', stiffness: 210, damping: 20 }} style={{ originY: 1 }}
                  className={`${heights[rank]} ${colors[rank]} rounded-t-lg flex items-center justify-center text-4xl text-black/70`}>
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.75 + i * 0.2, type: 'spring', stiffness: 400, damping: 14 }}>{medals[rank]}</motion.span>
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      )}
      {leaderboard.length > 3 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.9 }} className="card p-6 max-w-2xl mx-auto">
          <h3 className="font-bold mb-3">Full leaderboard</h3>
          <ol className="space-y-2">
            {leaderboard.map((p, idx) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32, delay: 1 + Math.min(idx, 12) * 0.05 }}
                className="flex items-center gap-3 p-2 rounded-lg bg-white/5">
                <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                <Avatar seed={p.avatarSeed} size={32} />
                <span className="flex-1 font-semibold truncate">{p.nickname}</span>
                <span className="font-bold tabular-nums">{p.score.toLocaleString()}</span>
              </motion.li>
            ))}
          </ol>
        </motion.div>
      )}
      <div className="text-center"><a href="/dashboard" className="btn-primary">Back to dashboard</a></div>
    </div>
  );
}

function FinalTeams({ teamLeaderboard, leaderboard }) {
  const winning = teamLeaderboard[0];
  return (
    <div className="space-y-6">
      <Confetti count={120} run />
      <motion.h1 initial={{ scale: 0.5, opacity: 0, y: -24 }} animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16 }}
        className="text-4xl font-extrabold text-center">
        {winning ? <>🏆 Team <span style={{ color: winning.color }}>{winning.name}</span> Wins!</> : '🏁 Game Over!'}
      </motion.h1>
      {winning && (
        <motion.div initial={{ scale: 0.7, opacity: 0, y: 24 }} animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 230, damping: 16, delay: 0.15 }}
          className="card p-8 text-center max-w-2xl mx-auto" style={{ background: `linear-gradient(135deg, ${winning.color}40, transparent)`, borderColor: winning.color }}>
          <p className="text-sm text-white/60 uppercase tracking-wider">Winning team</p>
          <motion.h2 initial={{ scale: 0.6 }} animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.35 }}
            className="text-5xl font-extrabold mt-2" style={{ color: winning.color }}>{winning.name}</motion.h2>
          <p className="text-3xl font-bold mt-2"><CountUp value={winning.score} /> pts</p>
        </motion.div>
      )}
      {/* Side by side so both boards stay visible on the projected screen */}
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <motion.div initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.4 }} className="card p-6">
          <h3 className="font-bold mb-3">Team standings</h3>
          <FairScoringNote teamLeaderboard={teamLeaderboard} />
          <div className="space-y-2">
            {teamLeaderboard.map((t, idx) => (
              <motion.div key={t.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32, delay: 0.5 + idx * 0.08 }}
                className={`flex items-center gap-3 p-3 rounded-lg ${idx === 0 ? 'bg-gradient-to-r from-yellow-500/15 to-transparent ring-1 ring-yellow-400/25' : 'bg-white/5'}`}>
                <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                <span className="w-4 h-4 rounded" style={{ background: t.color }} />
                <span className="flex-1 font-semibold">{idx === 0 && '👑 '}{t.name}</span>
                <span className="text-xs text-white/40">{t.members} player{t.members === 1 ? '' : 's'}</span>
                <span className="font-bold tabular-nums text-lg">{t.score.toLocaleString()}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
        {leaderboard.length > 0 && (
          <motion.div initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.45 }} className="card p-6">
            <h3 className="font-bold mb-3">Top individuals</h3>
            <ol className="space-y-2">
              {leaderboard.slice(0, 10).map((p, idx) => (
                <motion.li key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32, delay: 0.55 + idx * 0.06 }}
                  className={`flex items-center gap-3 p-2 rounded-lg ${idx === 0 ? 'bg-gradient-to-r from-yellow-500/15 to-transparent ring-1 ring-yellow-400/25' : 'bg-white/5'}`}>
                  <span className="w-6 text-center font-bold text-white/60">{idx + 1}</span>
                  <Avatar seed={p.avatarSeed} size={32} />
                  <span className="flex-1 font-semibold truncate">{idx === 0 && '👑 '}{p.nickname}</span>
                  <span className="font-bold tabular-nums">{p.score.toLocaleString()}</span>
                </motion.li>
              ))}
            </ol>
          </motion.div>
        )}
      </div>
      <div className="text-center"><a href="/dashboard" className="btn-primary">Back to dashboard</a></div>
    </div>
  );
}

function labelForType(type) {
  return ({
    mcq: 'Multiple Choice', truefalse: 'True/False', multi: 'Multi-Select',
    typing: 'Type Answer', poll: 'Poll', ordering: 'Ordering', match: 'Match Pairs',
    fillblank: 'Fill in Blank', hotspot: 'Hotspot', classify: 'Classify', draw: 'Drawing',
  })[type] || type;
}
