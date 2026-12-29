import {useEffect,useState} from 'react';
import {apiJson} from '../services/api';
import {useHealthStore} from '../store/useHealthStore';
import {readingSourceLabel} from '../services/equipment';
import type {EquipmentSnapshot} from '../../../../shared/types/health';
import { TrendPlot } from './TrendPlot';

type Row={id:number;observed_at:string;source:string;equipment:EquipmentSnapshot};
type View = 'records' | 'trends';

export function EquipmentHistory({view = 'records'}: {view?: View}) {
  const owner=useHealthStore(state=>state.user?.id),device=useHealthStore(state=>state.device?.id);
  return <OwnedEquipmentHistory key={`${owner}:${device}`} view={view}/>;
}
function OwnedEquipmentHistory({view}: {view: View}) {
  const showTrend = view === 'trends';
  const observed=useHealthStore(state=>state.device?.equipment?.observed_at);
  const [rows,setRows]=useState<Row[]>([]),[pages,setPages]=useState<number[]>([]),[error,setError]=useState('');
  const cursor=pages.at(-1);
  const [metric,setMetric]=useState<'temperature_c'|'heart_rate'|'spo2'>('temperature_c');
  const labels={temperature_c:'Probe temperature (°C)',heart_rate:'Heart rate (bpm)',spo2:'SpO2 (%)'};
  const units={temperature_c:'°C',heart_rate:'bpm',spo2:'%'};
  useEffect(()=>{
    const controller=new AbortController();
    void apiJson<Row[]>(`/equipment/history?limit=50${cursor?`&before=${cursor}`:''}`,{signal:controller.signal})
      .then(value=>{setRows(value);setError('');}).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load sensor history.');});
    return ()=>controller.abort();
  },[observed,cursor]);
  const value=(n:number|null|undefined)=>n==null?'—':n.toLocaleString();
  return <section className={showTrend ? 'surface trend-panel' : 'surface'} aria-labelledby="equipment-history-title">
    <div className={showTrend ? 'trend-panel-heading' : undefined}>
      <div>
        <h2 id="equipment-history-title" className="surface-title">{showTrend ? 'Individual sensor trends' : 'Individual sensor history'}</h2>
        <p className="surface-description">{showTrend ? 'Channel readings from your selected device.' :
          'Snapshots from the selected device, retained for 30 days. ADC values summarize the ECG input.'}</p>
      </div>
      {showTrend && <div>
        <label className="field-label" htmlFor="partial-trend-channel">Sensor channel</label>
        <select id="partial-trend-channel" className="ui-input" value={metric} onChange={event=>setMetric(event.target.value as typeof metric)}>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>}
    </div>
    {error && <p role="alert" className="text-critical mt-3">{error}</p>}
    {showTrend && <TrendPlot points={rows.map(row => ({time: Date.parse(row.observed_at), value: row.equipment[metric]}))}
      label={labels[metric]} unit={units[metric]} empty="No recorded values for this channel." />}
    {!showTrend && <div className="table-scroll mt-4" tabIndex={0} role="region" aria-label="Individual sensor history table">
      <table><thead><tr><th>Recorded</th><th>Heart rate (bpm)</th><th>SpO2 (%)</th><th>Probe (°C)</th><th>ECG input</th><th>ADC</th><th>Source</th></tr></thead>
        <tbody>{rows.length?rows.map(row=><tr key={row.id}><td>{new Date(row.observed_at).toLocaleString()}</td><td>{value(row.equipment.heart_rate)}</td><td>{value(row.equipment.spo2)}</td><td>{value(row.equipment.temperature_c)}</td><td>{row.equipment.ecg_status}</td><td>{value(row.equipment.ecg_raw_adc)}</td><td>{readingSourceLabel(row.source)}</td></tr>):<tr><td colSpan={7}>No sensor snapshots recorded yet.</td></tr>}</tbody>
      </table>
    </div>}
    {(pages.length > 0 || rows.length >= 50) && <div className="flex flex-wrap gap-3 mt-4"><button type="button" className="ui-button secondary" disabled={!pages.length} onClick={()=>setPages(previous=>previous.slice(0,-1))}>Newer snapshots</button><button type="button" className="ui-button secondary" disabled={rows.length<50} onClick={()=>setPages(previous=>[...previous,rows.at(-1)!.id])}>Older snapshots</button></div>}
  </section>;
}
