import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  IndianRupee,
  Info,
  Megaphone,
  Paintbrush,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { admissionsApi, careersApi, newsApi, pagesApi, paymentsApi, socialApi } from '../services/api';
import type {
  Admission,
  CareerApplication,
  NewsPost,
  PageDocument,
  PageSlug,
  PaymentRecord,
  SeatSummaryRow,
  SocialLinkConfig,
} from '../types';
import { StatusBadge } from '../components/ui/StatusBadge';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { admissionFeeRows, buildAttentionList, careerFit } from '../lib/smart';
import { daysAgo, formatINR } from '../lib/exportUtils';
import { localDateYmd } from '../lib/sanitize';
import { countsTowardTotals } from './PaymentsPage';

const PIPELINE: { status: Admission['status']; color: string }[] = [
  { status: 'New Enquiry', color: '#38BDF8' },
  { status: 'Contacted', color: '#60A5FA' },
  { status: 'Pending', color: '#F59E0B' },
  { status: 'Under Review', color: '#D97706' },
  { status: 'Documents Required', color: '#F97316' },
  { status: 'Interview Scheduled', color: '#8B5CF6' },
  { status: 'Waitlisted', color: '#64748B' },
  { status: 'Approved', color: '#10B981' },
  { status: 'Confirmed / Enrolled', color: '#047857' },
  { status: 'Rejected', color: '#E11D48' },
];
const MONEY_COLORS: Record<string, string> = { Admission: '#1E3A5F', Careers: '#0D9488', Donations: '#D4AF37', Other: '#94A3B8' };

const TONE: Record<string, { box: string; icon: ReactNode }> = {
  urgent: { box: 'border-rose-200 bg-rose-50', icon: <AlertTriangle className="h-4 w-4 text-rose-600" /> },
  warn: { box: 'border-amber-200 bg-amber-50', icon: <AlertTriangle className="h-4 w-4 text-amber-600" /> },
  info: { box: 'border-sky-200 bg-sky-50', icon: <Info className="h-4 w-4 text-sky-600" /> },
  good: { box: 'border-emerald-200 bg-emerald-50', icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" /> },
};

function weekStart(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
}

export function DashboardOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [careers, setCareers] = useState<CareerApplication[]>([]);
  const [ledger, setLedger] = useState<PaymentRecord[]>([]);
  const [news, setNews] = useState<NewsPost[]>([]);
  const [pages, setPages] = useState<Record<PageSlug, PageDocument> | null>(null);
  const [social, setSocial] = useState<SocialLinkConfig | null>(null);
  const [partial, setPartial] = useState<string[]>([]);
  const [seats, setSeats] = useState<SeatSummaryRow[]>([]);

  useEffect(() => {
    Promise.allSettled([
      admissionsApi.list(),
      careersApi.list(),
      paymentsApi.list(),
      newsApi.list(),
      pagesApi.list(),
      socialApi.get(),
      admissionsApi.seats(),
    ])
      .then(([a, c, p, n, pg, s, st]) => {
        const failed: string[] = [];
        if (a.status === 'fulfilled') setAdmissions(a.value); else failed.push('admissions');
        if (c.status === 'fulfilled') setCareers(c.value); else failed.push('job applications');
        if (p.status === 'fulfilled') setLedger(p.value); else failed.push('payments');
        if (n.status === 'fulfilled') setNews(n.value);
        if (pg.status === 'fulfilled') setPages(pg.value);
        if (s.status === 'fulfilled') setSocial(s.value);
        if (st.status === 'fulfilled') setSeats(st.value);
        setPartial(failed);
      })
      .finally(() => setLoading(false));
  }, []);

  const payments = useMemo(() => [...ledger, ...admissionFeeRows(admissions)], [ledger, admissions]);
  const attention = useMemo(() => buildAttentionList(admissions, careers, payments, seats), [admissions, careers, payments, seats]);

  const stats = useMemo(() => {
    const paid = payments.filter(countsTowardTotals);
    const month = localDateYmd().slice(0, 7);
    const sumType = (t: PaymentRecord['type']) => paid.filter((p) => p.type === t).reduce((s, p) => s + p.amount, 0);
    const decided = admissions.filter((a) => ['Approved', 'Confirmed / Enrolled', 'Rejected'].includes(a.status));
    const won = admissions.filter((a) => a.status === 'Approved' || a.status === 'Confirmed / Enrolled');
    return {
      admWeek: admissions.filter((a) => daysAgo(a.submittedAt) <= 7).length,
      admOpen: admissions.filter((a) => !['Approved', 'Confirmed / Enrolled', 'Rejected'].includes(a.status)).length,
      won: won.length,
      conversion: admissions.length ? Math.round((won.length / admissions.length) * 100) : 0,
      decided: decided.length,
      collected: paid.reduce((s, p) => s + p.amount, 0),
      collectedMonth: paid.filter((p) => (p.paidAt || p.createdAt).slice(0, 7) === month).reduce((s, p) => s + p.amount, 0),
      money: [
        { name: 'Admission', value: sumType('admission') },
        { name: 'Careers', value: sumType('careers') },
        { name: 'Donations', value: sumType('donation') },
        { name: 'Other', value: sumType('other') },
      ].filter((m) => m.value > 0),
      donationCount: paid.filter((p) => p.type === 'donation').length,
      jobsNew: careers.filter((c) => c.status === 'New').length,
      jobsStrong: careers.filter((c) => !['Hired', 'Rejected'].includes(c.status) && careerFit(c).score >= 75).length,
    };
  }, [admissions, careers, payments]);

  const weekly = useMemo(() => {
    const start = weekStart(new Date());
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() - (7 - i) * 7);
      return { t: d.getTime(), label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), Admissions: 0, 'Job applications': 0 };
    });
    const place = (iso: string, key: 'Admissions' | 'Job applications') => {
      const t = new Date(iso).getTime();
      for (let i = weeks.length - 1; i >= 0; i--) {
        if (t >= weeks[i].t) {
          if (i === weeks.length - 1 && t - weeks[i].t > 7 * 864e5) return;
          weeks[i][key] += 1;
          return;
        }
      }
    };
    admissions.forEach((a) => place(a.submittedAt, 'Admissions'));
    careers.forEach((c) => place(c.createdAt, 'Job applications'));
    return weeks;
  }, [admissions, careers]);

  const pipeline = useMemo(
    () =>
      PIPELINE.map((p) => ({ ...p, count: admissions.filter((a) => a.status === p.status).length })).filter(
        (p) => p.count > 0
      ),
    [admissions]
  );

  const classDemand = useMemo(() => {
    const m = new Map<string, number>();
    admissions
      .filter((a) => a.status !== 'Rejected')
      .forEach((a) => m.set(a.student.classApplying || '—', (m.get(a.student.classApplying || '—') || 0) + 1));
    return Array.from(m, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [admissions]);

  const recent = useMemo(() => {
    type Item = { id: string; at: string; title: string; sub: string; to: string; kind: 'adm' | 'job' | 'pay'; adm?: Admission };
    const items: Item[] = [
      ...admissions.map((a) => ({ id: a.id, at: a.submittedAt, title: a.student.fullName, sub: `Admission · ${a.student.classApplying}`, to: `/admissions/${encodeURIComponent(a.id)}`, kind: 'adm' as const, adm: a })),
      ...careers.map((c) => ({ id: c.id, at: c.createdAt, title: c.personal.name, sub: `Job · ${c.position.role}${c.position.subject ? ` (${c.position.subject})` : ''}`, to: '/careers', kind: 'job' as const })),
      ...ledger
        .filter((p) => p.status === 'Paid' && p.type !== 'admission')
        .map((p) => ({ id: p.id, at: p.paidAt || p.createdAt, title: p.payer.name, sub: `${p.type === 'donation' ? 'Donation' : 'Careers fee'} · ${formatINR(p.amount)}`, to: '/payments', kind: 'pay' as const })),
    ];
    return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 8);
  }, [admissions, careers, ledger]);

  if (loading) {
    return (
      <div className="space-y-6">
        <KpiSkeletonGrid count={4} />
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const publishedNewsCount = news.filter((n) => n.status === 'Published').length;
  const pinnedTicker = news.filter((n) => n.status === 'Published' && n.pinToTicker);
  const activePlatforms = social
    ? Object.values(social.platforms).filter((p) => p.enabled).length +
      social.customLinks.filter((c) => c.enabled).length
    : 0;
  const publishedPagesCount = pages
    ? Object.values(pages).filter((p) => p.status === 'Published').length
    : 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const urgentCount = attention.filter((a) => a.tone === 'urgent').reduce((s, a) => s + a.count, 0);

  const kpis = [
    { to: '/admissions', label: 'Admission applications', value: String(admissions.length), sub: `${stats.admWeek} new this week · ${stats.admOpen} open`, icon: <Users className="h-4 w-4" />, tint: 'bg-[#1E3A5F]/10 text-[#1E3A5F]' },
    { to: '/admissions', label: 'Admitted / approved', value: String(stats.won), sub: `${stats.conversion}% of all applications`, icon: <TrendingUp className="h-4 w-4" />, tint: 'bg-emerald-50 text-emerald-700' },
    { to: '/payments', label: 'Money received', value: formatINR(stats.collected), sub: `${formatINR(stats.collectedMonth)} this month · ${stats.donationCount} donation${stats.donationCount === 1 ? '' : 's'}`, icon: <IndianRupee className="h-4 w-4" />, tint: 'bg-[#D4AF37]/15 text-[#997A18]' },
    { to: '/careers', label: 'Job applications', value: String(careers.length), sub: `${stats.jobsNew} to review · ${stats.jobsStrong} strong match${stats.jobsStrong === 1 ? '' : 'es'}`, icon: <Briefcase className="h-4 w-4" />, tint: 'bg-teal-50 text-teal-700' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Welcome Banner with smart summary */}
      <section className="rounded-2xl bg-gradient-to-r from-[#1E3A5F] via-[#234572] to-[#162C4A] p-6 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-3 py-1 text-xs font-semibold text-[#F6DF8F]">
              Academic Session 2026–27
            </span>
            <h2 className="mt-2.5 font-display text-2xl sm:text-3xl font-bold tracking-wide">{greeting}. Here's today at a glance.</h2>
            <p className="mt-1 text-sm text-white/85 max-w-2xl">
              {stats.admWeek} new admission application{stats.admWeek === 1 ? '' : 's'} this week,{' '}
              {stats.jobsNew} job application{stats.jobsNew === 1 ? '' : 's'} waiting, {formatINR(stats.collectedMonth)} received this month.{' '}
              {urgentCount > 0 ? `${urgentCount} item${urgentCount === 1 ? ' needs' : 's need'} action today.` : 'Nothing urgent right now.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/admissions" className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#142845] hover:bg-[#E2C04D] transition shadow-sm">
              <GraduationCap className="h-4 w-4" /> Review Admissions
            </Link>
            <Link to="/careers" className="inline-flex items-center gap-2 rounded-xl bg-white/12 border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition">
              <Briefcase className="h-4 w-4" /> Job Applications
            </Link>
          </div>
        </div>
      </section>

      {partial.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Could not load {partial.join(', ')} from the server, so some figures may be incomplete.
        </p>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Link key={k.label} to={k.to} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-[#1E3A5F]/40 hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${k.tint}`}>{k.icon}</span>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{k.value}</p>
            <p className="mt-1.5 text-xs text-slate-500">{k.sub}</p>
          </Link>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Needs attention */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-[#B59224]" /> Needs your attention
          </h3>
          <p className="text-xs text-slate-500">Worked out automatically from today's records</p>
          <ul className="mt-4 space-y-2.5">
            {attention.map((a) => (
              <li key={a.id}>
                <Link to={a.to} className={`flex items-start gap-3 rounded-xl border p-3 hover:shadow-sm transition ${TONE[a.tone].box}`}>
                  <span className="mt-0.5">{TONE[a.tone].icon}</span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{a.title}</span>
                    <span className="block text-xs text-slate-600">{a.detail}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Weekly activity */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Applications per week</h3>
          <p className="text-xs text-slate-500">Admissions and job applications over the last 8 weeks</p>
          <div className="mt-3 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weekly} margin={{ left: -10, right: 8 }}>
                <defs>
                  <linearGradient id="gAdm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1E3A5F" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#1E3A5F" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gJob" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0D9488" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="Admissions" stroke="#1E3A5F" strokeWidth={2} fill="url(#gAdm)" />
                <Area type="monotone" dataKey="Job applications" stroke="#0D9488" strokeWidth={2} fill="url(#gJob)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Admission pipeline</h3>
          <p className="text-xs text-slate-500">How many families are at each stage</p>
          <div className="mt-3 h-60">
            {pipeline.length === 0 ? (
              <p className="pt-10 text-center text-sm text-slate-400">No admissions yet</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipeline} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis type="category" dataKey="status" width={120} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Applications" radius={[0, 4, 4, 0]}>
                    {pipeline.map((p) => <Cell key={p.status} fill={p.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Where the money came from</h3>
          <p className="text-xs text-slate-500">All confirmed payments: {formatINR(stats.collected)}</p>
          <div className="mt-3 h-60">
            {stats.money.length === 0 ? (
              <p className="pt-10 text-center text-sm text-slate-400">No confirmed payments yet</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.money} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                    {stats.money.map((m) => <Cell key={m.name} fill={MONEY_COLORS[m.name]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Most requested classes</h3>
          <p className="text-xs text-slate-500">Active applications by class</p>
          <ul className="mt-4 space-y-2.5">
            {classDemand.map((c) => (
              <li key={c.name}>
                <div className="flex justify-between text-xs font-medium text-slate-700">
                  <span>{c.name}</span>
                  <span>{c.value}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-[#D4AF37]" style={{ width: `${(c.value / (classDemand[0]?.value || 1)) * 100}%` }} />
                </div>
              </li>
            ))}
            {classDemand.length === 0 && <li className="text-sm text-slate-400">No data yet</li>}
          </ul>
        </section>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Latest activity</h3>
              <p className="text-xs text-slate-500">Newest admissions, job applications and payments together</p>
            </div>
          </div>
          <ul className="divide-y divide-slate-100">
            {recent.map((r) => (
              <li key={`${r.kind}-${r.id}`}>
                <Link to={r.to} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50/70 transition">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${r.kind === 'adm' ? 'bg-[#1E3A5F]/10 text-[#1E3A5F]' : r.kind === 'job' ? 'bg-teal-50 text-teal-700' : 'bg-[#D4AF37]/15 text-[#997A18]'}`}>
                    {r.kind === 'adm' ? <GraduationCap className="h-4 w-4" /> : r.kind === 'job' ? <Briefcase className="h-4 w-4" /> : <IndianRupee className="h-4 w-4" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">{r.title}</span>
                    <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                  </span>
                  {r.adm && <StatusBadge status={r.adm.status} />}
                  <span className="text-xs text-slate-400 whitespace-nowrap">{new Date(r.at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                </Link>
              </li>
            ))}
            {recent.length === 0 && <li className="px-5 py-6 text-sm text-slate-400">No activity yet.</li>}
          </ul>
        </section>

        {/* Right Column: Live Website Status & Quick Links */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Website Health &amp; Channels</h3>
            <p className="text-xs text-slate-500 mt-0.5">Live configuration synced to public site</p>

            <div className="mt-4 space-y-3">
              <Link
                to="/web-control"
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:border-[#1E3A5F]/40 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A5F]/10 text-[#1E3A5F]">
                    <Paintbrush className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Web Control Pages</p>
                    <p className="text-xs text-slate-500">{publishedPagesCount} of 6 pages published</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>

              <Link
                to="/social-links"
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:border-[#1E3A5F]/40 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Share2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Social Integrations</p>
                    <p className="text-xs text-slate-500">
                      {activePlatforms} channels active · WhatsApp{' '}
                      {social?.platforms.whatsapp.floatingEnabled ? 'ON' : 'OFF'}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-[#D4AF37]/35 bg-[#FDF8E7] p-5">
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <Megaphone className="h-4 w-4 text-[#B59224]" />
              <h3 className="text-sm font-semibold">Pinned Homepage Ticker</h3>
              <span className="ml-auto text-[11px] text-slate-500">{publishedNewsCount} published notices</span>
            </div>
            {pinnedTicker.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">
                No notices currently pinned to the live website ticker.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {pinnedTicker.map((post) => (
                  <li
                    key={post.id}
                    className="flex items-start gap-2 rounded-xl bg-white/90 p-2.5 text-xs text-slate-800 border border-[#D4AF37]/25"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="font-medium leading-snug">{post.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
