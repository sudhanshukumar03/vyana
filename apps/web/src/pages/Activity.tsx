import {useState} from 'react';
import {ArrowUpRight, CalendarDays, ChevronDown, CircleAlert, Clock, Cloud, Flame, Footprints, Map, RefreshCw, Unplug} from 'lucide-react';
import type {GoogleHealthDay} from '../../../../shared/types/google-health';
import {useHealthStore} from '../store/useHealthStore';
import {apiJson,getSessionEpoch} from '../services/api';
import {ActivityTimeline} from '../components/ActivityTimeline';
import {PageHeader} from '../components/PageHeader';

const issues:Record<string,string>={reconnect_required:'Reconnect Google Health to resume syncing.',access_denied:'Google denied activity access. Check your permissions.',rate_limited:'Google asked us to wait. Saved activity is still available.',sync_failed:'The last sync could not finish. Your saved activity is still available.'};
const callbacks:Record<string,string>={denied:'Google connection cancelled.',invalid_state:'That connection request expired. Connect again.',session_expired:'Sign in to Vyana again before connecting Google Health.',permission_missing:'Allow read access to connect your activity.',failed:'Could not connect Google Health. Check your API setup and Google Health profile.'};
const format=(value:number|null|undefined)=>value==null?'—':value.toLocaleString(undefined,{maximumFractionDigits:2});
const dateLabel=(value:string)=>new Date(`${value}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short'});

function RecentSteps({days,selectedDate}:{days:GoogleHealthDay[];selectedDate?:string}) {
  const maxSteps=Math.max(1,...days.map(day=>day.steps??0));
  return (
    <figure className="activity-step-history">
      <figcaption>Recent daily steps</figcaption>
      <ul>
        {days.map(day=>{
          const label=day.steps==null?`${dateLabel(day.date)}: No steps recorded`:`${dateLabel(day.date)}: ${format(day.steps)} steps`;
          return <li key={day.date} aria-current={day.date===selectedDate?'date':undefined} title={label}>
            <span className="sr-only">{label}</span>
            <span className="activity-history-track" aria-hidden="true">
              {day.steps==null?<i className="activity-history-missing"/>:<i style={{height:`${day.steps/maxSteps*100}%`}}/>}
            </span>
            <span aria-hidden="true">{Number(day.date.slice(-2))}</span>
          </li>;
        })}
      </ul>
    </figure>
  );
}

export default function Activity() {
  const {googleActivity:data,googleActivityError,isGoogleActivitySyncing,syncGoogleActivity,disconnectGoogleActivity}=useHealthStore();
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[selectedDate,setSelectedDate]=useState(''),[syncFeedback,setSyncFeedback]=useState('');
  const callback=new URLSearchParams(window.location.search).get('google');
  const days=data?.days??[],availableDays=days.filter(day=>[day.steps,day.distance_km,day.active_calories_kcal,day.active_minutes].some(value=>value!=null));
  const date=availableDays.some(day=>day.date===selectedDate)?selectedDate:data?.today;
  const selectedDay=days.find(day=>day.date===date),latestDay=availableDays.at(-1);
  const connected=Boolean(data?.connected),configured=Boolean(data?.configured),working=busy||isGoogleActivitySyncing;
  const hasSelectedRecords=availableDays.some(day=>day.date===date);
  async function connect() {
    setBusy(true);setError('');const epoch=getSessionEpoch();
    try{const result=await apiJson<{url:string}>('/integrations/google-health/connect',{method:'POST'});
      if(epoch!==getSessionEpoch())return;
      const url=new URL(result.url);if(url.origin!=='https://accounts.google.com')throw Error('Invalid connection address.');
      window.location.assign(url.href);
    }catch(e){if(epoch===getSessionEpoch())setError(e instanceof Error?e.message:'Could not start the connection.');}
    finally{setBusy(false);}
  }
  async function sync() {
    setBusy(true);setSyncFeedback('');const epoch=getSessionEpoch(),previous=data?.last_attempt_at;
    try{await syncGoogleActivity();if(epoch!==getSessionEpoch())return;
      const current=useHealthStore.getState();
      if(!current.googleActivityError&&!current.googleActivity?.error_code)setSyncFeedback(current.googleActivity?.last_attempt_at===previous?'Already up to date.':'Activity checked.');
    }finally{setBusy(false);}
  }
  async function disconnect(){setBusy(true);setError('');setSyncFeedback('');try{await disconnectGoogleActivity();}finally{setBusy(false);}}
  const notice=error||googleActivityError||(data?.error_code?issues[data.error_code]:null)||(callback&&Object.hasOwn(callbacks,callback)?callbacks[callback]:null);
  const needsReconnect=connected&&['reconnect_required','access_denied'].includes(data?.error_code??'');
  const lastSyncedAt=data?.last_synced_at;
  const stats=[
    {label:'Distance',value:selectedDay?.distance_km,unit:'km',icon:Map},
    {label:'Active time',value:selectedDay?.active_minutes,unit:'min',icon:Clock,test:'activity-active-time'},
    {label:'Active calories',value:selectedDay?.active_calories_kcal,unit:'kcal',icon:Flame,test:'activity-calories'},
  ];
  return <div className="activity-page">
    <PageHeader
        title="Activity"
        action={connected ? (
          <div className="activity-date-control">
            <CalendarDays aria-hidden="true"/>
            <label htmlFor="activity-day" className="sr-only">Showing activity for</label>
            <select id="activity-day" value={date??''} onChange={event=>setSelectedDate(event.target.value)}>
              <option value={data?.today}>Today{data?.today?` · ${dateLabel(data.today)}`:''}</option>
              {[...availableDays].reverse().filter(day=>day.date!==data?.today).map(day=><option key={day.date} value={day.date}>{dateLabel(day.date)}</option>)}
            </select>
          </div>
        ) : undefined}
    />
    {connected&&<div className="activity-sync-bar" role="group" aria-label="Google Health connection">
      <div className="activity-source">
        <span className="activity-source-icon"><Cloud aria-hidden="true"/></span>
        <div>
          <strong>Google Health</strong>
          <p>{lastSyncedAt?<>Last synced <time dateTime={lastSyncedAt}>{new Date(lastSyncedAt).toLocaleString(undefined,{timeZone:data?.timezone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></>:'Awaiting first sync'}</p>
        </div>
      </div>
      <div className="activity-actions">
        <button type="button" disabled={working} className="activity-sync-button" onClick={()=>void sync()} aria-label="Sync activity"><RefreshCw aria-hidden="true"/>{working?'Syncing…':'Sync'}</button>
        <details className="activity-connection">
          <summary>Connection<ChevronDown aria-hidden="true"/></summary>
          <div className="activity-connection-options">
            {data?.account_email&&<p>{data.account_email}</p>}
            <button type="button" disabled={busy} className="ui-button secondary" onClick={()=>void disconnect()}><Unplug aria-hidden="true"/>Disconnect</button>
          </div>
        </details>
      </div>
      {!notice&&(isGoogleActivitySyncing||syncFeedback)&&<p role="status" className="activity-sync-feedback">{isGoogleActivitySyncing?'Checking Google Health…':syncFeedback}</p>}
    </div>}
    {notice&&<div className="activity-message is-error">
      <p role="alert"><CircleAlert aria-hidden="true"/>{notice}</p>
      {needsReconnect&&<button type="button" disabled={busy} className="ui-button secondary" onClick={()=>void connect()}>Reconnect Google Health<ArrowUpRight aria-hidden="true"/></button>}
    </div>}
    {Boolean(data?.metric_warnings?.length)&&<p role="status" className="activity-message">Some values could not refresh. Previous recorded values are retained where available.</p>}
    {!connected&&<section className="activity-connect-card" aria-labelledby="activity-connect-title">
      <span className="activity-connect-symbol"><Footprints aria-hidden="true"/></span>
      <div>
        <h2 id="activity-connect-title">Bring your activity into Vyana</h2>
        <p>Connect Google Health to see steps, distance, active time and calories recorded by your phone or tracker.</p>
        {configured?<button type="button" disabled={busy} className="ui-button primary" onClick={()=>void connect()}>Connect Google Health<ArrowUpRight aria-hidden="true"/></button>:<p className="activity-setup-note">Google Health connection setup is pending.</p>}
      </div>
    </section>}
    {connected&&<section className="activity-step-card" aria-labelledby="activity-steps-title">
      <div className="activity-step-heading">
        <h2 id="activity-steps-title">Recorded steps</h2>
        <span><Footprints aria-hidden="true"/></span>
      </div>
      <div className="activity-step-summary">
        <div>
          <strong className="activity-step-value" data-testid="activity-steps">{format(selectedDay?.steps)}</strong>
          {!hasSelectedRecords&&<div className="activity-empty-day">
            <p>No activity recorded for today yet.</p>
            {latestDay&&<button type="button" onClick={()=>setSelectedDate(latestDay.date)}>View {dateLabel(latestDay.date)}<ArrowUpRight aria-hidden="true"/></button>}
          </div>}
          {hasSelectedRecords&&selectedDay?.steps==null&&<p className="activity-step-note">No steps recorded for this date.</p>}
        </div>
        {days.some(day=>day.steps!=null)&&<RecentSteps days={days} selectedDate={date}/>}
      </div>
      <dl className="activity-metrics">
        {stats.map(({label,value,unit,icon:Icon,test})=><div key={label} className="activity-metric">
          <dt><Icon aria-hidden="true"/>{label}</dt>
          <dd data-testid={test}>{format(value)} <span>{unit}</span></dd>
        </div>)}
      </dl>
      {date&&data&&<ActivityTimeline key={`${data.account_email}:${data.timezone}:${date}:${data.last_synced_at}:${data.metric_warnings?.join(',')}`} date={date} timezone={data.timezone} days={days}/>}
    </section>}
  </div>;
}
