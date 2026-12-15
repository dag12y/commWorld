import { useLayoutEffect } from 'react';
import { ArrowLeft, Home } from 'lucide-react';
import App from '../../App';
import { AM_LESSONS, AM_LESSON_IDS, parseAmLesson } from '../../engine/courseAm';
import { useCommStore } from '../../store/useCommStore';

export default function CourseWorld() {
  const id = parseAmLesson(new URLSearchParams(window.location.search).get('demo'));
  const demo = id ? AM_LESSONS[id] : undefined;
  useLayoutEffect(() => {
    if (!demo) return;
    const state = useCommStore.getState();
    state.applyExperimentPreset(demo.experiment);
    state.setDrawerExpanded(false);
    state.startFollowSignal();
  }, [demo]);

  return <App courseBar={<div className="course-world-bar">
    <a href="/"><Home size={15} aria-hidden="true" /> Home</a>
    <a href={id ? `/simulations?am=${id}` : '/simulations'}><ArrowLeft size={15} aria-hidden="true" />
      {demo ? `Back to ${demo.title}` : 'iSimulations'}</a>
    <label><span>Station demo</span>
      <select value={id ?? ''} onChange={(event) => {
        const next = event.currentTarget.value;
        window.location.assign(next ? `/commworld?demo=${next}` : '/commworld');
      }}>
        <option value="">Free exploration</option>
        {AM_LESSON_IDS.map((item) => <option key={item} value={item}>{AM_LESSONS[item].station}</option>)}
      </select>
    </label>
    {demo && <p>{demo.observation}</p>}
  </div>} />;
}
