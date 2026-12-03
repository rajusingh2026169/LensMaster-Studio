import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Search, 
  UserPlus, 
  Phone, 
  Mail, 
  MapPin, 
  Calendar, 
  Trash2, 
  Edit, 
  Plus, 
  X, 
  Eye, 
  MessageSquare, 
  Copy, 
  Check, 
  FileText, 
  Clock, 
  DollarSign, 
  AlertCircle,
  ShoppingBag,
  ExternalLink,
  Users,
  UserCheck,
  ChevronRight
} from 'lucide-react';
import { Customer, Booking, WorkOrder, Invoice, Employee, Team } from '../types';
import { dbCustomers } from '../services/dbService';
import { useToast } from './Toast';
import TeamsAndEmployees from './TeamsAndEmployees';

interface CustomersProps {
  customers: Customer[];
  bookings?: Booking[];
  orders?: WorkOrder[];
  invoices?: Invoice[];
  employees?: Employee[];
  teams?: Team[];
  studioProfile?: any;
  activeSubSection?: string;
  openCreateTrigger?: number;
  onBookForCustomer: (customer: Customer) => void;
}

export default function Customers({ 
  customers, 
  bookings = [], 
  orders = [], 
  invoices = [], 
  employees = [],
  teams = [],
  studioProfile,
  activeSubSection,
  openCreateTrigger,
  onBookForCustomer 
}: CustomersProps) {
  const { showSuccess, showError } = useToast();

  // Sub-Tab State: 'customers' or 'teams'
  const [currentTab, setCurrentTab] = useState<'customers' | 'teams'>(() => {
    if (activeSubSection === 'teams') return 'teams';
    return 'customers';
  });

  useEffect(() => {
    if (activeSubSection === 'teams') {
      setCurrentTab('teams');
    } else if (activeSubSection === 'customer_list' || activeSubSection === 'overview' || activeSubSection === 'customers') {
      setCurrentTab('customers');
    }
  }, [activeSubSection]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setCurrentTab('customers');
      handleOpenCreate();
    }
  }, [openCreateTrigger]);

  // Search and Filter
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);

  // Form State
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formPincode, setFormPincode] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [sameAsMobile, setSameAsMobile] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showSuccess('Copied to clipboard!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Helper to compute stats for a single customer
  const getCustomerStats = (customer: Customer) => {
    // Match bookings by customerId or matching phone
    const cleanCustPhone = (customer.phone || '').trim().replace(/[^0-9]/g, '');
    
    const customerBookings = bookings.filter(b => {
      if (b.customerId === customer.id) return true;
      const bPhone = (b.customerPhone || '').trim().replace(/[^0-9]/g, '');
      if (cleanCustPhone && bPhone && (bPhone === cleanCustPhone || bPhone.slice(-10) === cleanCustPhone.slice(-10))) {
        return true;
      }
      return false;
    });

    const totalOrders = customerBookings.length;
    const totalAmount = customerBookings.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);
    const totalAdvancePaid = customerBookings.reduce((sum, b) => sum + (Number(b.advancePaid) || 0), 0);
    const dueAmount = Math.max(0, totalAmount - totalAdvancePaid);

    return {
      customerBookings,
      totalOrders,
      totalAmount,
      totalAdvancePaid,
      dueAmount,
    };
  };

  // Overall Directory Aggregate Stats
  const overallStats = useMemo(() => {
    let totalOrdersCount = 0;
    let totalBilledSum = 0;
    let totalDuesSum = 0;

    customers.forEach(c => {
      const stats = getCustomerStats(c);
      totalOrdersCount += stats.totalOrders;
      totalBilledSum += stats.totalAmount;
      totalDuesSum += stats.dueAmount;
    });

    return {
      totalCustomers: customers.length,
      totalOrders: totalOrdersCount,
      totalBilled: totalBilledSum,
      totalDues: totalDuesSum,
    };
  }, [customers, bookings]);

  // Search Filter
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return customers;

    return customers.filter(c => {
      const cid = (c.customerId || '').toLowerCase();
      const name = (c.name || '').toLowerCase();
      const phone = (c.phone || '');
      const whatsapp = (c.whatsappNumber || '');
      const email = (c.email || '').toLowerCase();
      const city = (c.city || '').toLowerCase();
      const state = (c.state || '').toLowerCase();
      const address = (c.address || '').toLowerCase();
      const pincode = (c.pincode || '');

      return (
        cid.includes(q) ||
        name.includes(q) ||
        phone.includes(q) ||
        whatsapp.includes(q) ||
        email.includes(q) ||
        city.includes(q) ||
        state.includes(q) ||
        address.includes(q) ||
        pincode.includes(q)
      );
    });
  }, [customers, searchQuery]);

  // Open Create Customer Modal
  const handleOpenCreate = () => {
    setEditingCustomer(null);
    setFormName('');
    setFormPhone('');
    setFormWhatsapp('');
    setFormEmail('');
    setFormAddress('');
    setFormCity('');
    setFormState('');
    setFormPincode('');
    setFormNotes('');
    setSameAsMobile(false);
    setFormError('');
    setIsFormModalOpen(true);
  };

  // Open Edit Customer Modal
  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormName(customer.name || '');
    setFormPhone(customer.phone || '');
    setFormWhatsapp(customer.whatsappNumber || customer.phone || '');
    setFormEmail(customer.email || '');
    setFormAddress(customer.address || '');
    setFormCity(customer.city || '');
    setFormState(customer.state || '');
    setFormPincode(customer.pincode || '');
    setFormNotes(customer.notes || '');
    setSameAsMobile(customer.whatsappNumber === customer.phone);
    setFormError('');
    setIsFormModalOpen(true);
  };

  // Sync WhatsApp with mobile when checkbox toggled
  const handleToggleSameAsMobile = (checked: boolean) => {
    setSameAsMobile(checked);
    if (checked) {
      setFormWhatsapp(formPhone);
    }
  };

  // Save Customer (Create / Update)
  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!formName.trim()) {
      setFormError('Customer Name is required.');
      return;
    }
    if (!formPhone.trim()) {
      setFormError('Mobile Number is required.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      if (editingCustomer) {
        // Update existing
        await dbCustomers.update(editingCustomer.id, {
          name: formName.trim(),
          phone: formPhone.trim(),
          whatsappNumber: formWhatsapp.trim() || formPhone.trim(),
          email: formEmail.trim() || '',
          address: formAddress.trim() || '',
          city: formCity.trim() || '',
          state: formState.trim() || '',
          pincode: formPincode.trim() || '',
          notes: formNotes.trim() || '',
        });
        showSuccess(`Updated customer "${formName.trim()}" successfully.`);
      } else {
        // Create new
        const newId = await dbCustomers.add({
          name: formName.trim(),
          phone: formPhone.trim(),
          whatsappNumber: formWhatsapp.trim() || formPhone.trim(),
          email: formEmail.trim() || '',
          address: formAddress.trim() || '',
          city: formCity.trim() || '',
          state: formState.trim() || '',
          pincode: formPincode.trim() || '',
          notes: formNotes.trim() || '',
        });
        showSuccess(`Added new customer "${formName.trim()}" successfully.`);
      }

      setIsFormModalOpen(false);
    } catch (err: any) {
      console.error('Error saving customer:', err);
      const msg = err?.message || 'Failed to save customer. Please try again.';
      setFormError(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Customer
  const handleDeleteCustomer = async (customer: Customer) => {
    if (isDeleting) return;

    const stats = getCustomerStats(customer);
    let confirmMsg = `Are you sure you want to delete customer "${customer.name}"?`;
    if (stats.totalOrders > 0) {
      confirmMsg += `\n\nWarning: This customer has ${stats.totalOrders} order(s) on record.`;
    }

    if (confirm(confirmMsg)) {
      setIsDeleting(customer.id);
      try {
        await dbCustomers.delete(customer.id);
        showSuccess(`Customer "${customer.name}" deleted.`);
        if (viewingCustomer?.id === customer.id) {
          setViewingCustomer(null);
        }
      } catch (err: any) {
        showError(err?.message || 'Failed to delete customer.');
      } finally {
        setIsDeleting(null);
      }
    }
  };

  // Helper to format currency
  const formatINR = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="space-y-6" id="customers-module">
      {/* Page Header & Module Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 font-sans" id="customers-title">
              {currentTab === 'teams' ? 'Teams & Staff Management' : 'Customers Directory'}
            </h1>
            <p className="mt-1 text-xs text-slate-500 font-medium">
              {currentTab === 'teams'
                ? 'Organize field crews, photographers, drone pilots, video editors, and assign team rosters.'
                : 'Manage your customer database, order histories, contact information and create orders directly.'}
            </p>
          </div>
          {currentTab === 'customers' && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all duration-150 shrink-0"
              id="btn-add-customer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Add Customer
            </button>
          )}
        </div>

        {/* Sub-Tab Navigation Switcher */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/60 max-w-full overflow-x-auto">
            <button
              id="tab-btn-customers-list"
              onClick={() => setCurrentTab('customers')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                currentTab === 'customers'
                  ? 'bg-white text-blue-950 shadow-xs ring-1 ring-slate-950/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <Users className={`h-4 w-4 ${currentTab === 'customers' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>All Customers ({customers.length})</span>
            </button>

            <button
              id="tab-btn-customers-teams"
              onClick={() => setCurrentTab('teams')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                currentTab === 'teams'
                  ? 'bg-white text-indigo-950 shadow-xs ring-1 ring-slate-950/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <UserCheck className={`h-4 w-4 ${currentTab === 'teams' ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span>Teams & Staff ({teams.length} Teams · {employees.length} Staff)</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-medium hidden sm:block">
            {currentTab === 'customers' ? '👥 Customer Directory & CRM' : '🧑‍💼 Photographers, Editors & Crews'}
          </div>
        </div>
      </div>

      {currentTab === 'teams' ? (
        <TeamsAndEmployees
          employees={employees}
          teams={teams}
        />
      ) : (
        <>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Customers</p>
            <p className="text-xl font-black text-slate-900 mt-0.5">{overallStats.totalCustomers}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Orders</p>
            <p className="text-xl font-black text-slate-900 mt-0.5">{overallStats.totalOrders}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Billed</p>
            <p className="text-xl font-black text-emerald-600 mt-0.5">{formatINR(overallStats.totalBilled)}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Due Amount</p>
            <p className="text-xl font-black text-rose-600 mt-0.5">{formatINR(overallStats.totalDues)}</p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center gap-4 justify-between">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by ID, name, mobile, whatsapp, city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500 focus:bg-white transition"
            id="customer-search-input"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="text-xs font-semibold text-slate-500 self-end md:self-center">
          Showing <span className="font-bold text-slate-900">{filteredCustomers.length}</span> of {customers.length} customers
        </div>
      </div>

      {/* Customer List Table */}
      {filteredCustomers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500 shadow-sm">
          <Users className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-4 text-base font-bold text-slate-900 font-sans">No Customers Found</h3>
          <p className="mt-1 text-sm text-slate-500 font-medium max-w-sm mx-auto">
            {searchQuery ? 'No customer matched your search query.' : 'Get started by creating your first customer profile.'}
          </p>
          {!searchQuery && (
            <button
              onClick={handleOpenCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-md transition-all active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left" id="customers-table">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 text-center w-12">#</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">Customer ID</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">Customer Name</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">Mobile Number</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">WhatsApp</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">Address</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">Total Orders</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">Total Amount</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">Due Amount</th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredCustomers.map((customer, index) => {
                  const stats = getCustomerStats(customer);
                  const displayId = customer.customerId || `CUS-${String(index + 1).padStart(4, '0')}`;
                  const cleanPhone = (customer.phone || '').replace(/[^0-9]/g, '');
                  const cleanWhatsapp = (customer.whatsappNumber || customer.phone || '').replace(/[^0-9]/g, '');

                  // Full Address display
                  const addressParts = [customer.address, customer.city, customer.state, customer.pincode].filter(Boolean);
                  const fullAddressString = addressParts.length > 0 ? addressParts.join(', ') : '—';

                  return (
                    <tr key={customer.id} className="hover:bg-slate-50/60 transition-colors duration-150">
                      {/* 1. # */}
                      <td className="px-4 py-3.5 text-xs font-bold text-slate-400 text-center">
                        {index + 1}
                      </td>

                      {/* 2. Customer ID */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-black font-mono bg-blue-50 text-blue-700 border border-blue-100">
                          {displayId}
                        </span>
                      </td>

                      {/* 3. Customer Name */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                            {customer.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <button
                              onClick={() => setViewingCustomer(customer)}
                              className="font-bold text-sm text-slate-900 hover:text-blue-600 text-left transition"
                            >
                              {customer.name}
                            </button>
                            {customer.email && (
                              <p className="text-xs text-slate-400 font-medium truncate max-w-[180px]">
                                {customer.email}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 4. Mobile Number */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                          <a 
                            href={`tel:${cleanPhone}`} 
                            className="hover:text-blue-600 transition flex items-center gap-1.5"
                            title="Click to Call"
                          >
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {customer.phone}
                          </a>
                          <button
                            onClick={() => handleCopy(customer.phone, `phone-${customer.id}`)}
                            title="Copy Phone"
                            className="p-1 text-slate-400 hover:text-slate-600 rounded transition"
                          >
                            {copiedId === `phone-${customer.id}` ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 5. WhatsApp Number */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm">
                        {customer.whatsappNumber || customer.phone ? (
                          <a
                            href={`https://wa.me/${cleanWhatsapp.startsWith('91') ? cleanWhatsapp : `91${cleanWhatsapp}`}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-semibold text-xs bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200/60 px-2.5 py-1 rounded-lg transition"
                            title="Open WhatsApp Chat"
                          >
                            <MessageSquare className="h-3.5 w-3.5 fill-emerald-600" />
                            {customer.whatsappNumber || customer.phone}
                          </a>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>

                      {/* 6. Address */}
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-[200px] truncate font-medium" title={fullAddressString}>
                        {fullAddressString !== '—' ? (
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{fullAddressString}</span>
                          </div>
                        ) : (
                          <span className="text-slate-300 italic font-normal">—</span>
                        )}
                      </td>

                      {/* 7. Total Orders */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                          {stats.totalOrders}
                        </span>
                      </td>

                      {/* 8. Total Amount */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-sm text-slate-900">
                        {formatINR(stats.totalAmount)}
                      </td>

                      {/* 9. Due Amount */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-sm">
                        {stats.dueAmount > 0 ? (
                          <span className="text-rose-600 font-extrabold bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-100">
                            {formatINR(stats.dueAmount)}
                          </span>
                        ) : (
                          <span className="text-emerald-600 text-xs font-bold">
                            ₹0 (Paid)
                          </span>
                        )}
                      </td>

                      {/* 10. Action */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* View Customer Details */}
                          <button
                            onClick={() => setViewingCustomer(customer)}
                            title="View Customer Details & History"
                            className="p-2 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition active:scale-95"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {/* Direct Order Button */}
                          <button
                            onClick={() => onBookForCustomer(customer)}
                            title="Create Direct Order for Customer"
                            className="p-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition active:scale-95"
                          >
                            <Plus className="h-4 w-4 stroke-[2.5]" />
                          </button>

                          {/* Edit Customer */}
                          <button
                            onClick={() => handleOpenEdit(customer)}
                            title="Edit Customer"
                            className="p-2 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition active:scale-95"
                          >
                            <Edit className="h-4 w-4" />
                          </button>

                          {/* Delete Customer */}
                          <button
                            onClick={() => handleDeleteCustomer(customer)}
                            disabled={isDeleting === customer.id}
                            title="Delete Customer"
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition disabled:opacity-40 active:scale-95"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}

      {/* ========================================================================= */}
      {/* ADD / EDIT CUSTOMER MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isFormModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 sm:p-7 shadow-2xl relative"
              id="customer-form-modal"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 font-sans tracking-tight">
                    {editingCustomer ? 'Edit Customer Profile' : 'Add New Customer'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {editingCustomer 
                      ? `Updating details for ${editingCustomer.customerId || 'customer'}` 
                      : 'Customer ID will be automatically generated upon save (e.g. CUS-0001)'}
                  </p>
                </div>
                <button
                  onClick={() => setIsFormModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSubmitCustomer} className="mt-5 space-y-4">
                {formError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-100 p-3.5 text-xs font-semibold text-rose-600 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Name */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Customer Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                  />
                </div>

                {/* Mobile and WhatsApp in 2 cols */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={formPhone}
                      onChange={(e) => {
                        setFormPhone(e.target.value);
                        if (sameAsMobile) {
                          setFormWhatsapp(e.target.value);
                        }
                      }}
                      placeholder="e.g. 9876543210"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                        WhatsApp Number
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameAsMobile}
                          onChange={(e) => handleToggleSameAsMobile(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                        />
                        Same as mobile
                      </label>
                    </div>
                    <input
                      type="tel"
                      value={formWhatsapp}
                      onChange={(e) => {
                        setFormWhatsapp(e.target.value);
                        setSameAsMobile(false);
                      }}
                      placeholder="e.g. 9876543210"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                    />
                  </div>
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="e.g. rahul.sharma@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                  />
                </div>

                {/* Address */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Address / Street
                  </label>
                  <input
                    type="text"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    placeholder="e.g. Near Clock Tower, Main Road"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                  />
                </div>

                {/* City, State, Pincode in 3 cols */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      City
                    </label>
                    <input
                      type="text"
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      placeholder="e.g. Khaga"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      State
                    </label>
                    <input
                      type="text"
                      value={formState}
                      onChange={(e) => setFormState(e.target.value)}
                      placeholder="e.g. Uttar Pradesh"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Pincode
                    </label>
                    <input
                      type="text"
                      value={formPincode}
                      onChange={(e) => setFormPincode(e.target.value)}
                      placeholder="e.g. 212652"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Notes / Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="e.g. Preferred album size 12x36, referred by Mr. Verma..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 font-medium placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none resize-none transition"
                  />
                </div>

                {/* Footer Buttons */}
                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 mt-6">
                  <button
                    type="button"
                    onClick={() => setIsFormModalOpen(false)}
                    className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 border border-slate-200 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-500/20 active:scale-[0.98] disabled:opacity-50 transition"
                  >
                    {isSubmitting ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Save Customer'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* CUSTOMER DETAILS & ORDER HISTORY MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {viewingCustomer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 sm:p-8 shadow-2xl relative space-y-6"
              id="customer-details-modal"
            >
              {/* Top Bar with Customer ID & Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0">
                    {viewingCustomer.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl sm:text-2xl font-black text-slate-900 font-sans">
                        {viewingCustomer.name}
                      </h2>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-black font-mono bg-blue-50 text-blue-700 border border-blue-100">
                        {viewingCustomer.customerId || 'CUS-0001'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 font-semibold mt-1 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Customer since {new Date(viewingCustomer.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    onClick={() => {
                      const cust = viewingCustomer;
                      setViewingCustomer(null);
                      onBookForCustomer(cust);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-500/20 active:scale-95 transition"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    Create Order
                  </button>

                  <button
                    onClick={() => {
                      const cust = viewingCustomer;
                      setViewingCustomer(null);
                      handleOpenEdit(cust);
                    }}
                    className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 transition"
                    title="Edit Customer"
                  >
                    <Edit className="h-4 w-4" />
                  </button>

                  <button
                    onClick={() => setViewingCustomer(null)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Customer Contact & Detail Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Contact Information */}
                <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-100 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Contact Information</h4>
                  <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-semibold">Mobile Number:</span>
                      <a 
                        href={`tel:${viewingCustomer.phone}`} 
                        className="font-bold text-slate-900 hover:text-blue-600 transition flex items-center gap-1.5"
                      >
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {viewingCustomer.phone}
                      </a>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-semibold">WhatsApp Number:</span>
                      {viewingCustomer.whatsappNumber || viewingCustomer.phone ? (
                        <a
                          href={`https://wa.me/${(viewingCustomer.whatsappNumber || viewingCustomer.phone).replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-emerald-600 hover:text-emerald-700 transition flex items-center gap-1.5"
                        >
                          <MessageSquare className="h-3.5 w-3.5 fill-emerald-600" />
                          {viewingCustomer.whatsappNumber || viewingCustomer.phone}
                        </a>
                      ) : (
                        <span className="text-slate-400 font-medium">—</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-semibold">Email:</span>
                      {viewingCustomer.email ? (
                        <a 
                          href={`mailto:${viewingCustomer.email}`}
                          className="font-bold text-blue-600 hover:underline transition truncate max-w-[200px]"
                        >
                          {viewingCustomer.email}
                        </a>
                      ) : (
                        <span className="text-slate-400 font-medium">Not provided</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Address & Location */}
                <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-100 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Address & Notes</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-start gap-2">
                      <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-slate-800">
                          {viewingCustomer.address || 'No street address provided'}
                        </p>
                        {(viewingCustomer.city || viewingCustomer.state || viewingCustomer.pincode) && (
                          <p className="text-xs text-slate-500 font-medium mt-0.5">
                            {[viewingCustomer.city, viewingCustomer.state, viewingCustomer.pincode].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {viewingCustomer.notes && (
                      <div className="pt-2 border-t border-slate-200/60">
                        <p className="text-[11px] font-bold text-slate-400 uppercase">Notes</p>
                        <p className="text-xs text-slate-700 font-medium mt-0.5 italic">
                          "{viewingCustomer.notes}"
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Financial & Order Summary Badges */}
              {(() => {
                const stats = getCustomerStats(viewingCustomer);
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900 text-white rounded-2xl p-4 sm:p-5">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Orders</p>
                      <p className="text-xl sm:text-2xl font-black mt-1">{stats.totalOrders}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Lifetime Billed</p>
                      <p className="text-xl sm:text-2xl font-black text-blue-400 mt-1">{formatINR(stats.totalAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Paid</p>
                      <p className="text-xl sm:text-2xl font-black text-emerald-400 mt-1">{formatINR(stats.totalAdvancePaid)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Outstanding Due</p>
                      <p className={`text-xl sm:text-2xl font-black mt-1 ${stats.dueAmount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {formatINR(stats.dueAmount)}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Customer Order History Table */}
              {(() => {
                const stats = getCustomerStats(viewingCustomer);
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-base font-bold text-slate-900 font-sans flex items-center gap-2">
                        <ShoppingBag className="h-4 w-4 text-blue-600" />
                        Order History ({stats.customerBookings.length})
                      </h4>
                      <button
                        onClick={() => {
                          const cust = viewingCustomer;
                          setViewingCustomer(null);
                          onBookForCustomer(cust);
                        }}
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                      >
                        + Create New Order
                      </button>
                    </div>

                    {stats.customerBookings.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center text-slate-500">
                        <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-sm font-bold text-slate-700">No orders placed yet</p>
                        <p className="text-xs text-slate-400 mt-0.5">Click "Create Order" above to place the first booking for this customer.</p>
                        <button
                          onClick={() => {
                            const cust = viewingCustomer;
                            setViewingCustomer(null);
                            onBookForCustomer(cust);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Create First Order
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                            <thead className="bg-slate-50/80">
                              <tr>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500">Order ID</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500">Event / Service</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500">Shoot Date</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500 text-right">Total Amount</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500 text-right">Advance Paid</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500 text-right">Due Amount</th>
                                <th className="px-3.5 py-3 font-bold uppercase tracking-wider text-slate-500 text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {stats.customerBookings.map((b) => {
                                const due = Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.advancePaid) || 0));
                                return (
                                  <tr key={b.id} className="hover:bg-slate-50/60 transition">
                                    <td className="whitespace-nowrap px-3.5 py-3 font-mono font-bold text-blue-600">
                                      #{b.id.slice(0, 8).toUpperCase()}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 font-bold text-slate-900">
                                      {b.subType || b.jobType}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 font-medium text-slate-600">
                                      {b.bookingDate || '—'}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 text-right font-bold text-slate-900">
                                      {formatINR(Number(b.totalAmount) || 0)}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 text-right font-bold text-emerald-600">
                                      {formatINR(Number(b.advancePaid) || 0)}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 text-right font-bold">
                                      {due > 0 ? (
                                        <span className="text-rose-600 font-extrabold">{formatINR(due)}</span>
                                      ) : (
                                        <span className="text-emerald-600 font-bold">₹0</span>
                                      )}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-3 text-center">
                                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                                        b.status === 'completed' || b.status === 'delivered'
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : b.status === 'cancelled'
                                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                                      }`}>
                                        {b.status}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
