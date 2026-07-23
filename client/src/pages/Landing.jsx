import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Layout } from '../components/Layout.jsx';

export function Landing() {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();

  return (
    <Layout>
      <section className="max-w-6xl mx-auto px-4 pt-16 pb-24">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="chip text-brand-300 border-brand-500/30 bg-brand-500/10">⚡ Real-time multiplayer</span>
            <h1 className="text-5xl sm:text-6xl font-extrabold leading-tight">
              Quizzes that feel like <span className="text-brand-400">a sport</span>.
            </h1>
            <p className="text-lg text-white/70 max-w-xl">
              Build, host, and play live quiz games with friends, classmates, or your team. Climb the leaderboard,
              earn XP, and level up. Built for speed.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary text-base">Create your first quiz</Link>
              <Link to="/join" className="btn-secondary text-base">Join a game</Link>
            </div>
          </div>

          <div className="card p-6 max-w-md w-full justify-self-center">
            <h3 className="text-lg font-bold mb-1">Have a PIN?</h3>
            <p className="text-sm text-white/60 mb-4">Jump straight into a game.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pin.trim()) navigate(`/join?pin=${encodeURIComponent(pin.trim())}`);
              }}
              className="flex gap-2"
            >
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                className="input text-center text-2xl font-bold tracking-widest"
              />
              <button className="btn-primary px-6">Go</button>
            </form>
          </div>
        </div>

        <div className="mt-24 grid sm:grid-cols-3 gap-6">
          {[
            { title: 'Build in minutes', desc: 'Drag-and-drop editor with media, timers, and point weighting.' },
            { title: 'Play live', desc: 'Sub-100ms answer reveals. Hosts control the pace.' },
            { title: 'Climb the ranks', desc: 'XP, streaks, levels — designed to keep classes engaged.' },
          ].map((f) => (
            <div key={f.title} className="card p-6">
              <h3 className="font-bold text-lg mb-1">{f.title}</h3>
              <p className="text-white/60 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </Layout>
  );
}
