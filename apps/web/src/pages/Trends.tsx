import { useState } from 'react';
import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EquipmentHistory } from '../components/EquipmentHistory';
import { PageHeader } from '../components/PageHeader';
import { TrendPlot } from '../components/TrendPlot';
import { useSensorPresentation } from '../store/useSensorPresentation';
import './trends.css';

const measurements = [
  { key: 'heart_rate', label: 'Heart rate', unit: 'bpm' },
  { key: 'spo2', label: 'Blood oxygen', unit: '%' },
  { key: 'temperature', label: 'Temperature', unit: '°C' },
] as const;

export default function Trends() {
  const { historicalVitals } = useSensorPresentation();
  const [measurement, setMeasurement] = useState<(typeof measurements)[number]>(measurements[0]);
  const points = historicalVitals.map(row => ({ time: Date.parse(row.timestamp), value: row[measurement.key] }));

  return (
    <div className="page-stack trends-page">
      <PageHeader title="Trends" action={
        <Link to="/history" className="ui-button secondary"><History aria-hidden="true" /> View records</Link>
      } />
      <section className="surface trend-panel" aria-labelledby="vital-trends-title">
        <div className="trend-panel-heading">
          <div>
            <h2 id="vital-trends-title" className="surface-title">Recent vital trends</h2>
            <p className="surface-description">Measurements from your recent vital records.</p>
          </div>
          <div className="trend-picker" role="group" aria-label="Vital measurement">
            {measurements.map(item => (
              <button key={item.key} type="button" aria-pressed={item.key === measurement.key}
                onClick={() => setMeasurement(item)}>{item.label}</button>
            ))}
          </div>
        </div>
        {historicalVitals.some(row => row.source === 'DisplayPreview') &&
          <p className="trend-preview">Includes simulated preview data.</p>}
        <TrendPlot points={points} label={`${measurement.label} (${measurement.unit})`}
          unit={measurement.unit} empty="No readings available for this measurement." />
      </section>
      <EquipmentHistory view="trends" />
    </div>
  );
}