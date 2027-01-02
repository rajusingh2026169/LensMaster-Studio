import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Layers,
  MoreHorizontal,
  Calendar,
  HelpCircle,
  FileText,
  Receipt,
  Package,
  DollarSign,
  UserCheck,
  Boxes,
  BarChart3,
  Settings,
  User,
  LogOut,
  X,
  Crown,
  UsersRound,
} from 'lucide-react';
import PWAInstallButton from './PWAInstallButton';

interface MobileBottomNavProps {
  activeTab: string;
  onSelectSection: (sectionId: string, subSectionId?: string) => void;
  onOpenSubscriptionModal: () => void;
  onSignOut: () => void;
  studioProfile: any;
  userEmail?: string | null;
  userPhotoUrl?: string | null;
  inquiriesCount?: number;
  bookingsCount?: number;
}

interface MoreNavItem {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  matchTabs: string[];
  badge?: number;
}

const PRIMARY_TABS = new Set([
  'dashboard',
  'bookings',
  'orders',
  'customers',
  'work_orders',
]);

export default function MobileBottomNav({
  activeTab,
  onSelectSection,
  onOpenSubscriptionModal,
  onSignOut,
  studioProfile,
  userEmail,
  userPhotoUrl,
  inquiriesCount = 0,
  bookingsCount = 0,
}: MobileBottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [moreOpen]);

  const navigate = (sectionId: string, subSectionId?: string) => {
    setMoreOpen(false);
    onSelectSection(sectionId, subSectionId);
  };

  const moreItems: MoreNavItem[] = [
    { id: 'calendar', label: 'Calendar', icon: Calendar, matchTabs: ['calendar'] },
    {
      id: 'enquiry',
      label: 'Enquiry',
      icon: HelpCircle,
      matchTabs: ['enquiry', 'inquiries'],
      badge: inquiriesCount,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      icon: FileText,
      matchTabs: ['quotations', 'quotation'],
    },
    {
      id: 'invoices',
      label: 'Invoice',
      icon: Receipt,
      matchTabs: ['invoices', 'invoice'],
    },
    {
      id: 'services',
      label: 'Services',
      icon: Package,
      matchTabs: ['services', 'service_groups', 'store'],
    },
    {
      id: 'expenses',
      label: 'Expenses',
      icon: DollarSign,
      matchTabs: ['expenses', 'expense'],
    },
    { id: 'teams', label: 'Teams', icon: UsersRound, matchTabs: ['teams'] },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Boxes,
      matchTabs: ['inventory', 'inventory_expenses'],
    },
    { id: 'reports', label: 'Reports', icon: BarChart3, matchTabs: ['reports'] },
    {
      id: 'employees',
      label: 'Employees',
      icon: UserCheck,
      matchTabs: ['employees', 'employee_management'],
    },
    { id: 'settings', label: 'Settings', icon: Settings, matchTabs: ['settings'] },
  ];

  const isHomeActive = activeTab === 'dashboard';
  const isBookingsActive = activeTab === 'bookings' || activeTab === 'orders';
  const isCustomersActive = activeTab === 'customers';
  const isProductionActive = activeTab === 'work_orders';
  const isMoreActive = moreOpen || !PRIMARY_TABS.has(activeTab);

  const ownerName = studioProfile?.ownerName || 'Studio Owner';
  const studioName =
    studioProfile?.studioName || studioProfile?.businessName || 'LensMaster Studio';
  const planName = studioProfile?.plan || 'Free Trial';
  const initial = (ownerName || studioName || 'L').charAt(0).toUpperCase();

  return (
    <>
      {/* Fixed Mobile Bottom Navigation Bar — Exactly 5 Items */}
      <nav
        id="mobile-bottom-nav"
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E1EAF5] shadow-[0_-4px_20px_rgba(7,27,58,0.08)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-stretch px-1 pt-1.5 pb-1.5">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
              isHomeActive ? 'text-[#087BFF]' : 'text-[#718096] active:bg-[#EAF3FF]/60'
            }`}
          >
            {isHomeActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#087BFF]" />
            )}
            <span
              className={`flex items-center justify-center h-7 w-10 rounded-full transition-colors ${
                isHomeActive ? 'bg-[#EAF3FF]' : ''
              }`}
            >
              <LayoutDashboard className="h-[19px] w-[19px]" />
            </span>
            <span className={`text-[10px] leading-tight mt-0.5 ${isHomeActive ? 'font-bold' : 'font-medium'}`}>
              Home
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('bookings')}
            className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
              isBookingsActive ? 'text-[#087BFF]' : 'text-[#718096] active:bg-[#EAF3FF]/60'
            }`}
          >
            {isBookingsActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#087BFF]" />
            )}
            <span
              className={`relative flex items-center justify-center h-7 w-10 rounded-full transition-colors ${
                isBookingsActive ? 'bg-[#EAF3FF]' : ''
              }`}
            >
              <Briefcase className="h-[19px] w-[19px]" />
              {bookingsCount > 0 && !isBookingsActive && (
                <span className="absolute top-0.5 right-1 h-2 w-2 rounded-full bg-[#087BFF] ring-2 ring-white" />
              )}
            </span>
            <span className={`text-[10px] leading-tight mt-0.5 ${isBookingsActive ? 'font-bold' : 'font-medium'}`}>
              Bookings
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('customers')}
            className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
              isCustomersActive ? 'text-[#087BFF]' : 'text-[#718096] active:bg-[#EAF3FF]/60'
            }`}
          >
            {isCustomersActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#087BFF]" />
            )}
            <span
              className={`flex items-center justify-center h-7 w-10 rounded-full transition-colors ${
                isCustomersActive ? 'bg-[#EAF3FF]' : ''
              }`}
            >
              <Users className="h-[19px] w-[19px]" />
            </span>
            <span className={`text-[10px] leading-tight mt-0.5 ${isCustomersActive ? 'font-bold' : 'font-medium'}`}>
              Customers
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('work_orders')}
            className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
              isProductionActive ? 'text-[#087BFF]' : 'text-[#718096] active:bg-[#EAF3FF]/60'
            }`}
          >
            {isProductionActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#087BFF]" />
            )}
            <span
              className={`flex items-center justify-center h-7 w-10 rounded-full transition-colors ${
                isProductionActive ? 'bg-[#EAF3FF]' : ''
              }`}
            >
              <Layers className="h-[19px] w-[19px]" />
            </span>
            <span className={`text-[10px] leading-tight mt-0.5 ${isProductionActive ? 'font-bold' : 'font-medium'}`}>
              Production
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-sheet"
            className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
              isMoreActive ? 'text-[#087BFF]' : 'text-[#718096] active:bg-[#EAF3FF]/60'
            }`}
          >
            {isMoreActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#087BFF]" />
            )}
            <span
              className={`relative flex items-center justify-center h-7 w-10 rounded-full transition-colors ${
                isMoreActive ? 'bg-[#EAF3FF]' : ''
              }`}
            >
              <MoreHorizontal className="h-[19px] w-[19px]" />
              {inquiriesCount > 0 && !isMoreActive && (
                <span className="absolute top-0.5 right-1 h-2 w-2 rounded-full bg-[#087BFF] ring-2 ring-white" />
              )}
            </span>
            <span className={`text-[10px] leading-tight mt-0.5 ${isMoreActive ? 'font-bold' : 'font-medium'}`}>
              More
            </span>
          </button>
        </div>
      </nav>

      {/* More Bottom Sheet Menu */}
      <AnimatePresence>
        {moreOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 bg-[#071B3A]/55 backdrop-blur-xs"
            />

            <motion.div
              id="mobile-more-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="More studio modules"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="relative bg-[#F5F8FC] rounded-t-3xl border-t border-[#E1EAF5] shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden"
            >
              {/* Drag Handle & Sheet Header */}
              <div className="bg-white px-4 pt-2.5 pb-3 border-b border-[#E1EAF5] shrink-0">
                <div className="w-10 h-1 rounded-full bg-[#CBD8EA] mx-auto mb-3" />
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {userPhotoUrl ? (
                      <img
                        src={userPhotoUrl}
                        alt={ownerName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-xl object-cover border border-[#E1EAF5] shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-xl bg-[#071B3A] text-white flex items-center justify-center text-sm font-bold shrink-0">
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#14233F] truncate">{studioName}</p>
                      <p className="text-[11px] text-[#718096] truncate">
                        {ownerName} · {planName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    className="h-9 w-9 rounded-xl bg-[#F5F8FC] text-[#14233F] flex items-center justify-center hover:bg-[#EAF3FF] shrink-0"
                    aria-label="Close more menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Sheet Content */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
                <PWAInstallButton
                  variant="sheet-card"
                  onAfterAction={() => setMoreOpen(false)}
                />

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-2 px-0.5">
                    Studio Modules
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {moreItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.matchTabs.includes(activeTab);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          className={`relative flex flex-col items-center justify-center gap-1.5 min-h-[76px] p-2.5 rounded-2xl border text-center transition-all active:scale-[0.97] ${
                            isActive
                              ? 'bg-[#087BFF] border-[#087BFF] text-white shadow-sm'
                              : 'bg-white border-[#E1EAF5] text-[#14233F] hover:border-[#B3D4FF]'
                          }`}
                        >
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                                isActive
                                  ? 'bg-white text-[#087BFF]'
                                  : 'bg-[#087BFF] text-white'
                              }`}
                            >
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                          <span
                            className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                              isActive ? 'bg-white/20 text-white' : 'bg-[#EAF3FF] text-[#087BFF]'
                            }`}
                          >
                            <Icon className="h-[18px] w-[18px]" />
                          </span>
                          <span className="text-[11px] font-semibold leading-tight truncate w-full">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Account Actions: Profile, Plan, Logout */}
                <div className="bg-white rounded-2xl border border-[#E1EAF5] divide-y divide-[#E1EAF5] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#EAF3FF]/50 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-[#EAF3FF] text-[#087BFF] flex items-center justify-center shrink-0">
                        <User className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#14233F]">Profile & Studio Details</p>
                        <p className="text-[11px] text-[#718096] truncate">
                          {userEmail || 'View studio account'}
                        </p>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenSubscriptionModal();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#EAF3FF]/50 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-[#EAF3FF] text-[#087BFF] flex items-center justify-center shrink-0">
                        <Crown className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#14233F]">Subscription Plan</p>
                        <p className="text-[11px] text-[#718096] truncate">{planName}</p>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onSignOut();
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-rose-50 transition"
                  >
                    <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                      <LogOut className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-bold text-rose-600">Logout</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
