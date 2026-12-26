import { useEffect, useState } from 'react';
import { Building2, DatabaseBackup, ExternalLink, FileText, Megaphone, Power, Save, ToggleLeft } from 'lucide-react';
import { backupApi, settingsApi, type StorageStatus } from '../services/api';
import type { SiteSettings } from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none';

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[10.5px] text-slate-400">{hint}</span>}
    </label>
  );
}

/** Super Admin: maintenance mode, school contact details, academic year, admissions banner, notifications, sections. */
export function SettingsPage() {
  const { notify } = useToast();
  const [saved, setSaved] = useState<SiteSettings | null>(null);
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);
  const [confirmHideAdmissions, setConfirmHideAdmissions] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [storage, setStorage] = useState<StorageStatus | null>(null);

  useEffect(() => {
    backupApi.storageStatus().then(setStorage).catch(() => setStorage(null));
  }, []);

  async function downloadBackup() {
    setBackingUp(true);
    try {
      const { fileName, files } = await backupApi.download();
      notify('Backup downloaded', `${fileName} (${files} files). Keep it somewhere private and safe.`, 'success');
    } catch (err) {
      notify('Backup failed', err instanceof Error ? err.message : 'Please try again.', 'error');
    } finally {
      setBackingUp(false);
    }
  }

  function loadSettings() {
    setLoadError('');
    settingsApi
      .get()
      .then((s) => {
        setSaved(s);
        setDraft(s);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Please refresh.';
        setLoadError(msg);
        notify('Could not load settings', msg, 'error');
      });
  }

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loadError) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-900">Could not load site settings</p>
        <p className="text-xs text-slate-500">{loadError}</p>
        <button
          type="button"
          onClick={loadSettings}
          className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!draft || !saved) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading settings…</div>;
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  async function save(next: SiteSettings, message: string) {
    setSaving(true);
    try {
      const res = await settingsApi.save({
        maintenance: next.maintenance,
        school: next.school,
        academicYear: next.academicYear,
        admissionsBanner: next.admissionsBanner,
        admissionsPage: next.admissionsPage,
        notificationEmail: next.notificationEmail,
        sections: next.sections,
      });
      setSaved(res);
      setDraft(res);
      notify('Settings saved', message, 'success');
    } catch (err) {
      notify('Not saved', err instanceof Error ? err.message : 'Please check the values and try again.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => setDraft({ ...draft, [key]: value });
  const maintenanceOn = saved.maintenance.enabled;
  const admissionsVisible = saved.admissionsPage.enabled;

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Maintenance */}
      <section
        className={`rounded-2xl border p-5 ${maintenanceOn ? 'border-rose-300 bg-rose-50/70' : 'border-slate-200 bg-white'}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`rounded-xl p-2.5 ${maintenanceOn ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
              <Power className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Maintenance mode is {maintenanceOn ? <span className="text-rose-700">ON</span> : 'off'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 max-w-xl">
                While on, every public page shows “Our Website Is Under Maintenance” — to everyone, including you. The admin console keeps
                working, so you can sign in here and turn it off at any time.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View site
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                maintenanceOn
                  ? save({ ...draft, maintenance: { ...draft.maintenance, enabled: false } }, 'The public website is live again.')
                  : setConfirmMaintenance(true)
              }
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                maintenanceOn ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {maintenanceOn ? 'Turn off — bring site back' : 'Turn on maintenance mode'}
            </button>
          </div>
        </div>
        <div className="mt-4">
          <Field label="Message visitors will see" hint="Keep it short; include a phone number for urgent admissions questions.">
            <textarea
              rows={2}
              maxLength={400}
              value={draft.maintenance.message}
              onChange={(e) => set('maintenance', { ...draft.maintenance, message: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>
      </section>

      {/* Admissions page on the public website */}
      <section
        className={`rounded-2xl border p-5 ${admissionsVisible ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/70'}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`rounded-xl p-2.5 ${admissionsVisible ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}`}>
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Admission form page is{' '}
                {admissionsVisible ? <span className="text-emerald-700">VISIBLE to the public</span> : <span className="text-amber-700">HIDDEN from the public</span>}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 max-w-xl">
                When hidden, the Admissions page shows an “Admissions are currently closed” notice instead of the form, Admissions links and
                buttons disappear from the website, and new online applications are refused. The application status page stays open for
                parents who already applied.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/admissions.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View page
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                admissionsVisible
                  ? setConfirmHideAdmissions(true)
                  : save({ ...draft, admissionsPage: { ...draft.admissionsPage, enabled: true } }, 'The admission form page is visible to the public again.')
              }
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                admissionsVisible ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {admissionsVisible ? 'Hide admission page' : 'Show admission page'}
            </button>
          </div>
        </div>
        <div className="mt-4">
          <Field label="Message shown while the page is hidden" hint="For example: when the next admissions open, and a phone number to call.">
            <textarea
              rows={2}
              maxLength={400}
              value={draft.admissionsPage.message}
              onChange={(e) => set('admissionsPage', { ...draft.admissionsPage, message: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* School details */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
            <Building2 className="h-4 w-4 text-[#D4AF37]" /> School contact details
          </div>
          <p className="text-[11px] text-slate-500">Shown on the maintenance notice. Page text itself is edited in the Visual Page Editor.</p>
          <Field label="School name">
            <input className={inputCls} value={draft.school.name} onChange={(e) => set('school', { ...draft.school, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Main phone">
              <input className={inputCls} value={draft.school.phone} onChange={(e) => set('school', { ...draft.school, phone: e.target.value })} />
            </Field>
            <Field label="Second phone">
              <input
                className={inputCls}
                value={draft.school.altPhone}
                onChange={(e) => set('school', { ...draft.school, altPhone: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Email">
            <input
              type="email"
              className={inputCls}
              value={draft.school.email}
              onChange={(e) => set('school', { ...draft.school, email: e.target.value })}
            />
          </Field>
          <Field label="Address">
            <input className={inputCls} value={draft.school.address} onChange={(e) => set('school', { ...draft.school, address: e.target.value })} />
          </Field>
          <Field label="Website">
            <input className={inputCls} value={draft.school.website} onChange={(e) => set('school', { ...draft.school, website: e.target.value })} />
          </Field>
        </section>

        {/* Admissions banner + year */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
            <Megaphone className="h-4 w-4 text-[#D4AF37]" /> Admissions & academic year
          </div>
          <Field label="Current academic year" hint="Format: 2026–2027">
            <input className={inputCls} value={draft.academicYear} onChange={(e) => set('academicYear', e.target.value)} />
          </Field>
          <Field
            label="Online admissions"
            hint="Closed shows “Admissions Are Currently Closed” on the Admissions page, hides Admissions links and stops new online applications. Waitlist accepts them but marks them for review. Takes effect when the box below is ticked."
          >
            <select
              className={inputCls}
              value={draft.admissionsBanner.status}
              onChange={(e) =>
                set('admissionsBanner', { ...draft.admissionsBanner, status: e.target.value as SiteSettings['admissionsBanner']['status'] })
              }
            >
              <option value="Open">Open</option>
              <option value="Waitlist">Waitlist only</option>
              <option value="Closed">Closed</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={draft.admissionsBanner.enabled}
              onChange={(e) => set('admissionsBanner', { ...draft.admissionsBanner, enabled: e.target.checked })}
            />
            Apply this admissions setting and show the banner text
          </label>
          <Field label="Banner text">
            <input
              className={inputCls}
              maxLength={200}
              value={draft.admissionsBanner.text}
              onChange={(e) => set('admissionsBanner', { ...draft.admissionsBanner, text: e.target.value })}
            />
          </Field>
          <Field label="Notification email" hint="Stored for email alerts. Email sending is not set up on this server yet.">
            <input
              type="email"
              className={inputCls}
              value={draft.notificationEmail}
              onChange={(e) => set('notificationEmail', e.target.value)}
            />
          </Field>
        </section>
      </div>

      {/* Sections */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-3">
          <ToggleLeft className="h-4 w-4 text-[#D4AF37]" /> Website sections
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ['homeNews', 'Latest news on the home page'],
              ['lifeGallery', 'Life at CMS photo gallery'],
            ] as Array<['homeNews' | 'lifeGallery', string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.sections[key]}
                onChange={(e) => set('sections', { ...draft.sections, [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      </section>

      {/* Full backup */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-2">
          <DatabaseBackup className="h-4 w-4 text-[#D4AF37]" /> Full backup
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs text-slate-600">
            Downloads one zip file with everything the website has saved: admissions and their documents, payments,
            job applications, messages, staff accounts, settings, news, pages and uploaded images. It contains personal
            details, so keep it private. Download one regularly, for example every week, and store it somewhere safe.
          </p>
          {storage && (
            <p
              role="status"
              className={`w-full rounded-xl px-3 py-2 text-[11px] font-medium ${
                storage.enabled && storage.ready && !storage.lastError
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {!storage.enabled
                ? 'Cloud copy is OFF: data is saved only on the server and is lost when it restarts. Set SUPABASE_URL and SUPABASE_SECRET_KEY on Render.'
                : storage.lastError
                  ? `Cloud copy problem: ${storage.lastError}. Recent changes may not be in Supabase yet; the server keeps retrying.`
                  : `Cloud copy is ON (Supabase): ${storage.files ?? 0} files${
                      storage.lastSyncAt ? `, last checked ${new Date(storage.lastSyncAt).toLocaleString('en-IN')}` : ''
                    }.`}
            </p>
          )}
          <button
            type="button"
            disabled={backingUp}
            onClick={downloadBackup}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <DatabaseBackup className="h-3.5 w-3.5 text-[#D4AF37]" /> {backingUp ? 'Preparing backup…' : 'Download full backup'}
          </button>
        </div>
      </section>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        <p className="text-[11px] text-slate-500">
          {saved.updatedAt ? `Last saved ${new Date(saved.updatedAt).toLocaleString('en-IN')} by ${saved.updatedBy || 'Super Admin'}` : 'Default settings'}
          {dirty && <span className="ml-2 font-semibold text-amber-700">· Unsaved changes</span>}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => setDraft(saved)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => save(draft, 'Changes are live on the website.')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5 text-[#D4AF37]" /> {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmHideAdmissions}
        title="Hide the admission form page?"
        description="Visitors will see an “Admissions are currently closed” notice instead of the form until you show it again."
        confirmLabel="Hide page"
        destructive
        busy={saving}
        warningItems={['Parents will not be able to submit new online applications.', 'Existing applicants can still use the status page.']}
        onCancel={() => setConfirmHideAdmissions(false)}
        onConfirm={async () => {
          await save({ ...draft, admissionsPage: { ...draft.admissionsPage, enabled: false } }, 'The admission form page is now hidden from the public.');
          setConfirmHideAdmissions(false);
        }}
      />

      <ConfirmModal
        open={confirmMaintenance}
        title="Turn on maintenance mode?"
        description="Visitors will see the maintenance message instead of the website until you turn it off. Admissions forms will not be reachable."
        confirmLabel="Turn on"
        destructive
        busy={saving}
        warningItems={['Parents will not be able to open the admission form or status page.']}
        onCancel={() => setConfirmMaintenance(false)}
        onConfirm={async () => {
          await save({ ...draft, maintenance: { ...draft.maintenance, enabled: true } }, 'Visitors now see the maintenance notice.');
          setConfirmMaintenance(false);
        }}
      />
    </div>
  );
}
