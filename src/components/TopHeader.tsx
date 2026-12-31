import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  Bell,
  Calendar,
  LogOut,
  Settings,
  Crown,
  ChevronDown,
  Users,
  Briefcase,
  FileText,
  Receipt,
  HelpCircle,
  Package,
  AlertTriangle,
  Clock,
  X
} from 'lucide-react';
import {
  Customer,
  Booking,
  Invoice,
  Quotation,
  Inquiry,
  InventoryItem,
  StudioService
} from '../types';
import PWAInstallButton from './PWAInstallButton';

export interface GlobalSearchResult {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  targetTab: string;
}

interface TopHeaderProps {
  activeTab: string;
  studioProfile: any;
  userEmail?: string | null;
  userPhotoUrl?: string | null;
  customers: Customer[];
  bookings: Booking[];
  invoices: Invoice[];
  quotations: Quotation[];
  inquiries: Inquiry[];
  inventory: InventoryItem[];
  services: StudioService[];
  onNavigate: (tab: string, subSection?: string) => void;
  onOpenSubscriptionModal: () => void;
  onToggleMobileMenu: () => void;
  onSignOut: () => void;
}

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Studio overview & live metrics' },
  calendar: { title: 'Calendar', subtitle: 'Events, shoots & crew schedule' },
  customers: { title: 'Clients / Customers', subtitle: 'Client directory & CRM history' },
  service_groups: { title: 'Service Group', subtitle: 'Categories & service taxonomy' },
  services: { title: 'Services', subtitle: 'Packages, pricing & deliverables' },
  enquiry: { title: 'Enquiry', subtitle: 'Leads & customer follow-ups' },
  inquiries: { title: 'Enquiry', subtitle: 'Leads & customer follow-ups' },
  quotations: { title: 'Quotations', subtitle: 'Estimates & proposal builder' },
  quotation: { title: 'Quotations', subtitle: 'Estimates & proposal builder' },
  bookings: { title: 'Bookings / Orders', subtitle: 'Event bookings & studio jobs' },
  orders: { title: 'Bookings / Orders', subtitle: 'Orders, billing & production' },
  invoices: { title: 'Invoice', subtitle: 'Tax invoices & payment receipts' },
  invoice: { title: 'Invoice', subtitle: 'Tax invoices & payment receipts' },
  work_orders: { title: 'Post Production', subtitle: 'Editing, album design & delivery' },
  employees: { title: 'Employees', subtitle: 'Staff roster, attendance & payroll' },
  employee_management: { title: 'Employees', subtitle: 'Staff roster, attendance & payroll' },
  teams: { title: 'Teams', subtitle: 'Photography & production crews' },
  inventory: { title: 'Inventory', subtitle: 'Stock levels & media supplies' },
  inventory_expenses: { title: 'Inventory & Expense', subtitle: 'Stock & daily studio expenses' },
  expenses: { title: 'Expense', subtitle: 'Bills, overheads & payouts' },
  expense: { title: 'Expense', subtitle: 'Bills, overheads & payouts' },
  reports: { title: 'Reports', subtitle: 'Financial & operational analytics' },
  settings: { title: 'Settings', subtitle: 'Studio profile, GST & print setup' },
  store: { title: 'Services & Packages', subtitle: 'Packages & rate cards' }
};

export default function TopHeader({
  activeTab,
  studioProfile,
  userEmail,
  userPhotoUrl,
  customers,
  bookings,
  invoices,
  quotations,
  inquiries,
  inventory,
  services,
  onNavigate,
  onOpenSubscriptionModal,
  onToggleMobileMenu,
  onSignOut
}: TopHeaderProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const pageMeta = PAGE_TITLES[activeTab] || {
    title: 'Studio Workspace',
    subtitle: 'LensMaster Studio Management'
  };

  // Global search across live Firebase data
  const searchResults = useMemo<GlobalSearchResult[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: GlobalSearchResult[] = [];

    customers.forEach((c) => {
      if (
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `cust-${c.id}`,
          title: c.name,
          subtitle: `${c.phone}${c.city ? ` · ${c.city}` : ''}`,
          category: 'Client',
          targetTab: 'customers'
        });
      }
    });

    bookings.forEach((b) => {
      if (
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.subType || '').toLowerCase().includes(q) ||
        (b.requirements?.eventType || '').toLowerCase().includes(q) ||
        (b.customerPhone || '').includes(q)
      ) {
        results.push({
          id: `book-${b.id}`,
          title: b.subType || b.requirements?.eventType || 'Booking',
          subtitle: `${b.customerName} · ${b.bookingDate || ''}`,
          category: 'Booking',
          targetTab: 'bookings'
        });
      }
    });

    quotations.forEach((qt) => {
      if (
        (qt.quotationNumber || '').toLowerCase().includes(q) ||
        (qt.customerName || '').toLowerCase().includes(q) ||
        (qt.eventType || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `quo-${qt.id}`,
          title: `${qt.quotationNumber} · ${qt.customerName}`,
          subtitle: `${qt.eventType} · ₹${(qt.grandTotal || 0).toLocaleString('en-IN')}`,
          category: 'Quotation',
          targetTab: 'quotations'
        });
      }
    });

    invoices.forEach((inv) => {
      if (
        (inv.invoiceNumber || '').toLowerCase().includes(q) ||
        (inv.customerName || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `inv-${inv.id}`,
          title: `${inv.invoiceNumber} · ${inv.customerName}`,
          subtitle: `₹${(inv.grandTotal || 0).toLocaleString('en-IN')} · ${inv.paymentStatus.replace(/_/g, ' ')}`,
          category: 'Invoice',
          targetTab: 'invoices'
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
          id: `inq-${inq.id}`,
          title: `${inq.customerName} · ${inq.eventType}`,
          subtitle: `${inq.inquiryNumber} · ${inq.mobileNumber}`,
          category: 'Enquiry',
          targetTab: 'enquiry'
        });
      }
    });

    services.forEach((srv) => {
      if (
        (srv.name || '').toLowerCase().includes(q) ||
        (srv.categoryName || '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `srv-${srv.id}`,
          title: srv.name,
          subtitle: `${srv.categoryName} · ₹${(srv.basePrice || 0).toLocaleString('en-IN')}`,
          category: 'Service',
          targetTab: 'services'
        });
      }
    });

    return results.slice(0, 8);
  }, [searchQuery, customers, bookings, quotations, invoices, inquiries, services]);

  // Real notifications derived from Firebase state
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const notifications = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      description: string;
      targetTab: string;
      tone: 'blue' | 'amber' | 'rose' | 'emerald';
      icon: 'calendar' | 'stock' | 'payment' | 'enquiry';
    }> = [];

    const todaysBookings = bookings.filter(
      (b) => b.bookingDate === todayStr && b.status !== 'cancelled'
    );
    if (todaysBookings.length > 0) {
      list.push({
        id: 'today-events',
        title: `${todaysBookings.length} Event${todaysBookings.length > 1 ? 's' : ''} Today`,
        description: todaysBookings.map((b) => b.customerName).slice(0, 2).join(', '),
        targetTab: 'calendar',
        tone: 'blue',
        icon: 'calendar'
      });
    }

    const lowStockItems = inventory.filter((item) => {
      const stock = typeof item.currentStock === 'number' ? item.currentStock : item.quantity || 0;
      const min = typeof item.minStockAlert === 'number' ? item.minStockAlert : item.minThreshold ?? 5;
      return stock <= min;
    });
    if (lowStockItems.length > 0) {
      list.push({
        id: 'low-stock',
        title: `${lowStockItems.length} Low Inventory Alert${lowStockItems.length > 1 ? 's' : ''}`,
        description: lowStockItems.map((i) => i.itemName).slice(0, 2).join(', '),
        targetTab: 'inventory',
        tone: 'amber',
        icon: 'stock'
      });
    }

    const pendingInvoices = invoices.filter(
      (inv) => inv.paymentStatus !== 'paid' && inv.paymentStatus !== 'cancelled' && (inv.grandTotal - inv.paidAmount) > 0
    );
    if (pendingInvoices.length > 0) {
      const totalDue = pendingInvoices.reduce(
        (s, inv) => s + Math.max(0, inv.grandTotal - inv.paidAmount),
        0
      );
      list.push({
        id: 'pending-payments',
        title: `${pendingInvoices.length} Pending Invoice Payment${pendingInvoices.length > 1 ? 's' : ''}`,
        description: `₹${totalDue.toLocaleString('en-IN')} awaiting settlement`,
        targetTab: 'invoices',
        tone: 'rose',
        icon: 'payment'
      });
    }

    const openInquiries = inquiries.filter(
      (inq) =>
        inq.status === 'new' ||
        inq.status === 'new_inquiry' ||
        inq.status === 'follow_up' ||
        inq.status === 'contact_later'
    );
    const overdueFollowUps = openInquiries.filter(
      (inq) => inq.followUpDate && inq.followUpDate.slice(0, 10) < todayStr
    );
    if (overdueFollowUps.length > 0) {
      list.push({
        id: 'overdue-followups',
        title: `${overdueFollowUps.length} Overdue Follow-up${overdueFollowUps.length > 1 ? 's' : ''}`,
        description: 'Review Client Inquiries to respond promptly',
        targetTab: 'enquiry',
        tone: 'rose',
        icon: 'enquiry'
      });
    } else if (openInquiries.length > 0) {
      list.push({
        id: 'open-enquiries',
        title: `${openInquiries.length} Active Enquir${openInquiries.length > 1 ? 'ies' : 'y'}`,
        description: 'Follow up to convert into quotations',
        targetTab: 'enquiry',
        tone: 'emerald',
        icon: 'enquiry'
      });
    }

    return list;
  }, [bookings, inventory, invoices, inquiries, todayStr]);

  const ownerName = studioProfile?.ownerName || 'Studio Owner';
  const avatarInitial = (ownerName || userEmail || 'U').charAt(0).toUpperCase();
  const currentPlan = studioProfile?.plan || 'Free Trial';

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'Client':
        return <Users className="h-3.5 w-3.5 text-[#087BFF]" />;
      case 'Booking':
        return <Briefcase className="h-3.5 w-3.5 text-[#0B2450]" />;
      case 'Quotation':
        return <FileText className="h-3.5 w-3.5 text-[#087BFF]" />;
      case 'Invoice':
        return <Receipt className="h-3.5 w-3.5 text-[#0B2450]" />;
      case 'Enquiry':
        return <HelpCircle className="h-3.5 w-3.5 text-[#087BFF]" />;
      default:
        return <Package className="h-3.5 w-3.5 text-[#0B2450]" />;
    }
  };

  const studioDisplayName =
    studioProfile?.studioName || studioProfile?.businessName || 'LensMaster Studio';

  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#071B3A] border-b border-[#0B2450] shrink-0 shadow-sm">
      <div className="h-14 md:h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile Menu Trigger + Studio Brand (mobile) / Page Title (desktop) */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="md:hidden h-9 w-9 flex items-center justify-center rounded-xl text-white hover:bg-[#0B2450] active:bg-[#087BFF]/25 transition shrink-0"
          aria-label="Open Navigation Menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile Brand: Logo + Studio Name */}
        <div className="flex md:hidden items-center gap-2 min-w-0">
          <img
            src="/icon.svg"
            alt="LensMaster Studio"
            className="h-8 w-8 rounded-lg object-cover ring-1 ring-[#087BFF]/40 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <p className="text-sm font-bold text-white tracking-tight truncate font-display">
              {studioDisplayName}
            </p>
            <p className="text-[10px] text-[#B3D4FF] truncate">
              {pageMeta.title}
            </p>
          </div>
        </div>

        {/* Desktop Title (unchanged) */}
        <div className="hidden md:block min-w-0 leading-tight">
          <h1 className="text-base sm:text-lg font-bold text-white tracking-tight truncate font-display">
            {pageMeta.title}
          </h1>
          <p className="text-[11px] text-[#B3D4FF] hidden sm:block truncate">
            {pageMeta.subtitle}
          </p>
        </div>
      </div>

      {/* Center/Right: Global Search + Shortcuts + Profile + Logout */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Search Input */}
        <div ref={searchRef} className="relative hidden md:block w-64 lg:w-80">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#718096] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search clients, bookings, invoices..."
              className="w-full bg-white border border-[#E1EAF5] text-xs text-[#14233F] placeholder-[#718096] rounded-xl pl-9 pr-8 py-2 focus:outline-none focus:border-[#087BFF] focus:ring-2 focus:ring-[#087BFF]/20 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#14233F]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchOpen && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E1EAF5] shadow-xl overflow-hidden z-50">
              {searchResults.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#718096]">
                  No matching records found for "{searchQuery}"
                </div>
              ) : (
                <div className="divide-y divide-[#E1EAF5] max-h-80 overflow-y-auto">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        onNavigate(res.targetTab);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#EAF3FF]/60 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-7 w-7 rounded-lg bg-[#EAF3FF] flex items-center justify-center shrink-0">
                          {getCategoryIcon(res.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#14233F] truncate">{res.title}</p>
                          <p className="text-[11px] text-[#718096] truncate">{res.subtitle}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-[#087BFF] shrink-0">
                        {res.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Calendar Shortcut (desktop/tablet; mobile accesses via More menu) */}
        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          title="Open Calendar"
          className={`hidden md:inline-flex relative p-2 rounded-xl border transition shrink-0 ${
            activeTab === 'calendar'
              ? 'bg-[#087BFF] border-[#087BFF] text-white'
              : 'bg-[#0B2450] border-white/15 text-white hover:bg-[#087BFF]/25 hover:border-[#087BFF]/60'
          }`}
          aria-label="Calendar Shortcut"
        >
          <Calendar className="h-4 w-4" />
        </button>

        {/* Notification Bell */}
        <div ref={notifRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            title="Notifications"
            className="relative p-2 rounded-xl bg-[#0B2450] border border-white/15 text-white hover:bg-[#087BFF]/25 hover:border-[#087BFF]/60 transition"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#087BFF] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-[#071B3A]">
                {notifications.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Studio Alerts</span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {notifications.length} active
                </span>
              </div>
              {notifications.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  All caught up. No pending alerts right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onNavigate(n.targetTab);
                        setNotificationsOpen(false);
                      }}
                      className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-slate-50 transition"
                    >
                      <div
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          n.tone === 'amber'
                            ? 'bg-amber-50 text-amber-600'
                            : n.tone === 'rose'
                            ? 'bg-rose-50 text-rose-600'
                            : n.tone === 'emerald'
                            ? 'bg-emerald-50 text-emerald-600'
                            : 'bg-blue-50 text-blue-600'
                        }`}
                      >
                        {n.icon === 'stock' ? (
                          <AlertTriangle className="h-4 w-4" />
                        ) : n.icon === 'calendar' ? (
                          <Calendar className="h-4 w-4" />
                        ) : n.icon === 'payment' ? (
                          <Receipt className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{n.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div ref={profileRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-white/15 bg-[#0B2450] hover:bg-[#087BFF]/25 hover:border-[#087BFF]/60 transition"
          >
            {userPhotoUrl ? (
              <img
                src={userPhotoUrl}
                alt={ownerName}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-lg object-cover"
              />
            ) : (
              <div className="h-7 w-7 rounded-lg bg-[#087BFF] text-white flex items-center justify-center text-xs font-bold">
                {avatarInitial}
              </div>
            )}
            <div className="hidden lg:block text-left leading-tight max-w-[120px]">
              <p className="text-xs font-semibold text-white truncate">{ownerName}</p>
              <p className="text-[10px] text-[#B3D4FF] truncate">{currentPlan}</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[#B3D4FF] hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl border border-[#E1EAF5] shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E1EAF5] bg-[#F5F8FC]">
                <p className="text-xs font-bold text-[#14233F] truncate">{ownerName}</p>
                <p className="text-[11px] text-[#718096] truncate">{userEmail || 'Studio Account'}</p>
              </div>
              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#14233F] hover:bg-[#EAF3FF] transition text-left"
                >
                  <Settings className="h-4 w-4 text-[#087BFF]" />
                  <span>Studio Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenSubscriptionModal();
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#14233F] hover:bg-[#EAF3FF] transition text-left"
                >
                  <Crown className="h-4 w-4 text-[#087BFF]" />
                  <span>Manage Subscription</span>
                </button>
                <PWAInstallButton
                  variant="menu-item"
                  onAfterAction={() => setProfileOpen(false)}
                />
                <div className="h-px bg-[#E1EAF5] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition text-left"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Logout Button */}
        <button
          type="button"
          onClick={onSignOut}
          title="Logout"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#0B2450] text-xs font-medium text-white hover:bg-[#087BFF] hover:border-[#087BFF] transition whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </div>
      </div>
    </header>
  );
}
