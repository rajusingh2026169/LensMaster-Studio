import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  Trash2, 
  DollarSign, 
  TrendingUp, 
  Calendar, 
  X, 
  Tag, 
  CreditCard, 
  Building, 
  FileText, 
  Printer, 
  Edit3, 
  Upload, 
  Eye, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft, 
  Download, 
  Filter, 
  Receipt,
  FileCheck,
  Building2,
  Phone,
  Layers,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { Expense, ExpenseCategory } from '../types';
import { dbExpenses } from '../services/dbService';
import { useToast } from './Toast';

const EXPENSE_CATEGORIES = [
  'Electricity Bill',
  'Rent',
  'Internet Bill',
  'Salary',
  'Camera Equipment',
  'Printing Material',
  'Fuel',
  'Travel',
  'Marketing',
  'Maintenance',
  'Office Expense',
  'Other'
];

const PAYMENT_MODES = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Card',
  'Cheque',
  'Net Banking'
];

interface ExpensesProps {
  expenses: Expense[];
  inventory?: any[];
  studioProfile?: any;
  openCreateTrigger?: number;
}

export default function Expenses({ expenses = [], studioProfile, openCreateTrigger }: ExpensesProps) {
  const { showSuccess, showError } = useToast();

  // View state: 'list' | 'add' | 'edit' | 'print'
  const [viewMode, setViewMode] = useState<'list' | 'add' | 'edit'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterPaymentMode, setFilterPaymentMode] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Editing state
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [printVoucherExpense, setPrintVoucherExpense] = useState<Expense | null>(null);
  const [viewBillExpense, setViewBillExpense] = useState<Expense | null>(null);

  // Form Fields
  const [expenseId, setExpenseId] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [expenseCategory, setExpenseCategory] = useState<string>('Electricity Bill');
  const [expenseName, setExpenseName] = useState<string>('');
  const [vendorSupplier, setVendorSupplier] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [gstAmount, setGstAmount] = useState<string>('');
  const [gstNumber, setGstNumber] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<string>('Cash');
  const [description, setDescription] = useState<string>('');
  const [billUrl, setBillUrl] = useState<string>('');
  const [billName, setBillName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculate Metrics
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();

  const totalExpenseAmount = useMemo(() => {
    return expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  }, [expenses]);

  const thisMonthExpenseAmount = useMemo(() => {
    return expenses.reduce((sum, e) => {
      const expDate = new Date(e.expenseDate || e.date || e.createdAt);
      if (expDate.getFullYear() === currentYear && expDate.getMonth() === currentMonth) {
        return sum + (Number(e.amount) || 0);
      }
      return sum;
    }, 0);
  }, [expenses, currentYear, currentMonth]);

  const todayExpenseAmount = useMemo(() => {
    return expenses.reduce((sum, e) => {
      const expDateStr = (e.expenseDate || e.date || '').split('T')[0];
      if (expDateStr === todayStr) {
        return sum + (Number(e.amount) || 0);
      }
      return sum;
    }, 0);
  }, [expenses, todayStr]);

  React.useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      handleOpenAddForm();
    }
  }, [openCreateTrigger]);

  // Open Add Form
  const handleOpenAddForm = async () => {
    setEditingExpenseId(null);
    setExpenseDate(new Date().toISOString().split('T')[0]);
    setExpenseCategory('Electricity Bill');
    setExpenseName('');
    setVendorSupplier('');
    setAmount('');
    setGstAmount('');
    setGstNumber('');
    setPaymentMode('Cash');
    setDescription('');
    setBillUrl('');
    setBillName('');

    try {
      const nextId = await dbExpenses.getNextExpenseId();
      setExpenseId(nextId);
    } catch (e) {
      setExpenseId(`EXP-${String(expenses.length + 1).padStart(6, '0')}`);
    }
    setViewMode('add');
  };

  // Open Edit Form
  const handleOpenEditForm = (exp: Expense) => {
    setEditingExpenseId(exp.id);
    setExpenseId(exp.expenseId || `EXP-${exp.id.slice(-6)}`);
    setExpenseDate(exp.expenseDate || exp.date || new Date().toISOString().split('T')[0]);
    setExpenseCategory(exp.category || 'Other');
    setExpenseName(exp.expenseName || exp.description || 'Expense');
    setVendorSupplier(exp.vendorSupplier || '');
    setAmount(String(exp.amount || ''));
    setGstAmount(exp.gstAmount ? String(exp.gstAmount) : '');
    setGstNumber(exp.gstNumber || '');
    setPaymentMode(exp.paymentMode || 'Cash');
    setDescription(exp.description || '');
    setBillUrl(exp.billUrl || '');
    setBillName(exp.billName || '');
    setViewMode('edit');
  };

  // Reset Form
  const handleResetForm = () => {
    if (viewMode === 'edit' && editingExpenseId) {
      const existing = expenses.find(e => e.id === editingExpenseId);
      if (existing) {
        handleOpenEditForm(existing);
        return;
      }
    }
    setExpenseDate(new Date().toISOString().split('T')[0]);
    setExpenseCategory('Electricity Bill');
    setExpenseName('');
    setVendorSupplier('');
    setAmount('');
    setGstAmount('');
    setGstNumber('');
    setPaymentMode('Cash');
    setDescription('');
    setBillUrl('');
    setBillName('');
  };

  // File Upload Handler (Image / PDF)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showError('File size exceeds 5MB limit. Please upload a smaller file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      setBillUrl(result);
      setBillName(file.name);
      showSuccess(`Attached bill: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  // Save Expense
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showError('Please enter a valid expense amount greater than zero.');
      return;
    }

    if (!expenseName.trim()) {
      showError('Please enter an Expense Name.');
      return;
    }

    setIsSubmitting(true);
    try {
      const parsedGst = gstAmount ? parseFloat(gstAmount) : undefined;
      const expenseData = {
        expenseId: expenseId.trim() || `EXP-${String(expenses.length + 1).padStart(6, '0')}`,
        expenseDate: expenseDate || new Date().toISOString().split('T')[0],
        date: expenseDate || new Date().toISOString().split('T')[0],
        category: expenseCategory as ExpenseCategory,
        expenseName: expenseName.trim(),
        vendorSupplier: vendorSupplier.trim() || undefined,
        amount: parsedAmount,
        gstAmount: parsedGst && !isNaN(parsedGst) ? parsedGst : undefined,
        gstNumber: gstNumber.trim() || undefined,
        paymentMode,
        description: description.trim() || undefined,
        billUrl: billUrl || undefined,
        billName: billName || undefined,
      };

      if (viewMode === 'edit' && editingExpenseId) {
        await dbExpenses.update(editingExpenseId, expenseData);
        showSuccess(`Expense ${expenseData.expenseId} updated successfully.`);
      } else {
        await dbExpenses.add(expenseData);
        showSuccess(`Expense ${expenseData.expenseId} saved successfully.`);
      }

      setViewMode('list');
      setEditingExpenseId(null);
    } catch (err: any) {
      console.error('Error saving expense:', err);
      showError(err?.message || 'Failed to save expense. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Expense
  const handleDeleteExpense = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete expense "${name}"? This action cannot be undone.`)) {
      setIsDeletingId(id);
      try {
        await dbExpenses.delete(id);
        showSuccess(`Expense "${name}" deleted.`);
      } catch (err: any) {
        console.error('Error deleting expense:', err);
        showError(err?.message || 'Failed to delete expense.');
      } finally {
        setIsDeletingId(null);
      }
    }
  };

  // Print Voucher handler
  const handlePrint = (exp: Expense) => {
    setPrintVoucherExpense(exp);
  };

  // Filtered Expense Records
  const filteredExpenses = useMemo(() => {
    return expenses.filter(exp => {
      const q = searchQuery.toLowerCase();
      const expIdMatch = (exp.expenseId || '').toLowerCase().includes(q);
      const nameMatch = (exp.expenseName || exp.description || '').toLowerCase().includes(q);
      const vendorMatch = (exp.vendorSupplier || '').toLowerCase().includes(q);
      const catMatch = (exp.category || '').toLowerCase().includes(q);

      const matchesSearch = !q || expIdMatch || nameMatch || vendorMatch || catMatch;
      const matchesCategory = filterCategory === 'all' || exp.category === filterCategory;
      const matchesPaymentMode = filterPaymentMode === 'all' || exp.paymentMode === filterPaymentMode;

      const expDate = exp.expenseDate || exp.date || '';
      const matchesStart = !startDate || expDate >= startDate;
      const matchesEnd = !endDate || expDate <= endDate;

      return matchesSearch && matchesCategory && matchesPaymentMode && matchesStart && matchesEnd;
    });
  }, [expenses, searchQuery, filterCategory, filterPaymentMode, startDate, endDate]);

  return (
    <div className="space-y-6 font-sans" id="expense-module-root">
      {/* 1. HEADER & BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <div className="text-xs text-slate-500 font-medium mb-1">
            Home &gt; <span className="text-slate-800 font-semibold">Expense Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 shadow-xs">
              <Receipt className="h-6 w-6" />
            </span>
            Expense Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track, categorize, and manage studio business overheads, supplies, and vendor payouts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {viewMode === 'list' ? (
            <button
              onClick={handleOpenAddForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#087BFF] to-[#0B2450] hover:from-[#0663D1] hover:to-[#071B3A] active:scale-[0.98] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all duration-150"
              id="add-expense-btn"
            >
              <Plus className="h-4 w-4" />
              + Add Expense
            </button>
          ) : (
            <button
              onClick={() => {
                setViewMode('list');
                setEditingExpenseId(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Expense List
            </button>
          )}
        </div>
      </div>

      {/* 2. STATS SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Expense */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Expenses</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
              ₹{totalExpenseAmount.toLocaleString('en-IN')}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">{expenses.length} recorded entries</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
            <DollarSign className="h-6 w-6" />
          </div>
        </div>

        {/* This Month Expenses */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">This Month Expenses</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1 tracking-tight">
              ₹{thisMonthExpenseAmount.toLocaleString('en-IN')}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">Current billing cycle</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <TrendingUp className="h-6 w-6" />
          </div>
        </div>

        {/* Today's Expense */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Today's Expense</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
              ₹{todayExpenseAmount.toLocaleString('en-IN')}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">{todayStr}</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <Calendar className="h-6 w-6" />
          </div>
        </div>

        {/* Categories Count */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Categories</p>
            <h3 className="text-2xl font-black text-indigo-700 mt-1 tracking-tight">
              {EXPENSE_CATEGORIES.length}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">Bills, rent, salaries & equipment</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
            <Layers className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 3. FULL PAGE FORM: ADD / EDIT EXPENSE */}
      {(viewMode === 'add' || viewMode === 'edit') && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
          id="expense-form-container"
        >
          <div className="bg-gradient-to-r from-[#071B3A] via-[#0B2450] to-[#071B3A] p-5 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold">
                  {viewMode === 'edit' ? `Edit Expense: ${expenseId}` : 'Add New Studio Expense'}
                </h2>
                <p className="text-xs text-slate-300">
                  Fill in the details below to record an operational or material expenditure
                </p>
              </div>
            </div>
            <button
              onClick={() => setViewMode('list')}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              title="Close Form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveExpense} className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Expense ID (Auto Generate) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Expense ID <span className="text-slate-400 font-normal">(Auto Generated)</span>
                </label>
                <input
                  type="text"
                  value={expenseId}
                  onChange={(e) => setExpenseId(e.target.value)}
                  placeholder="EXP-000001"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:border-rose-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Expense Date */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Expense Date *
                </label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-rose-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Expense Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Expense Category *
                </label>
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-rose-500 focus:outline-none transition"
                  required
                >
                  {EXPENSE_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Expense Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Expense Name / Title *
                </label>
                <input
                  type="text"
                  value={expenseName}
                  onChange={(e) => setExpenseName(e.target.value)}
                  placeholder="e.g. Studio Rent for August / Canon 5D Battery"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Vendor / Supplier */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Vendor / Supplier
                </label>
                <input
                  type="text"
                  value={vendorSupplier}
                  onChange={(e) => setVendorSupplier(e.target.value)}
                  placeholder="e.g. Tata Power / Apex Inks Pvt Ltd"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
                />
              </div>

              {/* Amount */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Amount (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* GST (Optional) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  GST Amount (Optional)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={gstAmount}
                    onChange={(e) => setGstAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Vendor GSTIN (Optional) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Vendor GSTIN (Optional)
                </label>
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. 09ABCDE1234F1Z5"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
                />
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Payment Mode *
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-rose-500 focus:outline-none transition"
                  required
                >
                  {PAYMENT_MODES.map(mode => (
                    <option key={mode} value={mode}>{mode}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Description / Remarks
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter additional details, invoice reference numbers, or transaction IDs..."
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-rose-500 focus:outline-none transition"
              />
            </div>

            {/* Upload Bill (Image/PDF) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Upload className="h-4 w-4 text-rose-600" />
                  Upload Bill (Image / PDF)
                </label>
                {billUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setBillUrl('');
                      setBillName('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-1"
                  >
                    <X className="h-3 w-3" /> Remove File
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100 cursor-pointer"
              />

              {billName && (
                <div className="flex items-center gap-2 pt-1 text-xs text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Attached: {billName}</span>
                </div>
              )}
            </div>

            {/* Buttons: Save Expense, Reset, Cancel */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setEditingExpenseId(null);
                }}
                className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#087BFF] to-[#0B2450] hover:from-[#0663D1] hover:to-[#071B3A] text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition flex items-center gap-2"
                id="save-expense-btn"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Saving Expense...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save Expense
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* 4. EXPENSE TABLE & FILTERS */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs overflow-hidden">
          {/* Table Header Controls */}
          <div className="p-4 sm:p-5 border-b border-gray-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>All Expense Records</span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {filteredExpenses.length} of {expenses.length}
                </span>
              </h2>

              {/* Search Bar */}
              <div className="relative w-full sm:w-72">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by ID, name, vendor, category..."
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl pl-9 pr-4 py-2 focus:bg-white focus:border-rose-500 focus:outline-none transition"
                />
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
              <div>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {EXPENSE_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={filterPaymentMode}
                  onChange={(e) => setFilterPaymentMode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">All Payment Modes</option>
                  {PAYMENT_MODES.map(mode => (
                    <option key={mode} value={mode}>{mode}</option>
                  ))}
                </select>
              </div>

              <div>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  placeholder="From Date"
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  placeholder="To Date"
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none"
                />
                {(filterCategory !== 'all' || filterPaymentMode !== 'all' || startDate || endDate) && (
                  <button
                    onClick={() => {
                      setFilterCategory('all');
                      setFilterPaymentMode('all');
                      setStartDate('');
                      setEndDate('');
                    }}
                    className="p-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-bold whitespace-nowrap transition"
                    title="Clear Filters"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Expense ID</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Expense Name</th>
                  <th className="px-4 py-3.5">Vendor</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Payment Mode</th>
                  <th className="px-4 py-3.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                      <Receipt className="h-10 w-10 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold text-slate-600 text-sm">No expense records found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Click "+ Add Expense" above to record a new business expense</p>
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Date */}
                      <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-slate-900">
                        {exp.expenseDate || exp.date || 'N/A'}
                      </td>

                      {/* Expense ID */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-bold text-[11px] border border-slate-200">
                          {exp.expenseId || `EXP-${exp.id.slice(-6)}`}
                        </span>
                      </td>

                      {/* Category */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px] border border-rose-100">
                          {exp.category || 'General'}
                        </span>
                      </td>

                      {/* Expense Name */}
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 max-w-xs truncate">
                          {exp.expenseName || exp.description || 'Expense'}
                        </div>
                        {exp.description && exp.expenseName && (
                          <div className="text-[11px] text-slate-400 truncate max-w-xs">{exp.description}</div>
                        )}
                      </td>

                      {/* Vendor */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                        {exp.vendorSupplier || '—'}
                      </td>

                      {/* Amount */}
                      <td className="px-4 py-3.5 whitespace-nowrap font-black text-rose-600 text-sm">
                        ₹{(exp.amount || 0).toLocaleString('en-IN')}
                        {exp.gstAmount ? (
                          <span className="block text-[10px] text-slate-400 font-normal">
                            +₹{exp.gstAmount} GST
                          </span>
                        ) : null}
                      </td>

                      {/* Payment Mode */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[11px] border border-blue-100">
                          {exp.paymentMode || 'Cash'}
                        </span>
                      </td>

                      {/* Action (Edit / Delete / Print / View Bill) */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Print Voucher */}
                          <button
                            onClick={() => handlePrint(exp)}
                            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-200 transition active:scale-95"
                            title="Print Expense Voucher"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>

                          {/* View Bill Attachment if present */}
                          {exp.billUrl && (
                            <button
                              onClick={() => setViewBillExpense(exp)}
                              className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 transition active:scale-95"
                              title="View Attached Bill"
                            >
                              <FileCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Edit Expense */}
                          <button
                            onClick={() => handleOpenEditForm(exp)}
                            className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200 transition active:scale-95"
                            title="Edit Expense"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          {/* Delete Expense */}
                          <button
                            onClick={() => handleDeleteExpense(exp.id, exp.expenseName || exp.expenseId || 'this expense')}
                            disabled={isDeletingId === exp.id}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-200 transition active:scale-95 disabled:opacity-50"
                            title="Delete Expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. PRINT EXPENSE VOUCHER MODAL */}
      {printVoucherExpense && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Printer className="h-5 w-5 text-indigo-600" />
                Expense Payment Voucher
              </h3>
              <button
                onClick={() => setPrintVoucherExpense(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Printable Voucher Paper */}
            <div className="bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl p-5 text-xs text-slate-800 space-y-3 print:bg-white print:border-solid">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    {studioProfile?.businessName || studioProfile?.studioName || 'LensMaster Studio ERP'}
                  </h4>
                  <p className="text-[10px] text-slate-500">{studioProfile?.address || 'Official Business Expense Voucher'}</p>
                </div>
                <div className="text-right font-mono">
                  <span className="font-bold text-slate-900">{printVoucherExpense.expenseId || `EXP-${printVoucherExpense.id.slice(-6)}`}</span>
                  <p className="text-[10px] text-slate-500">Date: {printVoucherExpense.expenseDate || printVoucherExpense.date}</p>
                </div>
              </div>

              <div className="border-t border-b border-slate-200 py-3 space-y-1.5 font-medium">
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid For / Title:</span>
                  <span className="font-bold text-slate-900">{printVoucherExpense.expenseName || printVoucherExpense.description}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Category:</span>
                  <span className="font-semibold text-rose-700">{printVoucherExpense.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Vendor / Payee:</span>
                  <span className="font-semibold text-slate-800">{printVoucherExpense.vendorSupplier || 'Self / Cash'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Mode:</span>
                  <span className="font-semibold text-blue-700">{printVoucherExpense.paymentMode || 'Cash'}</span>
                </div>
                {printVoucherExpense.gstNumber && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vendor GSTIN:</span>
                    <span className="font-mono text-slate-700">{printVoucherExpense.gstNumber}</span>
                  </div>
                )}
                {printVoucherExpense.description && (
                  <div className="pt-1 text-[11px] text-slate-600 italic">
                    Note: {printVoucherExpense.description}
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center text-sm font-black pt-1">
                <span>TOTAL AMOUNT PAID:</span>
                <span className="text-rose-600 text-base">₹{(printVoucherExpense.amount || 0).toLocaleString('en-IN')}</span>
              </div>

              <div className="pt-6 grid grid-cols-2 text-center text-[10px] text-slate-500">
                <div className="border-t border-slate-300 pt-1 mx-4">Prepared By</div>
                <div className="border-t border-slate-300 pt-1 mx-4">Authorized Signature</div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPrintVoucherExpense(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow"
              >
                <Printer className="h-4 w-4" />
                Print Voucher
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. VIEW ATTACHED BILL MODAL */}
      {viewBillExpense && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Attached Bill: {viewBillExpense.expenseId}
                </h3>
                <p className="text-xs text-slate-500">{viewBillExpense.billName || 'Uploaded Invoice / Receipt'}</p>
              </div>
              <button
                onClick={() => setViewBillExpense(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 rounded-xl p-3 flex items-center justify-center min-h-[300px]">
              {viewBillExpense.billUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={viewBillExpense.billUrl}
                  title="Bill PDF"
                  className="w-full h-[450px] rounded-lg border border-slate-300"
                />
              ) : (
                <img
                  src={viewBillExpense.billUrl}
                  alt="Bill Receipt"
                  className="max-h-[500px] w-auto object-contain rounded-lg shadow-sm"
                />
              )}
            </div>

            <div className="flex justify-between items-center pt-2">
              <a
                href={viewBillExpense.billUrl}
                download={viewBillExpense.billName || `Bill-${viewBillExpense.expenseId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                <Download className="h-4 w-4" /> Download File
              </a>
              <button
                onClick={() => setViewBillExpense(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
