import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { SimulationsPage, WelcomePage } from './components/course/CourseSite';
import './index.css';

const CourseWorld = lazy(() => import('./components/course/CourseWorld'));
const path = window.location.pathname.replace(/\/+$/, '');

createRoot(document.getElementById('root')!).render(
  path === '/commworld'
    ? <Suspense fallback={<p className="course-loading" role="status">Loading CommWorld…</p>}><CourseWorld /></Suspense>
    : path === '/simulations' ? <SimulationsPage /> : <WelcomePage />,
);
