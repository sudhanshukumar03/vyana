import { Link } from 'react-router-dom';
import { ECGWaveform } from '../components/ECGWaveform';
import { MetricRow } from '../components/MetricRow';
import { PageHeader } from '../components/PageHeader';
import { currentSensorReadings, liveEquipment, readingSourceLabel } from '../services/equipment';
import { useSensorPresentation } from '../store/useSensorPresentation';

export default function Vitals() {
  const { vitals, device, freshness, previewEnabled, previewFields } = useSensorPresentation();
  const equipment = previewEnabled ? null : liveEquipment(device);
  const current = currentSensorReadings(vitals ?? {}, equipment);
  const hasReadings = current.heart_rate != null || current.spo2 != null || current.temperature != null;

  return (
    <div className="page-stack">
      <PageHeader title="Vitals" />
      <section aria-labelledby="current-vitals-title" className="space-y-4">
        <div className="section-heading">
          <div>
            <h2 id="current-vitals-title">{previewEnabled ? 'Current readings' : 'Live readings only'}</h2>
            {hasReadings && <p className="surface-description">
              {previewEnabled ? 'Demo mode · includes simulated data' : readingSourceLabel(current.fromEquipment ? device?.source : vitals?.source)}
            </p>}
          </div>
          <Link className="ui-button secondary" to="/trends">View trends</Link>
        </div>
        {hasReadings ? (
          <MetricRow data={vitals ?? {}} equipment={equipment} previewFields={previewFields} vitalsOnly />
        ) : (
          <div className="surface text-sm text-muted">
            <p>No vitals data available</p>
            {freshness.state === 'stale' && <p className="mt-1">The last readings are stale. Check the sensor connection.</p>}
          </div>
        )}
      </section>
      <ECGWaveform />
    </div>
  );
}
