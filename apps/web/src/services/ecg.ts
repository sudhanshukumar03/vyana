import type {ECGBatch} from '../../../../shared/types/ecg';
import { BACK_OFFICE_SOURCE } from './equipment';

export const ECG_WINDOW_MS = 4000;

export function mergeECG(previous:ECGBatch[],incoming:ECGBatch[]) {
  return [...new Map([...previous,...incoming].map(batch=>[batch.id,batch])).values()].sort((a,b)=>a.id-b.id).slice(-24);
}
export function ecgPoints(batches:ECGBatch[],now:number,windowMs=ECG_WINDOW_MS) {
  const simulatedSessions=new Map<string,{first:number;last:number;id:number}>();
  for(const batch of batches) {
    if(batch.source!==BACK_OFFICE_SOURCE)continue;
    const first=Date.parse(batch.observed_at),last=first+(batch.samples.at(-1)?.[0]??0);
    const existing=simulatedSessions.get(batch.session_id);
    simulatedSessions.set(batch.session_id,{
      first:Math.min(first,existing?.first??first),
      last:Math.max(last,existing?.last??last),
      id:Math.max(batch.id,existing?.id??batch.id),
    });
  }
  return batches.flatMap(batch=>{
    const observed=Date.parse(batch.observed_at);
    const session=simulatedSessions.get(batch.session_id);
    const newer=session&&batch.source===BACK_OFFICE_SOURCE
      ? [...simulatedSessions.values()].filter(candidate=>candidate.id>session.id)
      : [];
    return batch.samples.map(([offset,raw,leads],i)=>({
      time:observed+offset,raw,leads,sequence:batch.sequence+i,session:batch.session_id,source:batch.source,
    })).filter(point=>newer.every(candidate=>point.time<candidate.first||point.time>candidate.last));
  }).filter(point=>point.time<=now&&point.time>=now-windowMs)
    .sort((a,b)=>a.time-b.time||a.sequence-b.sequence).slice(-1000);
}
export function latestECGSampleTime(batches:ECGBatch[], now:number) {
  const times=batches.map(batch=>Date.parse(batch.observed_at)+(batch.samples.at(-1)?.[0]??0))
    .filter(time=>Number.isFinite(time)&&time<=now+5000);
  return times.length ? Math.max(...times) : null;
}
export function ecgRange(points:ReturnType<typeof ecgPoints>): [number, number] {
  const attached=points.filter(point=>!point.leads).map(point=>point.raw);
  if(!attached.length)return [0,4095];
  const min=Math.min(...attached),max=Math.max(...attached);
  const padding=Math.max(32, (512-(max-min))/2);
  return [Math.max(0,Math.floor(min-padding)),Math.min(4095,Math.ceil(max+padding))];
}
export function ecgPath(points:ReturnType<typeof ecgPoints>,now:number,[min,max]:[number,number]=[0,4095],start=now-ECG_WINDOW_MS) {
  const duration=Math.max(1,now-start);
  let previous:typeof points[number]|undefined;
  return points.map(point=>{
    const connected=previous&&point.session===previous.session&&point.sequence===previous.sequence+1&&point.time>previous.time&&point.time-previous.time<=20;
    previous=point;
    if(point.leads){previous=undefined;return '';}
    return `${connected?'L':'M'}${((point.time-start)*720/duration).toFixed(2)},${(170-(point.raw-min)*160/(max-min)).toFixed(2)}`;
  }).join(' ');
}
export function ecgCSV(points:ReturnType<typeof ecgPoints>) {
  return ['Observed UTC,Session,Sample sequence,Raw ADC,Lead flags,Source',...points.map(point=>[
    new Date(point.time).toISOString(),point.session,point.sequence,point.raw,point.leads,point.source,
  ].join(','))].join('\n');
}
