import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AM_CARRIER_HZ, AM_LESSONS, AM_MESSAGE_HZ, runCourseAm, runCourseTv, type AmLessonId, type CourseAmSettings } from '../../engine/courseAm';
import { range } from '../../engine/courseFoundations';
import { Choices, LabGrid, Plot, Prediction, PRIMARY, SECONDARY, TERTIARY, Slider } from './LabControls';

function Frame({ title, rgba, width, height }: {
  title: string; rgba: Uint8ClampedArray; width: number; height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const data = ctx.createImageData(width, height);
    data.data.set(rgba);
    ctx.putImageData(data, 0, 0);
  }, [rgba, width, height]);
  return <figure className="course-plot course-video"><figcaption>{title}</figcaption>
    <canvas ref={ref} width={width} height={height} role="img" aria-label={title} />
  </figure>;
}

const predictions = {
  am: ['What happens when μ exceeds 1?', 'The signed envelope crosses zero. An envelope detector folds the negative portion upward, which distorts the output. A synchronous detector recovers the signed baseband.'],
  'dsb-sc': ['What should remain at a 90° phase error?', 'The detector scales the message by cos θ. At 90° the ideal message contribution is zero. A small residual remains from channel noise.'],
  ssb: ['What does positive receiver mistuning do to the recovered tone?', 'A higher receiver oscillator moves the USB tone down in frequency and the LSB tone up. Which sideband is selected determines the direction of the shift.'],
  vsb: ['Why keep part of the lower sideband?', 'A gradual transition around the carrier is practical for low-frequency picture detail. The complementary sideband gains add to a constant under coherent detection. Receiver filtering can still remove fine detail.'],
} as const;

const modulatorBlocks = {
  am: ['Add 1 to μm(t)', 'Multiply by carrier', 'Transmit both sidebands + carrier'],
  'dsb-sc': ['Feed m(t) to a balanced mixer', 'Multiply by carrier', 'Transmit both sidebands'],
  ssb: ['Split m(t) into I and Hilbert Q', 'Mix with quadrature carriers', 'Sum for LSB or subtract for USB'],
  vsb: ['Generate DSB-SC', 'Shape the two sidebands', 'Transmit USB + lower vestige'],
} as const;

export function AmLab({ id }: { id: AmLessonId }) {
  const [settings, setSettings] = useState<CourseAmSettings>({
    lesson: id, index: 0.8, detector: 'envelope', phaseDeg: 0, sideband: 'USB',
    fineOffsetHz: 0, vestige: 0.25, receiverBandwidth: 160,
  });
  const update = (patch: Partial<CourseAmSettings>) => setSettings((value) => ({ ...value, ...patch }));
  const result = useMemo(() => runCourseAm(settings), [settings]);
  const tv = useMemo(() => id === 'vsb' ? runCourseTv(settings.vestige, settings.receiverBandwidth) : null,
    [id, settings.vestige, settings.receiverBandwidth]);
  const lesson = AM_LESSONS[id];
  const { freqsHz, magnitudesDB } = result.spectrum;
  const firstBin = freqsHz.findIndex((f) => f >= AM_CARRIER_HZ - 2000);
  const lastBin = freqsHz.findIndex((f) => f > AM_CARRIER_HZ + 2000);
  const envelope = id === 'am' && settings.detector === 'envelope';
  const detectorBlocks = envelope ? ['Take envelope magnitude', 'Remove DC', 'Scale by 1/μ'] :
    ['Multiply by local oscillator', 'Low-pass filter', id === 'am' ? 'Remove DC and scale by 1/μ' : 'Recover baseband'];
  const [question, answer] = predictions[id];
  const shortWindow = id === 'vsb' ? 480 : 168;

  return <LabGrid controls={<>
    {id === 'am' && <>
      <Slider label="Modulation index μ" min={0.1} max={1.8} step={0.05} value={settings.index} onChange={(index) => update({ index })} />
      <Choices label="Detector" options={[[ 'envelope', 'Envelope' ], [ 'synchronous', 'Synchronous' ]]} value={settings.detector}
        onChange={(detector) => update({ detector })} />
      <p className="course-reading">{settings.index > 1 ? 'Overmodulated' : 'Within envelope limit'}</p>
    </>}
    {id === 'dsb-sc' && <Slider label="Receiver phase error" min={0} max={180} step={5} unit="°" value={settings.phaseDeg} onChange={(phaseDeg) => update({ phaseDeg })} />}
    {id === 'ssb' && <>
      <Choices label="Sideband" options={[[ 'USB', 'Upper · USB' ], [ 'LSB', 'Lower · LSB' ]]} value={settings.sideband}
        onChange={(sideband) => update({ sideband })} />
      <Slider label="Receiver fine tuning" min={-500} max={500} step={25} unit=" Hz" value={settings.fineOffsetHz} onChange={(fineOffsetHz) => update({ fineOffsetHz })} />
    </>}
    {id === 'vsb' && <>
      <Slider label="Vestige ratio" min={0.05} max={0.5} step={0.05} value={settings.vestige} onChange={(vestige) => update({ vestige })} />
      <Slider label="Receiver bandwidth" min={20} max={160} step={5} unit=" kHz" value={settings.receiverBandwidth}
        onChange={(receiverBandwidth) => update({ receiverBandwidth })} />
    </>}
    <p className="course-reading">Message bandwidth W <strong>{AM_MESSAGE_HZ} Hz</strong><br />
      Nominal RF bandwidth <strong>{Math.round(result.bandwidth)} Hz</strong><br />
      Recovered RMS <strong>{result.recoveredRms.toFixed(3)}</strong>
      {id === 'ssb' && <><br />Recovered peak <strong>{Math.round(result.recoveredPeakHz)} Hz</strong></>}
      {tv && <><br />Picture PSNR <strong>{tv.psnrDB.toFixed(1)} dB</strong></>}
    </p>
    <a className="course-world-link" href={`/commworld?demo=${id}`}>{lesson.station} <ArrowUpRight size={17} aria-hidden="true" /></a>
  </>}>
    <Plot title="Message before modulation" unit="ms" axis={result.timeMs.slice(0, shortWindow)} limits={[-1.2, 1.2]} traces={[
      { label: 'Message', data: result.original.slice(0, shortWindow), color: PRIMARY },
    ]} />
    <Plot title="Transmitted spectrum · 6 kHz teaching carrier" unit="Hz" axis={freqsHz.slice(firstBin, lastBin)} limits={[-72, 7]} traces={[
      { label: 'Amplitude (dB relative to unit amplitude)', data: magnitudesDB.slice(firstBin, lastBin), color: SECONDARY },
    ]} />
    <Plot title="Recovered message" unit="ms" axis={result.timeMs.slice(0, shortWindow)} limits={[-1.3, 1.3]} traces={[
      { label: 'Original', data: result.original.slice(0, shortWindow), color: TERTIARY, dashed: true },
      { label: 'Recovered', data: result.recovered.slice(0, shortWindow), color: PRIMARY },
    ]} />
    <details className="course-prediction course-diagrams">
      <summary>Modulator and detector diagram</summary>
      <div className="course-diagram-row"><strong>Message → RF spectrum</strong>
        <ol>{modulatorBlocks[id].map((block) => <li key={block}>{block}</li>)}</ol></div>
      <div className="course-diagram-row"><strong>Received RF → recovered message</strong>
        <ol>{detectorBlocks.map((block) => <li key={block}>{block}</li>)}</ol></div>
    </details>
    {tv && <>
      <div className="course-plots-pair">
        <Frame title="Studio test pattern" rgba={tv.sourceRgba} width={tv.width} height={tv.height} />
        <Frame title="Recovered TV picture" rgba={tv.recoveredRgba} width={tv.width} height={tv.height} />
      </div>
      <Plot title="Picture scanline before and after transmission" unit="px" axis={range(tv.width, (i) => i)} limits={[0, 1.05]} traces={[
        { label: 'Original luminance', data: tv.scanlineOriginal, color: TERTIARY, dashed: true },
        { label: 'Recovered luminance', data: tv.scanlineRecovered, color: PRIMARY },
      ]} />
    </>}
    <Prediction question={question} answer={answer} />
  </LabGrid>;
}
