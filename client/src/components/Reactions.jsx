import { useEffect } from 'react';
import { create } from 'zustand';
import { say } from '../lib/i18n.js';
import { listen } from '../lib/socket.js';

const MAX_FLOATING = 20;
let nextReaction = 0;
const useReactions = create(() => ({ items: [] }));

export function showReactions(list) {
  const added = list.map((r) => { nextReaction += 1; return { ...r, id: nextReaction, x: 8 + Math.random() * 80 }; });
  useReactions.setState(({ items }) => ({ items: [...items, ...added].slice(-MAX_FLOATING) }));
}
const removeReaction = (id) => useReactions.setState(({ items }) => ({ items: items.filter((it) => it.id !== id) }));

/** Emoji floating up the screen. Has its own state, so that a burst of them does not redraw the room. */
export function Reactions({ myId }) {
  const items = useReactions((s) => s.items);
  useEffect(() => {
    // A player's own reactions are shown the moment they tap, not when the server sends them back.
    const stop = listen({ reactions: (list) => showReactions(list.filter((r) => r.by !== myId)) });
    return () => { stop(); useReactions.setState({ items: [] }); };
  }, [myId]);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {items.map((it) => (
        <div key={it.id} className="anim-emoji absolute bottom-[12%] text-center" style={{ left: `${it.x}%` }} onAnimationEnd={() => removeReaction(it.id)}>
          <div className="text-4xl">{it.emoji}</div>
          {it.nickname && <div dir="auto" className="max-w-24 truncate rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-white dark:bg-raised dark:ring-1 dark:ring-line-strong">{it.nickname}</div>}
        </div>
      ))}
    </div>
  );
}

const EMOTES = ['😂', '😮', '😎', '🔥', '👏', '❤️', '🎉', '💀'];

/** The player's row of reactions. */
export function EmoteBar({ onReact }) {
  return (
    <div className="on-surface pointer-events-auto mx-auto flex w-full max-w-md justify-between rounded-full bg-surface px-2 py-1">
      {EMOTES.map((emoji) => (
        <button key={emoji} type="button" onClick={() => onReact(emoji)} aria-label={say('React with {emoji}', { emoji })}
          className="grid h-11 min-w-0 flex-1 place-items-center rounded-full text-2xl transition-transform active:scale-125 hover:bg-mist">
          {emoji}
        </button>
      ))}
    </div>
  );
}
