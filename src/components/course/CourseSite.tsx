import { ArrowRight, AudioLines, Compass, RadioTower } from 'lucide-react';
import { range } from '../../engine/courseFoundations';
import { AM_LESSON_IDS, AM_LESSONS, parseAmLesson } from '../../engine/courseAm';
import { AmLab } from './AmLab';
import { FOUNDATION_LABS, FoundationLab } from './FoundationLabs';
import { DrawArea } from './LabControls';
import './course.css';

export function CourseHeader() {
  return <header className="course-header">
    <div className="course-header-inner">
      <a href="/" className="course-brand"><AudioLines size={21} aria-hidden="true" /> <span>Communication Systems</span></a>
      <nav aria-label="Course">
        <a href="/">Home</a>
        <a href="/simulations">iSimulations</a>
        <a href="/commworld">CommWorld</a>
      </nav>
    </div>
  </header>;
}

function SignalArtwork() {
  return <DrawArea label="A signal waveform and its amplitude envelope" className="course-hero-signal" draw={(ctx, w, h) => {
    const grid = '#254455';
    const center = h * 0.53;
    for (let x = 16; x < w; x += 32) {
      ctx.fillStyle = grid;
      for (let y = 14; y < h; y += 24) ctx.fillRect(x, y, 1.5, 1.5);
    }
    const envelope = (u: number) => (0.54 + 0.36 * Math.sin(u * Math.PI * 3 - 0.9)) * h * 0.43;
    const plot = (color: string, fn: (u: number) => number, dashed = false) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = dashed ? 1.4 : 1.9;
      ctx.setLineDash(dashed ? [5, 6] : []);
      ctx.beginPath();
      range(800, (i) => i / 799).forEach((u, i) => {
        const x = 14 + u * (w - 28);
        const y = center - fn(u);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    plot('#6ab7a5', envelope, true);
    plot('#6ab7a5', (u) => -envelope(u), true);
    plot('#67f2d1', (u) => envelope(u) * Math.sin(u * Math.PI * 65));
  }} />;
}

export function WelcomePage() {
  return <div className="course-site">
    <CourseHeader />
    <main className="course-wrap course-home">
      <section className="course-hero">
        <div>
          <p className="course-kicker">ECEG-3174 · Group 2</p>
          <h1>Follow the signal.</h1>
          <p>Explore the math behind signals, then see how radio and television use it to carry sound and pictures.</p>
        </div>
        <SignalArtwork />
      </section>
      <div className="course-entries">
        <a className="course-entry" href="/simulations">
          <span className="course-entry-icon"><AudioLines aria-hidden="true" /></span>
          <h2>iSimulations</h2>
          <p>Experiment with signals, Fourier analysis, convolution, noise, and the four types of amplitude modulation.</p>
          <span className="course-entry-action">Open the labs <ArrowRight size={18} aria-hidden="true" /></span>
        </a>
        <a className="course-entry course-entry-world" href="/commworld">
          <span className="course-entry-icon"><RadioTower aria-hidden="true" /></span>
          <h2>CommWorld</h2>
          <p>Visit the broadcast station, engineering lab, amateur radio station, or TV studio and follow a signal to its receiver.</p>
          <span className="course-entry-action">Enter the world <Compass size={18} aria-hidden="true" /></span>
        </a>
      </div>
    </main>
  </div>;
}

export function SimulationsPage() {
  const search = new URLSearchParams(window.location.search);
  const am = parseAmLesson(search.get('am'));
  const lab = FOUNDATION_LABS.find(({ id }) => id === search.get('lab')) ?? FOUNDATION_LABS[0];
  return <div className="course-site">
    <CourseHeader />
    <main className="course-wrap course-simulations">
      <div className="course-page-heading">
        <h1>iSimulations</h1>
        <p>Signals, systems, and amplitude modulation</p>
      </div>
      <div className="course-workspace">
        <nav className="course-lab-nav" aria-label="Simulations">
          <div><h2>Chapter 1 · Foundations</h2>
            {FOUNDATION_LABS.map(({ id, name }) =>
              <a key={id} href={`/simulations?lab=${id}`} aria-current={!am && lab.id === id ? 'page' : undefined}>{name}</a>,
            )}
          </div>
          <div><h2>Chapter 2 · Amplitude modulation</h2>
            {AM_LESSON_IDS.map((id) =>
              <a key={id} href={`/simulations?am=${id}`} aria-current={am === id ? 'page' : undefined}>{AM_LESSONS[id].title}</a>,
            )}
          </div>
        </nav>
        <article className="course-lab">
          <div className="course-lab-title">
            <h2>{am ? AM_LESSONS[am].title : lab.name}</h2>
            <p>{am ? 'Inspect the original message, transmitted spectrum, and recovered signal.' : lab.description}</p>
          </div>
          {am ? <AmLab id={am} key={am} /> : <FoundationLab id={lab.id} key={lab.id} />}
        </article>
      </div>
    </main>
  </div>;
}
