import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { say } from '../lib/i18n.js';
import { closeDialog, dismissToast, useDialog, useToasts } from '../store/ui.js';
import { Modal } from './Modal.jsx';

const TONES = {
  info: { color: 'text-primary' },
  success: { color: 'text-correct', Icon: CircleCheck },
  error: { color: 'text-wrong', Icon: CircleAlert },
};

function Toast({ id, message, tone, Icon = TONES[tone].Icon }) {
  return (
    <button type="button" onClick={() => dismissToast(id)}
      className="anim-drop card pointer-events-auto flex min-h-12 max-w-sm items-center gap-3 px-4 py-3 text-start font-bold leading-snug shadow-float dark:border-line-strong dark:bg-raised">
      {Icon && <Icon className={`h-6 w-6 shrink-0 ${TONES[tone].color}`} aria-hidden />}
      <span className="min-w-0 break-words">{message}</span>
    </button>
  );
}

function Toasts() {
  const items = useToasts((s) => s.items);
  const ref = useRef(null);
  // As a popover, opened anew for each message, they also show in front of a window that is open.
  useEffect(() => {
    const node = ref.current;
    if (!node.showPopover) return;
    if (node.matches(':popover-open')) node.hidePopover();
    if (items.length) node.showPopover();
  }, [items]);
  return (
    <div ref={ref} popover="manual" className="toasts pt-safe pointer-events-none fixed inset-x-0 bottom-auto top-0 z-[120] m-0 w-full flex-col items-center gap-2 overflow-visible border-0 bg-transparent px-4 [&:not(:empty)]:flex" role="status" aria-live="polite">
      {items.map((t) => <Toast key={t.id} {...t} />)}
    </div>
  );
}

function DialogBody({ dialog }) {
  const [text, setText] = useState(dialog.value || '');

  function submit(e) {
    e.preventDefault();
    closeDialog(dialog.kind === 'text' ? text.trim() : true);
  }

  return (
    <Modal labelledBy="dialog-title" onClose={() => closeDialog(null)} className="max-w-sm">
      <form onSubmit={submit} className="space-y-5 p-6">
        <div className="space-y-2 text-center">
          <h2 id="dialog-title" dir="auto" className="text-balance break-words text-2xl font-extrabold leading-tight">{dialog.title}</h2>
          {dialog.body && <p className="text-ink-soft">{dialog.body}</p>}
        </div>
        {dialog.kind === 'text' && (
          <input className="input" dir="auto" aria-label={dialog.title} value={text} maxLength={dialog.maxLength} autoFocus
            onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} />
        )}
        {dialog.kind === 'choice' ? (
          <div className="flex flex-col gap-2">
            {dialog.actions.map((a) => (
              <button key={a.value} type="button" onClick={() => closeDialog(a.value)} className={`${a.danger ? 'btn-danger' : 'btn-secondary'} w-full`}>
                {a.color && <span className="h-4 w-4 rounded ring-1 ring-black/15" style={{ background: a.color }} />}{a.label}
              </button>
            ))}
            <button type="button" onClick={() => closeDialog(null)} className="btn-ghost w-full">{say('Cancel')}</button>
          </div>
        ) : (
          <div className="flex gap-3">
            <button type="button" onClick={() => closeDialog(null)} className="btn-secondary flex-1">{say('Cancel')}</button>
            <button className={`${dialog.danger ? 'btn-danger' : 'btn-primary'} flex-1`} disabled={dialog.kind === 'text' && !text.trim()}>{dialog.confirmLabel}</button>
          </div>
        )}
      </form>
    </Modal>
  );
}

/** Mounted once, at the top of the app. */
export function Overlays() {
  const dialog = useDialog((s) => s.dialog);
  return (
    <>
      <Toasts />
      {dialog && <DialogBody dialog={dialog} />}
    </>
  );
}
