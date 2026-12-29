import {Link} from 'react-router-dom';
import {useSensorPresentation} from '../store/useSensorPresentation';

const number=(value:number)=>value.toLocaleString(undefined,{maximumFractionDigits:1});

export function WellnessScoreSection() {
  const {wellnessScore,wellnessAssessment,freshness,vitals,wellnessPreview}=useSensorPresentation();
  const preview=wellnessPreview||vitals?.source==='BackOffice_Simulator';
  const assessment=wellnessAssessment?.status==='available'&&!wellnessPreview?wellnessAssessment:null;
  const hasScore=wellnessScore!=null;
  const reason=freshness.state==='missing'?'Waiting for a complete set of vital readings.':
    freshness.state==='stale'||!vitals?'A recent set of vital readings is needed.':
    vitals.ecg_status!=='Normal'?'The ECG rhythm is unclassified or outside the score’s supported inputs.':
    'Waiting for the server to calculate the score from recorded readings.';
  return (
    <section className="wellness-score" aria-labelledby="wellness-score-heading">
      <div className="wellness-score-summary">
        <div>
          <h2 id="wellness-score-heading">Prototype sensor score</h2>
          {hasScore?<p>{preview?'Simulated data.':assessment?`${assessment.samples.toLocaleString()} ${assessment.samples===1?'reading':'readings'} in the past 24 hours.`:'Calculated from available sensor readings.'} For wellness tracking only.</p>:<p>{reason}</p>}
        </div>
        {hasScore?<strong className="wellness-score-value">{wellnessScore}<span> / 100</span></strong>:<Link className="review-text-link" to="/vitals">View sensor readings</Link>}
      </div>
      {hasScore&&assessment&&<details className="review-details">
        <summary>How this score was calculated</summary>
        <p className="review-muted">Recorded through <time dateTime={assessment.observed_at}>{new Date(assessment.observed_at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>.</p>
        <dl className="wellness-score-inputs">
          <div><dt>Average pulse</dt><dd>{number(assessment.average_heart_rate)} bpm <span>−{assessment.deductions.heart_rate} points</span></dd></div>
          <div><dt>Average oxygen saturation</dt><dd>{number(assessment.average_spo2)}% <span>−{assessment.deductions.spo2} points</span></dd></div>
          <div><dt>Recorded temperature range</dt><dd>{number(assessment.temperature_min)}–{number(assessment.temperature_max)} °C <span>−{assessment.deductions.temperature} points</span></dd></div>
        </dl>
        {assessment.alert_cap!==null&&<p className="review-muted">The latest reading limits this score to {assessment.alert_cap} points under Vyana’s alert rules.</p>}
      </details>}
    </section>
  );
}
