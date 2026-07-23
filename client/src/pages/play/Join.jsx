import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Layout } from '../../components/Layout.jsx';
import { Avatar } from '../../components/Avatar.jsx';
import { api } from '../../lib/api.js';
import { useAuthStore } from '../../store/auth.js';
import { connectSocket } from '../../lib/socket.js';
import { sound } from '../../lib/sound.js';
import { AVATARS, RARITY, rarityOf, randomAvatarId, randomNickname, checkNickname } from '../../lib/avatars.js';

export function Join() {
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState('pin'); // pin | nickname | avatar | team
  const [pin, setPin] = useState(searchParams.get('pin') || '');
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState(() => randomAvatarId());
  const [sessionInfo, setSessionInfo] = useState(null);
  const [taken, setTaken] = useState(new Set());
  const [teamId, setTeamId] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [rarityFilter, setRarityFilter] = useState('all');
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const socketRef = useRef(null);

  useEffect(() => { if (user) setNickname(user.displayName || user.username); }, [user]);

  useEffect(() => {
    if (pin.length === 6 && step === 'pin') validatePin(pin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live avatar locking + team counts: peek the lobby + subscribe to updates while choosing.
  useEffect(() => {
    if (step !== 'avatar' && step !== 'team') return undefined;
    const socket = connectSocket();
    socketRef.current = socket;
    const applyTaken = (list) => setTaken(new Set((list || []).filter(Boolean)));
    const onUpdate = ({ participants: ps }) => {
      setParticipants(ps || []);
      applyTaken((ps || []).map((p) => p.avatarId));
    };
    const peek = () => socket.emit('play:peek', { pin }, (res) => {
      if (!res?.ok) return;
      applyTaken(res.takenAvatars);
      setParticipants(res.participants || []);
    });
    if (socket.connected) peek(); else socket.once('connect', peek);
    socket.on('lobby:update', onUpdate);
    return () => socket.off('lobby:update', onUpdate);
  }, [step, pin]);

  // If our chosen avatar gets taken by someone else, auto-reroll.
  useEffect(() => {
    if (step === 'avatar' && taken.has(avatarId)) {
      setAvatarId(randomAvatarId([...taken]));
    }
  }, [taken, avatarId, step]);

  async function validatePin(p) {
    setError(''); setLoading(true);
    try {
      const { data } = await api.get(`/sessions/by-pin/${p}`);
      setSessionInfo(data.session);
      setStep('nickname');
    } catch (err) {
      setError(err.response?.data?.error || 'PIN not found');
    } finally { setLoading(false); }
  }

  function submitPin(e) { e.preventDefault(); if (pin.length === 6) validatePin(pin); }

  function submitNickname(e) {
    e.preventDefault();
    const c = checkNickname(nickname);
    if (!c.ok) return setError(c.reason);
    setError(''); setStep('avatar');
    sound.play('pop', { volume: 0.4 });
  }

  function pickAvatar(id) {
    if (taken.has(id)) return;
    setAvatarId(id);
    sound.play('pop', { volume: 0.35 });
  }

  const teamMode = !!sessionInfo?.settings?.teamMode;
  const teams = sessionInfo?.settings?.teams || [];

  function afterAvatar() {
    if (taken.has(avatarId)) { setError('That avatar was just taken — pick another'); return; }
    setError('');
    if (teamMode && teams.length > 0) { setStep('team'); sound.play('pop', { volume: 0.4 }); return; }
    join();
  }

  function join(chosenTeamId = teamId) {
    if (taken.has(avatarId)) { setError('That avatar was just taken — pick another'); return; }
    sound.play('lock', { volume: 0.5 });
    const teamParam = teamMode && chosenTeamId ? `&teamId=${encodeURIComponent(chosenTeamId)}` : '';
    navigate(`/play/${pin}?nickname=${encodeURIComponent(nickname.trim())}&avatarId=${encodeURIComponent(avatarId)}${teamParam}`);
  }

  const filtered = rarityFilter === 'all' ? AVATARS : AVATARS.filter((a) => a.rarity === rarityFilter);
  const myRarity = rarityOf(avatarId);

  return (
    <Layout>
      <div className="max-w-lg mx-auto px-4 py-12">
        <AnimatePresence mode="wait">
          {step === 'pin' && (
            <motion.div key="pin" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="card p-8">
              <h1 className="text-2xl font-extrabold mb-1">Enter game PIN</h1>
              <p className="text-sm text-white/60 mb-6">Ask your host for the 6-digit PIN.</p>
              <form onSubmit={submitPin} className="space-y-4">
                <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456" inputMode="numeric" autoFocus
                  className="input text-center text-3xl font-extrabold tracking-widest h-16" />
                {error && <p className="text-sm text-red-400">{error}</p>}
                <button disabled={loading || pin.length !== 6} className="btn-primary w-full">{loading ? 'Checking…' : 'Next'}</button>
              </form>
            </motion.div>
          )}

          {step === 'nickname' && sessionInfo && (
            <motion.div key="nick" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="card p-8">
              <p className="text-sm text-white/60 mb-1">Joining</p>
              <h1 className="text-2xl font-extrabold mb-6" style={{ color: sessionInfo.coverColor }}>{sessionInfo.quizTitle}</h1>
              <form onSubmit={submitNickname} className="space-y-4">
                <label className="label">Your nickname</label>
                <div className="flex gap-2">
                  <input className="input text-lg" value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 20))} maxLength={20} autoFocus={!nickname} />
                  <button type="button" onClick={() => { setNickname(randomNickname()); sound.play('pop', { volume: 0.3 }); }} className="btn-secondary px-3" title="Random name">🎲</button>
                </div>
                {error && <p className="text-sm text-red-400">{error}</p>}
                <button className="btn-primary w-full">Choose avatar →</button>
                <button type="button" onClick={() => setStep('pin')} className="btn-ghost w-full">Change PIN</button>
              </form>
            </motion.div>
          )}

          {step === 'avatar' && (
            <motion.div key="avatar" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-4">
              {/* Preview identity card */}
              <motion.div layout className="card p-5 flex items-center gap-4"
                style={{ borderColor: RARITY[myRarity].color, boxShadow: RARITY[myRarity].glow }}>
                <Avatar avatarId={avatarId} size={72} />
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-extrabold truncate">{nickname}</p>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full inline-block mt-1"
                    style={{ background: RARITY[myRarity].color + '22', color: RARITY[myRarity].color }}>
                    {RARITY[myRarity].label}
                  </span>
                </div>
                <button onClick={() => { setAvatarId(randomAvatarId([...taken])); sound.play('pop', { volume: 0.35 }); }} className="btn-secondary px-3" title="Random avatar">🎲</button>
              </motion.div>

              {/* Rarity filter */}
              <div className="flex gap-1.5 flex-wrap justify-center">
                {['all', 'common', 'rare', 'epic', 'legendary', 'mythic'].map((r) => (
                  <button key={r} onClick={() => setRarityFilter(r)}
                    className={`text-xs px-2.5 py-1 rounded-full font-semibold transition ${rarityFilter === r ? 'bg-brand-500 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'}`}>
                    {r === 'all' ? 'All' : RARITY[r].label}
                  </button>
                ))}
              </div>

              {/* Avatar grid with real-time locking */}
              <div className="card p-3">
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-[42vh] overflow-y-auto pr-1">
                  {filtered.map((a) => {
                    const isTaken = taken.has(a.id) && a.id !== avatarId;
                    const selected = a.id === avatarId;
                    return (
                      <button key={a.id} onClick={() => pickAvatar(a.id)} disabled={isTaken}
                        className={`relative grid place-items-center p-1 rounded-xl transition ${selected ? 'bg-brand-500/30 ring-2 ring-brand-400' : 'hover:bg-white/5'} ${isTaken ? 'opacity-30 cursor-not-allowed' : 'hover:scale-105'}`}>
                        <Avatar avatarId={a.id} size={44} />
                        {isTaken && <span className="absolute inset-0 grid place-items-center text-lg">🔒</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && <p className="text-sm text-red-400 text-center">{error}</p>}
              <div className="flex gap-2">
                <button onClick={() => setStep('nickname')} className="btn-ghost flex-1">Back</button>
                <button onClick={afterAvatar} className="btn-primary flex-[2]">{teamMode ? 'Choose team →' : 'Join game →'}</button>
              </div>
              <p className="text-xs text-white/40 text-center">🔒 = already taken by another player in this room</p>
              <p className="text-[10px] text-white/30 text-center">
                Avatars by <a href="https://www.flaticon.com/authors/maxicons" target="_blank" rel="noreferrer" className="underline hover:text-white/60">max.icons</a> — Flaticon
              </p>
            </motion.div>
          )}

          {step === 'team' && (
            <motion.div key="team" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="card p-8">
              <h1 className="text-2xl font-extrabold mb-1">Pick your team</h1>
              <p className="text-sm text-white/60 mb-6">Choose wisely — this will be your team for the whole game.</p>
              <div className="grid grid-cols-2 gap-3">
                {teams.map((t) => {
                  const count = participants.filter((p) => p.teamId === t.id).length;
                  const selected = teamId === t.id;
                  return (
                    <button key={t.id} onClick={() => { setTeamId(t.id); sound.play('pop', { volume: 0.35 }); }}
                      className={`p-4 rounded-2xl text-left transition ring-2 ${selected ? 'ring-white scale-[1.03]' : 'ring-transparent hover:ring-white/30'}`}
                      style={{ background: `${t.color}30` }}>
                      <span className="w-4 h-4 rounded inline-block mb-2" style={{ background: t.color }} />
                      <p className="font-extrabold" style={{ color: t.color }}>{t.name}</p>
                      <p className="text-xs text-white/60 mt-1">{count} player{count === 1 ? '' : 's'}</p>
                    </button>
                  );
                })}
              </div>
              {error && <p className="text-sm text-red-400 text-center mt-3">{error}</p>}
              <div className="flex gap-2 mt-5">
                <button onClick={() => setStep('avatar')} className="btn-ghost flex-1">Back</button>
                <button onClick={() => join()} disabled={!teamId} className="btn-primary flex-[2]">Join game →</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
