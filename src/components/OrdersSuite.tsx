import React, { useState, useMemo, useRef } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  Filter,
  Calendar,
  Users,
  CheckCircle2,
  Clock,
  Printer,
  Camera,
  MapPin,
  Phone,
  FileText,
  AlertCircle,
  ChevronRight,
  Eye,
  Edit2,
  Trash2,
  UserCheck,
  Download,
  Share2,
  MessageCircle,
  Copy,
  Check,
  X,
  CreditCard,
  QrCode,
  DollarSign,
  Receipt,
  IndianRupee,
  History
} from 'lucide-react';
import { Booking, WorkOrder, Customer, Team, Employee, Invoice, PaymentRecord } from '../types';
import { downloadElementAsPDF, InvoicePaperSize, printInvoiceDocument } from '../utils/printPdfUtils';
import { useToast } from './Toast';
import { motion, AnimatePresence } from 'motion/react';
import Invoices from './Invoices';
import InvoiceDocumentView from './InvoiceDocumentView';
import PaymentCollectionModal from './PaymentCollectionModal';
import {
  computeBookingPaymentSummary,
  formatInrAmount,
  getBookingOrderNumber,
  getPaymentStatusMeta,
} from '../utils/paymentUtils';

interface OrdersSuiteProps {
  bookings: Booking[];
  orders: WorkOrder[];
  customers: Customer[];
  teams: Team[];
  employees: Employee[];
  invoices?: Invoice[];
  payments?: PaymentRecord[];
  currentUserLabel?: string;
  preselectedBooking?: Booking | null;
  clearPreselectedBooking?: () => void;
  studioProfile?: any;
  studioSettings?: any;
  activeSubSection?: string;
  onNewBooking?: () => void;
  onOpenWorkOrder?: (order: WorkOrder) => void;
  onStatusChange?: (id: string, newStatus: string) => void;
}

const ORDER_STATUS_TABS = [
  { id: 'all', label: 'All Orders' },
  { id: 'pending', label: 'Pending' },
  { id: 'editing', label: 'Editing' },
  { id: 'printing', label: 'Printing' },
  { id: 'ready', label: 'Ready' },
  { id: 'delivered', label: 'Delivered' }
];

export default function OrdersSuite({
  bookings = [],
  orders = [],
  customers = [],
  teams = [],
  employees = [],
  invoices = [],
  payments = [],
  currentUserLabel,
  preselectedBooking,
  clearPreselectedBooking,
  studioProfile,
  studioSettings,
  activeSubSection = 'order_list',
  onNewBooking,
  onOpenWorkOrder,
  onStatusChange
}: OrdersSuiteProps) {
  const { showSuccess, showError } = useToast();
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (activeSubSection === 'invoice' || activeSubSection === 'invoices') return 'invoices';
    return activeSubSection || 'order_list';
  });
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBookingForInvoice, setSelectedBookingForInvoice] = useState<Booking | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [orderPaperSize, setOrderPaperSize] = useState<InvoicePaperSize>('A4');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [paymentModalTarget, setPaymentModalTarget] = useState<{ booking: Booking; tab: 'collect' | 'history' } | null>(null);

  // Synchronize when sidebar sub-item is clicked
  React.useEffect(() => {
    if (activeSubSection) {
      if (activeSubSection === 'invoice' || activeSubSection === 'invoices') {
        setActiveTab('invoices');
      } else {
        setActiveTab(activeSubSection);
      }
    }
  }, [activeSubSection]);

  // Combined order list filtering
  const filteredBookings = useMemo(() => {
    return bookings.filter(b => {
      const titleStr = b.subType || b.requirements?.eventType || '';
      const matchSearch = 
        b.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        titleStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
        b.bookingDate?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (b.customerPhone && b.customerPhone.includes(searchTerm));
      
      if (!matchSearch) return false;
      if (statusFilter === 'all') return true;

      // Map BookingStatus to our 5 Order Statuses (Pending, Editing, Printing, Ready, Delivered)
      const mapped = 
        b.status === 'designing' ? 'editing' :
        b.status === 'completed' ? 'ready' :
        b.status || 'pending';

      return mapped === statusFilter;
    });
  }, [bookings, searchTerm, statusFilter]);

  // Dynamic studio metadata for WhatsApp / clipboard summaries (zero hardcoded dummy defaults)
  const studioData = useMemo(() => {
    const bName = studioSettings?.businessName || studioProfile?.businessName || studioSettings?.studioName || studioProfile?.studioName || 'Studio';
    const mobile = studioSettings?.mobileNumber || studioProfile?.mobileNumber || studioSettings?.phone || studioProfile?.phone || '';
    const upi = (studioSettings?.upiId || studioProfile?.upiId || '').trim();
    return { bName, mobile, upi };
  }, [studioProfile, studioSettings]);

  const bookingToInvoicePayload = (booking: Booking) => {
    const linkedInvoice = invoices.find((inv) => inv.bookingId === booking.id);
    if (linkedInvoice) {
      return linkedInvoice;
    }
    const total = Number(booking.totalAmount) || 0;
    const advance = Number(booking.advancePaid) || 0;
    const balance = Math.max(0, total - advance);
    const serviceTitle =
      booking.subType ||
      booking.requirements?.eventType ||
      (booking.jobType === 'printing_press' ? 'Printing Press Service' : 'Photography Service');
    const serviceDesc = booking.description
      ? `${serviceTitle} — ${booking.description}`
      : serviceTitle;

    return {
      id: `ORD-${booking.id}`,
      studioId: (booking as any).studioId || studioProfile?.id || studioSettings?.studioId || '',
      bookingId: booking.id,
      customerId: booking.customerId,
      customerName: booking.customerName,
      invoiceNumber: `INV-${booking.id.slice(0, 6).toUpperCase()}`,
      invoiceDate: booking.bookingDate || new Date().toISOString().split('T')[0],
      dueDate: booking.deliveryDate || booking.bookingDate || new Date().toISOString().split('T')[0],
      items: [
        {
          id: '1',
          description: serviceDesc,
          rate: total,
          qty: 1,
          total,
        },
      ],
      subtotal: total,
      discount: 0,
      tax: 0,
      gstRate: 0,
      grandTotal: total,
      paidAmount: advance,
      paymentStatus: balance <= 0 ? 'paid' : advance > 0 ? 'partially_paid' : 'unpaid',
      paymentMethod: studioData.upi ? 'upi' : 'cash',
      paymentTerms:
        balance <= 0
          ? 'Paid in Full'
          : booking.deliveryDate
          ? `Balance due by ${booking.deliveryDate}`
          : 'Due on Delivery',
    };
  };

  // Handle Print Action for an Order / Booking - opens preview and synchronously triggers native print dialog
  const handlePrintOrderInvoice = (booking: Booking) => {
    const customer = customers.find((c) => c.id === booking.customerId);
    const invoicePayload = bookingToInvoicePayload(booking);
    setSelectedBookingForInvoice(booking);
    setIsInvoiceModalOpen(true);
    printInvoiceDocument({
      invoice: invoicePayload,
      studioProfile,
      studioSettings,
      customer,
      booking,
      paperSize: orderPaperSize,
    });
  };

  // Handle Download PDF Action for an Order / Booking
  const handleDownloadOrderPDF = async (booking: Booking) => {
    if (isDownloadingPdf) return;
    const isAlreadyOpen = isInvoiceModalOpen && selectedBookingForInvoice?.id === booking.id;
    setSelectedBookingForInvoice(booking);
    setIsInvoiceModalOpen(true);
    setIsDownloadingPdf(true);
    try {
      await new Promise((res) => setTimeout(res, isAlreadyOpen ? 80 : 250));
      const invoicePayload = bookingToInvoicePayload(booking);
      const safeName = booking.customerName.replace(/[^a-zA-Z0-9]/g, '_');

      const success = await downloadElementAsPDF({
        elementId: 'order-invoice-preview-doc',
        filename: `Invoice_${safeName}_${invoicePayload.invoiceNumber}_${orderPaperSize}.pdf`,
        orientation: 'portrait',
        format: orderPaperSize.toLowerCase() as 'a4' | 'a5',
      });

      if (success) {
        showSuccess(`Downloaded ${orderPaperSize} PDF Invoice for ${booking.customerName}`);
      } else {
        showError('Could not generate PDF. Please try the Print option.');
      }
    } catch (err: any) {
      showError(`PDF Download failed: ${err?.message || err}`);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Handle Share WhatsApp Action
  const handleShareWhatsApp = (booking: Booking) => {
    const invoicePayload = bookingToInvoicePayload(booking);
    const total = invoicePayload.grandTotal || 0;
    const advance = invoicePayload.paidAmount || 0;
    const balance = Math.max(0, total - advance);
    const invoiceNo = invoicePayload.invoiceNumber;
    const cleanPhone = (booking.customerPhone || '').replace(/[^0-9]/g, '');

    const message = 
`📸 *${studioData.bName.toUpperCase()}*
🧾 *TAX INVOICE & ORDER SUMMARY*
━━━━━━━━━━━━━━━━━━━━━━━━
👤 *Client Name:* ${booking.customerName}
📄 *Invoice No:* ${invoiceNo}
📅 *Event/Job Date:* ${booking.bookingDate || 'N/A'}
🎯 *Service:* ${booking.subType || booking.requirements?.eventType || 'Photography Shoot'}
${booking.requirements?.venue ? `📍 *Location:* ${booking.requirements.venue}\n` : ''}
💰 *Total Amount:* ₹${total.toLocaleString('en-IN')}
✅ *Advance Paid:* ₹${advance.toLocaleString('en-IN')}
⚠️ *Balance Due:* ₹${balance.toLocaleString('en-IN')}
📊 *Status:* ${(booking.status || 'Pending').toUpperCase()}

${studioData.upi ? `💳 *UPI Payment:* ${studioData.upi}\n` : ''}${studioData.mobile ? `📞 *Helpline:* ${studioData.mobile}\n` : ''}━━━━━━━━━━━━━━━━━━━━━━━━
✨ _Thank you for your business! Have a wonderful day._`;

    const encodedText = encodeURIComponent(message);
    const waUrl = cleanPhone.length >= 10 
      ? `https://api.whatsapp.com/send?phone=91${cleanPhone.slice(-10)}&text=${encodedText}`
      : `https://api.whatsapp.com/send?text=${encodedText}`;

    window.open(waUrl, '_blank');
    showSuccess(`Opening WhatsApp to share invoice with ${booking.customerName}`);
  };

  // Handle Copy Invoice Details
  const handleCopyInvoiceDetails = (booking: Booking) => {
    const invoicePayload = bookingToInvoicePayload(booking);
    const total = invoicePayload.grandTotal || 0;
    const advance = invoicePayload.paidAmount || 0;
    const balance = Math.max(0, total - advance);
    const invoiceNo = invoicePayload.invoiceNumber;

    const lines = [
      `Invoice No: ${invoiceNo}`,
      `Customer: ${booking.customerName}${booking.customerPhone ? ` (${booking.customerPhone})` : ''}`,
      `Service: ${booking.subType || booking.requirements?.eventType || 'Photography'}`,
      `Date: ${booking.bookingDate || 'N/A'}`,
      `Total Amount: ₹${total.toLocaleString('en-IN')}`,
      `Advance Paid: ₹${advance.toLocaleString('en-IN')}`,
      `Balance Due: ₹${balance.toLocaleString('en-IN')}`,
      studioData.upi ? `UPI ID: ${studioData.upi}` : '',
      `Studio: ${studioData.bName}`,
    ].filter(Boolean);

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedId(booking.id);
    showSuccess('Invoice summary copied to clipboard!');
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Sub-navigation tabs matching sequence
  const subNav = [
    { id: 'order_list', label: 'Order List', icon: Briefcase },
    { id: 'invoices', label: 'Invoices & Billing', icon: Receipt },
    { id: 'work_order', label: 'Work Order', icon: FileText },
    { id: 'team_assignment', label: 'Team Assignment', icon: Users },
    { id: 'event_schedule', label: 'Event Schedule', icon: Calendar },
    { id: 'delivery_status', label: 'Delivery Status', icon: CheckCircle2 }
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Briefcase className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Orders & Production Management</h1>
          </div>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Manage photography shoots, print orders, itemized invoices, downloads, and client WhatsApp sharing.
          </p>
        </div>

        <button
          onClick={onNewBooking}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Order / Booking
        </button>
      </div>

      {/* Sub-navigation pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200">
        {subNav.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition
                ${isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/70'}
              `}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. ORDER LIST VIEW */}
      {activeTab === 'order_list' && (
        <div className="space-y-4">
          {/* Status filter bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {ORDER_STATUS_TABS.map(st => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={`
                    px-3 py-1.5 rounded-lg text-xs font-bold transition
                    ${statusFilter === st.id 
                      ? 'bg-slate-900 text-white shadow-xs' 
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}
                  `}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search orders, client, phone..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Orders Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            {filteredBookings.length === 0 ? (
              <div className="p-12 text-center">
                <Briefcase className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-black text-slate-800">No matching orders found</h3>
                <p className="text-xs text-slate-500 mt-1">Try changing the status filter or search query.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                    <tr>
                      <th className="p-3.5">ORDER / EVENT</th>
                      <th className="p-3.5">CUSTOMER</th>
                      <th className="p-3.5">DATE</th>
                      <th className="p-3.5">DEPARTMENT</th>
                      <th className="p-3.5 text-right">AMOUNT</th>
                      <th className="p-3.5">STATUS</th>
                      <th className="p-3.5 text-center">INVOICE & ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((b) => {
                      const statusLabel =
                        b.status === 'designing' ? 'Editing' :
                        b.status === 'printing' ? 'Printing' :
                        b.status === 'completed' ? 'Ready' :
                        b.status === 'delivered' ? 'Delivered' :
                        'Pending';

                      const statusBadgeColor =
                        statusLabel === 'Delivered' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' :
                        statusLabel === 'Ready' ? 'bg-blue-100 text-blue-800 border-blue-300' :
                        statusLabel === 'Printing' ? 'bg-purple-100 text-purple-800 border-purple-300' :
                        statusLabel === 'Editing' ? 'bg-amber-100 text-amber-800 border-amber-300' :
                        'bg-slate-100 text-slate-800 border-slate-300';

                      const venueStr = b.requirements?.venue || '';
                      const bookingPayments = payments.filter((p) => p.bookingId === b.id);
                      const paySummary = computeBookingPaymentSummary(b, bookingPayments);
                      const payMeta = getPaymentStatusMeta(paySummary.status);
                      const orderNo = getBookingOrderNumber(b);

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5 font-bold text-slate-900">
                            <span className="text-[10px] font-mono font-bold text-slate-400 block">#{orderNo}</span>
                            {b.subType || b.requirements?.eventType || 'Photography Shoot'}
                            {venueStr && <p className="text-[10px] text-slate-500 font-normal mt-0.5">{venueStr}</p>}
                          </td>
                          <td className="p-3.5 font-semibold text-slate-700">
                            {b.customerName}
                            <p className="text-[10px] text-slate-400">{b.customerPhone}</p>
                          </td>
                          <td className="p-3.5 text-slate-600 font-medium">{b.bookingDate}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              b.jobType === 'printing_press' 
                                ? 'bg-purple-100 text-purple-700' 
                                : 'bg-blue-100 text-blue-700'
                            }`}>
                              {b.jobType === 'printing_press' ? 'Printing Press' : 'Studio Shoot'}
                            </span>
                          </td>
                          <td className="p-3.5 text-right font-black text-slate-900 min-w-[140px]">
                            {formatInrAmount(paySummary.totalAmount)}
                            <p className="text-[10px] font-semibold text-emerald-600">
                              Paid: {formatInrAmount(paySummary.paidAmount)}
                            </p>
                            {paySummary.remainingBalance > 0 ? (
                              <p className="text-[10px] font-semibold text-rose-500">
                                Due: {formatInrAmount(paySummary.remainingBalance)}
                              </p>
                            ) : (
                              <p className="text-[10px] font-semibold text-emerald-600">Paid in Full</p>
                            )}
                            <div className="mt-1 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${payMeta.barClass}`}
                                style={{ width: `${paySummary.progressPercent}%` }}
                              />
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="flex flex-col items-start gap-1">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase ${statusBadgeColor}`}>
                                {statusLabel}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold border uppercase ${payMeta.badgeClass}`}>
                                {payMeta.label}
                              </span>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {/* Collect Payment Button */}
                              {b.status !== 'cancelled' && (
                                <button
                                  onClick={() =>
                                    setPaymentModalTarget({
                                      booking: b,
                                      tab: paySummary.remainingBalance > 0 ? 'collect' : 'history',
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition text-xs font-bold active:scale-95 shadow-2xs ${
                                    paySummary.remainingBalance > 0
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600'
                                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'
                                  }`}
                                  title={paySummary.remainingBalance > 0 ? 'Collect Payment' : 'View Payment History'}
                                >
                                  <IndianRupee className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">
                                    {paySummary.remainingBalance > 0 ? 'Collect' : 'Paid'}
                                  </span>
                                </button>
                              )}

                              {/* Payment History Button */}
                              <button
                                onClick={() => setPaymentModalTarget({ booking: b, tab: 'history' })}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition text-xs font-bold active:scale-95 shadow-2xs"
                                title="Payment History & Receipts"
                              >
                                <History className="h-3.5 w-3.5" />
                                <span className="text-[10px]">{paySummary.transactionCount}</span>
                              </button>

                              {/* 🖨️ Print Invoice Button */}
                              <button
                                onClick={() => handlePrintOrderInvoice(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 transition text-xs font-bold active:scale-95 shadow-2xs"
                                title="Print Invoice (बिल प्रिंट करें)"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                <span className="hidden md:inline">Print</span>
                              </button>

                              {/* 📥 Download PDF Button */}
                              <button
                                onClick={() => handleDownloadOrderPDF(b)}
                                disabled={isDownloadingPdf}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white border border-blue-200 transition text-xs font-bold active:scale-95 shadow-2xs disabled:opacity-50"
                                title="Download PDF Invoice (पीडीएफ डाउनलोड करें)"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span className="hidden md:inline">Download</span>
                              </button>

                              {/* 📲 WhatsApp Share Button */}
                              <button
                                onClick={() => handleShareWhatsApp(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-600 hover:text-white border border-green-200 transition text-xs font-bold active:scale-95 shadow-2xs"
                                title="Share on WhatsApp (व्हाट्सएप शेयर)"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                <span className="hidden md:inline">Share</span>
                              </button>

                              {/* 👁️ View Full Invoice Details Modal */}
                              <button
                                onClick={() => {
                                  setSelectedBookingForInvoice(b);
                                  setIsInvoiceModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-800 hover:text-white border border-slate-200 transition active:scale-95"
                                title="View Full Invoice Bill (पूरा इनवॉइस देखें)"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. INVOICES & BILLING VIEW */}
      {(activeTab === 'invoices' || activeTab === 'invoice') && (
        <Invoices
          invoices={invoices}
          bookings={bookings}
          customers={customers}
          preselectedBooking={preselectedBooking || null}
          clearPreselectedBooking={clearPreselectedBooking || (() => {})}
          studioProfile={studioProfile}
          studioSettings={studioSettings}
        />
      )}

      {/* 3. WORK ORDER VIEW */}
      {activeTab === 'work_order' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900">Production Work Orders ({orders.length})</h3>
              <p className="text-xs text-slate-500">Detailed production instructions, job tracking and invoice actions</p>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-black text-slate-700">No active work orders</h3>
              <p className="text-xs text-slate-500">Work orders generated from quotations or bookings will appear here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map(wo => {
                const linkedBooking = bookings.find(b => b.id === wo.bookingId);
                return (
                  <div key={wo.id} className="p-4 rounded-xl border border-slate-200 hover:border-blue-400 transition bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-blue-600 text-xs">{wo.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-700">
                        {wo.status}
                      </span>
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-sm">{wo.eventType}</h4>
                      <p className="text-xs text-slate-600 font-medium mt-0.5">{wo.customerName} • {wo.customerPhone}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200">
                      <span>Date: {wo.eventDate}</span>
                      <div className="flex items-center gap-1.5">
                        {linkedBooking && (
                          <>
                            <button
                              onClick={() => handlePrintOrderInvoice(linkedBooking)}
                              className="p-1.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                              title="Print Invoice"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleShareWhatsApp(linkedBooking)}
                              className="p-1.5 rounded bg-green-50 text-green-700 hover:bg-green-600 hover:text-white transition"
                              title="Share on WhatsApp"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => onOpenWorkOrder && onOpenWorkOrder(wo)}
                          className="text-blue-600 hover:text-blue-700 font-bold inline-flex items-center gap-1 ml-1"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. TEAM ASSIGNMENT VIEW */}
      {activeTab === 'team_assignment' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-black text-slate-900">Team & Staff Assignments ({teams.length} Teams)</h3>
            <p className="text-xs text-slate-500">Crew rosters for photography, cinematography, drone, and print production</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {teams.map(team => (
              <div key={team.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-900 text-sm">{team.name}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    team.availability === 'available' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                  }`}>
                    {team.availability}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-semibold">
                  Leader: <span className="text-slate-800">{team.leaderName || 'Unassigned'}</span>
                </p>
                <div className="text-[11px] text-slate-500 font-medium">
                  {(team.memberIds || []).length} team members assigned
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. EVENT SCHEDULE VIEW */}
      {activeTab === 'event_schedule' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-black text-slate-900">Upcoming Event Schedule</h3>
            <p className="text-xs text-slate-500">Chronological calendar of photography shoots and print job deliveries</p>
          </div>

          <div className="space-y-3">
            {bookings
              .slice()
              .sort((a, b) => (a.bookingDate || '').localeCompare(b.bookingDate || ''))
              .map(b => (
                <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-slate-200 hover:bg-slate-50 transition gap-3">
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-700 font-black text-xs flex flex-col items-center justify-center shrink-0">
                      <span>{b.bookingDate?.split('-')[2] || '—'}</span>
                      <span className="text-[9px] uppercase">{b.bookingDate?.split('-')[1] ? `M${b.bookingDate.split('-')[1]}` : '—'}</span>
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">{b.subType || b.requirements?.eventType || 'Booking'}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">{b.customerName} • {b.requirements?.venue || 'Studio'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => handlePrintOrderInvoice(b)}
                      className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                    <button
                      onClick={() => handleShareWhatsApp(b)}
                      className="px-2.5 py-1 rounded bg-green-50 text-green-700 hover:bg-green-600 hover:text-white text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-800">
                      {b.status || 'Pending'}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 5. DELIVERY STATUS VIEW */}
      {activeTab === 'delivery_status' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-black text-slate-900">Order Delivery Status Tracker</h3>
            <p className="text-xs text-slate-500">Track album printing, photo editing, and physical print delivery progress</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bookings.map(b => {
              const isDelivered = b.status === 'delivered' || b.status === 'completed';
              return (
                <div key={b.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">{b.subType || b.requirements?.eventType || 'Order'}</h4>
                    <p className="text-xs text-slate-500">{b.customerName} • ₹{(b.totalAmount || 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handlePrintOrderInvoice(b)}
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                      title="Print Invoice"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDownloadOrderPDF(b)}
                      className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition"
                      title="Download PDF"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleShareWhatsApp(b)}
                      className="p-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-600 hover:text-white transition"
                      title="WhatsApp Share"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                      isDelivered ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {isDelivered ? 'Delivered' : 'In Production'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Invoice Preview Modal (Full Screen / Centered) */}
      <AnimatePresence>
        {isInvoiceModalOpen && selectedBookingForInvoice && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto print:bg-transparent print:p-0 print:static"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsInvoiceModalOpen(false);
              }
            }}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-2xl overflow-hidden cursor-default my-auto print:max-h-none print:shadow-none print:border-none"
            >
              {/* Modal Top Header & Actions Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 shrink-0 print:hidden">
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    Invoice Preview: {bookingToInvoicePayload(selectedBookingForInvoice).invoiceNumber}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Client: <span className="font-bold text-slate-800">{selectedBookingForInvoice.customerName}</span>
                    {selectedBookingForInvoice.customerPhone ? ` (${selectedBookingForInvoice.customerPhone})` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Paper Size Selector (A4 / A5) */}
                  <div className="inline-flex items-center rounded-xl bg-slate-200/70 p-0.5 border border-slate-200" role="group" aria-label="Paper Size">
                    <button
                      type="button"
                      onClick={() => setOrderPaperSize('A4')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                        orderPaperSize === 'A4'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderPaperSize('A5')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                        orderPaperSize === 'A5'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      A5
                    </button>
                  </div>

                  {/* Print */}
                  <button
                    onClick={() => handlePrintOrderInvoice(selectedBookingForInvoice)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm active:scale-95"
                  >
                    <Printer className="h-4 w-4" />
                    Print ({orderPaperSize})
                  </button>

                  {/* Download PDF */}
                  <button
                    onClick={() => handleDownloadOrderPDF(selectedBookingForInvoice)}
                    disabled={isDownloadingPdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm active:scale-95 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    {isDownloadingPdf ? 'Saving...' : `PDF (${orderPaperSize})`}
                  </button>

                  {/* WhatsApp Share */}
                  <button
                    onClick={() => handleShareWhatsApp(selectedBookingForInvoice)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition shadow-sm active:scale-95"
                  >
                    <Share2 className="h-4 w-4" />
                    WhatsApp
                  </button>

                  {/* Copy */}
                  <button
                    onClick={() => handleCopyInvoiceDetails(selectedBookingForInvoice)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                    title="Copy Details"
                  >
                    {copiedId === selectedBookingForInvoice.id ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>

                  {/* Close */}
                  <button
                    onClick={() => setIsInvoiceModalOpen(false)}
                    className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
                    title="Close Preview"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Rendered Professional Invoice Paper Sheet */}
              <div className="flex-1 overflow-y-auto bg-slate-200/70 p-4 sm:p-6 md:p-8 flex justify-center items-start print:bg-white print:p-0 print:overflow-visible">
                <InvoiceDocumentView
                  id="order-invoice-preview-doc"
                  invoice={bookingToInvoicePayload(selectedBookingForInvoice)}
                  studioProfile={studioProfile}
                  studioSettings={studioSettings}
                  customer={customers.find((c) => c.id === selectedBookingForInvoice.customerId)}
                  booking={selectedBookingForInvoice}
                  paperSize={orderPaperSize}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PAYMENT COLLECTION & RECEIPT HISTORY MODAL */}
      {paymentModalTarget && (() => {
        const liveBooking =
          bookings.find((item) => item.id === paymentModalTarget.booking.id) ||
          paymentModalTarget.booking;
        return (
          <PaymentCollectionModal
            booking={liveBooking}
            payments={payments}
            customer={customers.find((c) => c.id === liveBooking.customerId)}
            studioProfile={studioProfile}
            studioSettings={studioSettings}
            currentUserLabel={currentUserLabel}
            initialTab={paymentModalTarget.tab}
            onClose={() => setPaymentModalTarget(null)}
          />
        );
      })()}
    </div>
  );
}

