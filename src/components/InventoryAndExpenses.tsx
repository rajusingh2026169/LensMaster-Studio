import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Package, 
  DollarSign, 
  AlertTriangle, 
  TrendingUp, 
  Layers, 
  Plus, 
  ArrowDownRight, 
  ArrowUpRight,
  Sparkles,
  BarChart2,
  Calendar
} from 'lucide-react';
import Inventory from './Inventory';
import Expenses from './Expenses';
import { InventoryItem, Expense } from '../types';

interface InventoryAndExpensesProps {
  inventory: InventoryItem[];
  expenses: Expense[];
  studioProfile?: any;
  initialSubTab?: 'inventory' | 'expenses';
  activeSubSection?: string;
  openExpenseCreateTrigger?: number;
}

export default function InventoryAndExpenses({
  inventory = [],
  expenses = [],
  studioProfile,
  initialSubTab = 'inventory',
  activeSubSection,
  openExpenseCreateTrigger
}: InventoryAndExpensesProps) {
  // Determine active sub-tab from initial prop or activeSubSection
  const [activeTab, setActiveTab] = useState<'inventory' | 'expenses'>(() => {
    if (activeSubSection === 'expenses_tab' || activeSubSection === 'expenses' || initialSubTab === 'expenses') {
      return 'expenses';
    }
    return 'inventory';
  });

  // Sync if activeSubSection or initialSubTab changes externally (e.g. from sidebar menu click)
  useEffect(() => {
    if (activeSubSection === 'expenses_tab' || activeSubSection === 'expenses') {
      setActiveTab('expenses');
    } else if (activeSubSection === 'inventory_tab' || activeSubSection === 'inventory') {
      setActiveTab('inventory');
    } else if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [activeSubSection, initialSubTab]);

  // Overall Statistics for the Unified Top Bar
  const stats = useMemo(() => {
    // Inventory metrics
    const totalInventoryCount = inventory.length;
    const lowStockCount = inventory.filter((item) => {
      const stock = typeof item.currentStock === 'number' ? item.currentStock : (item.quantity || 0);
      const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : (item.minThreshold ?? 5);
      return stock <= minAlert;
    }).length;

    const totalInventoryValue = inventory.reduce((sum, item) => {
      const stock = typeof item.currentStock === 'number' ? item.currentStock : (item.quantity || 0);
      const cost = Number(item.purchasePrice) || Number(item.rate) || 0;
      return sum + (stock * cost);
    }, 0);

    // Expense metrics
    const totalExpenseAmount = expenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    const thisMonthExpenseAmount = expenses.reduce((sum, exp) => {
      const d = new Date(exp.expenseDate || exp.date || exp.createdAt);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        return sum + (Number(exp.amount) || 0);
      }
      return sum;
    }, 0);

    const todayStr = new Date().toISOString().split('T')[0];
    const todayExpenseAmount = expenses.reduce((sum, exp) => {
      const dStr = (exp.expenseDate || exp.date || '').split('T')[0];
      if (dStr === todayStr) {
        return sum + (Number(exp.amount) || 0);
      }
      return sum;
    }, 0);

    return {
      totalInventoryCount,
      lowStockCount,
      totalInventoryValue,
      totalExpenseAmount,
      thisMonthExpenseAmount,
      todayExpenseAmount
    };
  }, [inventory, expenses]);

  return (
    <div className="space-y-5" id="inventory-and-expenses-module">
      {/* Module Title & Global Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-600 to-[#1e164d] text-white flex items-center justify-center shadow-xs">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  Inventory & Expense Management
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                    Combined Module
                  </span>
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage raw materials, photo album stock, printing supplies, daily overheads, bills, and vendor expenses in one place.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics Capsule Bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Low stock indicator */}
            <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 ${
              stats.lowStockCount > 0 
                ? 'bg-amber-50 border-amber-200 text-amber-900 font-semibold' 
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}>
              <AlertTriangle className={`h-4 w-4 ${stats.lowStockCount > 0 ? 'text-amber-600 animate-pulse' : 'text-emerald-600'}`} />
              <span>Low Stock: <strong>{stats.lowStockCount} items</strong></span>
            </div>

            {/* This Month Expense Pill */}
            <div className="px-3 py-1.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-900 flex items-center gap-2 font-medium">
              <DollarSign className="h-4 w-4 text-rose-600" />
              <span>Month Expense: <strong className="font-mono">₹{stats.thisMonthExpenseAmount.toLocaleString('en-IN')}</strong></span>
            </div>
          </div>
        </div>

        {/* Unified Tab Switcher Navigation */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 max-w-full overflow-x-auto">
            <button
              id="tab-btn-inventory"
              onClick={() => setActiveTab('inventory')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'inventory'
                  ? 'bg-white text-indigo-950 shadow-xs ring-1 ring-slate-950/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <Package className={`h-4 w-4 ${activeTab === 'inventory' ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span>Inventory / Stock ({stats.totalInventoryCount})</span>
              {stats.lowStockCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                  {stats.lowStockCount}
                </span>
              )}
            </button>

            <button
              id="tab-btn-expenses"
              onClick={() => setActiveTab('expenses')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'expenses'
                  ? 'bg-white text-indigo-950 shadow-xs ring-1 ring-slate-950/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <DollarSign className={`h-4 w-4 ${activeTab === 'expenses' ? 'text-rose-600' : 'text-slate-400'}`} />
              <span>Expense & Bills ({expenses.length})</span>
              <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold font-mono">
                ₹{stats.thisMonthExpenseAmount > 1000 ? `${(stats.thisMonthExpenseAmount / 1000).toFixed(1)}k` : stats.thisMonthExpenseAmount}
              </span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-medium hidden sm:block">
            {activeTab === 'inventory' ? '📦 Stock In/Out, Items & Reorders' : '💸 Daily Overheads, Bills & Payments'}
          </div>
        </div>
      </div>

      {/* Tab Contents */}
      <div>
        {activeTab === 'inventory' && (
          <motion.div
            key="inventory-view"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            <Inventory
              inventory={inventory}
              expenses={expenses}
              studioProfile={studioProfile}
            />
          </motion.div>
        )}

        {activeTab === 'expenses' && (
          <motion.div
            key="expenses-view"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            <Expenses
              expenses={expenses}
              inventory={inventory}
              studioProfile={studioProfile}
              openCreateTrigger={openExpenseCreateTrigger}
            />
          </motion.div>
        )}
      </div>
    </div>
  );
}
