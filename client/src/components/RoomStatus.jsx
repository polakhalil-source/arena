import { useEffect, useState } from 'react';
import { LoaderCircle, Volume2, VolumeX } from 'lucide-react';
import { isMuted, setMuted } from '../lib/audio.js';
import { say } from '../lib/i18n.js';
import { useConnection } from '../lib/socket.js';

const PATIENCE_MS = 1200; // a hiccup shorter than this is not worth a message
const SLOW_AFTER_MS = 6000;

/** Says so when the live connection is down, instead of leaving a screen that looks fine but is dead. */
export function ConnectionBanner() {
  const online = useConnection((s) => s.online);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (online) { setVisible(false); return undefined; }
    const timer = setTimeout(() => setVisible(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [online]);
  if (!visible) return null;
  return (
    <div role="status" className="anim-drop flex items-center justify-center gap-2 bg-gold px-4 py-2 text-sm font-bold paper flat:fixed flat:inset-x-0 flat:bottom-0">
      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />
      {say('Connection lost. Reconnecting…')}
    </div>
  );
}

/** Before the room is on screen for the first time. */
export function Connecting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="grid min-h-dvh place-content-center justify-items-center gap-3 px-4 text-center" role="status">
      <LoaderCircle className="h-10 w-10 animate-spin" aria-hidden />
      <p className="text-xl font-bold">{say('Connecting…')}</p>
      {slow && <p>{say('This is taking longer than usual. Please check your internet connection.')}</p>}
    </div>
  );
}

export function MuteButton() {
  const [muted, setLocal] = useState(isMuted);
  function toggle() {
    setMuted(!muted);
    setLocal(!muted);
  }
  return (
    <button type="button" onClick={toggle} className="btn-icon" aria-label={muted ? say('Turn sound on') : say('Turn sound off')}>
      {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
    </button>
  );
}
