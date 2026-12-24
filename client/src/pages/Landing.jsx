import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout.jsx';
import { PinForm } from '../components/PinForm.jsx';
import { Shape } from '../components/Shape.jsx';
import { say } from '../lib/i18n.js';

const FEATURES = [
  { title: 'Eleven kinds of questions', desc: 'Choices, ordering, matching, drawing, a spot on a picture and more, with pictures, sound and video.' },
  { title: 'Everybody on their own phone', desc: 'Nothing to install. Scan the code on the big screen, pick a character and play.' },
  { title: 'Alone or in teams', desc: 'Players pick their team, and teams of different sizes are scored fairly.' },
];

export function Landing() {
  return (
    <Layout stage>
      <section className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 content-center items-center gap-10 px-4 pb-12 pt-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
        {/* First on a phone: most people arrive there to join a game, not to read. */}
        <div className="card mx-auto w-full max-w-sm p-5 shadow-float lg:order-last lg:p-7">
          <h2 className="mb-4 text-center text-2xl font-extrabold">{say('Join a game')}</h2>
          <PinForm className="flex-col" />
        </div>
        <div>
          <h1 className="text-balance text-5xl font-black leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">{say('Quizzes that feel like a sport')}</h1>
          <p className="mt-5 max-w-xl text-lg text-white/90">{say('Put a question on the big screen and let the whole room answer from their phones.')}</p>
          <Link to="/register" className="btn-secondary mt-7 px-6 text-lg">{say('Create your first quiz')}</Link>
        </div>
      </section>
      <section className="on-surface bg-surface">
        <ul className="mx-auto grid max-w-6xl grid-cols-1 gap-x-10 gap-y-7 px-4 py-10 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <li key={f.title} className="flex gap-4 sm:flex-col">
              <span className={`choice-${i} grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white shadow-edge`}><Shape index={i} /></span>
              <div>
                <h2 className="text-lg font-extrabold leading-snug">{say(f.title)}</h2>
                <p className="hint mt-1">{say(f.desc)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Layout>
  );
}
