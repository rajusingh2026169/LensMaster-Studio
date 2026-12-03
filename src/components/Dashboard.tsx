import React, { useState, useMemo } from 'react';
import {
  Users,
  HelpCircle,
  FileText,
  CalendarCheck,
  Calendar as CalendarIcon,
  IndianRupee,
  Clock,
  Wallet,
  Search,
  UserPlus,
  ShoppingBag,
  FilePlus2,
  CalendarPlus,
  ReceiptText,
  Shield,
  ChevronRight,
  AlertTriangle,
  Crown,
  MapPin,
  CheckCircle2,
  Briefcase,
  Package,
  ArrowUpRight,
  X
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';
import {
  Customer,
  Booking,
  Invoice,
  Expense,
  InventoryItem,
  Team,
  Employee,
  Inquiry,
  Quotation,
  StudioService
} from '../types';

interface DashboardProps {
  customers: Customer[];
  bookings: Booking[];
  invoices: Invoice[];
  expenses: Expense[];
  inventory: InventoryItem[];
  inquiries?: Inquiry[];
  quotations?: Quotation[];
  teams?: Team[];
  employees?: Employee[];
  services?: StudioService[];
  setActiveTab: (tab: string, subSection?: string) => void;
  onQuickBooking: () => void;
  onQuickCustomer: () => void;
  onQuickQuotation?: () => void;
  onQuickExpense?: () => void;
  onOpenSubscription?: () => void;
  studioName?: string;
  studioProfile?: any;
}

export default function Dashboard({
  customers = [],
  bookings = [],
  invoices = [],
  expenses = [],
  inventory = [],
  inquiries = [],
  quotations = [],
  teams = [],
  employees = [],
  services = [],
  setActiveTab,
  onQuickBooking,
  onQuickCustomer,
  onQuickQuotation,
  onQuickExpense,
  onOpenSubscription,
  studioName,
  studioProfile
}: DashboardProps) {
  const [globalSearch, setGlobalSearch] = useState('');

  const displayStudioName =
    studioProfile?.businessName || studioProfile?.studioName || studioName || 'Studio';
  const studioAddress = studioProfile?.address || '';
  const currentPlan = studioProfile?.plan || 'Free Trial';
  const isPremiumPlan =
    Boolean(studioProfile?.isPremium) ||
    currentPlan.toLowerCase().includes('premium') ||
    currentPlan.toLowerCase().includes('enterprise');

  const subscriptionValidityLabel = useMemo(() => {
    const expiryIso = studioProfile?.subscriptionExpiryDate;
    if (expiryIso) {
      const exp = new Date(expiryIso);
      if (!Number.isNaN(exp.getTime())) {
        const diffDays = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 0) {
          return `Expired on ${exp.toLocaleDateString()}`;
        }
        return `Valid till ${exp.toLocaleDateString()} (${diffDays}d left)`;
      }
    }
    if (currentPlan.toLowerCase().includes('trial') && studioProfile?.createdAt) {
      const created = new Date(studioProfile.createdAt);
      if (!Number.isNaN(created.getTime())) {
        const trialEnd = new Date(created.getTime() + 15 * 24 * 60 * 60 * 1000);
        const diffDays = Math.max(0, Math.ceil((trialEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
        return diffDays > 0
          ? `15-day trial · ${diffDays}d left`
          : `Trial ended ${trialEnd.toLocaleDateString()}`;
      }
    }
    return '';
  }, [studioProfile?.subscriptionExpiryDate, studioProfile?.createdAt, currentPlan]);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Subscription usage limits based on plan tier
  const planLimits = useMemo(() => {
    const lower = currentPlan.toLowerCase();
    if (lower.includes('enterprise')) {
      return { clients: 5000, bookings: 2500, label: 'Unlimited capacity' };
    }
    if (lower.includes('premium')) {
      return { clients: 2000, bookings: 1000, label: 'High-volume studio tier' };
    }
    if (lower.includes('basic')) {
      return { clients: 500, bookings: 150, label: '500 clients · 150 bookings/mo' };
    }
    return { clients: 50, bookings: 25, label: '50 clients · 25 bookings/mo' };
  }, [currentPlan]);

  // Real KPI Calculations from Firebase Data
  const kpis = useMemo(() => {
    const totalClients = customers.length;
    const totalEnquiries = inquiries.length;

    const pendingQuotations = quotations.filter((q) =>
      ['draft', 'sent', 'viewed'].includes(q.status)
    ).length;

    const confirmedBookings = bookings.filter((b) => b.status !== 'cancelled').length;

    const todaysEventsCount = bookings.filter(
      (b) => b.bookingDate === todayStr && b.status !== 'cancelled'
    ).length;

    // Avoid double-counting revenue or pending dues across bookings and linked invoices
    const invoicedBookingIds = new Set(invoices.map((i) => i.bookingId).filter(Boolean));

    const invoicePaid = invoices
      .filter((inv) => inv.paymentStatus !== 'cancelled')
      .reduce((sum, inv) => sum + (Number(inv.paidAmount) || 0), 0);

    const uninvoicedBookingPaid = bookings
      .filter((b) => b.status !== 'cancelled' && !invoicedBookingIds.has(b.id))
      .reduce((sum, b) => sum + (Number(b.advancePaid) || 0), 0);

    const totalRevenue = invoicePaid + uninvoicedBookingPaid;

    const invoiceDue = invoices
      .filter((inv) => inv.paymentStatus !== 'paid' && inv.paymentStatus !== 'cancelled')
      .reduce(
        (sum, inv) =>
          sum + Math.max(0, (Number(inv.grandTotal) || 0) - (Number(inv.paidAmount) || 0)),
        0
      );

    const uninvoicedBookingDue = bookings
      .filter((b) => b.status !== 'cancelled' && !invoicedBookingIds.has(b.id))
      .reduce(
        (sum, b) =>
          sum + Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.advancePaid) || 0)),
        0
      );

    const pendingPayments = invoiceDue + uninvoicedBookingDue;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const monthlyExpenses = expenses.reduce((sum, exp) => {
      const rawDate = exp.expenseDate || exp.date || exp.createdAt;
      if (!rawDate) return sum;
      const d = new Date(rawDate);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        return sum + (Number(exp.amount) || 0);
      }
      return sum;
    }, 0);

    return {
      totalClients,
      totalEnquiries,
      pendingQuotations,
      confirmedBookings,
      todaysEventsCount,
      totalRevenue,
      pendingPayments,
      monthlyExpenses
    };
  }, [customers, inquiries, quotations, bookings, invoices, expenses, todayStr]);

  // Global search results inside Dashboard search bar
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];

    const results: Array<{
      id: string;
      title: string;
      meta: string;
      type: string;
      tab: string;
    }> = [];

    customers.forEach((c) => {
      if (
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `c-${c.id}`,
          title: c.name,
          meta: `${c.phone}${c.city ? ` · ${c.city}` : ''}`,
          type: 'Client',
          tab: 'customers'
        });
      }
    });

    bookings.forEach((b) => {
      if (
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.subType || '').toLowerCase().includes(q) ||
        (b.requirements?.eventType || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `b-${b.id}`,
          title: b.subType || b.requirements?.eventType || 'Booking',
          meta: `${b.customerName} · ${b.bookingDate || ''}`,
          type: 'Booking',
          tab: 'bookings'
        });
      }
    });

    quotations.forEach((qt) => {
      if (
        (qt.quotationNumber || '').toLowerCase().includes(q) ||
        (qt.customerName || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `q-${qt.id}`,
          title: `${qt.quotationNumber} · ${qt.customerName}`,
          meta: `${qt.eventType} · ₹${(qt.grandTotal || 0).toLocaleString('en-IN')}`,
          type: 'Quotation',
          tab: 'quotations'
        });
      }
    });

    invoices.forEach((inv) => {
      if (
        (inv.invoiceNumber || '').toLowerCase().includes(q) ||
        (inv.customerName || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `i-${inv.id}`,
          title: `${inv.invoiceNumber} · ${inv.customerName}`,
          meta: `₹${(inv.grandTotal || 0).toLocaleString('en-IN')}`,
          type: 'Invoice',
          tab: 'invoices'
        });
      }
    });

    inquiries.forEach((inq) => {
      if (
        (inq.customerName || '').toLowerCase().includes(q) ||
        (inq.mobileNumber || '').includes(q) ||
        (inq.eventType || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `e-${inq.id}`,
          title: `${inq.customerName} · ${inq.eventType}`,
          meta: `${inq.inquiryNumber} · ${inq.mobileNumber}`,
          type: 'Enquiry',
          tab: 'enquiry'
        });
      }
    });

    services.forEach((srv) => {
      if ((srv.name || '').toLowerCase().includes(q)) {
        results.push({
          id: `s-${srv.id}`,
          title: srv.name,
          meta: `${srv.categoryName} · ₹${(srv.basePrice || 0).toLocaleString('en-IN')}`,
          type: 'Service',
          tab: 'services'
        });
      }
    });

    return results.slice(0, 8);
  }, [globalSearch, customers, bookings, quotations, invoices, inquiries, services]);

  // Monthly Revenue vs Expenses Chart Data (Real Firebase Data)
  const chartData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = new Date().getFullYear();
    const monthlyRev = Array(12).fill(0);
    const monthlyExp = Array(12).fill(0);

    invoices.forEach((inv) => {
      if (inv.paymentStatus === 'cancelled') return;
      const d = new Date(inv.invoiceDate || inv.createdAt);
      if (!isNaN(d.getTime()) && d.getFullYear() === currentYear) {
        monthlyRev[d.getMonth()] += Number(inv.grandTotal) || 0;
      }
    });

    expenses.forEach((exp) => {
      const d = new Date(exp.expenseDate || exp.date || exp.createdAt);
      if (!isNaN(d.getTime()) && d.getFullYear() === currentYear) {
        monthlyExp[d.getMonth()] += Number(exp.amount) || 0;
      }
    });

    return months.map((name, idx) => ({
      name,
      Revenue: monthlyRev[idx],
      Expenses: monthlyExp[idx]
    }));
  }, [invoices, expenses]);

  // Upcoming Events (from today onward)
  const upcomingEvents = useMemo(() => {
    return bookings
      .filter(
        (b) =>
          b.status !== 'completed' &&
          b.status !== 'delivered' &&
          b.status !== 'cancelled' &&
          (b.bookingDate ? b.bookingDate >= todayStr : true)
      )
      .sort((a, b) => (a.bookingDate || '').localeCompare(b.bookingDate || ''))
      .slice(0, 5);
  }, [bookings, todayStr]);

  // Recent Quotations
  const recentQuotations = useMemo(() => {
    return [...quotations]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 5);
  }, [quotations]);

  // Booking Status Breakdown
  const bookingStatusSummary = useMemo(() => {
    const total = bookings.length || 1;
    const groups = [
      {
        label: 'Pending / Scheduled',
        count: bookings.filter((b) => b.status === 'pending' || b.status === 'assigned').length,
        barColor: 'bg-amber-500',
        textColor: 'text-amber-700'
      },
      {
        label: 'Shooting / Editing',
        count: bookings.filter(
          (b) =>
            b.status === 'shooting_started' ||
            b.status === 'editing' ||
            b.status === 'designing' ||
            b.status === 'album_designing'
        ).length,
        barColor: 'bg-blue-600',
        textColor: 'text-blue-700'
      },
      {
        label: 'Printing / Ready',
        count: bookings.filter(
          (b) =>
            b.status === 'printing' ||
            b.status === 'ready_for_delivery' ||
            b.status === 'completed'
        ).length,
        barColor: 'bg-indigo-600',
        textColor: 'text-indigo-700'
      },
      {
        label: 'Delivered',
        count: bookings.filter((b) => b.status === 'delivered').length,
        barColor: 'bg-emerald-600',
        textColor: 'text-emerald-700'
      },
      {
        label: 'Cancelled',
        count: bookings.filter((b) => b.status === 'cancelled').length,
        barColor: 'bg-rose-500',
        textColor: 'text-rose-700'
      }
    ];

    return groups.map((g) => ({
      ...g,
      percent: bookings.length > 0 ? Math.round((g.count / total) * 100) : 0
    }));
  }, [bookings]);

  // Low Inventory Alerts
  const lowInventoryItems = useMemo(() => {
    return inventory
      .filter((item) => {
        const stock =
          typeof item.currentStock === 'number' ? item.currentStock : item.quantity || 0;
        const min =
          typeof item.minStockAlert === 'number'
            ? item.minStockAlert
            : item.minThreshold ?? 5;
        return stock <= min;
      })
      .slice(0, 5);
  }, [inventory]);

  // Recent Activities (real chronological log across Firebase collections)
  const recentActivities = useMemo(() => {
    const feed: Array<{
      id: string;
      title: string;
      detail: string;
      timestamp: string;
      type: string;
      targetTab: string;
    }> = [];

    bookings.slice(0, 6).forEach((b) => {
      feed.push({
        id: `act-b-${b.id}`,
        title: `Booking · ${b.customerName}`,
        detail: `${b.subType || b.requirements?.eventType || 'Shoot'} (${b.status.replace(/_/g, ' ')})`,
        timestamp: b.updatedAt || b.createdAt || b.bookingDate,
        type: 'Booking',
        targetTab: 'bookings'
      });
    });

    invoices.slice(0, 6).forEach((inv) => {
      feed.push({
        id: `act-i-${inv.id}`,
        title: `Invoice ${inv.invoiceNumber}`,
        detail: `${inv.customerName} · ₹${(inv.grandTotal || 0).toLocaleString('en-IN')}`,
        timestamp: inv.updatedAt || inv.createdAt || inv.invoiceDate,
        type: 'Invoice',
        targetTab: 'invoices'
      });
    });

    quotations.slice(0, 4).forEach((qt) => {
      feed.push({
        id: `act-q-${qt.id}`,
        title: `Quotation ${qt.quotationNumber}`,
        detail: `${qt.customerName} · ${qt.status.replace(/_/g, ' ')}`,
        timestamp: qt.updatedAt || qt.createdAt,
        type: 'Quotation',
        targetTab: 'quotations'
      });
    });

    inquiries.slice(0, 4).forEach((inq) => {
      feed.push({
        id: `act-e-${inq.id}`,
        title: `Enquiry · ${inq.customerName}`,
        detail: `${inq.eventType} (${inq.inquiryNumber})`,
        timestamp: inq.updatedAt || inq.createdAt || inq.inquiryDate,
        type: 'Enquiry',
        targetTab: 'enquiry'
      });
    });

    expenses.slice(0, 4).forEach((exp) => {
      feed.push({
        id: `act-x-${exp.id}`,
        title: `Expense · ${exp.expenseName || exp.category}`,
        detail: `₹${(Number(exp.amount) || 0).toLocaleString('en-IN')}`,
        timestamp: exp.updatedAt || exp.createdAt || exp.expenseDate || exp.date,
        type: 'Expense',
        targetTab: 'expenses'
      });
    });

    customers.slice(0, 4).forEach((c) => {
      feed.push({
        id: `act-c-${c.id}`,
        title: `Client · ${c.name}`,
        detail: c.phone || 'Added to directory',
        timestamp: c.createdAt,
        type: 'Client',
        targetTab: 'customers'
      });
    });

    return feed
      .filter((f) => Boolean(f.timestamp))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 6);
  }, [bookings, invoices, quotations, inquiries, expenses, customers]);

  const formatShortDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  };

  // 8 KPI Cards Config
  const kpiCards = [
    {
      label: 'Total Clients',
      value: kpis.totalClients.toLocaleString('en-IN'),
      sub: 'Registered CRM directory',
      icon: Users,
      accent: 'bg-blue-50 text-blue-600',
      tab: 'customers'
    },
    {
      label: 'Total Enquiries',
      value: kpis.totalEnquiries.toLocaleString('en-IN'),
      sub: `${inquiries.filter((i) => i.status === 'new_inquiry' || i.status === 'follow_up').length} active follow-ups`,
      icon: HelpCircle,
      accent: 'bg-sky-50 text-sky-600',
      tab: 'enquiry'
    },
    {
      label: 'Pending Quotations',
      value: kpis.pendingQuotations.toLocaleString('en-IN'),
      sub: `${quotations.length} total estimates`,
      icon: FileText,
      accent: 'bg-indigo-50 text-indigo-600',
      tab: 'quotations'
    },
    {
      label: 'Confirmed Bookings',
      value: kpis.confirmedBookings.toLocaleString('en-IN'),
      sub: `${bookings.filter((b) => b.status === 'delivered').length} delivered`,
      icon: CalendarCheck,
      accent: 'bg-emerald-50 text-emerald-600',
      tab: 'bookings'
    },
    {
      label: "Today's Events",
      value: kpis.todaysEventsCount.toLocaleString('en-IN'),
      sub: todayStr,
      icon: CalendarIcon,
      accent: 'bg-violet-50 text-violet-600',
      tab: 'calendar'
    },
    {
      label: 'Total Revenue',
      value: `₹${kpis.totalRevenue.toLocaleString('en-IN')}`,
      sub: 'Collected payments',
      icon: IndianRupee,
      accent: 'bg-blue-50 text-blue-600',
      tab: 'invoices'
    },
    {
      label: 'Pending Payments',
      value: `₹${kpis.pendingPayments.toLocaleString('en-IN')}`,
      sub: 'Outstanding balance due',
      icon: Clock,
      accent: 'bg-amber-50 text-amber-600',
      tab: 'invoices'
    },
    {
      label: 'Monthly Expenses',
      value: `₹${kpis.monthlyExpenses.toLocaleString('en-IN')}`,
      sub: 'Current month spending',
      icon: Wallet,
      accent: 'bg-rose-50 text-rose-600',
      tab: 'expenses'
    }
  ];

  // Quick Access Shortcuts (all real working modules)
  const quickShortcuts = [
    {
      id: 'add-client',
      label: 'Add Client',
      hint: 'New CRM contact',
      icon: UserPlus,
      iconBg: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white',
      onClick: onQuickCustomer
    },
    {
      id: 'quick-order',
      label: 'Quick Order',
      hint: 'Orders & billing',
      icon: ShoppingBag,
      iconBg: 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white',
      onClick: () => setActiveTab('orders', 'order_list')
    },
    {
      id: 'create-quotation',
      label: 'Create Quotation',
      hint: 'Send price estimate',
      icon: FilePlus2,
      iconBg: 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white',
      onClick: () => (onQuickQuotation ? onQuickQuotation() : setActiveTab('quotations'))
    },
    {
      id: 'add-booking',
      label: 'Add Booking',
      hint: 'Schedule shoot or print',
      icon: CalendarPlus,
      iconBg: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white',
      onClick: onQuickBooking
    },
    {
      id: 'add-expense',
      label: 'Add Expense',
      hint: 'Record bill or payout',
      icon: ReceiptText,
      iconBg: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white',
      onClick: () => (onQuickExpense ? onQuickExpense() : setActiveTab('expenses', 'expenses_tab'))
    },
    {
      id: 'manage-teams',
      label: 'Manage Teams',
      hint: `${teams.length} crews · ${employees.length} staff`,
      icon: Shield,
      iconBg: 'bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white',
      onClick: () => setActiveTab('teams')
    }
  ];

  const clientUsagePct = Math.min(100, Math.round((kpis.totalClients / planLimits.clients) * 100));
  const bookingUsagePct = Math.min(100, Math.round((bookings.length / planLimits.bookings) * 100));

  return (
    <div className="space-y-6" id="dashboard-tab">
      {/* 1. WELCOME & SUBSCRIPTION PLAN BANNER */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Welcome Message & Studio Info */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-600">LensMaster Workspace</span>
              {studioAddress && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 truncate max-w-md">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    {studioAddress}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-display">
              Welcome back, {displayStudioName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Here is your live studio performance, upcoming shoots, client billing, and inventory status.
            </p>
          </div>

          {/* Subscription Plan Card & Usage */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 sm:min-w-[360px] lg:max-w-[440px] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isPremiumPlan ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  <Crown className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{currentPlan}</span>
                    <span className="text-[11px] font-medium text-emerald-700">
                      {studioProfile?.subscriptionStatus === 'expired' ? 'Expired' : 'Active'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {subscriptionValidityLabel ? `${planLimits.label} · ${subscriptionValidityLabel}` : planLimits.label}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenSubscription}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 shadow-xs"
              >
                {isPremiumPlan ? 'Manage Subscription' : 'Purchase Subscription'}
              </button>
            </div>

            {/* Real Usage Progress */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-medium">Clients</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {kpis.totalClients} / {planLimits.clients}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{ width: `${clientUsagePct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-medium">Bookings</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {bookings.length} / {planLimits.bookings}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{ width: `${bookingUsagePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. GLOBAL SEARCH BAR */}
      <section className="relative">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-2 flex items-center gap-2 shadow-2xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/10 transition">
          <Search className="h-4.5 w-4.5 text-slate-400 ml-2.5 shrink-0" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Quick search across clients, bookings, quotations, invoices, enquiries, or services..."
            className="w-full py-2 px-1 text-sm text-slate-900 placeholder-slate-400 bg-transparent focus:outline-none"
          />
          {globalSearch && (
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition mr-1"
              aria-label="Clear global search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {globalSearch.trim().length > 0 && (
          <div className="mt-2 bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
            {searchResults.length === 0 ? (
              <div className="px-4 py-5 text-center text-xs text-slate-500">
                No records matching "{globalSearch}" across your studio.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(res.tab);
                      setGlobalSearch('');
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 transition text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{res.title}</p>
                      <p className="text-xs text-slate-500 truncate">{res.meta}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 shrink-0">
                      {res.type}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. QUICK ACCESS SHORTCUTS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 font-display">Quick Access Shortcuts</h3>
          <span className="text-xs text-slate-500">Launch frequent workflows in one click</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="group bg-white rounded-2xl border border-slate-200/90 p-4 text-left hover:border-blue-300 hover:shadow-sm transition-all duration-150 flex flex-col items-start gap-3"
              >
                <div
                  className={`h-11 w-11 rounded-xl flex items-center justify-center transition-colors duration-150 ${item.iconBg}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 w-full">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.hint}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. DASHBOARD KPI CARDS (8 REAL FIREBASE METRICS) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="kpi-grid">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setActiveTab(card.tab)}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left hover:border-blue-300 hover:shadow-sm transition-all duration-150 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500 truncate">{card.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5 tracking-tight tabular-nums font-display truncate">
                    {card.value}
                  </p>
                </div>
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between w-full text-xs text-slate-500">
                <span className="truncate">{card.sub}</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </div>
            </button>
          );
        })}
      </section>

      {/* 5. REVENUE ANALYTICS & BOOKING STATUS */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Revenue & Expense Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">
                Revenue & Expense Overview
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monthly billed invoices vs recorded expenses ({new Date().getFullYear()})
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
                Expenses
              </span>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="lmRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="lmExpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  formatter={(value: any) => `₹${Number(value).toLocaleString('en-IN')}`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px -4px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Revenue"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#lmRevGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="Expenses"
                  stroke="#EF4444"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#lmExpGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Booking Status Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display">Booking Status</h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {bookings.length} total bookings tracked
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('bookings')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View all
              </button>
            </div>

            {bookings.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Briefcase className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">No bookings created yet.</p>
                <button
                  type="button"
                  onClick={onQuickBooking}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Create First Booking
                </button>
              </div>
            ) : (
              <div className="space-y-4 mt-2">
                {bookingStatusSummary.map((st) => (
                  <div key={st.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{st.label}</span>
                      <span className={`font-semibold tabular-nums ${st.textColor}`}>
                        {st.count} · {st.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${st.barColor}`}
                        style={{ width: `${st.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('work_orders')}
            className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            <span>Open Post Production Pipeline</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 6. LOWER DASHBOARD PANELS: UPCOMING EVENTS, RECENT QUOTATIONS, RECENT ACTIVITIES, LOW INVENTORY */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upcoming Events */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Upcoming Events</h3>
              <p className="text-xs text-slate-500 mt-0.5">Scheduled shoots and print jobs</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Open Calendar
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CalendarIcon className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">No upcoming events scheduled.</p>
              <button
                type="button"
                onClick={onQuickBooking}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Schedule Event
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => setActiveTab('bookings')}
                  className="py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {ev.subType || ev.requirements?.eventType || 'Studio Event'}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {ev.customerName}
                      <span aria-hidden="true"> · </span>
                      {ev.bookingDate}
                      {ev.requirements?.venue ? ` · ${ev.requirements.venue}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-blue-600 capitalize shrink-0">
                    {ev.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Quotations */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Recent Quotations</h3>
              <p className="text-xs text-slate-500 mt-0.5">Latest client estimates & approvals</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('quotations')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              All Quotations
            </button>
          </div>

          {recentQuotations.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <FileText className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">No quotations sent yet.</p>
              <button
                type="button"
                onClick={() => (onQuickQuotation ? onQuickQuotation() : setActiveTab('quotations'))}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Create Quotation
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentQuotations.map((qt) => (
                <div
                  key={qt.id}
                  onClick={() => setActiveTab('quotations')}
                  className="py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {qt.customerName}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {qt.quotationNumber}
                      <span aria-hidden="true"> · </span>
                      {qt.eventType}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      ₹{(qt.grandTotal || 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 capitalize">
                      {qt.status.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activities */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Recent Activities</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live updates across your studio</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              View Reports
            </button>
          </div>

          {recentActivities.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Recent studio activity will appear here as you add records.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivities.map((act) => (
                <div
                  key={act.id}
                  onClick={() => setActiveTab(act.targetTab)}
                  className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{act.title}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{act.detail}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-slate-600">{act.type}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatShortDate(act.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Inventory Alerts */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Low Inventory Alerts</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Materials at or below reorder threshold
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('inventory', 'inventory_tab')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Manage Stock
            </button>
          </div>

          {lowInventoryItems.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">All Stock Levels Healthy</p>
              <p className="text-xs text-slate-500">
                {inventory.length > 0
                  ? `${inventory.length} tracked materials are above minimum stock levels.`
                  : 'Add paper, album sheets, or ink rolls in Inventory to track alerts.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowInventoryItems.map((item) => {
                const stock =
                  typeof item.currentStock === 'number' ? item.currentStock : item.quantity || 0;
                const min =
                  typeof item.minStockAlert === 'number'
                    ? item.minStockAlert
                    : item.minThreshold ?? 5;
                return (
                  <div
                    key={item.id}
                    onClick={() => setActiveTab('inventory', 'inventory_tab')}
                    className="py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <AlertTriangle className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.itemName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.category || 'Material'} · Min alert: {min} {item.unit}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-amber-700 tabular-nums shrink-0">
                      {stock} {item.unit} left
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
