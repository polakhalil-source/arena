import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Avatar } from './Avatar.jsx';

const POWER_CARDS_FALLBACK = {
  extra_time: { name: 'Extra Time', icon: '⏰', desc: '+10s for everyone', color: '#06b6d4', targetType: 'self' },
  fifty_fifty: { name: '50/50', icon: '✂️', desc: 'Hide 2 wrong choices', color: '#a855f7', targetType: 'self' },
  shield: { name: 'Shield', icon: '🛡️', desc: 'Block next steal/freeze', color: '#10b981', targetType: 'self' },
  steal_points: { name: 'Heist', icon: '🥷', desc: 'Steal 200 from leader', color: '#ef4444', targetType: 'leader' },
  freeze: { name: 'Freeze', icon: '❄️', desc: 'Freeze a player 5s', color: '#3b82f6', targetType: 'pick' },
  double_or_nothing: { name: 'Double or Nothing', icon: '🎲', desc: '2x or 0 next answer', color: '#f59e0b', targetType: 'self' },
};

/**
 * PowerCardBar — shows player's power-up inventory + cooldown + activation handler.
 * Props:
 *   powerups: array of { id, type }
 *   defs: card definitions (from server) keyed by type
 *   participants: list of other players (for freeze target picker)
 *   onActivate: (cardId, targetId?) => void
 *   shields: number of active shields
 *   disabled: bool — disable activation (e.g. between questions)
 */
export function PowerCardBar({ powerups = [], defs = POWER_CARDS_FALLBACK, participants = [], onActivate, shields = 0, disabled = false, me = null }) {
  const [showTargetPicker, setShowTargetPicker] = useState(null); // cardId pending target

  const cards = defs && Object.keys(defs).length ? { ...POWER_CARDS_FALLBACK, ...defs } : POWER_CARDS_FALLBACK;

  function handleClick(card) {
    if (disabled) return;
    const def = cards[card.type];
    if (!def) return;
    if (def.targetType === 'pick') {
      setShowTargetPicker(card.id);
    } else {
      onActivate?.(card.id);
    }
  }

  function pickTarget(cardId, targetId) {
    onActivate?.(cardId, targetId);
    setShowTargetPicker(null);
  }

  if (!powerups.length) return null;

  return (
    <>
      <div className="fixed bottom-20 sm:bottom-24 left-0 right-0 flex justify-center pointer-events-none z-30">
        <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200 }}
          className="pointer-events-auto flex items-end gap-2 px-3 py-2 rounded-2xl bg-black/60 backdrop-blur-md border border-white/10 shadow-2xl">
          {shields > 0 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
              🛡️ x{shields}
            </div>
          )}
          {powerups.map((card) => {
            const def = cards[card.type] || { name: card.type, icon: '?', desc: '', color: '#888' };
            return (
              <motion.button key={card.id} onClick={() => handleClick(card)}
                disabled={disabled}
                whileTap={{ scale: 0.9 }}
                whileHover={{ y: -4, scale: 1.05 }}
                className={`relative group flex flex-col items-center gap-1 p-2 rounded-xl border transition ${
                  disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:shadow-lg'
                }`}
                style={{
                  background: `linear-gradient(135deg, ${def.color}30, ${def.color}10)`,
                  borderColor: def.color + '60',
                  boxShadow: `0 0 12px ${def.color}30`,
                }}>
                <span className="text-2xl">{def.icon}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: def.color }}>{def.name}</span>
                {/* Tooltip */}
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded bg-black text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition pointer-events-none">
                  {def.desc}
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </div>

      {/* Target picker overlay (for freeze etc.) */}
      <AnimatePresence>
        {showTargetPicker && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
            onClick={() => setShowTargetPicker(null)}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-ink-900 border border-white/20 rounded-2xl p-6 max-w-md w-full max-h-[80vh] overflow-y-auto">
              <h3 className="text-lg font-bold mb-4">Pick a target</h3>
              <div className="grid grid-cols-3 gap-3">
                {participants.filter((p) => p.id !== me?.id).map((p) => (
                  <button key={p.id} onClick={() => pickTarget(showTargetPicker, p.id)}
                    className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white/5 hover:bg-white/15 transition">
                    <Avatar seed={p.avatarSeed} avatarId={p.avatarId} size={48} />
                    <span className="text-xs font-semibold truncate w-full text-center">{p.nickname}</span>
                    <span className="text-[10px] text-white/50">{p.score} pts</span>
                  </button>
                ))}
              </div>
              <button onClick={() => setShowTargetPicker(null)} className="mt-4 btn-ghost w-full">Cancel</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * PowerEffectToast — shows a brief animated notification of a power-up effect.
 */
export function PowerEffectToast({ effect, message, byName, icon, color = '#fbbf24', onDone }) {
  return (
    <motion.div
      initial={{ y: -40, opacity: 0, scale: 0.8 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: -40, opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.4 }}
      onAnimationComplete={() => setTimeout(onDone, 2500)}
      className="fixed top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
      <div className="px-5 py-3 rounded-2xl border-2 shadow-2xl flex items-center gap-3 max-w-md"
        style={{ background: color + '22', borderColor: color, boxShadow: `0 0 24px ${color}80` }}>
        <span className="text-3xl">{icon || '✨'}</span>
        <div>
          {byName && <p className="text-xs text-white/60 font-semibold">{byName}</p>}
          <p className="font-bold" style={{ color }}>{message}</p>
        </div>
      </div>
    </motion.div>
  );
}

/**
 * FreezeOverlay — full-screen ice overlay when player is frozen.
 */
export function FreezeOverlay({ remainingMs, from }) {
  if (remainingMs <= 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 bg-gradient-to-br from-cyan-500/30 to-blue-700/40 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-auto">
      <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.5 }} className="text-9xl">❄️</motion.div>
      <p className="text-white text-2xl font-bold mt-4">FROZEN!</p>
      {from && <p className="text-white/70 text-sm mt-1">by {from}</p>}
      <p className="text-cyan-200 text-4xl font-bold mt-4 tabular-nums">{Math.ceil(remainingMs / 1000)}s</p>
    </motion.div>
  );
}
