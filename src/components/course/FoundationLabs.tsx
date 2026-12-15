import { useEffect, useMemo, useState } from 'react';
import { computeSpectrum } from '../../engine/fft';
import { buildFourierComposition } from '../../engine/foundations';
import { convolutionExample, distributionExample, processExample, pulseTransform, range, type CourseProcess, type Distribution } from '../../engine/courseFoundations';
import { Choices, DrawArea, LabGrid, Plot, Prediction, PRIMARY, SECONDARY, TERTIARY, Slider } from './LabControls';

export const FOUNDATION_LABS = [
  { id: 'signals', name: 'Time and frequency', description: 'Explore how a sinusoid’s parameters change its waveform and spectrum.' },
  { id: 'euler', name: 'Euler and phasors', description: 'Follow a complex exponential around the unit circle and along the time axis.' },
  { id: 'fourier-series', name: 'Fourier series', description: 'Rebuild a periodic waveform using a finite set of harmonics.' },
  { id: 'fourier-transform', name: 'Fourier transform', description: 'Change the width of a rectangular pulse and inspect its sinc spectrum.' },
  { id: 'convolution', name: 'Convolution and system response', description: 'Slide an impulse response across a signal and measure the overlap.' },
  { id: 'random-variables', name: 'Random variables', description: 'Compare measured probabilities and moments with their theoretical values.' },
  { id: 'random-processes', name: 'Random processes and noise', description: 'Compare how noise varies over time, across realizations, and in frequency.' },
] as const;

export type FoundationLabId = (typeof FOUNDATION_LABS)[number]['id'];

function SignalsLab() {
  const [amplitude, setAmplitude] = useState(1);
  const [frequency, setFrequency] = useState(128);
  const [phase, setPhase] = useState(0);
  const fs = 8192;
  const carrier = 1024;
  const axis = range(1024, (i) => i * 1000 / fs);
  const signal = axis.map((ms) => amplitude * Math.cos(2 * Math.PI * frequency * ms / 1000 + phase * Math.PI / 180));
  const translated = signal.map((value, i) => value * Math.cos(2 * Math.PI * carrier * i / fs));
  const base = computeSpectrum(signal, fs, false);
  const band = computeSpectrum(translated, fs, false);
  const points = 185;
  return <LabGrid controls={<>
    <Slider label="Amplitude" min={0} max={2} step={0.1} value={amplitude} onChange={setAmplitude} />
    <Slider label="Frequency" min={64} max={320} step={8} unit=" Hz" value={frequency} onChange={setFrequency} />
    <Slider label="Phase" min={-180} max={180} step={5} unit="°" value={phase} onChange={setPhase} />
    <p className="course-reading">Carrier <strong>{carrier} Hz</strong><br />Sidebands <strong>{carrier - frequency} and {carrier + frequency} Hz</strong></p>
  </>}>
    <Plot title="Baseband waveform" unit="ms" axis={axis.slice(0, 256)} limits={[-2.1, 2.1]} traces={[{ label: 'm(t)', data: signal.slice(0, 256), color: PRIMARY }]} />
    <Plot title="Baseband and shifted spectra · one-sided amplitude" unit="Hz" axis={base.freqsHz.slice(0, points)} limits={[0, 2.1]} traces={[
      { label: 'Message', data: base.magnitudesLinear.slice(0, points), color: PRIMARY },
      { label: 'Message × carrier', data: band.magnitudesLinear.slice(0, points), color: SECONDARY },
    ]} />
    <Prediction question="Will changing phase move a spectral peak?" answer="No. Phase changes where the waveform starts. The message peak stays at fₘ and the shifted peaks stay at f꜀ ± fₘ." />
  </LabGrid>;
}

function drawPath(ctx: CanvasRenderingContext2D, points: number[][], color: string, lineWidth = 1.5) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  points.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
  ctx.stroke();
}

function EulerLab() {
  const [angle, setAngle] = useState(45);
  const [direction, setDirection] = useState<'positive' | 'negative'>('positive');
  const [view, setView] = useState<'plane' | 'space'>('plane');
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setAngle((value) => (value + 5) % 360), 65);
    return () => window.clearInterval(timer);
  }, [playing]);
  const sign = direction === 'positive' ? 1 : -1;
  const theta = sign * angle * Math.PI / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return <LabGrid controls={<>
    <Choices label="Rotation" options={[[ 'positive', 'Positive' ], [ 'negative', 'Negative' ]]} value={direction} onChange={setDirection} />
    <Choices label="Projection" options={[[ 'plane', 'Complex plane' ], [ 'space', '3D helix' ]]} value={view} onChange={setView} />
    <Slider label="Phase advance" min={0} max={360} step={5} unit="°" value={angle} onChange={(value) => { setPlaying(false); setAngle(value); }} />
    <div className="course-actions"><button type="button" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" onClick={() => { setPlaying(false); setAngle((angle + 15) % 360); }}>Step 15°</button></div>
    <p className="course-reading">cos θ <strong>{cos.toFixed(3)}</strong><br />sin θ <strong>{sin.toFixed(3)}</strong></p>
  </>}>
    <figure className="course-plot"><figcaption>eʲᶿ = cos θ + j sin θ</figcaption>
      <DrawArea label={view === 'plane' ? 'Unit circle with sine and cosine projections' : 'Three-dimensional helix along the time axis'} draw={(ctx, width, height) => {
        const radius = Math.min(height * 0.32, width * (view === 'plane' ? 0.35 : 0.21));
        const cx = view === 'plane' ? width * 0.5 : width * 0.27;
        const cy = height * 0.5;
        const project = (real: number, imaginary: number, time: number) =>
          [cx + radius * real * (view === 'space' ? 0.62 : 1) + time * width * 0.47,
            cy - radius * imaginary + (view === 'space' ? radius * real * 0.25 - time * height * 0.12 : 0)];
        drawPath(ctx, [project(-1.22, 0, 0), project(1.22, 0, 0)], '#526c82');
        drawPath(ctx, [project(0, -1.23, 0), project(0, 1.23, 0)], '#526c82');
        ctx.fillStyle = '#aebed0';
        ctx.font = '12px system-ui';
        const reLabel = project(1.13, 0, 0);
        const imLabel = project(0, 1.16, 0);
        ctx.fillText('Re', reLabel[0] + 4, reLabel[1] + 12);
        ctx.fillText('Im', imLabel[0] + 5, imLabel[1]);
        drawPath(ctx, range(121, (i) => project(Math.cos(i * Math.PI / 60), Math.sin(i * Math.PI / 60), 0)), '#4b667c');
        if (view === 'space') {
          drawPath(ctx, [project(0, 0, 0), project(0, 0, 1.1)], '#526c82');
          const timeAxis = project(0, 0, 1.08);
          ctx.fillText('time', timeAxis[0], timeAxis[1] - 8);
          drawPath(ctx, range(121, (i) => project(Math.cos(i * Math.PI / 60), sign * Math.sin(i * Math.PI / 60), i / 120)), TERTIARY, 2);
        }
        const t = view === 'space' ? angle / 360 : 0;
        const tip = project(cos, sin, t);
        drawPath(ctx, [project(0, 0, t), project(cos, 0, t), tip], SECONDARY, 2);
        drawPath(ctx, [project(0, 0, t), project(0, sin, t), tip], TERTIARY, 2);
        drawPath(ctx, [project(0, 0, t), tip], PRIMARY, 2.5);
        ctx.fillStyle = PRIMARY;
        ctx.beginPath();
        ctx.arc(tip[0], tip[1], 4, 0, Math.PI * 2);
        ctx.fill();
      }} />
    </figure>
    <Prediction question="Which projection changes sign when rotation reverses?" answer="The imaginary projection changes sign because sin(−θ) = −sin θ. The real projection remains the same because cos(−θ) = cos θ." />
  </LabGrid>;
}

function FourierSeriesLab() {
  const [shape, setShape] = useState<'square' | 'triangle' | 'sawtooth'>('square');
  const [count, setCount] = useState(5);
  const harmonics = range(count, (i) => i + 1).map((order) => {
    let coefficient = 0;
    if (shape === 'sawtooth') coefficient = 2 * (-1) ** (order + 1) / (Math.PI * order);
    else if (order % 2 === 1) coefficient = shape === 'square' ? 4 / (Math.PI * order) :
      8 * (-1) ** ((order - 1) / 2) / (Math.PI ** 2 * order ** 2);
    return { order, amplitude: Math.abs(coefficient), phaseDeg: coefficient < 0 ? 180 : 0, coefficient };
  });
  const result = buildFourierComposition({ fundamentalHz: 128, harmonics, sampleRateHz: 16384, numSamples: 512 });
  const axis = result.timeAxisMs.slice(0, 256);
  const ideal = range(256, (i) => {
    const cycle = i / 128;
    const sin = Math.sin(2 * Math.PI * cycle);
    return shape === 'square' ? Math.sign(sin) : shape === 'triangle' ? 2 / Math.PI * Math.asin(sin) :
      2 * (cycle - Math.floor(cycle + 0.5));
  });
  return <LabGrid controls={<>
    <Choices label="Waveform" options={[[ 'square', 'Square' ], [ 'triangle', 'Triangle' ], [ 'sawtooth', 'Sawtooth' ]]} value={shape} onChange={setShape} />
    <Slider label="Highest harmonic" min={1} max={31} step={1} value={count} onChange={setCount} />
    <p className="course-reading">First sine coefficient <strong>{harmonics[0].coefficient.toFixed(4)}</strong></p>
  </>}>
    <Plot title="Target and harmonic sum" unit="ms" axis={axis} limits={[-1.35, 1.35]} traces={[
      { label: 'Target', data: ideal, color: TERTIARY, dashed: true },
      { label: 'Harmonic sum', data: result.signal.slice(0, axis.length), color: PRIMARY },
    ]} />
    <Plot title="Signed sine coefficients bₙ" unit="n" axis={[0, 32]} limits={[-1.4, 1.4]} traces={[]}
      points={{ x: harmonics.map((term) => term.order), y: harmonics.map((term) => term.coefficient), color: PRIMARY }} />
    <Prediction question="Why are the even coefficients zero for the square wave?" answer="The second half of each period is the negative of the first. The two halves cancel when projected onto any even harmonic." />
  </LabGrid>;
}

function FourierTransformLab() {
  const [width, setWidth] = useState(20);
  const result = useMemo(() => pulseTransform(width), [width]);
  const start = 2048 - 168;
  const end = 2048 + 168;
  return <LabGrid controls={<>
    <Slider label="Pulse width" min={5} max={60} step={1} unit=" ms" value={width} onChange={setWidth} />
    <p className="course-reading">First null <strong>{result.firstNullHz.toFixed(1)} Hz</strong><br />
      Time energy <strong>{result.energyTime.toFixed(5)}</strong><br />Frequency energy <strong>{result.energyFrequency.toFixed(5)}</strong></p>
  </>}>
    <Plot title="Rectangular pulse" unit="ms" axis={result.timeMs.slice(start, end)} limits={[0, 1.15]}
      traces={[{ label: 'x(t)', data: result.pulse.slice(start, end), color: PRIMARY }]} />
    <Plot title="Two-sided Fourier magnitude" unit="Hz" axis={result.frequencies} limits={[0, 0.065]} traces={[
      { label: 'Analytic sinc', data: result.ideal, color: TERTIARY, dashed: true },
      { label: 'Sampled transform', data: result.transform, color: PRIMARY },
    ]} />
    <Prediction question="What happens to the first null if the pulse width doubles?" answer="It moves to half the frequency because the first null is at 1/T. Parseval’s theorem gives the same energy in either domain for each pulse width." />
  </LabGrid>;
}

function ConvolutionLab() {
  const [shift, setShift] = useState(0);
  const [width, setWidth] = useState(0.5);
  const [responseWidth, setResponseWidth] = useState(0.5);
  const [response, setResponse] = useState<'pulse' | 'exponential'>('pulse');
  const [geometry, setGeometry] = useState(false);
  const result = useMemo(() => convolutionExample(width, responseWidth, response === 'exponential', shift), [width, responseWidth, response, shift]);
  return <LabGrid controls={<>
    <Choices label="Impulse response h(t)" options={[[ 'pulse', 'Rectangle' ], [ 'exponential', 'Causal decay' ]]} value={response} onChange={setResponse} />
    <Slider label="Input pulse width" min={0.2} max={0.8} step={0.05} unit=" s" value={width} onChange={setWidth} />
    <Slider label={response === 'pulse' ? 'Response width' : 'Decay time constant'} min={0.2} max={0.8} step={0.05} unit=" s" value={responseWidth} onChange={setResponseWidth} />
    <Slider label="Shift t" min={-1.5} max={1.5} step={0.025} unit=" s" value={shift} onChange={setShift} />
    <div className="course-actions">
      <button type="button" disabled={shift <= -1.5} onClick={() => setShift(Math.max(-1.5, +(shift - 0.025).toFixed(3)))}>Previous</button>
      <button type="button" disabled={shift >= 1.5} onClick={() => setShift(Math.min(1.5, +(shift + 0.025).toFixed(3)))}>Next</button>
      <button type="button" aria-pressed={geometry} onClick={() => setGeometry(!geometry)}>3D overlap</button>
    </div>
    {response === 'exponential' && <p className="course-reading">The decay is sampled over its first second.</p>}
    <p className="course-reading">Overlap area at t <strong>{result.output[result.outputIndex].toFixed(3)}</strong><br />
      FFT agreement <strong>{result.maxError.toExponential(1)} max error</strong></p>
  </>}>
    <Plot title="Flip, shift and multiply" unit="s" axis={result.axis} limits={[0, 1.12]} traces={[
      { label: 'x(τ)', data: result.input, color: PRIMARY }, { label: 'h(t−τ)', data: result.shiftedResponse, color: SECONDARY },
      { label: 'Product', data: result.overlap, color: TERTIARY, dashed: true },
    ]} />
    {geometry && <figure className="course-plot"><figcaption>Input, shifted response and product on parallel planes</figcaption>
      <DrawArea label="Three-dimensional overlap showing aligned time positions for input, response and product" draw={(ctx, w, h) => {
        const right = Math.max(125, w - 60);
        const project = (i: number, plane: number, value: number) =>
          [30 + (right - 65) * i / (result.axis.length - 1) + plane * 22, h - 30 - plane * 41 - value * 48 - i * 0.19];
        const traces = [[result.input, PRIMARY, 'x(τ)'], [result.shiftedResponse, SECONDARY, 'h(t−τ)'], [result.overlap, TERTIARY, 'Product']] as const;
        [...traces].reverse().forEach(([samples, color, name], i) => {
          const plane = 2 - i;
          drawPath(ctx, [project(0, plane, 0), project(samples.length - 1, plane, 0)], '#506981');
          if (plane === 2) samples.forEach((sample, j) => {
            if (sample > 0) drawPath(ctx, [project(j, plane, 0), project(j, plane, sample)], '#7a71bf');
          });
          drawPath(ctx, samples.map((sample, j) => project(j, plane, sample)), color, 2);
          const label = project(samples.length - 1, plane, 0);
          ctx.font = '12px system-ui';
          ctx.fillStyle = color;
          ctx.fillText(name, label[0] + 4, label[1]);
        });
      }} />
    </figure>}
    <Plot title="System output · convolution and inverse FFT(XH)" unit="s" axis={result.outputAxis} limits={[0, 0.86]} traces={[
      { label: 'Direct convolution', data: result.output, color: PRIMARY },
      { label: 'Inverse FFT(XH)', data: result.inverseProduct, color: TERTIARY, dashed: true },
    ]} points={{ x: [result.outputAxis[result.outputIndex]], y: [result.output[result.outputIndex]], color: SECONDARY }} />
    <Prediction question="What shape do two identical rectangular pulses produce?" answer="A triangle. As one pulse slides past the other, their overlap grows linearly to its maximum at zero shift and then falls linearly back to zero." />
  </LabGrid>;
}

function RandomVariablesLab() {
  const [kind, setKind] = useState<Distribution>('bernoulli');
  const [probability, setProbability] = useState(0.3);
  const [scale, setScale] = useState(1);
  const [seed, setSeed] = useState(417);
  const parameter = kind === 'bernoulli' ? probability : scale;
  const result = useMemo(() => distributionExample(kind, parameter, seed), [kind, parameter, seed]);
  const bounds: [number, number] = [0, 1.12 * Math.max(...result.theory, ...result.empirical)];
  return <LabGrid controls={<>
    <Choices label="Distribution" options={[[ 'bernoulli', 'Bernoulli' ], [ 'uniform', 'Uniform' ], [ 'gaussian', 'Gaussian' ]]} value={kind} onChange={setKind} />
    {kind === 'bernoulli' ? <Slider label="Probability P(X = 1)" min={0.05} max={0.95} step={0.05} value={probability} onChange={setProbability} /> :
      <Slider label={kind === 'uniform' ? 'Half-width' : 'Standard deviation'} min={0.25} max={2} step={0.05} value={scale} onChange={setScale} />}
    <div className="course-actions"><button type="button" onClick={() => setSeed(seed + 1)}>Resample</button></div>
    <p className="course-reading">Seed <strong>{seed}</strong> · 2,048 samples<br />Mean <strong>{result.sampleMean.toFixed(3)}</strong> vs. {result.expectedMean.toFixed(3)} theory<br />
      Variance <strong>{result.sampleVariance.toFixed(3)}</strong> vs. {result.expectedVariance.toFixed(3)} theory</p>
  </>}>
    {result.discrete ? <Plot title="Probability mass · theoretical values" unit="x" axis={[-0.35, 1.35]} limits={bounds} traces={[]}
      points={{ x: result.bins, y: result.theory, color: PRIMARY }} /> :
      <Plot title="Probability density" unit="x" axis={result.bins} limits={bounds} traces={[
        { label: 'Theory', data: result.theory, color: PRIMARY }, { label: 'Estimated density', data: result.empirical, color: TERTIARY },
      ]} />}
    {result.discrete && <p className="course-reading">Sampled mass at 0 <strong>{result.empirical[0].toFixed(3)}</strong> · at 1 <strong>{result.empirical[1].toFixed(3)}</strong></p>}
    <Plot title="Cumulative probability P(X ≤ x)" unit="x" axis={result.cdfAxis} limits={[0, 1.08]} traces={[
      { label: 'Theory', data: result.cdf, color: PRIMARY }, { label: 'Empirical CDF', data: result.empiricalCdf, color: TERTIARY, dashed: true },
    ]} />
    <Prediction question="Will a new seed change the theoretical mean?" answer="No. It changes the sampled mean. The distribution parameters, such as the Bernoulli success probability, set the theoretical mean." />
  </LabGrid>;
}

function RandomProcessesLab() {
  const [type, setType] = useState<CourseProcess>('gaussian_white');
  const [sigma, setSigma] = useState(1);
  const [seed, setSeed] = useState(418);
  const result = useMemo(() => processExample(type, sigma, seed), [type, sigma, seed]);
  const peak = Math.max(...result.psd);
  return <LabGrid controls={<>
    <Choices label="Process" options={[[ 'gaussian_white', 'White noise' ], [ 'gaussian_colored', 'Colored noise' ], [ 'constant', 'Random constant' ]]} value={type} onChange={setType} />
    <Slider label="Standard deviation" min={0.25} max={2} step={0.05} value={sigma} onChange={setSigma} />
    <div className="course-actions"><button type="button" onClick={() => setSeed(seed + 1)}>Resample</button></div>
    <p className="course-reading">Seed <strong>{seed}</strong><br />
      Time mean of first record <strong>{result.timeAverage.toFixed(3)}</strong><br />
      Ensemble mean at first sample <strong>{result.ensembleAtZero.toFixed(3)}</strong></p>
  </>}>
    <Plot title="Three records and the nine-record ensemble mean" unit="ms" axis={result.timeMs} traces={[
      ...result.realizations.map((data, i) => ({ label: `Record ${i + 1}`, data, color: [PRIMARY, SECONDARY, TERTIARY][i] })),
      { label: 'Ensemble mean', data: result.ensembleAverage, color: '#eef6ff', dashed: true },
    ]} />
    <div className="course-plots-pair">
      <Plot title="Ensemble autocorrelation" unit="ms" axis={result.lagsMs} traces={[{ label: 'Rₓ(τ)', data: result.correlation, color: PRIMARY }]} />
      <Plot title="One-sided power spectral density" unit="Hz" axis={result.frequencies} limits={[-65, 4]} traces={[
        { label: 'dB relative to peak density', data: result.psd.map((power) => Math.max(-65, 10 * Math.log10(power / peak))), color: SECONDARY },
      ]} />
    </div>
    <Prediction question="Can a stationary process fail to be ergodic?" answer="Yes. In the random constant example the distribution stays the same over time. The average of a single record stays at that record’s random level even as the record grows, while the ensemble mean tends to zero across many records." />
  </LabGrid>;
}

const labComponents = {
  signals: SignalsLab, euler: EulerLab, 'fourier-series': FourierSeriesLab, 'fourier-transform': FourierTransformLab,
  convolution: ConvolutionLab, 'random-variables': RandomVariablesLab, 'random-processes': RandomProcessesLab,
};

export function FoundationLab({ id }: { id: FoundationLabId }) {
  const Component = labComponents[id];
  return <Component />;
}
