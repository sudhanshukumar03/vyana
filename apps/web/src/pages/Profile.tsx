import { PageHeader } from '../components/PageHeader';
import { useHealthStore } from '../store/useHealthStore';

function formatDob(dob?: string | null) {
  if (!dob) return 'Not set';
  const date = new Date(dob);
  if (Number.isNaN(date.valueOf())) return 'Not set';
  return date.toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
}

export default function Profile() {
  const { profile, user, setShowOnboarding } = useHealthStore();
  const details = [
    { label: 'Date of birth', value: formatDob(profile?.dob) },
    { label: 'Sex', value: profile?.sex, capitalize: true },
    { label: 'Time zone', value: profile?.timezone },
    { label: 'Height', value: profile?.height_cm != null ? `${profile.height_cm} cm` : null },
    { label: 'Weight', value: profile?.weight_kg != null ? `${profile.weight_kg} kg` : null },
    { label: 'Activity level', value: profile?.activity_level?.replaceAll('_', ' '), capitalize: true },
    { label: 'Goal', value: profile?.goal },
  ];
  const notes = [
    { label: 'Conditions', value: profile?.conditions?.trim() },
    { label: 'Medications', value: profile?.medications?.trim() },
    { label: 'Allergies', value: profile?.allergies?.trim() },
  ];

  return (
    <div className="page-stack page-narrow">
      <PageHeader title="Profile" action={
        <button type="button" className="ui-button" onClick={() => setShowOnboarding(true)}>
          {profile?.onboarded ? 'Edit' : 'Complete profile'}
        </button>
      } />
      <section className="surface" aria-labelledby="personal-details-title">
        <h2 id="personal-details-title" className="surface-title break-words">{profile?.full_name?.trim() || 'Personal details'}</h2>
        {user?.email && <p className="surface-description break-words">{user.email}</p>}
        {profile?.onboarded && <dl className="profile-details mt-3">
          {details.map(({ label, value, capitalize }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className={capitalize && value?.trim() ? 'capitalize' : undefined}>{value?.trim() || 'Not set'}</dd>
            </div>
          ))}
        </dl>}
      </section>
      {(profile?.onboarded || notes.some(note => note.value)) && <section className="surface" aria-labelledby="health-notes-title">
        <h2 id="health-notes-title" className="surface-title">Health notes</h2>
        {notes.some(note => note.value) ? (
          <dl className="profile-details mt-3">
            {notes.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="whitespace-pre-wrap">{value || 'Not recorded'}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="surface-description">No health notes added.</p>}
      </section>}
    </div>
  );
}