import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  LineChart,
  Line,
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Clock, TrendingUp, Users } from 'lucide-react';
import { Booking, Inquiry } from '../types';
import { computeInquiryAnalytics } from '../utils/inquiryUtils';

interface InquiryAnalyticsPanelProps {
  inquiries: Inquiry[];
  bookings?: Booking[];
}

const CHART_COLORS = ['#087BFF', '#0B2450', '#3D98FF', '#071B3A', '#60A5FA', '#1D4ED8', '#93C5FD', '#4A5B75'];

export default function InquiryAnalyticsPanel({ inquiries, bookings = [] }: InquiryAnalyticsPanelProps) {
  const analytics = useMemo(() => computeInquiryAnalytics(inquiries, bookings), [inquiries, bookings]);

  if (inquiries.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
        <TrendingUp className="h-8 w-8 text-slate-300 mx-auto" />
        <h3 className="text-sm font-bold text-slate-800">No Inquiry Analytics Yet</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Share your QR code or inquiry links to start collecting client leads. Conversion rates, source trends, and package demand will appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Total Inquiries</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{analytics.total}</p>
          <p className="text-[11px] text-slate-500 mt-1">All recorded channels</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Confirmed Bookings</span>
            <CheckCircle2 className="h-4 w-4 text-[#0B2450]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{analytics.confirmed}</p>
          <p className="text-[11px] text-[#0B2450] font-semibold mt-1">Converted leads</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Conversion Rate</span>
            <TrendingUp className="h-4 w-4 text-[#087BFF]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{analytics.conversionRate}%</p>
          <p className="text-[11px] text-slate-500 mt-1">Inquiry to confirmed booking</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Pending Follow-ups</span>
            {analytics.overdueFollowUps > 0 ? (
              <AlertCircle className="h-4 w-4 text-rose-600" />
            ) : (
              <Clock className="h-4 w-4 text-amber-600" />
            )}
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{analytics.pendingFollowUps}</p>
          <p className={`text-[11px] font-semibold mt-1 ${analytics.overdueFollowUps > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
            {analytics.overdueFollowUps > 0 ? `${analytics.overdueFollowUps} overdue` : 'All on schedule'}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trend */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h4 className="text-sm font-bold text-slate-900">Monthly Inquiry Trend</h4>
          <p className="text-xs text-slate-500 mb-4">Total inquiries vs confirmed bookings over time</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1EAF5" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#718096' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718096' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E1EAF5', fontSize: 12, color: '#14233F' }} />
                <Line type="monotone" dataKey="inquiries" name="Inquiries" stroke="#087BFF" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="confirmed" name="Confirmed" stroke="#0B2450" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Source Performance */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h4 className="text-sm font-bold text-slate-900">Inquiry Source Performance</h4>
          <p className="text-xs text-slate-500 mb-4">QR Code, Instagram, WhatsApp, Facebook, Website &amp; Walk-ins</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bySource}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1EAF5" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#718096' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718096' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E1EAF5', fontSize: 12, color: '#14233F' }} />
                <Bar dataKey="count" name="Total Leads" fill="#087BFF" radius={[6, 6, 0, 0]} />
                <Bar dataKey="confirmed" name="Confirmed" fill="#0B2450" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Service Category Demand */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h4 className="text-sm font-bold text-slate-900">Service Category Demand</h4>
          <p className="text-xs text-slate-500 mb-4">Most requested shoot &amp; printing categories</p>
          <div className="h-64 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.byCategory}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={88}
                  innerRadius={48}
                  paddingAngle={2}
                >
                  {analytics.byCategory.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E1EAF5', fontSize: 12, color: '#14233F' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2 text-[11px] text-slate-600">
            {analytics.byCategory.map((item, idx) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                {item.name} ({item.count})
              </span>
            ))}
          </div>
        </div>

        {/* Package Interest */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h4 className="text-sm font-bold text-slate-900">Package Interest</h4>
          <p className="text-xs text-slate-500 mb-4">Top selected packages &amp; custom requests</p>
          <div className="space-y-3 pt-1">
            {analytics.byPackage.map((pkg, idx) => {
              const pct = analytics.total > 0 ? Math.round((pkg.count / analytics.total) * 100) : 0;
              return (
                <div key={pkg.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate pr-2">{pkg.name}</span>
                    <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                      {pkg.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, pct)}%`,
                        backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
