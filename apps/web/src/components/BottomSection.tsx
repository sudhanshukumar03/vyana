import {type Alert,type DeviceStatus as DeviceData} from '../store/useHealthStore';
import { Cpu, AlertTriangle, Info, ArrowUpRight } from 'lucide-react';
import {Link} from 'react-router-dom';
import { readingSourceLabel } from '../services/equipment';

export function DeviceStatus({ alerts, device }: { alerts?: Alert[]; device?: DeviceData }) {
  const recent = alerts?.slice(0, 3) ?? [];
  const online=Boolean(device?.active&&device.connected);
  const status=!device?'Not set up':!device.active?'Inactive':online?'Online':'Offline';
  const recordedTime=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?
    new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):null;
  const lastSeen=recordedTime(device?.last_seen);
  return (
    <section className="surface device-alerts-card" aria-labelledby="device-alerts-title">
      <header className="device-alerts-heading">
        <h2 id="device-alerts-title" className="surface-title">Device & alerts</h2>
        {status !== 'Offline' && (
          <span className={`device-link-status${online?' is-online':''}`}><span aria-hidden="true"/>{status}</span>
        )}
      </header>
        <div className="device-summary">
          <span className="device-summary-icon"><Cpu aria-hidden="true" /></span>
          <div className="min-w-0">
            <h3>{device?.device_name ?? 'No device added'}</h3>
            <p>{device ? readingSourceLabel(device.source) : 'Add your sensor hub in Settings.'}</p>
            {device&&<p>Last seen: {lastSeen??'No heartbeat received'}</p>}
            {device?.battery!=null&&<p>Battery: {device.battery}%</p>}
          </div>
        </div>
        <div className="device-alerts-label"><h3>Recent alerts</h3>{Boolean(alerts?.length)&&<span>{alerts!.length} {alerts!.length===1?'alert':'alerts'}</span>}</div>
        {recent.length ? (
          <ul className="device-alert-list">
            {recent.map(alert => {
              const Icon=alert.severity==='info'?Info:AlertTriangle;
              return <li key={alert.id} data-severity={alert.severity} data-state={alert.status}>
                <Icon aria-hidden="true"/>
                <div><strong>{alert.title}</strong><p>{recordedTime(alert.timestamp)?<><time dateTime={alert.timestamp}>{recordedTime(alert.timestamp)}</time><span aria-hidden="true"> · </span></>:null}<span className="device-alert-state">{alert.status==='active'?'Active':'Resolved'}</span></p></div>
              </li>;
            })}
          </ul>
        ) : (
          <p className="device-alert-empty">No recent alerts recorded.</p>
        )}
      {alerts&&alerts.length>recent.length&&<p className="device-alert-more">Showing the first {recent.length} of {alerts.length} alerts.</p>}
      <footer className="device-alerts-footer"><Link to="/settings">Device settings<ArrowUpRight aria-hidden="true"/></Link></footer>
    </section>
  );
}
