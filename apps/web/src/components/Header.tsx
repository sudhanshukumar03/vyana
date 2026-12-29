import { AlertTriangle, Bell } from 'lucide-react';
import { useHealthStore } from '../store/useHealthStore';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';

export function Header() {
  const { alerts, updateAlert } = useHealthStore();

  const activeAlerts = alerts.filter((alert) => alert.status === 'active');
  const unreadCount = activeAlerts.length;
  const hasCritical = activeAlerts.some((alert) => alert.severity === 'critical');
  const [open, setOpen] = useState(false);
  const [alertError, setAlertError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const dot = (severity: string) =>
    severity === 'critical' ? 'bg-critical' : severity === 'warning' ? 'bg-warn' : 'bg-success';
  const recent = alerts.slice(0, 6);

  return (
    <header className="app-toolbar" aria-label="Quick actions">
      <div className="toolbar-actions">
        <Link
          to="/emergency#sos"
          aria-label="SOS Emergency"
          className="icon-button sos-shortcut"
        >
          <AlertTriangle aria-hidden="true" />
          <span>SOS</span>
        </Link>

        {/* Notifications Tray */}
        <div className="relative" ref={panelRef}>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={open ? 'notifications-panel' : undefined}
            aria-label={
              unreadCount
                ? `Notifications, ${unreadCount} active alert${unreadCount > 1 ? 's' : ''}`
                : 'Notifications, no active alerts'
            }
            className="icon-button relative"
          >
            <Bell aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className={`notification-dot ${hasCritical ? 'bg-critical' : 'bg-warn'}`}
                aria-hidden="true"
              />
            )}
          </button>
          {open && (
            <div
              id="notifications-panel"
              className="notification-panel"
              role="region"
              aria-label="Notifications"
            >
              <div className="px-4 py-3.5 border-b border-line flex items-center justify-between gap-3 bg-surface-soft/40">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-brand" />
                  <h2 className="text-sm font-bold text-ink">Notifications</h2>
                </div>
                <span className="text-[11px] font-semibold text-muted bg-surface px-2 py-0.5 rounded-md border border-line">
                  {unreadCount} active
                </span>
              </div>
              {alertError && <p role="alert" className="p-3 text-xs text-critical bg-critical-bg">{alertError}</p>}
              {recent.length === 0 ? (
                <p className="px-4 py-7 text-xs text-muted text-center">No active notifications.</p>
              ) : (
                recent.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-start gap-3 px-4 py-3.5 border-b border-line last:border-0 hover:bg-surface-soft/30 transition-colors"
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot(alert.severity)}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug text-ink">{alert.title}</p>
                      <p className="text-[11px] text-muted mt-0.5 [overflow-wrap:anywhere] leading-relaxed">
                        {alert.detail}
                      </p>
                      <p className="text-[10px] text-muted mt-1.5 font-mono">
                        {alert.timestamp ? format(new Date(alert.timestamp), 'MMM d, HH:mm') : ''}
                        {alert.status !== 'active' ? ' · resolved' : ''}
                      </p>
                      {alert.status === 'active' && (
                        <div className="flex flex-wrap gap-2 mt-2.5">
                          {!alert.acknowledged_at && (
                            <button
                              type="button"
                              className="ui-button secondary text-xs py-1 px-2.5"
                              onClick={() => {
                                setAlertError('');
                                void updateAlert(alert.id, 'acknowledge').catch(() =>
                                  setAlertError('Could not acknowledge. Please retry.')
                                );
                              }}
                            >
                              Acknowledge
                            </button>
                          )}
                          <button
                            type="button"
                            className="ui-button secondary text-xs py-1 px-2.5"
                            onClick={() => {
                              setAlertError('');
                              void updateAlert(alert.id, 'resolve').catch(() =>
                                setAlertError('Could not resolve. Please retry.')
                              );
                            }}
                          >
                            Resolve
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

      </div>
    </header>
  );
}
