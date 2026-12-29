import { Sliders, LayoutDashboard, Activity, Target, Settings, TrendingUp, Brain, FileText, Clock, AlertTriangle, Bot, UserRound, LogOut, ChevronDown } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { useIsAdminOrDev } from '../store/useAdminAccess';
import { useHealthStore } from '../store/useHealthStore';

const sections = [
  { label: 'Monitoring', items: [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Vitals', path: '/vitals', icon: Activity },
    { name: 'Activity', path: '/activity', icon: Target },
    { name: 'Trends', path: '/trends', icon: TrendingUp },
    { name: 'History', path: '/history', icon: Clock },
  ] },
  { label: 'Guidance', items: [
    { name: 'AI Assistant', path: '/assistant', icon: Bot },
    { name: 'Wellness', path: '/wellness', icon: Brain },
    { name: 'Reports', path: '/reports', icon: FileText },
  ] },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const showBackOffice = useIsAdminOrDev();
  const logout = useHealthStore(state => state.logout);
  const displayName = useHealthStore(state => state.profile?.full_name?.trim() || state.user?.email?.split('@')[0] || '');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onAccountPage = /^\/(profile|settings)\/?$/i.test(pathname);

  return (
    <aside className="sidebar" aria-label="Vyana navigation">
      <Link to="/" onClick={onNavigate} className="sidebar-brand" aria-label="Vyana home">
        <BrandLogo variant="small" showTagline={false} inverse />
      </Link>
      <nav aria-label="Main navigation">
        {sections.map(section => (
          <div key={section.label}>
            <p className="sidebar-section-label">{section.label}</p>
            {section.items.map(item => (
              <NavLink key={item.path} to={item.path} end={item.path === '/'} onClick={onNavigate} className="sidebar-link">
                <item.icon aria-hidden="true" /><span>{item.name}</span>
              </NavLink>
            ))}
          </div>
        ))}
        {showBackOffice && (
          <NavLink to="/admin" onClick={onNavigate} className="sidebar-link sidebar-back-office">
            <Sliders aria-hidden="true" /><span>Back-Office</span>
          </NavLink>
        )}
      </nav>
      <nav className="sidebar-footer" aria-label="Account and emergency">
        <details className="sidebar-account" key={onAccountPage ? 'account' : 'workspace'}
          data-current={onAccountPage || undefined} open={onAccountPage || undefined}>
          <summary className="sidebar-link">
            <span className="sidebar-account-avatar" aria-hidden="true">
              {displayName ? displayName.charAt(0).toUpperCase() : <UserRound />}
            </span>
            <span className="sidebar-account-name">
              <span>Account</span>
              {displayName && <small title={displayName}>{displayName}</small>}
            </span>
            <ChevronDown className="sidebar-account-arrow" aria-hidden="true" />
          </summary>
          <div className="sidebar-account-links">
            <NavLink to="/profile" onClick={onNavigate} className="sidebar-link"><UserRound aria-hidden="true" />Profile</NavLink>
            <NavLink to="/settings" onClick={onNavigate} className="sidebar-link"><Settings aria-hidden="true" />Settings</NavLink>
            <button type="button" className="sidebar-link sidebar-signout" onClick={() => {
              logout();
              onNavigate?.();
              navigate('/login');
            }}>
              <LogOut aria-hidden="true" />Sign out
            </button>
          </div>
        </details>
        <NavLink to="/emergency" onClick={onNavigate} className="sidebar-link is-emergency">
          <AlertTriangle aria-hidden="true" />Emergency
        </NavLink>
      </nav>
    </aside>
  );
}
