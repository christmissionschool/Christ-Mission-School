import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Admission } from '../../types';

const GRADE_COLORS = [
  '#1E3A5F',
  '#D4AF37',
  '#2E5A8F',
  '#0D9488',
  '#6366F1',
  '#D97706',
  '#475569',
  '#059669',
  '#E11D48',
  '#7C3AED',
];

export function AdmissionCharts({ admissions }: { admissions: Admission[] }) {
  const [volumeStyle, setVolumeStyle] = useState<'area' | 'bar'>('area');

  const volumeData = useMemo(() => {
    const bucket = new Map<string, number>();
    const sorted = [...admissions].sort(
      (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
    );
    sorted.forEach((item) => {
      const d = new Date(item.submittedAt);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      bucket.set(label, (bucket.get(label) || 0) + 1);
    });
    return Array.from(bucket.entries()).map(([date, applications]) => ({
      date,
      applications,
    }));
  }, [admissions]);

  const gradeData = useMemo(() => {
    const counts = new Map<string, number>();
    admissions.forEach((a) => {
      const g = a.student.classApplying || 'Unspecified';
      counts.set(g, (counts.get(g) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [admissions]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Volume Over Time */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Application Volume Over Time</h3>
            <p className="text-xs text-slate-500">Daily student admission submissions</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVolumeStyle('area')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                volumeStyle === 'area'
                  ? 'bg-[#1E3A5F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Trend
            </button>
            <button
              type="button"
              onClick={() => setVolumeStyle('bar')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                volumeStyle === 'bar'
                  ? 'bg-[#1E3A5F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bar
            </button>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {volumeStyle === 'area' ? (
              <AreaChart data={volumeData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="cmsNavyArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E2E8F0',
                    fontSize: 12,
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="applications"
                  name="Applications"
                  stroke="#1E3A5F"
                  strokeWidth={2.5}
                  fill="url(#cmsNavyArea)"
                />
              </AreaChart>
            ) : (
              <BarChart data={volumeData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="applications" name="Applications" fill="#1E3A5F" radius={[6, 6, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Breakdown by Grade/Class */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Breakdown by Grade / Class</h3>
          <p className="text-xs text-slate-500">Distribution across Nursery to Class 8</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="h-52 w-52 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={gradeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {gradeData.map((entry, idx) => (
                    <Cell key={entry.name} fill={GRADE_COLORS[idx % GRADE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E2E8F0',
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 w-full space-y-2 max-h-52 overflow-y-auto pr-1">
            {gradeData.map((entry, idx) => (
              <div key={entry.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700 font-medium">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: GRADE_COLORS[idx % GRADE_COLORS.length] }}
                  />
                  {entry.name}
                </span>
                <span className="font-semibold text-slate-900">
                  {entry.value}{' '}
                  <span className="font-normal text-slate-400">
                    ({admissions.length ? Math.round((entry.value / admissions.length) * 100) : 0}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
