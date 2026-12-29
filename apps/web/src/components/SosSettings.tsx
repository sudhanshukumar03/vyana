import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Download, Mail } from 'lucide-react';
import type { SosCapabilities, SosIncident, SosOverview, SosPreferences } from '../../../../shared/types/sos';
import { apiJson } from '../services/api';
import { sosNotificationLabel } from '../services/sos';
import { useHealthStore } from '../store/useHealthStore';

type ToggleKey = { [K in keyof SosPreferences]: SosPreferences[K] extends boolean ? K : never }[keyof SosPreferences];
type Action = 'save' | 'report';
type Feedback = { action: Action; message: string; error?: boolean };

const channels = [
  { key: 'email_enabled', capability: 'email', label: 'Email alerts and reports' },
  { key: 'sms_enabled', capability: 'sms', label: 'Text messages' },
  { key: 'call_enabled', capability: 'call', label: 'Voice calls' },
] as const;

const timingFields = [
  { key: 'critical_seconds', label: 'Abnormal reading duration', unit: 'seconds', min: 30, max: 600 },
  { key: 'minimum_samples', label: 'Minimum consecutive readings', unit: '', min: 3, max: 120 },
  { key: 'cancel_seconds', label: 'Time to cancel SOS', unit: 'seconds', min: 15, max: 120 },
  { key: 'cooldown_minutes', label: 'Minimum time between alerts', unit: 'minutes', min: 15, max: 1440 },
] as const;

function SosHistory({ incidents, capabilities }: { incidents: SosIncident[]; capabilities: SosCapabilities }) {
  const recent = incidents.slice(0, 5);
  return (
    <div className="sos-history" aria-label="SOS notification history">
      {recent.length ? recent.map(incident => (
        <article key={incident.id}>
          <h4>{incident.kind === 'daily' ? 'Monitoring report' : incident.kind === 'sensor_fault' ? 'Sensor review' :
            incident.kind === 'automatic' ? 'Automatic SOS' : 'SOS request'}</h4>
          <p className="sos-history-date">
            <time dateTime={incident.created_at}>{new Date(incident.created_at).toLocaleString()}</time>
            {' · '}{incident.status === 'pending' ? 'Countdown running' : incident.status === 'recorded'
              ? 'Recorded without external notifications' : incident.status}
          </p>
          <p>{incident.reason}</p>
          {incident.notifications.map(job => (
            <p key={job.id}>{job.contact_name} · {job.channel === 'call' ? 'Voice call' : job.channel.toUpperCase()}
              {' · '}<strong>{sosNotificationLabel(job, capabilities)}</strong>
            </p>
          ))}
        </article>
      )) : <p>No SOS alerts or reports yet.</p>}
      {recent.some(incident => incident.notifications.some(job => job.status === 'submitted')) &&
        <p className="sos-history-date">Provider accepted confirms submission to the delivery service. Receipt is unverified.</p>}
    </div>
  );
}

export function SosSettings() {
  const contacts = useHealthStore(state => state.contacts);
  const fetchContacts = useHealthStore(state => state.fetchContacts);
  const { hash } = useLocation();
  const [overview, setOverview] = useState<SosOverview | null>(null);
  const [settings, setSettings] = useState<SosPreferences | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const preferencesRevision = useRef(0);

  useEffect(() => {
    if (hash !== '#sos-settings') return;
    const section = document.getElementById('sos-settings');
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }, [hash]);

  useEffect(() => {
    let fetching = false;
    const controller = new AbortController();
    void fetchContacts();
    const refresh = async (initial = false) => {
      if (fetching) return;
      fetching = true;
      const revision = preferencesRevision.current;
      try {
        const value = await apiJson<SosOverview>('/sos', { signal: controller.signal });
        if (controller.signal.aborted) return;
        setOverview(previous => previous && revision !== preferencesRevision.current
          ? { ...value, preferences: previous.preferences }
          : value);
        if (initial) setSettings(value.preferences);
      } catch (err) {
        if (initial && !controller.signal.aborted) {
          setLoadError(err instanceof Error ? err.message : 'SOS settings could not be loaded.');
        }
      } finally {
        fetching = false;
      }
    };
    void refresh(true);
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchContacts, loadAttempt]);

  const update = <K extends keyof SosPreferences>(key: K, value: SosPreferences[K]) => {
    setSettings(previous => previous ? { ...previous, [key]: value } : previous);
    setFeedback(previous => previous?.action === 'save' ? null : previous);
  };

  const toggleContact = (key: 'emergency_contact_ids' | 'report_contact_ids', id: number) => {
    if (!settings) return;
    update(key, settings[key].includes(id) ? settings[key].filter(value => value !== id) : [...settings[key], id]);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings || !overview || busy) return;
    setBusy('save');
    setFeedback(null);
    const payload = { ...settings };
    if (!settings.auto_enabled) {
      // Hidden timing inputs do not take part in form validation.
      for (const { key, min, max } of timingFields) {
        if (!Number.isInteger(payload[key]) || payload[key] < min || payload[key] > max) {
          payload[key] = overview.preferences[key];
        }
      }
    }
    try {
      const saved = await apiJson<SosPreferences>('/sos/preferences', { method: 'PUT', body: JSON.stringify(payload) });
      preferencesRevision.current++;
      setSettings(saved);
      setOverview(previous => previous ? { ...previous, preferences: saved } : previous);
      setFeedback({ action: 'save', message: 'SOS preferences saved.' });
    } catch (err) {
      setFeedback({ action: 'save', message: err instanceof Error ? err.message : 'Settings could not be saved.', error: true });
    } finally {
      setBusy(null);
    }
  };

  const sendReport = async () => {
    setBusy('report');
    setFeedback(null);
    try {
      await apiJson('/sos/report', { method: 'POST' });
      setFeedback({ action: 'report', message: 'Report queued. See delivery history for updates.' });
      const refreshed = await apiJson<SosOverview>('/sos').catch(() => null);
      if (refreshed) setOverview(refreshed);
    } catch (err) {
      setFeedback({ action: 'report', message: err instanceof Error ? err.message : 'Report could not be queued.', error: true });
    } finally {
      setBusy(null);
    }
  };

  const downloadReport = async () => {
    setFeedback(null);
    try {
      const report = await apiJson<unknown>('/sos/report');
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'vyaana-monitoring-report.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setFeedback({ action: 'report', message: err instanceof Error ? err.message : 'Report could not be downloaded.', error: true });
    }
  };

  const check = (key: ToggleKey, label: string, detail?: string, ready?: boolean) => (
    <label key={key} className="sos-option">
      <span>
        <span className="sos-option-title">{label}</span>
        {detail && <span className="sos-help" id={`sos-${key}-detail`}>{detail}</span>}
        {ready !== undefined && <span id={`sos-${key}-detail`} className={`sos-channel-state${ready ? ' is-ready' : ''}`}>
          {ready ? 'Service ready' : 'Setup required'}
        </span>}
      </span>
      <input type="checkbox" aria-label={label} aria-describedby={detail || ready !== undefined ? `sos-${key}-detail` : undefined} checked={Boolean(settings?.[key])}
        onChange={event => update(key, event.target.checked)} />
    </label>
  );

  const renderFeedback = (action: Action) => feedback?.action === action && (
    <p className={feedback.error ? 'sos-feedback is-error' : 'sos-feedback'} role={feedback.error ? 'alert' : 'status'}>
      {feedback.message}
    </p>
  );
  const saved = overview?.preferences;
  const emailAvailable = Boolean(overview?.capabilities.email && saved?.sharing_enabled &&
    saved.email_enabled && saved.report_contact_ids.length);

  return (
    <section id="sos-settings" className="surface sos-settings" aria-labelledby="sos-settings-title" tabIndex={-1}>
      <header className="sos-header">
        <h2 id="sos-settings-title" className="surface-title">SOS and report sharing</h2>
        <p className="surface-description">Choose who receives emergency alerts and monitoring reports.</p>
      </header>
      {!settings || !overview ? (
        <div className="sos-loading">
          {loadError ? <>
            <p role="alert" className="text-critical">{loadError}</p>
            <button type="button" className="ui-button secondary" onClick={() => {
              setLoadError('');
              setLoadAttempt(attempt => attempt + 1);
            }}>Retry</button>
          </> : <p role="status" className="text-muted">Loading SOS preferences…</p>}
        </div>
      ) : (
        <div className="sos-layout">
          <form className="sos-form" onSubmit={event => void save(event)}>
            <fieldset className="sos-form-fields" aria-label="SOS preferences" disabled={busy === 'save'}>
              <div className="sos-consent">
                {check('sharing_enabled', 'Allow SOS alerts and report sharing',
                  'Turning sharing off cancels notifications that are still waiting to send.')}
                {!settings.sharing_enabled && (settings.auto_enabled || settings.daily_report_enabled || settings.fault_report_enabled) &&
                  <p className="sos-help pb-2">Automatic SOS and scheduled reports require sharing. Turn sharing on or switch those features off before saving.</p>}
              </div>
              <fieldset className="sos-group">
                <legend>Recipients</legend>
                {!contacts.length ? (
                  <div className="sos-contact-empty">
                    <p>No emergency contacts saved.</p>
                    <Link className="ui-button secondary" to="/emergency">Manage contacts <ArrowRight aria-hidden="true" /></Link>
                  </div>
                ) : (
                  <ul className="sos-contacts">
                    {contacts.map(contact => (
                      <li key={contact.id}>
                        <div className="sos-contact-details">
                          <strong>{contact.name}{contact.is_doctor ? ' · Doctor' : ''}</strong>
                          <span>{[contact.email, contact.phone].filter(Boolean).join(' · ')}</span>
                        </div>
                        <div className="sos-contact-choices">
                          <label>
                            <input type="checkbox" aria-label={`Emergency alerts for ${contact.name}`}
                              checked={settings.emergency_contact_ids.includes(contact.id)}
                              onChange={() => toggleContact('emergency_contact_ids', contact.id)} />
                            Emergency alerts
                          </label>
                          <label>
                            <input type="checkbox" aria-label={`Reports for ${contact.name}`} disabled={!contact.email}
                              checked={settings.report_contact_ids.includes(contact.id)}
                              onChange={() => toggleContact('report_contact_ids', contact.id)} />
                            {contact.email ? 'Reports' : 'Reports require email'}
                          </label>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              <fieldset className="sos-group">
                <legend>Delivery channels</legend>
                <div className="sos-channels">
                  {channels.map(({ key, label, capability }) => check(key, label, undefined, overview.capabilities[capability]))}
                </div>
                {(settings.sms_enabled || settings.call_enabled) &&
                  <p className="sos-help sos-group-note">Use country codes in saved phone numbers for texts and calls.</p>}
              </fieldset>
              <fieldset className="sos-group">
                <legend>Automatic SOS</legend>
                {check('auto_enabled', 'Enable automatic SOS', 'Monitoring runs on the server even when this page is closed.')}
                {settings.auto_enabled && (
                  <div className="sos-dependent">
                    <p className="sos-help">Project alert rules use repeated fresh readings below 40 or above 150 bpm, or oxygen below 88%. These rules do not diagnose a condition.</p>
                    <div className="sos-timing">
                      {timingFields.map(({ key, label, unit, min, max }) => (
                        <label key={key}>
                          {label}{unit && ` (${unit})`}
                          <input className="ui-input" type="number" min={min} max={max} required value={settings[key] || ''}
                            onChange={event => update(key, Number(event.target.value))} />
                        </label>
                      ))}
                    </div>
                    <p className="sos-help">Invalid optical readings, disconnected ECG leads and clipping do not initiate calls. The current sensor firmware does not classify ECG rhythm.</p>
                  </div>
                )}
              </fieldset>
              <fieldset className="sos-group">
                <legend>Monitoring reports</legend>
                {check('daily_report_enabled', 'Email a daily monitoring report')}
                {settings.daily_report_enabled && (
                  <div className="sos-dependent">
                    <label className="sos-schedule">
                      Daily report hour ({overview.timezone})
                      <select className="ui-input" value={settings.daily_hour} onChange={event => update('daily_hour', Number(event.target.value))}>
                        {Array.from({ length: 24 }, (_, hour) =>
                          <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>)}
                      </select>
                    </label>
                  </div>
                )}
                {check('fault_report_enabled', 'Email sensor-quality reports',
                  'After five minutes of faults, up to once a day per device (UTC).')}
                {settings.email_enabled && check('attach_report', 'Attach the 24-hour readings as a CSV file', 'Includes up to 2,000 recent observations.')}
              </fieldset>
            </fieldset>
            <div className="sos-form-footer">
              {renderFeedback('save')}
              <button className="ui-button" type="submit" disabled={busy !== null}>
                {busy === 'save' ? 'Saving…' : 'Save SOS preferences'}
              </button>
            </div>
          </form>
          <aside className="sos-support" aria-label="Reports and delivery history">
            <section aria-labelledby="sos-report-tools">
              <h3 id="sos-report-tools">On-demand report</h3>
              <div className="sos-report-actions">
                <button className="ui-button secondary" type="button" disabled={busy !== null || !emailAvailable} onClick={() => void sendReport()}>
                  <Mail aria-hidden="true" />Email report now
                </button>
                <button className="ui-button secondary" type="button" onClick={() => void downloadReport()}>
                  <Download aria-hidden="true" />Download report data
                </button>
              </div>
              {!emailAvailable && <p className="sos-help sos-group-note">
                {overview.capabilities.email ? 'Enable sharing and email, then save a report recipient.' : 'Email delivery requires a configured service.'}
              </p>}
              {renderFeedback('report')}
            </section>
            <section aria-labelledby="sos-delivery-history-title">
              <h3 id="sos-delivery-history-title">Delivery history</h3>
              <SosHistory incidents={overview.incidents} capabilities={overview.capabilities} />
            </section>
          </aside>
        </div>
      )}
    </section>
  );
}
