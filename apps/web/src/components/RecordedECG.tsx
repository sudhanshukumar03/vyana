import { useEffect, useMemo, useState } from 'react';
import type { ECGBatch, ECGStream } from '../../../../shared/types/ecg';
import { apiJson } from '../services/api';
import { ECG_WINDOW_MS, ecgCSV, ecgPath, ecgPoints, ecgRange, latestECGSampleTime, mergeECG } from '../services/ecg';

const SIMULATOR_BUFFER_MS = 1800;

export function RecordedECG({ device, connected, simulator }: { device: string; connected: boolean; simulator: boolean }) {
  const [batches, setBatches] = useState<ECGBatch[]>([]);
  const [error, setError] = useState('');
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [playbackNow, setPlaybackNow] = useState(Date.now);

  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let cursor = 0;
    let busy = false;
    const update = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      setNow(Date.now());
      try {
        const stream = await apiJson<ECGStream>(
          `/ecg/stream?device=${encodeURIComponent(device)}${cursor ? `&after=${cursor}` : ''}`,
          { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) }
        );
        if (controller.signal.aborted) return;
        if (stream.device_id !== device) {
          setBatches([]);
          setError('Device selection changed. Waiting for the selected device.');
          return;
        }
        if (!cursor) setBatches(stream.batches);
        else setBatches((previous) => mergeECG(previous, stream.batches));
        cursor = stream.cursor;
        setError('');
        setNow(Date.now());
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error ? reason.message : 'Waveform could not be loaded. Retrying automatically.'
          );
        }
      } finally {
        busy = false;
      }
    };
    void update();
    const timer = window.setInterval(() => void update(), simulator ? 350 : 1000);
    const wake = () => void update();
    document.addEventListener('visibilitychange', wake);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [device, paused, simulator]);

  const latest = latestECGSampleTime(batches, now);
  useEffect(() => {
    if (!simulator || paused || latest === null) return;
    const finish = latest + SIMULATOR_BUFFER_MS;
    let previousFrame = -Infinity;
    let frame: number;
    const advance = (timestamp: number) => {
      const currentTime = Date.now();
      if (timestamp - previousFrame >= 1000 / 30 || currentTime >= finish) {
        setPlaybackNow(currentTime);
        previousFrame = timestamp;
      }
      if (currentTime < finish) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [latest, paused, simulator]);

  const windowEnd = latest === null ? now : simulator ? Math.min(latest, playbackNow - SIMULATOR_BUFFER_MS) : latest;
  const bufferedPoints = useMemo(() => latest === null ? [] : ecgPoints(
    batches, latest, ECG_WINDOW_MS + (simulator ? SIMULATOR_BUFFER_MS : 0)
  ), [batches, latest, simulator]);
  const points = bufferedPoints.filter(point => point.time >= windowEnd - ECG_WINDOW_MS && point.time <= windowEnd);
  const range = ecgRange(points);
  const windowStart = points[0]?.time ?? windowEnd;
  const durationSeconds = (windowEnd - windowStart) / 1000;
  const durationLabel = durationSeconds.toLocaleString(undefined, { maximumFractionDigits: 3 });
  const path = ecgPath(points, windowEnd, range, simulator ? windowEnd - ECG_WINDOW_MS : windowStart);
  const stale = latest !== null && (!connected || now - latest > ECG_WINDOW_MS);
  const clipped = points.filter((point) => !point.leads && (point.raw <= 5 || point.raw >= 4090)).length;
  const hasTrace = path.includes('L');

  const download = () => {
    const url = URL.createObjectURL(new Blob([ecgCSV(points)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vyana-loaded-ecg-samples.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3" aria-label="Recorded ECG waveform">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <p className="text-xs text-slate-300 font-mono">
          {paused
            ? 'Paused display'
            : stale
            ? 'Last recorded window · waiting for new samples'
            : hasTrace
            ? 'Receiving samples'
            : points.length && points.every(point => point.leads)
            ? 'Sensor reports leads off'
            : 'Waiting for fresh waveform samples'}{' '}
          · {simulator ? 'Simulated samples' : 'Raw input, rhythm unclassified'}
        </p>
        {points.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="px-3 py-1.5 rounded-xl font-mono text-xs font-semibold transition-all bg-white/10 hover:bg-white/15 text-white/90 border border-white/15 backdrop-blur-md shadow-xs"
              aria-pressed={paused}
              onClick={() => setPaused((value) => !value)}
            >
              {paused ? 'Resume waveform' : 'Pause waveform'}
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-xl font-mono text-xs font-semibold transition-all bg-white/10 hover:bg-white/15 text-white/90 border border-white/15 backdrop-blur-md shadow-xs"
              onClick={download}
            >
              Export loaded ECG samples
            </button>
          </div>
        )}
      </div>

      {error && <p role="status" className="text-sm text-critical font-mono">{error}</p>}

      {hasTrace && (
        <>
          <div className="text-xs text-slate-400 font-mono">{durationLabel} s of samples · {range[0]}–{range[1]} ADC counts</div>
          <div className="rounded-xl overflow-hidden border border-white/10 bg-[#060B14]">
            <svg
              viewBox="0 0 720 180"
              preserveAspectRatio="none"
              className="w-full h-44"
              role="img"
              aria-label={simulator ? 'Recorded simulated ECG samples' : 'Recorded raw ECG input. Gaps show missing samples or lead-off.'}
            >
              <defs>
                <pattern id="rec-ecg-grid-dark" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M24 0H0V24" fill="none" stroke="rgba(56, 189, 248, 0.08)" strokeWidth="0.75" />
                </pattern>
              </defs>
              <rect width="720" height="180" fill="url(#rec-ecg-grid-dark)" />
              <path d="M0 10H720 M0 90H720 M0 170H720" fill="none" stroke="rgba(56, 189, 248, 0.15)" />
              <path d={path} fill="none" stroke="#38BDF8" strokeWidth="2.2" />
            </svg>
          </div>
          <div className="text-xs text-slate-400 font-mono flex flex-wrap justify-between gap-2">
            <span>First sample</span><span>Last sample</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed font-mono">
            {points.length} loaded samples · {clipped} clipped while leads attached. Last sample:{' '}
            {new Date(points.at(-1)!.time).toLocaleTimeString()}. Gaps preserve missing samples and lead-off periods.
          </p>
        </>
      )}

      {points.length > 0 && (
        <details>
          <summary className="text-sm cursor-pointer text-slate-300 font-mono">
            Inspect loaded sample values
          </summary>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Loaded ECG sample values">
            <table>
              <caption className="text-sm text-slate-400">
                Latest 25 loaded samples; export includes all loaded samples.
              </caption>
              <thead>
                <tr>
                  <th>UTC time</th>
                  <th>Sequence</th>
                  <th>Raw ADC</th>
                  <th>Lead flags</th>
                </tr>
              </thead>
              <tbody>
                {points.slice(-25).map((point) => (
                  <tr key={`${point.session}:${point.sequence}`}>
                    <td>{new Date(point.time).toISOString()}</td>
                    <td>{point.sequence}</td>
                    <td>{point.raw}</td>
                    <td>{point.leads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
