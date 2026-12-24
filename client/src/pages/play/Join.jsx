import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, Check, Dices, Lock } from 'lucide-react';
import { Avatar } from '../../components/Avatar.jsx';
import { Layout } from '../../components/Layout.jsx';
import { PinInput } from '../../components/PinForm.jsx';
import { freshAccessToken } from '../../lib/api.js';
import { wakeAudio } from '../../lib/audio.js';
import { AVATARS, RARITY, characterName, randomAvatarId, randomNickname, rarityOf } from '../../lib/avatars.js';
import { textOn } from '../../lib/color.js';
import { cleanPin, isPin } from '../../lib/digits.js';
import { useStillHere } from '../../hooks/useStillHere.js';
import { isArabic, relay, say, sayWith } from '../../lib/i18n.js';
import { checkNickname } from '../../lib/nickname.js';
import { loadSeat, saveSeat } from '../../lib/seat.js';
import { listen, onEveryConnect, request, whenOnline } from '../../lib/socket.js';
import { sound } from '../../lib/sound.js';
import { counted, teamName } from '../../lib/words.js';
import { useAuthStore } from '../../store/auth.js';

const Panel = ({ children, className = 'max-w-md p-6 sm:p-8' }) => <div className={`anim-rise card mx-auto w-full shadow-float ${className}`}>{children}</div>;

const ErrorText = ({ children }) => (children ? <p className="notice-error" role="alert">{relay(children)}</p> : null);
const Onward = () => <ArrowRight className="h-5 w-5" aria-hidden />;

/** Back and onward, always within reach of the thumb however long the page above them is. */
const StepButtons = ({ error, onBack, onNext, busy, disabled, children }) => (
  <div className="on-surface pb-safe sticky bottom-0 -mx-4 space-y-3 rounded-t-2xl bg-surface px-4 pt-3 sm:mx-0">
    <ErrorText>{error}</ErrorText>
    <div className="flex gap-2">
      <button type="button" onClick={onBack} className="btn-secondary flex-1">{say('Back')}</button>
      <button type="button" onClick={onNext} disabled={disabled || busy} aria-busy={busy} className="btn-primary min-h-12 flex-[2] text-lg">{children}</button>
    </div>
  </div>
);

function TeamGrid({ teams, counts, selectedId, onPick }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {teams.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t.id)} aria-pressed={selectedId === t.id}
          className={clsx('tile [--focus:theme(colors.white)] flex min-h-24 flex-col justify-between gap-2 p-4 text-start transition active:scale-[0.97]', textOn(t.color), selectedId === t.id && 'ring-4 ring-white')} style={{ background: t.color }}>
          <span className="w-full break-words text-xl font-extrabold">{teamName(t)}</span>
          <span className="flex min-h-7 w-full items-center justify-between gap-2 text-sm">
            {counted(counts[t.id] || 0, 'player')}
            {selectedId === t.id && <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white paper"><Check className="h-5 w-5" strokeWidth={3} aria-hidden /></span>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Join() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [pin, setPin] = useState(() => cleanPin(params.get('pin')));
  const [step, setStep] = useState('pin'); // pin | back | name | avatar | team
  const [room, setRoom] = useState(null);
  const [last] = useState(() => loadSeat(pin)); // came back from the lobby to change something
  const [nickname, setNickname] = useState(() => last?.nickname || (user?.displayName || user?.username || '').slice(0, 20));
  const [avatarId, setAvatarId] = useState(() => last?.avatarId || randomAvatarId());
  const [chosen, setChosen] = useState(Boolean(last)); // did they pick that character themselves?
  const [teamId, setTeamId] = useState(last?.teamId || null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const here = useStillHere(); // on crowded wifi an answer may come after the person went on to another page

  const taken = useMemo(() => new Set(room?.takenAvatars), [room?.takenAvatars]);
  const teamMode = room?.state.teamMode && room.teams.length > 0;

  function go(next, message = '') {
    setError(message);
    setStep(next);
    window.scrollTo(0, 0);
    sound.play('pop', { volume: 0.4 });
  }

  const openPin = useCallback(async (code) => {
    setError('');
    setBusy(true);
    try {
      await whenOnline();
      const res = await request('play:peek', { pin: code, token: loadSeat(code)?.token });
      if (!here.current) return;
      setParams({ pin: code }, { replace: true }); // so that Back and a reload do not ask for it again
      setRoom(res);
      setStep(res.me ? 'back' : 'name');
      import('./PlayRoom.jsx').catch(() => {}); // have the game screen ready before it is needed
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [setParams, here]);

  // A scanned QR code or shared link brings its own PIN.
  useEffect(() => { if (isPin(pin)) openPin(pin); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Live avatars and team sizes while choosing; asked for again after every reconnect.
  const open = Boolean(room);
  useEffect(() => {
    if (!open) return undefined;
    const update = (change) => setRoom((r) => ({ ...r, ...change }));
    const stopListening = listen({ 'room:update': update });
    const stopPeeking = onEveryConnect(() => { request('play:peek', { pin }).then(({ me, ...change }) => update(change), () => {}); });
    sound.preload();
    return () => { stopListening(); stopPeeking(); request('play:unpeek').catch(() => {}); };
  }, [open, pin]);

  // Offer everybody a character of their own, but never swap one that somebody picked themselves.
  useEffect(() => { if (taken.has(avatarId) && !chosen && !busy) setAvatarId(randomAvatarId([...taken])); }, [taken, avatarId, chosen, busy]);

  /** The old place stays theirs until they have a new one. */
  function startOver() {
    setNickname('');
    setAvatarId(randomAvatarId([...taken]));
    setChosen(false);
    setTeamId(null);
    go('name');
  }

  async function join() {
    setError('');
    setBusy(true);
    try {
      await whenOnline();
      const accessToken = await freshAccessToken().catch(() => undefined);
      if (!here.current) return;
      const res = await request('play:join', { pin, nickname: nickname.trim(), avatarId, teamId, accessToken });
      const { participant: p } = res;
      saveSeat(pin, { token: res.token, nickname: p.nickname, avatarId: p.avatarId, teamId: p.teamId });
      if (!here.current) { request('play:leave').catch(() => {}); return; }
      sound.play('lock', { volume: 0.5 });
      navigate(`/play/${pin}`);
    } catch (err) {
      if (!here.current) return;
      setBusy(false);
      if (err.code?.startsWith('NICK')) go('name', err.message); else setError(err.message);
    }
  }

  function rename(name) {
    setNickname(name);
    setError(''); // it was about the old name
  }

  function submitName(e) {
    e.preventDefault();
    const check = checkNickname(nickname);
    if (!check.ok) setError(check.reason); else if (room.locked) join(); else go('avatar');
  }

  const joinLabel = busy ? say('Joining…') : <>{say('Join game')}<Onward /></>;
  return (
    <Layout stage minimal={step !== 'pin'}>
      <div className="flex flex-1 flex-col justify-center px-4 pt-2" onPointerDown={wakeAudio}>
        {step === 'pin' && (
          <div className="mx-auto w-full max-w-sm pb-10 lg:pb-24">
            <h1 className="mb-6 text-center text-5xl font-black tracking-tight">{say('Join a game')}</h1>
            <Panel className="p-5">
              <form onSubmit={(e) => { e.preventDefault(); openPin(pin); }} className="flex flex-col gap-3">
                <PinInput value={pin} onChange={setPin} autoFocus={!pin} />
                <ErrorText>{error}</ErrorText>
                <button disabled={busy || !isPin(pin)} aria-busy={busy} className="btn-primary min-h-14 text-lg">{busy ? say('Checking…') : say('Next')}</button>
              </form>
            </Panel>
            <p className="mt-5 text-center font-semibold">{say("The 6 digits are on the host's screen.")}</p>
          </div>
        )}

        {step === 'back' && (
          <Panel>
            <div className="space-y-5 text-center">
              <Avatar avatarId={room.me.avatarId} size={112} />
              <div>
                <h1 className="text-balance break-words text-3xl font-black">{sayWith('Welcome back, {name}', { name: <bdi>{room.me.nickname}</bdi> })}</h1>
                <p className="mt-2 text-ink-soft">{room.me.score > 0 ? say('Your place is still here, with {points}.', { points: counted(room.me.score, 'point') }) : say('Your place is still here.')}</p>
              </div>
              <button type="button" onClick={() => navigate(`/play/${pin}`)} className="btn-primary min-h-12 w-full text-lg">{say('Continue')}</button>
              {!room.locked && <button type="button" onClick={startOver} className="btn-ghost w-full">{say('Join as somebody else')}</button>}
            </div>
          </Panel>
        )}

        {step === 'name' && (
          <Panel className="max-w-md overflow-hidden">
            <div className={`px-6 py-5 ${textOn(room.state.coverColor)}`} style={{ background: room.state.coverColor }}>
              <p className="text-sm font-bold">{say('You are joining')}</p>
              <h1 dir="auto" className="break-words text-left rtl:text-right text-2xl font-extrabold leading-snug">{room.state.quizTitle}</h1>
            </div>
            <form onSubmit={submitName} className="space-y-4 p-6">
              {room.locked && <p>{say('This game has started and is closed to new players. Are you playing already? Type the same name to get your place back.')}</p>}
              <div>
                <label className="label" htmlFor="nickname">{say('Your nickname')}</label>
                <div className="flex gap-2">
                  <input id="nickname" dir="auto" className="input min-h-14 min-w-0 text-xl font-bold" value={nickname} onChange={(e) => rename(e.target.value)} maxLength={20} autoComplete="off" enterKeyHint="next" autoFocus={!nickname} />
                  {!room.locked && <button type="button" onClick={() => rename(randomNickname())} className="btn-secondary w-14 shrink-0 px-0" aria-label={say('Random name')}><Dices className="h-6 w-6" aria-hidden /></button>}
                </div>
              </div>
              <ErrorText>{error}</ErrorText>
              <button disabled={busy} aria-busy={busy} className="btn-primary min-h-14 w-full text-lg">{room.locked ? say('Get my place back') : say('Choose avatar')}<Onward /></button>
              <button type="button" onClick={() => { setRoom(null); go('pin'); }} className="btn-ghost w-full">{say('Change PIN')}</button>
            </form>
          </Panel>
        )}

        {step === 'avatar' && (
          <AvatarStep nickname={nickname} avatarId={avatarId} taken={taken} error={error} busy={busy}
            onPick={(id) => { setAvatarId(id); setChosen(true); setError(''); sound.play('pop', { volume: 0.35 }); }}
            onBack={() => go('name')} onNext={() => (teamMode ? go('team') : join())}>
            {teamMode ? <>{say('Choose team')}<Onward /></> : joinLabel}
          </AvatarStep>
        )}

        {step === 'team' && (
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
            <div className="my-auto py-6">
              <h1 className="text-4xl font-black tracking-tight">{say('Pick your team')}</h1>
              <p className="mb-6 mt-2 font-semibold">{say('This is your team for the whole game.')}</p>
              <TeamGrid teams={room.teams} counts={room.teamCounts} selectedId={teamId} onPick={(id) => { setTeamId(id); sound.play('pop', { volume: 0.35 }); }} />
            </div>
            <StepButtons error={error} onBack={() => go('avatar')} onNext={join} disabled={!teamId} busy={busy}>{joinLabel}</StepButtons>
          </div>
        )}
      </div>
    </Layout>
  );
}

function AvatarStep({ nickname, avatarId, taken, error, busy, onPick, onBack, onNext, children }) {
  const [filter, setFilter] = useState('all');
  const rarity = RARITY[rarityOf(avatarId)];
  const shown = filter === 'all' ? AVATARS : AVATARS.filter((a) => a.rarity === filter);
  const free = shown.filter((a) => a.id === avatarId || !taken.has(a.id));

  /** One stop for the Tab key instead of a hundred. From there the arrow keys go on, past the ones that are taken. */
  const tabStop = (free.find((a) => a.id === avatarId) || free[0])?.id;
  function onArrow(e) {
    const cells = [...e.currentTarget.children];
    const columns = cells.filter((cell) => cell.offsetTop === cells[0].offsetTop).length;
    const onward = isArabic() ? -1 : 1; // the way the row goes on
    const step = { ArrowLeft: -onward, ArrowRight: onward, ArrowUp: -columns, ArrowDown: columns }[e.key];
    if (!step) return;
    e.preventDefault();
    let i = cells.indexOf(e.target) + step;
    while (cells[i]?.disabled) i += step;
    cells[i]?.focus();
  }
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
      <div className="sticky top-0 z-10 -mx-4 space-y-3 bg-stage px-4 pb-3 pt-1 [@media(max-height:30rem)]:static">
        <div className="card flex items-center gap-4 p-3">
          <Avatar avatarId={avatarId} size={80} />
          <div className="min-w-0 flex-1">
            <h1 dir="auto" className="truncate text-left rtl:text-right text-2xl font-extrabold">{nickname}</h1>
            <p className="font-bold [color:var(--rarity)] dark:[color:color-mix(in_srgb,var(--rarity)_50%,white)]" style={{ '--rarity': rarity.color }}>{say(rarity.label)}</p>
          </div>
          <button type="button" onClick={() => onPick(randomAvatarId([...taken]))} className="btn-secondary w-14 shrink-0 self-stretch px-0" aria-label={say('Random avatar')}><Dices className="h-6 w-6" aria-hidden /></button>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
          {['all', ...Object.keys(RARITY)].map((r) => (
            <button key={r} type="button" onClick={() => setFilter(r)} aria-pressed={filter === r}
              className={clsx('min-h-11 shrink-0 rounded-full px-4 text-sm font-bold transition-colors', filter === r ? 'paper bg-white [--focus:theme(colors.white)]' : 'bg-white/15 hover:bg-white/25')}>
              {r === 'all' ? say('All') : say(RARITY[r].label)}
            </button>
          ))}
        </div>
      </div>

      <div role="group" aria-label={say('Avatars')} onKeyDown={onArrow} className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
        {shown.map((a) => {
          const selected = a.id === avatarId;
          const locked = taken.has(a.id) && !selected;
          return (
            <button key={a.id} type="button" onClick={() => onPick(a.id)} disabled={locked} tabIndex={a.id === tabStop ? 0 : -1} aria-pressed={selected} aria-label={locked ? say('{name}, taken', { name: characterName(a) }) : characterName(a)}
              className={clsx('relative grid aspect-square scroll-mb-32 scroll-mt-44 place-items-center [@media(max-height:30rem)]:scroll-mt-0 rounded-2xl transition-colors', selected ? 'bg-gold' : 'hover:bg-white/15')}>
              <Avatar avatarId={a.id} size={54} lazy className={clsx(locked && 'opacity-30')} />
              {locked && <span className="absolute inset-0 grid place-items-center" aria-hidden><Lock className="h-5 w-5" /></span>}
            </button>
          );
        })}
      </div>
      <p className="mb-auto pb-5 pt-4 text-center text-xs">
        {sayWith('Avatars by {artist} on Flaticon', { artist: <a href="https://www.flaticon.com/authors/maxicons" target="_blank" rel="noreferrer" className="underline">max.icons</a> })}
      </p>

      <StepButtons error={error} onBack={onBack} onNext={onNext} busy={busy}>{children}</StepButtons>
    </div>
  );
}
