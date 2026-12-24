import { create } from 'zustand';
import { relay, say } from '../lib/i18n.js';

/* Messages and questions for the user. The browser's own alert(), confirm() and prompt() freeze
 * the page while they are open: timers, sounds and the live connection all stop. */

export const useToasts = create(() => ({ items: [] }));

let nextId = 0;
export const dismissToast = (id) => useToasts.setState(({ items }) => ({ items: items.filter((t) => t.id !== id) }));

/** Shows a short message that goes away by itself. tone: 'info' | 'error' | 'success'; `Icon` replaces the one of the tone. */
export function toast(message, { tone = 'info', Icon, ms = 3500 } = {}) {
  nextId += 1;
  const id = nextId;
  useToasts.setState(({ items }) => ({
    items: [...items.filter((t) => t.message !== message).slice(-2), { id, message, tone, Icon }],
  }));
  setTimeout(() => dismissToast(id), ms);
}

export const toastError = (err) => toast(relay(typeof err === 'string' ? err : err?.message || 'Something went wrong. Please try again'), { tone: 'error', ms: 4500 });

export const useDialog = create(() => ({ dialog: null }));

const open = (dialog) => new Promise((resolve) => {
  useDialog.getState().dialog?.resolve(null);
  useDialog.setState({ dialog: { ...dialog, resolve } });
});

export function closeDialog(result) {
  const { dialog } = useDialog.getState();
  useDialog.setState({ dialog: null });
  dialog?.resolve(result);
}

/** Resolves to true or false. */
export const askConfirm = async (options) => (await open({ kind: 'confirm', confirmLabel: say('OK'), ...options })) === true;
/** Resolves to the text, or null if cancelled. */
export const askText = (options) => open({ kind: 'text', confirmLabel: say('Save'), value: '', ...options });
/** Resolves to the `value` of the chosen action, or null if cancelled. */
export const askChoice = (options) => open({ kind: 'choice', actions: [], ...options });
