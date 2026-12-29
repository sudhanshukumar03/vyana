import {DeviceManagement} from '../components/DeviceManagement';
import { useState } from 'react';
import { Wifi } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { useHealthStore } from '../store/useHealthStore';
import { isUserAdminOrDev, useIsAdminOrDev, useAdminAccessStore } from '../store/useAdminAccess';
import {SosSettings} from '../components/SosSettings';
import './settings.css';

export default function Settings() {
  const { isConnected, isSocketConnected, freshness, user } = useHealthStore();
  const isAdminOrDev = useIsAdminOrDev();
  const { toggleDevTools } = useAdminAccessStore();

  const isEmailAdmin = isUserAdminOrDev(user?.email);

  const [savedNotice,setSavedNotice]=useState(false);

  const handleExportData = () => {
    const state = useHealthStore.getState();
    const exportData = {
      scope:'Loaded browser snapshot only; not a full account backup',
      exportedAt: new Date().toISOString(),
      profile: state.profile,
      vitals: state.vitals,
      device:state.device,
      activity: state.activity,
      googleActivity:state.googleActivity,
      alerts: state.alerts,
      contacts: state.contacts,
      historicalVitals: state.historicalVitals,
      dailyActivityRecords: state.googleActivity?.days??[]
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vyana-loaded-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="page-stack settings-page">
      <PageHeader title="Settings" />

      <SosSettings />

      <section className="surface">
        <div className="insights-heading"><Wifi aria-hidden="true" /><h2 className="surface-title">Connection status</h2></div>
        <dl className="reading-list">
          <div><dt>Service</dt><dd>{isConnected ? 'Connected' : 'Connecting or unavailable'}</dd></div>
          <div><dt>Live updates</dt><dd>{isSocketConnected ? 'Connected' : 'Reconnecting'}</dd></div>
          <div><dt>Readings</dt><dd>{freshness.state === 'fresh' ? 'Fresh' : freshness.state === 'stale' ? 'Stale' : 'Waiting for data'}</dd></div>
        </dl>
      </section>

      <DeviceManagement/>

      <section className="surface" aria-labelledby="settings-export-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="settings-export-title" className="surface-title">Data export</h2>
            <p className="surface-description">Download data loaded in this session, including your profile, readings, activity, alerts, and contacts.</p>
          </div>
          <button type="button" onClick={handleExportData} className="ui-button secondary">Export loaded snapshot</button>
        </div>
        {savedNotice && <p role="status" className="mt-3 text-sm text-success">Loaded snapshot downloaded.</p>}
      </section>

      <section className="surface" aria-labelledby="test-tools-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="test-tools-title" className="surface-title">Hardware test tools</h2>
            <p className="surface-description">Simulate sensor readings and generate test reports.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAdminOrDev && <Link to="/admin" className="ui-button secondary">Open Back-Office</Link>}
            {!isEmailAdmin && (
              <button type="button" onClick={toggleDevTools} className="ui-button secondary">
                {isAdminOrDev ? 'Hide test tools' : 'Enable Test Tools'}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
