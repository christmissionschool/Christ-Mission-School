import { useEffect, useState } from 'react';
import {
  CalendarCog,
  CheckCircle2,
  CreditCard,
  Eye,
  FileCheck2,
  GraduationCap,
  LayoutList,
  PanelRight,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { admissionFormApi } from '../services/api';
import type {
  AdmissionFormConfigStore,
  AdmissionFormSession,
  AdmissionFormSnapshot,
} from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeleton } from '../components/ui/Skeletons';
import { SessionSettingsTab } from '../components/form-editor/SessionSettingsTab';
import { GradesManagerTab } from '../components/form-editor/GradesManagerTab';
import { FormFieldBuilderTab } from '../components/form-editor/FormFieldBuilderTab';
import { DocumentChecklistTab } from '../components/form-editor/DocumentChecklistTab';
import { SubmissionSettingsTab } from '../components/form-editor/SubmissionSettingsTab';
import { LiveFormPreview } from '../components/form-editor/LiveFormPreview';

type EditorTab = 'session' | 'grades' | 'fields' | 'documents' | 'submission';
type PreviewMode = 'off' | 'split' | 'full';

export function AdmissionFormEditorPage() {
  const { notify } = useToast();

  const [store, setStore] = useState<AdmissionFormConfigStore | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [draft, setDraft] = useState<AdmissionFormSession | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeTab, setActiveTab] = useState<EditorTab>('session');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('off');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [togglingPayment, setTogglingPayment] = useState(false);
  const [mutatingSession, setMutatingSession] = useState(false);

  // Modals
  const [newSessionModal, setNewSessionModal] = useState(false);
  const [newYear, setNewYear] = useState('2028–2029');
  const [newPrefix, setNewPrefix] = useState('CMS-2028-');
  const [cloneFromId, setCloneFromId] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteSessionConfirm, setDeleteSessionConfirm] = useState(false);

  function loadConfig() {
    setLoading(true);
    setLoadError('');
    admissionFormApi
      .getConfig()
      .then((cfg) => {
        setStore(cfg);
        const initialId = cfg.activeSessionId || cfg.sessions[0]?.id || '';
        setSelectedSessionId(initialId);
        const found = cfg.sessions.find((s) => s.id === initialId) || cfg.sessions[0] || null;
        setDraft(found ? JSON.parse(JSON.stringify(found)) : null);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Could not load admission form configuration.';
        setLoadError(msg);
        notify('Could not load form editor', msg, 'error');
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-900">Could not load Admission Form Editor</p>
        <p className="text-xs text-slate-500">{loadError}</p>
        <button
          type="button"
          onClick={loadConfig}
          className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
        >
          Retry
        </button>
      </div>
    );
  }

  if (loading || !store || !draft) {
    return (
      <div className="max-w-7xl mx-auto">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  const isActiveSession = store.activeSessionId === draft.id;

  function handleSelectSession(sessionId: string) {
    if (!store) return;
    const found = store.sessions.find((s) => s.id === sessionId);
    if (!found) return;
    setSelectedSessionId(sessionId);
    setDraft(JSON.parse(JSON.stringify(found)));
    setDirty(false);
  }

  function updateDraft(next: AdmissionFormSession) {
    setDraft(next);
    setDirty(true);
  }

  async function handleWindowStatusLive(status: AdmissionFormSession['window']['status']) {
    if (!draft) return;
    try {
      const updatedStore = await admissionFormApi.setWindowStatus(draft.id, status, draft.window.closedBannerMessage);
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      setDraft((prev) =>
        prev && refreshed
          ? { ...prev, window: { ...prev.window, status: refreshed.window.status }, lastSavedAt: refreshed.lastSavedAt }
          : prev
      );
      notify(
        status === 'closed' ? 'Admissions CLOSED on the website' : status === 'waitlist' ? 'Admissions set to WAITLIST' : 'Admissions OPEN on the website',
        status === 'closed'
          ? 'The Admissions page now shows “Admissions Are Currently Closed” in place of the form, and new applications are refused.'
          : 'The public Admissions page shows the application form again.',
        status === 'closed' ? 'info' : 'success'
      );
    } catch (err) {
      notify('Could not change admissions status', err instanceof Error ? err.message : 'Please try again.', 'error');
    }
  }

  async function handleQuickPaymentToggle(nextEnabled: boolean) {
    if (!draft) return;
    setTogglingPayment(true);
    try {
      const updatedStore = await admissionFormApi.updatePaymentSettings(draft.id, {
        paymentEnabled: nextEnabled,
        defaultFeeAmount: draft.submission.defaultFeeAmount,
        paymentGateway: draft.submission.paymentGateway || 'all',
        paymentMethods: draft.submission.paymentMethods || {
          razorpay: true,
          upi: true,
          qr: true,
          manualOffline: true,
        },
        upiId: draft.submission.upiId || '',
        paymentInstructions: draft.submission.paymentInstructions,
        publishLive: true,
      });
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) {
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                submission: JSON.parse(JSON.stringify(refreshed.submission)),
                schemaStatus: refreshed.schemaStatus,
                lastPublishedAt: refreshed.lastPublishedAt,
                // keep in step with the server so the next Save is not mistaken for a conflicting edit
                lastSavedAt: refreshed.lastSavedAt,
              }
            : refreshed
        );
      }
      notify(
        nextEnabled ? 'Admission Fee & Online Payment ENABLED' : 'Admission Fee & Online Payment DISABLED',
        nextEnabled
          ? `Public Admission Form now shows the fee breakdown (₹${draft.submission.defaultFeeAmount} default) and redirects applicants to Payment Checkout.`
          : 'All fee sections are now hidden on the public Admission Form. Submissions save directly as "Submitted (No Fee Required)".',
        nextEnabled ? 'success' : 'info'
      );
    } catch (err) {
      notify('Payment toggle failed', err instanceof Error ? err.message : 'Please try again.', 'error');
    } finally {
      setTogglingPayment(false);
    }
  }

  async function handleSavePaymentSettingsLive(nextSubmission: AdmissionFormSession['submission']) {
    if (!draft) return;
    setTogglingPayment(true);
    try {
      const updatedStore = await admissionFormApi.updatePaymentSettings(draft.id, {
        ...nextSubmission,
        publishLive: true,
      });
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) {
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                submission: JSON.parse(JSON.stringify(refreshed.submission)),
                schemaStatus: refreshed.schemaStatus,
                lastPublishedAt: refreshed.lastPublishedAt,
                // keep in step with the server so the next Save is not mistaken for a conflicting edit
                lastSavedAt: refreshed.lastSavedAt,
              }
            : refreshed
        );
      }
      notify(
        'Payment Settings Applied Live',
        'Super Admin fee & gateway settings are now live on the public Admission Form and Checkout page.',
        'success'
      );
    } catch (err) {
      notify('Could not apply payment settings', err instanceof Error ? err.message : 'Please try again.', 'error');
    } finally {
      setTogglingPayment(false);
    }
  }

  function validateDraft(): string | null {
    if (!draft) return 'No session loaded.';
    if (!draft.academicYear.trim()) return 'Academic year label is required.';
    if (!draft.applicationIdPrefix.trim()) return 'Application ID prefix is required.';
    if (
      draft.window.startDate &&
      draft.window.closingDate &&
      draft.window.closingDate < draft.window.startDate
    ) {
      return 'Admission closing date cannot be earlier than the start date.';
    }
    if (draft.grades.filter((g) => g.enabled).length === 0) {
      return 'Enable at least one grade/class before publishing.';
    }
    return null;
  }

  async function handleSaveDraft() {
    if (!draft) return;
    setSaving(true);
    try {
      const updatedStore = await admissionFormApi.saveDraft(draft.id, draft);
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) setDraft(JSON.parse(JSON.stringify(refreshed)));
      setDirty(false);
      notify('Draft saved', `Saved draft changes for session ${draft.academicYear}.`, 'info');
    } catch (err) {
      notify('Save failed', err instanceof Error ? err.message : 'Could not save draft.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish(setAsActive = false) {
    if (!draft) return;
    const err = validateDraft();
    if (err) {
      notify('Validation error', err, 'error');
      return;
    }
    setPublishing(true);
    try {
      const updatedStore = await admissionFormApi.publishSession(draft.id, draft, setAsActive);
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) setDraft(JSON.parse(JSON.stringify(refreshed)));
      setDirty(false);
      notify(
        'Admission Form Published!',
        `Version ${refreshed?.version || draft.version} for ${draft.academicYear} is now synced to the public website and Admission Monitoring.`,
        'success'
      );
    } catch (e) {
      notify('Publish failed', e instanceof Error ? e.message : 'Could not publish form.', 'error');
    } finally {
      setPublishing(false);
    }
  }

  async function handleActivateSession() {
    if (!draft || mutatingSession) return;
    setMutatingSession(true);
    try {
      const updatedStore = await admissionFormApi.activateSession(draft.id);
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) setDraft(JSON.parse(JSON.stringify(refreshed)));
      notify(
        'Active Session Switched',
        `${draft.academicYear} is now the active academic session on the live admission form.`,
        'success'
      );
    } catch (err) {
      notify('Switch failed', err instanceof Error ? err.message : 'Could not activate session.', 'error');
    } finally {
      setMutatingSession(false);
    }
  }

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newYear.trim() || mutatingSession) return;
    setMutatingSession(true);
    try {
      const res = await admissionFormApi.createSession({
        academicYear: newYear.trim(),
        applicationIdPrefix: newPrefix.trim() || `CMS-${newYear.trim().slice(0, 4)}-`,
        cloneFromSessionId: cloneFromId || undefined,
      });
      setStore(res.store);
      const created = res.store.sessions.find((s) => s.id === res.createdSessionId);
      if (created) {
        setSelectedSessionId(created.id);
        setDraft(JSON.parse(JSON.stringify(created)));
        setDirty(false);
      }
      setNewSessionModal(false);
      notify('New academic session created', `Created draft schema for ${newYear.trim()}.`, 'success');
    } catch (err) {
      notify('Create failed', err instanceof Error ? err.message : 'Could not create session.', 'error');
    } finally {
      setMutatingSession(false);
    }
  }

  async function handleResetToDefault() {
    if (!draft || mutatingSession) return;
    setMutatingSession(true);
    try {
      const updatedStore = await admissionFormApi.resetSession(draft.id);
      setStore(updatedStore);
      const refreshed = updatedStore.sessions.find((s) => s.id === draft.id);
      if (refreshed) setDraft(JSON.parse(JSON.stringify(refreshed)));
      setDirty(false);
      setResetConfirmOpen(false);
      notify('Reset complete', `Restored default Christ Mission School form template for ${draft.academicYear}.`, 'info');
    } catch (err) {
      notify('Reset failed', err instanceof Error ? err.message : 'Could not reset session.', 'error');
    } finally {
      setMutatingSession(false);
    }
  }

  async function handleDeleteSession() {
    if (!draft || isActiveSession || mutatingSession) return;
    setMutatingSession(true);
    try {
      const updatedStore = await admissionFormApi.deleteSession(draft.id);
      setStore(updatedStore);
      const fallback =
        updatedStore.sessions.find((s) => s.id === updatedStore.activeSessionId) ||
        updatedStore.sessions[0];
      if (fallback) {
        setSelectedSessionId(fallback.id);
        setDraft(JSON.parse(JSON.stringify(fallback)));
      }
      setDeleteSessionConfirm(false);
      notify('Session removed', `Deleted draft session ${draft.academicYear}.`, 'info');
    } catch (err) {
      notify('Delete failed', err instanceof Error ? err.message : 'Could not delete session.', 'error');
    } finally {
      setMutatingSession(false);
    }
  }

  function handleRestoreSnapshot(snapshot: AdmissionFormSnapshot) {
    setDraft((prev) => ({
      ...JSON.parse(JSON.stringify(snapshot.session)),
      schemaStatus: 'Draft',
      // the snapshot's own save time is old; base the edit on the copy currently on the server
      lastSavedAt: prev?.lastSavedAt ?? snapshot.session.lastSavedAt,
    }));
    setDirty(true);
    notify(
      `Loaded Version ${snapshot.version}`,
      'Snapshot loaded into your draft editor. Click Publish Form Changes to make it live.',
      'info'
    );
  }

  const TABS: Array<{
    id: EditorTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'session', label: 'Session & Window', icon: CalendarCog },
    { id: 'grades', label: 'Classes & Grades', icon: GraduationCap },
    { id: 'fields', label: 'Form Field Builder', icon: LayoutList },
    { id: 'documents', label: 'Document Checklist', icon: FileCheck2 },
    { id: 'submission', label: 'Fee, Payment & Versions', icon: CreditCard },
  ];

  return (
    <div className="space-y-5 max-w-[1520px] mx-auto">
      {/* Top Studio Header Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1E3A5F] leading-tight">
              Admission Form Editor &amp; Session Settings
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <select
                value={selectedSessionId}
                onChange={(e) => handleSelectSession(e.target.value)}
                aria-label="Select academic session"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
              >
                {store.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    Session {s.academicYear} {store.activeSessionId === s.id ? '(Active Live)' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setCloneFromId(draft.id);
                  setNewSessionModal(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3 w-3 text-[#1E3A5F]" /> New Session
              </button>

              {isActiveSession ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Active Live · v{draft.version}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeleteSessionConfirm(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                  title="Delete inactive session"
                >
                  <Trash2 className="h-3 w-3" /> Delete Session
                </button>
              )}

              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  dirty
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : draft.schemaStatus === 'Published'
                      ? 'bg-sky-50 text-sky-700 border border-sky-200'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {dirty ? 'Unsaved Changes' : draft.schemaStatus}
              </span>
            </div>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Preview Mode Toggle */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreviewMode(previewMode === 'split' ? 'off' : 'split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                previewMode === 'split'
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Toggle side-by-side live preview"
            >
              <PanelRight className="h-3.5 w-3.5" /> Split Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode(previewMode === 'full' ? 'off' : 'full')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                previewMode === 'full'
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Toggle full form preview"
            >
              <Eye className="h-3.5 w-3.5" /> Full Preview
            </button>
          </div>

          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Default
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5 text-[#1E3A5F]" />
            {saving ? 'Saving…' : 'Save Draft'}
          </button>

          <button
            type="button"
            disabled={publishing}
            onClick={() => handlePublish(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] shadow-sm disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5 text-[#D4AF37]" />
            {publishing ? 'Publishing…' : 'Publish Form Changes'}
          </button>
        </div>
      </section>

      {/* Prominent Super Admin Master Payment Toggle Control */}
      <section
        className={`rounded-2xl border-2 p-4 shadow-xs transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          draft.submission.paymentEnabled
            ? 'border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-white to-white'
            : 'border-sky-200 bg-gradient-to-r from-sky-50/80 via-white to-white'
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              draft.submission.paymentEnabled
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-[#1E3A5F] text-[#F6DF8F] border-[#1E3A5F]'
            }`}
          >
            <CreditCard className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F6DF8F]">
                <ShieldCheck className="h-3 w-3" /> Super Admin Exclusive Control
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                  draft.submission.paymentEnabled
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-sky-100 text-sky-800 border-sky-300'
                }`}
              >
                {draft.submission.paymentEnabled
                  ? `PAYMENT ON · ₹${draft.submission.defaultFeeAmount} Default Fee`
                  : 'PAYMENT OFF · Direct Free Submission'}
              </span>
            </div>
            <h3 className="mt-1 text-sm font-bold text-slate-900">
              Enable Admission Fee / Online Payment ({draft.academicYear})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {draft.submission.paymentEnabled
                ? 'Public Admission Form shows the application fee breakdown and a "Proceed to Payment" button that saves a Payment Pending draft and opens Payment Checkout.'
                : 'All fee sections and payment buttons are hidden on the public Admission Form. Clicking "Submit Admission Application" saves immediately as Submitted (No Fee Required) and opens the Tracking Receipt.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPreviewMode('off');
              setActiveTab('submission');
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-slate-50 transition"
          >
            Configure Gateways &amp; Fee
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={draft.submission.paymentEnabled}
            disabled={togglingPayment}
            onClick={() => handleQuickPaymentToggle(!draft.submission.paymentEnabled)}
            className={`inline-flex items-center gap-2.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition disabled:opacity-60 ${
              draft.submission.paymentEnabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-800 text-white hover:bg-slate-900'
            }`}
          >
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                draft.submission.paymentEnabled ? 'bg-white/30' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                  draft.submission.paymentEnabled ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            {togglingPayment
              ? 'Syncing Live…'
              : draft.submission.paymentEnabled
                ? 'Payment Enabled (ON)'
                : 'Payment Disabled (OFF)'}
          </button>
        </div>
      </section>

      {/* Module Navigation Tabs */}
      {previewMode !== 'full' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap border transition ${
                  active
                    ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Workspace Body: Editor + Optional Live Form Preview */}
      {previewMode === 'full' ? (
        <div className="h-[calc(100vh-230px)] min-h-[600px]">
          <LiveFormPreview session={draft} />
        </div>
      ) : (
        <div
          className={`grid gap-6 items-start ${
            previewMode === 'split' ? 'grid-cols-1 2xl:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          <div className={previewMode === 'split' ? '2xl:col-span-7' : ''}>
            {activeTab === 'session' && (
              <SessionSettingsTab
                session={draft}
                isActiveSession={isActiveSession}
                onChange={updateDraft}
                onActivateSession={handleActivateSession}
                onWindowStatusLive={handleWindowStatusLive}
              />
            )}
            {activeTab === 'grades' && (
              <GradesManagerTab session={draft} onChange={updateDraft} />
            )}
            {activeTab === 'fields' && (
              <FormFieldBuilderTab session={draft} onChange={updateDraft} />
            )}
            {activeTab === 'documents' && (
              <DocumentChecklistTab session={draft} onChange={updateDraft} />
            )}
            {activeTab === 'submission' && (
              <SubmissionSettingsTab
                session={draft}
                versionHistory={store.versionHistory}
                savingPayment={togglingPayment}
                onChange={updateDraft}
                onApplyPaymentLive={handleSavePaymentSettingsLive}
                onRestoreSnapshot={handleRestoreSnapshot}
              />
            )}
          </div>

          {previewMode === 'split' && (
            <div className="2xl:col-span-5 2xl:sticky 2xl:top-4 h-[760px]">
              <LiveFormPreview session={draft} />
            </div>
          )}
        </div>
      )}

      {/* New Academic Session Modal */}
      {newSessionModal && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">Create New Academic Session</h3>
              <button
                type="button"
                onClick={() => setNewSessionModal(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Academic Year Label *
                </label>
                <input
                  type="text"
                  required
                  value={newYear}
                  onChange={(e) => {
                    setNewYear(e.target.value);
                    const y = e.target.value.slice(0, 4);
                    if (/^\d{4}$/.test(y)) setNewPrefix(`CMS-${y}-`);
                  }}
                  placeholder="e.g. 2028–2029"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Application ID Prefix *
                </label>
                <input
                  type="text"
                  required
                  value={newPrefix}
                  onChange={(e) => setNewPrefix(e.target.value.toUpperCase())}
                  placeholder="CMS-2028-"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-semibold focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Base Template
                </label>
                <select
                  value={cloneFromId}
                  onChange={(e) => setCloneFromId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <option value="">Default Christ Mission School Template</option>
                  {store.sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Clone fields &amp; grades from {s.academicYear}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNewSessionModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1E3A5F] px-4 py-2 font-semibold text-white hover:bg-[#142845]"
                >
                  Create Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset to Default Confirmation */}
      <ConfirmModal
        open={resetConfirmOpen}
        title={`Reset "${draft.academicYear}" Form to Default?`}
        description="This will restore the standard Christ Mission School sections, fields, grades, and document checklist as a draft. Previously published snapshots and past applications remain intact."
        confirmLabel="Reset to Default"
        onConfirm={handleResetToDefault}
        onCancel={() => setResetConfirmOpen(false)}
      />

      {/* Delete Inactive Session Confirmation */}
      <ConfirmModal
        open={deleteSessionConfirm}
        title={`Delete Session "${draft.academicYear}"?`}
        description="This removes this inactive academic year draft from the Form Editor. Historical published snapshots remain archived."
        confirmLabel="Delete Session"
        onConfirm={handleDeleteSession}
        onCancel={() => setDeleteSessionConfirm(false)}
      />
    </div>
  );
}
