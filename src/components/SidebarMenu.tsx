import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Package,
  HelpCircle,
  FileText,
  Briefcase,
  Receipt,
  Film,
  UserCheck,
  Shield,
  Warehouse,
  Wallet,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { ServiceCategory } from '../types';
import defaultAppLogo from '../assets/logo.jpg';
import MenuApkInstallButton from './MenuApkInstallButton';

export interface SidebarMenuProps {
  activeTab?: string;
  activeSection?: string;
  activeSubSection?: string;
  onSelectMenu?: (mainTab: string, subSection?: string) => void;
  onSelectSection?: (mainTab: string, subSection?: string) => void;
  studioProfile?: any;
  categories?: ServiceCategory[];
  inquiriesCount?: number;
  quotationsCount?: number;
  customersCount?: number;
  ordersCount?: number;
  bookingsCount?: number;
  invoicesCount?: number;
  onSignOut?: () => void;
  userEmail?: string;
  mobileMenuOpen?: boolean;
  setMobileMenuOpen?: (open: boolean) => void;
}

interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subSection?: string;
  badge?: string | null;
  matchIds?: string[];
}

interface SidebarNavGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

export default function SidebarMenu({
  activeTab,
  activeSection,
  onSelectMenu,
  onSelectSection,
  studioProfile,
  categories = [],
  inquiriesCount = 0,
  quotationsCount = 0,
  customersCount = 0,
  ordersCount = 0,
  bookingsCount = 0,
  invoicesCount = 0,
  onSignOut,
  mobileMenuOpen = false,
  setMobileMenuOpen
}: SidebarMenuProps) {
  const currentTab = activeTab || activeSection || 'dashboard';
  const handleSelect = onSelectMenu || onSelectSection || (() => {});

  const [isCollapsed, setIsCollapsed] = useState(false);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    crm_catalog: true,
    sales_production: true,
    team_operations: true,
    analytics_system: true,
  });

  const studioName =
    studioProfile?.businessName || studioProfile?.studioName || 'LensMaster Studio';
  const studioLogo = studioProfile?.studioLogo || defaultAppLogo;

  const menuGroups: SidebarNavGroup[] = [
    {
      id: 'overview',
      label: 'Overview',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          matchIds: ['dashboard']
        },
        {
          id: 'calendar',
          label: 'Calendar',
          icon: Calendar,
          matchIds: ['calendar']
        }
      ]
    },
    {
      id: 'crm_catalog',
      label: 'Clients & Catalog',
      items: [
        {
          id: 'customers',
          label: 'Clients / Customers',
          icon: Users,
          subSection: 'customer_list',
          badge: customersCount > 0 ? `${customersCount}` : null,
          matchIds: ['customers']
        },
        {
          id: 'services',
          label: 'Services',
          icon: Package,
          matchIds: ['services', 'service_groups', 'store']
        }
      ]
    },
    {
      id: 'sales_production',
      label: 'Sales & Production',
      items: [
        {
          id: 'enquiry',
          label: 'Enquiry',
          icon: HelpCircle,
          subSection: 'overview',
          badge: inquiriesCount > 0 ? `${inquiriesCount}` : null,
          matchIds: ['enquiry', 'inquiries']
        },
        {
          id: 'quotations',
          label: 'Quotations',
          icon: FileText,
          badge: quotationsCount > 0 ? `${quotationsCount}` : null,
          matchIds: ['quotations', 'quotation']
        },
        {
          id: 'bookings',
          label: 'Bookings / Orders',
          icon: Briefcase,
          badge: bookingsCount > 0 ? `${bookingsCount}` : ordersCount > 0 ? `${ordersCount}` : null,
          matchIds: ['bookings', 'orders']
        },
        {
          id: 'invoices',
          label: 'Invoice',
          icon: Receipt,
          badge: invoicesCount > 0 ? `${invoicesCount}` : null,
          matchIds: ['invoices', 'invoice']
        },
        {
          id: 'work_orders',
          label: 'Post Production',
          icon: Film,
          badge: ordersCount > 0 ? `${ordersCount}` : null,
          matchIds: ['work_orders']
        }
      ]
    },
    {
      id: 'team_operations',
      label: 'Team & Operations',
      items: [
        {
          id: 'employees',
          label: 'Employees',
          icon: UserCheck,
          matchIds: ['employees', 'employee_management']
        },
        {
          id: 'teams',
          label: 'Teams',
          icon: Shield,
          matchIds: ['teams']
        },
        {
          id: 'inventory',
          label: 'Inventory',
          icon: Warehouse,
          subSection: 'inventory_tab',
          matchIds: ['inventory', 'inventory_expenses']
        },
        {
          id: 'expenses',
          label: 'Expense',
          icon: Wallet,
          subSection: 'expenses_tab',
          matchIds: ['expenses', 'expense']
        }
      ]
    },
    {
      id: 'analytics_system',
      label: 'Analytics & System',
      items: [
        {
          id: 'reports',
          label: 'Reports',
          icon: BarChart3,
          subSection: 'daily',
          matchIds: ['reports']
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          matchIds: ['settings']
        }
      ]
    }
  ];

  // Auto-expand the group containing the active tab
  useEffect(() => {
    const matchedGroup = menuGroups.find((g) =>
      g.items.some((item) => item.id === currentTab || item.matchIds?.includes(currentTab))
    );
    if (matchedGroup) {
      setOpenGroups((prev) => ({
        ...prev,
        [matchedGroup.id]: true
      }));
    }
  }, [currentTab]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const handleItemClick = (item: SidebarNavItem) => {
    handleSelect(item.id, item.subSection || '');
    if (setMobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-[#071B3A]/50 backdrop-blur-xs md:hidden transition-opacity"
        />
      )}

      {/* Soft White Left Sidebar with Midnight Blue Top Header Corner */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 h-[100dvh] bg-[#F5F8FC] border-r border-[#E1EAF5]
          flex flex-col justify-between shrink-0 transition-all duration-200 ease-out md:sticky md:top-0 md:h-screen
          ${isCollapsed ? 'w-[74px]' : 'w-[264px]'}
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
          shadow-xl md:shadow-none
        `}
      >
        {/* Top Studio Brand Header */}
        <div className="flex flex-col min-h-0 flex-1">
          <div className={`h-16 px-3.5 bg-[#071B3A] border-b border-[#0B2450] flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} gap-2 shrink-0`}>
            <button
              type="button"
              onClick={() => handleSelect('dashboard', '')}
              className={`flex items-center gap-2.5 min-w-0 text-left focus:outline-none ${isCollapsed ? 'justify-center' : ''}`}
              title={studioName}
            >
              <div className="h-9 w-9 rounded-xl overflow-hidden bg-white border border-[#087BFF]/40 shrink-0 flex items-center justify-center">
                <img
                  src={studioLogo}
                  alt={studioName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = defaultAppLogo;
                  }}
                />
              </div>
              {!isCollapsed && (
                <div className="min-w-0 leading-tight">
                  <p className="text-sm font-bold text-white truncate font-display tracking-tight">
                    {studioName}
                  </p>
                  <p className="text-[11px] font-medium text-[#B3D4FF] truncate">
                    Studio Management
                  </p>
                </div>
              )}
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-[#B3D4FF] hover:bg-[#0B2450] hover:text-white transition"
                aria-label="Close Menu"
              >
                <X className="h-4 w-4" />
              </button>
              {!isCollapsed && (
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="hidden md:inline-flex p-1.5 rounded-lg text-[#B3D4FF] hover:text-white hover:bg-[#0B2450] transition"
                  title="Collapse Sidebar"
                  aria-label="Collapse Sidebar"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Expand button when collapsed */}
          {isCollapsed && (
            <div className="hidden md:flex justify-center pt-2.5 pb-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsCollapsed(false)}
                className="p-2 rounded-lg text-[#0B2450] hover:text-[#087BFF] hover:bg-[#EAF3FF] transition"
                title="Expand Sidebar"
                aria-label="Expand Sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Collapsible Menu Groups */}
          <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] px-3 py-3 space-y-3 custom-scrollbar">
            {menuGroups.map((group) => {
              const isOpen = openGroups[group.id] !== false;

              return (
                <div key={group.id} className="space-y-1">
                  {/* Collapsible Group Header */}
                  {!isCollapsed ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[#718096] hover:text-[#14233F] transition-colors rounded-md"
                    >
                      <span className="truncate">{group.label}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          isOpen ? 'rotate-0' : '-rotate-90'
                        }`}
                      />
                    </button>
                  ) : (
                    <div className="h-px bg-[#E1EAF5] mx-2 my-1.5" />
                  )}

                  {/* Group Items */}
                  <AnimatePresence initial={false}>
                    {(isOpen || isCollapsed) && (
                      <motion.div
                        initial={isCollapsed ? false : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-0.5 overflow-hidden"
                      >
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isActive =
                            currentTab === item.id ||
                            (item.matchIds ? item.matchIds.includes(currentTab) : false);

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleItemClick(item)}
                              title={isCollapsed ? item.label : undefined}
                              className={`
                                w-full group flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2 rounded-xl
                                text-[13px] transition-all duration-150 whitespace-nowrap
                                ${
                                  isActive
                                    ? 'bg-[#087BFF] text-white font-semibold shadow-sm'
                                    : 'text-[#14233F] hover:bg-[#EAF3FF] hover:text-[#071B3A] font-medium'
                                }
                              `}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Icon
                                  className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                                    isActive
                                      ? 'text-white'
                                      : 'text-[#0B2450]/75 group-hover:text-[#087BFF]'
                                  }`}
                                />
                                {!isCollapsed && (
                                  <span className="truncate">{item.label}</span>
                                )}
                              </div>

                              {!isCollapsed && item.badge && (
                                <span
                                  className={`text-[11px] font-mono tabular-nums ml-2 shrink-0 ${
                                    isActive ? 'text-white/95 font-semibold' : 'text-[#718096]'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Collapse / Logout Footer */}
        <div className="p-3 border-t border-[#E1EAF5] space-y-1 shrink-0 bg-[#F5F8FC]">
          <MenuApkInstallButton
            onBeforeAction={() => {
              if (setMobileMenuOpen) setMobileMenuOpen(false);
            }}
          />
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={`hidden md:flex w-full items-center ${isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-xl text-xs font-medium text-[#14233F] hover:bg-white hover:text-[#087BFF] border border-transparent hover:border-[#E1EAF5] transition`}
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4 text-[#0B2450]" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 text-[#0B2450]" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title={isCollapsed ? 'Logout' : undefined}
              className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 transition`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Logout</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
