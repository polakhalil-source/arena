import { useEffect, useState } from 'react';
import { Dices, Shield } from 'lucide-react';
import { CARD_LOOK } from '../lib/cardLook.js';
import { say } from '../lib/i18n.js';
import { request } from '../lib/socket.js';
import { toastError } from '../store/ui.js';
import { Avatar } from './Avatar.jsx';
import { Modal } from './Modal.jsx';

const Armed = ({ className, title, children }) => <span className={`flex h-12 items-center gap-1 rounded-xl px-2.5 font-extrabold ${className}`} title={title}>{children}</span>;

/** Small buttons for the dock, and what is left of the cards that are still at work. A tap explains a card first: using one by accident wastes it. */
export function PowerCards({ powerups, defs, shields, doubleNext, onPlay }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="flex shrink-0 gap-2">
      {powerups.filter((card) => defs[card.type] && CARD_LOOK[card.type]).map((card) => {
        const { Icon, color } = CARD_LOOK[card.type];
        return (
          <button key={card.id} type="button" onClick={() => setOpen(card)} aria-label={say('Power card: {name}', { name: say(defs[card.type].name) })}
            className={`${color} grid h-12 w-12 place-items-center rounded-xl pb-1 text-white shadow-edge transition active:translate-y-0.5 active:shadow-pressed`}>
            <Icon aria-hidden />
          </button>
        );
      })}
      {shields > 0 && <Armed className="bg-correct-soft text-correct" title={say('Active shields')}><Shield className="h-5 w-5" role="img" aria-label={say('Shields:')} />{shields}</Armed>}
      {doubleNext && <Armed className="bg-gold-soft" title={say('Your next answer: twice the points, or none')}><Dices className="h-5 w-5" role="img" aria-label={say('Double or Nothing:')} />2X</Armed>}
      {open && <CardSheet type={open.type} def={defs[open.type]} onClose={() => setOpen(null)} onUse={(targetId) => { onPlay(open, targetId); setOpen(null); }} />}
    </div>
  );
}

function CardSheet({ type, def, onUse, onClose }) {
  const { Icon, color } = CARD_LOOK[type];
  const picksTarget = def.targetType === 'pick';
  const [targets, setTargets] = useState(null);
  useEffect(() => {
    if (!picksTarget) return;
    request('power:targets').then((res) => setTargets(res.players), (err) => { toastError(err); onClose(); });
    // Asked once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Modal sheet label={say(def.name)} onClose={onClose} className="sm:max-w-md">
      <div className="pb-safe space-y-5 px-5 pt-5">
        <div className="flex items-center gap-4">
          <span className={`${color} grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-white shadow-edge`}><Icon className="h-8 w-8" aria-hidden /></span>
          <div>
            <h2 className="text-2xl font-extrabold">{say(def.name)}</h2>
            <p className="text-ink-soft">{say(def.desc)}</p>
          </div>
        </div>
        {picksTarget && (
          targets === null ? <p className="hint py-4 text-center">{say('Loading players…')}</p>
            : targets.length === 0 ? <p className="hint py-4 text-center">{say('Everybody has already answered.')}</p> : (
              <div className="grid grid-cols-3 gap-2">
                {targets.map((p) => (
                  <button key={p.id} type="button" onClick={() => onUse(p.id)} className="flex min-w-0 flex-col items-center gap-1 rounded-xl bg-mist p-2 transition active:scale-95">
                    <Avatar avatarId={p.avatarId} size={44} lazy />
                    <span dir="auto" className="w-full truncate text-center text-sm font-bold">{p.nickname}</span>
                  </button>
                ))}
              </div>
            )
        )}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">{say('Keep it')}</button>
          {!picksTarget && <button type="button" onClick={() => onUse()} className="btn-primary flex-1">{say('Use it now')}</button>}
        </div>
      </div>
    </Modal>
  );
}
