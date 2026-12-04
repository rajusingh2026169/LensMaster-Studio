import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  X, 
  Trash2, 
  FileText, 
  Download, 
  Printer, 
  DollarSign, 
  CheckCircle, 
  AlertCircle, 
  ChevronRight,
  PlusCircle,
  Eye,
  Share2
} from 'lucide-react';
import { Customer, Booking, Invoice, InvoiceItem, PaymentStatus, PaymentMethod } from '../types';
import { dbInvoices } from '../services/dbService';
import { useToast } from './Toast';
import { downloadElementAsPDF, InvoicePaperSize, printInvoiceDocument } from '../utils/printPdfUtils';
import InvoiceDocumentView from './InvoiceDocumentView';

interface InvoicesProps {
  invoices: Invoice[];
  bookings: Booking[];
  customers: Customer[];
  preselectedBooking: Booking | null;
  clearPreselectedBooking: () => void;
  studioProfile?: any;
  studioSettings?: any;
}

export default function Invoices({
  invoices,
  bookings,
  customers,
  preselectedBooking,
  clearPreselectedBooking,
  studioProfile,
  studioSettings,
}: InvoicesProps) {
  const { showSuccess, showError } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(preselectedBooking !== null);
  const [selectedInvoiceForPrint, setSelectedInvoiceForPrint] = useState<Invoice | null>(null);
  const [paperSize, setPaperSize] = useState<InvoicePaperSize>('A4');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Form State
  const defaultTaxRate = Number(studioSettings?.taxRate ?? 18);
  const [bookingId, setBookingId] = useState(preselectedBooking?.id || '');
  const [discount, setDiscount] = useState<number>(0);
  const [taxPercent, setTaxPercent] = useState<number>(Number.isFinite(defaultTaxRate) ? defaultTaxRate : 18);
  const [paidAmount, setPaidAmount] = useState<number>(preselectedBooking?.advancePaid || 0);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('partially_paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(preselectedBooking?.deliveryDate || new Date().toISOString().split('T')[0]);
  const [paymentTerms, setPaymentTerms] = useState('Due on Delivery');
  const [notes, setNotes] = useState('');

  // Line items state
  const [items, setItems] = useState<Omit<InvoiceItem, 'id'>[]>([
    {
      description: preselectedBooking ? `${preselectedBooking.subType} Service` : '',
      rate: preselectedBooking ? preselectedBooking.totalAmount : 0,
      qty: 1,
      total: preselectedBooking ? preselectedBooking.totalAmount : 0,
    }
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Automatically load booking details on select
  const handleBookingChange = (bId: string) => {
    setBookingId(bId);
    const selectedBooking = bookings.find(b => b.id === bId);
    if (selectedBooking) {
      setItems([
        {
          description: `${selectedBooking.subType} Service`,
          rate: selectedBooking.totalAmount,
          qty: 1,
          total: selectedBooking.totalAmount,
        }
      ]);
      setPaidAmount(selectedBooking.advancePaid);
      setPaymentStatus(selectedBooking.balanceDue === 0 ? 'paid' : 'partially_paid');
      if (selectedBooking.deliveryDate) {
        setDueDate(selectedBooking.deliveryDate);
      }
    }
  };

  // Add line item
  const handleAddItemRow = () => {
    setItems([...items, { description: '', rate: 0, qty: 1, total: 0 }]);
  };

  // Remove line item
  const handleRemoveItemRow = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  // Update item field
  const handleItemFieldChange = (index: number, field: keyof Omit<InvoiceItem, 'id'>, value: any) => {
    const updated = [...items];
    if (field === 'qty') {
      const qty = Math.max(1, parseInt(value) || 0);
      updated[index].qty = qty;
      updated[index].total = updated[index].rate * qty;
    } else if (field === 'rate') {
      const rate = Math.max(0, parseFloat(value) || 0);
      updated[index].rate = rate;
      updated[index].total = rate * updated[index].qty;
    } else {
      updated[index][field] = value;
    }
    setItems(updated);
  };

  // Subtotal, Tax, Grand Total calculation
  const calculations = useMemo(() => {
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const discountAmount = Math.min(subtotal, discount);
    const netSubtotal = subtotal - discountAmount;
    const taxAmount = (netSubtotal * taxPercent) / 100;
    const grandTotal = netSubtotal + taxAmount;

    return {
      subtotal,
      discountAmount,
      taxAmount,
      grandTotal,
    };
  }, [items, discount, taxPercent]);

  // Handle open create modal
  const handleOpenCreate = () => {
    const today = new Date().toISOString().split('T')[0];
    setBookingId(preselectedBooking?.id || '');
    setDiscount(0);
    setTaxPercent(Number.isFinite(defaultTaxRate) ? defaultTaxRate : 18);
    setInvoiceDate(today);
    setDueDate(preselectedBooking?.deliveryDate || today);
    setPaymentTerms('Due on Delivery');
    setNotes('');
    setItems(
      preselectedBooking 
        ? [{ description: `${preselectedBooking.subType} Service`, rate: preselectedBooking.totalAmount, qty: 1, total: preselectedBooking.totalAmount }]
        : [{ description: '', rate: 0, qty: 1, total: 0 }]
    );
    setPaidAmount(preselectedBooking?.advancePaid || 0);
    setPaymentStatus(preselectedBooking ? (preselectedBooking.balanceDue === 0 ? 'paid' : 'partially_paid') : 'unpaid');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Submit Invoice Form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent duplicate submissions

    if (!bookingId) {
      setErrorMsg('Please link a scheduled booking/job.');
      return;
    }

    // Verify item descriptions
    const emptyDesc = items.some(item => !item.description.trim());
    if (emptyDesc) {
      setErrorMsg('Please specify descriptions for all invoiced rows.');
      return;
    }

    const selectedBooking = bookings.find(b => b.id === bookingId);
    if (!selectedBooking) {
      setErrorMsg('Invalid Booking selected.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    // Map items to include a unique ID
    const invoicedItems: InvoiceItem[] = items.map((item, idx) => ({
      ...item,
      id: `item-${idx + 1}-${Date.now()}`,
    }));

    try {
      // Create Invoice Number (Format: Prefix-YYYYMM-XXXX)
      const dateParts = invoiceDate.split('-');
      const randomDigits = Math.floor(1000 + Math.random() * 9000);
      const prefix = studioSettings?.invoicePrefix || 'SS-';
      const invoiceNumber = `${prefix}${dateParts[0]}${dateParts[1]}-${randomDigits}`;

      await dbInvoices.add({
        studioId: studioProfile?.id || studioSettings?.studioId || undefined,
        bookingId,
        customerId: selectedBooking.customerId,
        customerName: selectedBooking.customerName,
        invoiceNumber,
        items: invoicedItems,
        subtotal: calculations.subtotal,
        discount: calculations.discountAmount,
        tax: calculations.taxAmount,
        gstRate: taxPercent,
        grandTotal: calculations.grandTotal,
        paidAmount,
        paymentStatus,
        paymentMethod: paymentStatus !== 'unpaid' ? paymentMethod : undefined,
        paymentTerms: paymentTerms.trim() || undefined,
        notes: notes.trim() || undefined,
        invoiceDate,
        dueDate: dueDate || invoiceDate,
      });

      // Also trigger booking status update to completed or delivered if invoice paid
      if (paymentStatus === 'paid') {
        await dbInbookingsUpdatePaid(selectedBooking.id, calculations.grandTotal);
      }

      showSuccess(`Invoice ${invoiceNumber} created successfully!`);

      // Reset Form fields on success
      const today = new Date().toISOString().split('T')[0];
      setBookingId('');
      setDiscount(0);
      setTaxPercent(Number.isFinite(defaultTaxRate) ? defaultTaxRate : 18);
      setPaidAmount(0);
      setPaymentStatus('partially_paid');
      setPaymentMethod('upi');
      setInvoiceDate(today);
      setDueDate(today);
      setPaymentTerms('Due on Delivery');
      setNotes('');
      setItems([{ description: '', rate: 0, qty: 1, total: 0 }]);
      setIsModalOpen(false);
      clearPreselectedBooking();
    } catch (error: any) {
      console.error('Invoicing error:', error);
      const msg = error?.message || 'Failed to draft invoice. Please try again.';
      setErrorMsg(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const dbInbookingsUpdatePaid = async (bId: string, amount: number) => {
    try {
      const bRef = bookings.find(b => b.id === bId);
      if (bRef) {
        // Enforce advancePaid to fully paid and balance due to 0
        const updatedBooking = {
          advancePaid: amount,
          balanceDue: 0,
          status: 'completed' as const,
        };
        // Handled through bookings service
        const { dbBookings } = await import('../services/dbService');
        await dbBookings.update(bId, updatedBooking);
      }
    } catch (e) {
      console.error('Update booking paid status failed', e);
    }
  };

  // Delete Invoice
  const handleDelete = async (id: string) => {
    if (isDeleting) return; // Prevent duplicate deletions
    const targetInvoice = invoices.find(inv => inv.id === id);
    const label = targetInvoice ? `invoice "${targetInvoice.invoiceNumber}"` : 'this invoice draft';

    if (confirm(`Are you sure you want to permanently delete ${label}?`)) {
      setIsDeleting(id);
      try {
        await dbInvoices.delete(id);
        showSuccess(`Deleted ${label} successfully.`);
      } catch (error: any) {
        console.error('Delete invoice error:', error);
        showError(error?.message || 'Failed to delete invoice.');
      } finally {
        setIsDeleting(null);
      }
    }
  };

  // Searching filter
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const query = searchQuery.toLowerCase();
      return (
        inv.customerName.toLowerCase().includes(query) ||
        inv.invoiceNumber.toLowerCase().includes(query)
      );
    });
  }, [invoices, searchQuery]);

  // Handle opening preview for an invoice
  const handleOpenPreview = (invoice: Invoice) => {
    setSelectedInvoiceForPrint(invoice);
  };

  // Print Invoice function - opens preview and synchronously triggers native browser print dialog
  const handlePrintInvoice = (invoice: Invoice) => {
    const customer = customers.find(c => c.id === invoice.customerId);
    const linkedBooking = bookings.find(b => b.id === invoice.bookingId);
    setSelectedInvoiceForPrint(invoice);
    printInvoiceDocument({
      invoice,
      studioProfile,
      studioSettings,
      customer,
      booking: linkedBooking,
      paperSize,
    });
  };

  // Direct print from within the active preview dialog
  const handleDirectPrintFromPreview = () => {
    if (!selectedInvoiceForPrint) return;
    const customer = customers.find(c => c.id === selectedInvoiceForPrint.customerId);
    const linkedBooking = bookings.find(b => b.id === selectedInvoiceForPrint.bookingId);
    printInvoiceDocument({
      invoice: selectedInvoiceForPrint,
      studioProfile,
      studioSettings,
      customer,
      booking: linkedBooking,
      paperSize,
    });
  };

  // Export PDF template function
  const handleDownloadPDF = async (invoice: Invoice) => {
    if (isExportingPdf) return;
    const isAlreadyPreviewing = selectedInvoiceForPrint?.id === invoice.id;
    setSelectedInvoiceForPrint(invoice);
    setIsExportingPdf(true);
    try {
      await new Promise((res) => setTimeout(res, isAlreadyPreviewing ? 80 : 250));
      const success = await downloadElementAsPDF({
        elementId: 'invoice-preview-doc',
        filename: `Invoice-${invoice.invoiceNumber}-${paperSize}.pdf`,
        format: paperSize.toLowerCase() as 'a4' | 'a5',
      });
      if (success) {
        showSuccess(`Downloaded Invoice-${invoice.invoiceNumber}-${paperSize}.pdf`);
      } else {
        showError('Failed to generate PDF document.');
      }
    } catch (err: any) {
      showError(`PDF Generation error: ${err?.message || err}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Share on WhatsApp
  const handleShareWhatsApp = (invoice: Invoice) => {
    const customer = customers.find(c => c.id === invoice.customerId);
    const cleanPhone = (customer?.phone || '').replace(/[^0-9]/g, '');
    const bName = studioSettings?.businessName || studioProfile?.businessName || studioSettings?.studioName || studioProfile?.studioName || 'Studio';
    const upi = studioSettings?.upiId || studioProfile?.upiId || '';
    const mobile = studioSettings?.mobileNumber || studioProfile?.mobileNumber || studioSettings?.phone || studioProfile?.phone || '';
    const outstanding = invoice.grandTotal - invoice.paidAmount;

    const message = 
`📸 *${bName.toUpperCase()}*
🧾 *TAX INVOICE / BILL RECEIPT*
━━━━━━━━━━━━━━━━━━━━━━━━
👤 *Client Name:* ${invoice.customerName}
📄 *Invoice No:* ${invoice.invoiceNumber}
📅 *Date:* ${invoice.invoiceDate}

💰 *Grand Total:* ₹${invoice.grandTotal.toLocaleString('en-IN')}
✅ *Paid Amount:* ₹${invoice.paidAmount.toLocaleString('en-IN')}
⚠️ *Outstanding Balance:* ₹${Math.max(0, outstanding).toLocaleString('en-IN')}
📊 *Status:* ${invoice.paymentStatus.toUpperCase().replace('_', ' ')}

${upi ? `💳 *Pay via UPI:* ${upi}\n` : ''}${mobile ? `📞 *Call:* ${mobile}\n` : ''}━━━━━━━━━━━━━━━━━━━━━━━━
✨ _Thank you for your business!_`;

    const encodedText = encodeURIComponent(message);
    const waUrl = cleanPhone.length >= 10 
      ? `https://api.whatsapp.com/send?phone=91${cleanPhone.slice(-10)}&text=${encodedText}`
      : `https://api.whatsapp.com/send?text=${encodedText}`;

    window.open(waUrl, '_blank');
    showSuccess(`Opening WhatsApp to share invoice ${invoice.invoiceNumber}`);
  };

  return (
    <div className="space-y-6" id="invoices-tab">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 font-sans" id="invoices-title">
            Invoicing & Billing
          </h1>
          <p className="mt-1 text-sm text-gray-500 font-medium">
            Create itemized GST-enabled invoices, print billing sheets, and download print-ready PDFs.
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] hover:from-[#1D4ED8] hover:to-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-[0_4px_20px_rgba(37,99,235,0.15)] hover:shadow-[0_4px_25px_rgba(37,99,235,0.25)] hover:scale-[1.02] active:scale-95 transition-all duration-150"
          id="btn-add-invoice"
        >
          <Plus className="mr-2 h-4 w-4" />
          Create Invoice
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex rounded-xl border border-gray-100 bg-white p-3 shadow-[0_8px_30px_rgb(0,0,0,0.015)] items-center transition-all focus-within:ring-4 focus-within:ring-blue-500/5 focus-within:border-blue-500/40">
        <Search className="h-5 w-5 text-slate-400 mr-2.5 ml-1" />
        <input
          type="text"
          placeholder="Search invoices by receipt ID, bill number, or customer name..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-transparent text-sm text-slate-900 focus:outline-none placeholder-slate-400 font-medium"
          id="search-invoices-input"
        />
      </div>

      {/* Invoices Logs Table */}
      {filteredInvoices.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500 shadow-[0_8px_30px_rgb(0,0,0,0.01)]">
          <FileText className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-4 text-base font-bold text-gray-900 font-sans">No Invoices</h3>
          <p className="mt-1 text-sm text-slate-500 font-medium max-w-sm mx-auto">
            Draft your first invoice by linking a scheduled booking shoot.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[18px] border border-slate-100 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left">
              <thead className="bg-slate-50/75">
                <tr>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Invoice Number</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Client</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Date</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Total Amount</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Paid Status</th>
                  <th className="px-6 py-4 text-right text-xs font-bold uppercase tracking-wider text-slate-400 font-sans">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredInvoices.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-slate-50/40 transition-colors duration-150">
                    <td className="whitespace-nowrap px-6 py-4.5 font-extrabold text-sm text-slate-900 font-sans">
                      {invoice.invoiceNumber}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4.5 text-sm font-bold text-slate-800">
                      {invoice.customerName}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4.5 text-xs text-slate-400 font-semibold">
                      {invoice.invoiceDate}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4.5 font-extrabold text-sm text-slate-900 font-sans">
                      ₹{invoice.grandTotal.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4.5">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border ${
                        invoice.paymentStatus === 'paid' 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                          : invoice.paymentStatus === 'partially_paid'
                          ? 'bg-amber-50 text-amber-700 border-amber-100'
                          : 'bg-rose-50 text-rose-750 border-rose-100'
                      }`}>
                        {invoice.paymentStatus === 'paid' ? 'Paid' : invoice.paymentStatus === 'partially_paid' ? 'Partially Paid' : 'Unpaid'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4.5 text-right text-sm">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Preview / Print receipt */}
                        <button
                          onClick={() => setSelectedInvoiceForPrint(invoice)}
                          title="Preview Invoice Print-sheet"
                          className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition active:scale-95"
                        >
                          <Eye className="h-4.5 w-4.5" />
                        </button>
                        {/* Print Invoice */}
                        <button
                          onClick={() => handlePrintInvoice(invoice)}
                          title="Print Invoice (बिल प्रिंट करें)"
                          className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition active:scale-95"
                        >
                          <Printer className="h-4.5 w-4.5" />
                        </button>
                        {/* Download PDF */}
                        <button
                          onClick={() => handleDownloadPDF(invoice)}
                          title="Download PDF (पीडीएफ डाउनलोड करें)"
                          className="p-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition active:scale-95"
                        >
                          <Download className="h-4.5 w-4.5" />
                        </button>
                        {/* Share on WhatsApp */}
                        <button
                          onClick={() => handleShareWhatsApp(invoice)}
                          title="Share on WhatsApp (व्हाट्सएप शेयर)"
                          className="p-2 text-green-600 bg-green-50 hover:bg-green-100 rounded-xl transition active:scale-95"
                        >
                          <Share2 className="h-4.5 w-4.5" />
                        </button>
                        {/* Delete Invoice */}
                        <button
                          onClick={() => handleDelete(invoice.id)}
                          disabled={isDeleting !== null}
                          title="Delete Bill"
                          className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition disabled:opacity-40 active:scale-95"
                        >
                          <Trash2 className="h-4.5 w-4.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoice Print Preview Dialog - Renders Invoice using actual printing styles with A4 / A5 Paper Selector */}
      <AnimatePresence>
        {selectedInvoiceForPrint && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/60 backdrop-blur-sm overflow-y-auto print:bg-transparent print:p-0 print:static"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedInvoiceForPrint(null);
              }
            }}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-2xl overflow-hidden cursor-default my-auto print:max-h-none print:shadow-none print:border-none"
            >
              {/* Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 shrink-0 print:hidden">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <Printer className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 font-sans">
                        Invoice Print Preview
                      </h3>
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-100/70 text-blue-800 border border-blue-200">
                        {selectedInvoiceForPrint.invoiceNumber}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Select A4 or A5 paper size • Print or Save as PDF
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Paper Size Selector (A4 / A5) */}
                  <div className="inline-flex items-center rounded-xl bg-slate-200/70 p-0.5 border border-slate-200" role="group" aria-label="Paper Size">
                    <button
                      type="button"
                      onClick={() => setPaperSize('A4')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                        paperSize === 'A4'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperSize('A5')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                        paperSize === 'A5'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      A5
                    </button>
                  </div>

                  <button
                    onClick={handleDirectPrintFromPreview}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white px-4 py-2 text-xs font-bold shadow-sm transition"
                    id="preview-dialog-print-btn"
                    title="Print or Save as PDF (Browser Print Dialog)"
                  >
                    <Printer className="mr-1.5 h-4 w-4" /> Print ({paperSize})
                  </button>
                  <button
                    onClick={() => handleDownloadPDF(selectedInvoiceForPrint)}
                    disabled={isExportingPdf}
                    className="inline-flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white px-3.5 py-2 text-xs font-bold shadow-sm transition disabled:opacity-50"
                    title="Download PDF File"
                  >
                    <Download className="mr-1.5 h-4 w-4" /> {isExportingPdf ? 'Saving...' : `PDF (${paperSize})`}
                  </button>
                  <button
                    onClick={() => handleShareWhatsApp(selectedInvoiceForPrint)}
                    className="inline-flex items-center justify-center rounded-xl bg-green-600 hover:bg-green-700 active:scale-95 text-white px-3.5 py-2 text-xs font-bold shadow-sm transition"
                    title="Share Invoice on WhatsApp"
                  >
                    <Share2 className="mr-1.5 h-4 w-4" /> WhatsApp
                  </button>
                  <button
                    onClick={() => setSelectedInvoiceForPrint(null)}
                    className="inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-2 text-xs transition cursor-pointer"
                    title="Close preview"
                  >
                    <X className="mr-1 h-4 w-4" /> Close
                  </button>
                </div>
              </div>

              {/* Paper Rendering Canvas */}
              <div className="flex-1 overflow-y-auto bg-slate-200/70 p-4 sm:p-6 md:p-8 flex justify-center items-start print:bg-white print:p-0 print:overflow-visible">
                <InvoiceDocumentView
                  id="invoice-preview-doc"
                  invoice={selectedInvoiceForPrint}
                  studioProfile={studioProfile}
                  studioSettings={studioSettings}
                  customer={customers.find(c => c.id === selectedInvoiceForPrint.customerId)}
                  booking={bookings.find(b => b.id === selectedInvoiceForPrint.bookingId)}
                  paperSize={paperSize}
                />
              </div>

              {/* Footer hint */}
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-2.5 text-xs text-slate-500 print:hidden">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>
                  Print-ready {paperSize} layout ({paperSize === 'A4' ? '210 × 297 mm' : '148 × 210 mm'})
                </span>
                <span className="text-3xs text-slate-400">
                  Choose printer, paper size, or Save as PDF in the print dialog
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Invoice Creation Wizard Dialog */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-2xl overflow-y-auto max-h-[90vh] rounded-[24px] border border-gray-100 bg-white p-7 shadow-2xl relative"
              id="invoice-creation-modal"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <h3 className="text-xl font-bold text-gray-900 font-sans tracking-tight">
                  Draft New Invoice Receipt
                </h3>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    clearPreselectedBooking();
                  }}
                  className="rounded-xl p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-100 p-3.5 text-xs font-semibold text-rose-600">
                    {errorMsg}
                  </div>
                )}

                {/* Booking Selection, Issue Date & Due Date Grid */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Link Active Booking Job *</label>
                    <select
                      required
                      value={bookingId}
                      onChange={(e) => handleBookingChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                      id="select-booking-dropdown"
                    >
                      <option value="">-- Choose Job Log to Bill --</option>
                      {bookings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.customerName} - {b.subType} (Total: ₹{b.totalAmount.toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Issue Date</label>
                    <input
                      type="date"
                      required
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Due Date</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    />
                  </div>
                </div>

                {/* Itemized Grid Lines */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Itemized Bill Rows</label>
                    <button
                      type="button"
                      onClick={handleAddItemRow}
                      className="inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-700 transition"
                    >
                      <PlusCircle className="mr-1 h-4 w-4" /> Add Row
                    </button>
                  </div>

                  <div className="space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-100 max-h-48 overflow-y-auto">
                    {items.map((item, idx) => (
                      <div key={idx} className="flex gap-2 items-center bg-white p-2.5 rounded-xl border border-slate-150 shadow-xs">
                        {/* Description */}
                        <div className="flex-1">
                          <input
                            type="text"
                            required
                            placeholder="Description of goods/service"
                            value={item.description}
                            onChange={(e) => handleItemFieldChange(idx, 'description', e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 font-medium focus:border-[#2563EB] focus:ring-3 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                          />
                        </div>
                        {/* Rate */}
                        <div className="w-24">
                          <input
                            type="number"
                            required
                            min={0}
                            placeholder="Rate (₹)"
                            value={item.rate || ''}
                            onChange={(e) => handleItemFieldChange(idx, 'rate', e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 font-bold focus:border-[#2563EB] focus:ring-3 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                          />
                        </div>
                        {/* Qty */}
                        <div className="w-16">
                          <input
                            type="number"
                            required
                            min={1}
                            placeholder="Qty"
                            value={item.qty || ''}
                            onChange={(e) => handleItemFieldChange(idx, 'qty', e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 font-bold focus:border-[#2563EB] focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-center transition-all duration-150"
                          />
                        </div>
                        {/* Row Total (read-only) */}
                        <div className="w-24 text-right text-xs font-extrabold text-slate-900 pr-2 font-mono">
                          ₹{item.total.toLocaleString('en-IN')}
                        </div>
                        {/* Delete Row button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          disabled={items.length === 1}
                          className="text-rose-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg p-1.5 transition disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Additional parameters (Discount, Tax Percent) */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Discount Amount (₹)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min={0}
                        value={discount}
                        onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-7 pr-3 text-sm text-rose-600 font-extrabold focus:border-red-500 focus:ring-4 focus:ring-red-500/5 focus:outline-none transition-all duration-150"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">GST Tax Rate (%)</label>
                    <select
                      value={taxPercent}
                      onChange={(e) => setTaxPercent(parseInt(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    >
                      <option value="0">No GST (0%)</option>
                      <option value="5">GST @ 5%</option>
                      <option value="12">GST @ 12%</option>
                      <option value="18">GST @ 18%</option>
                      <option value="28">GST @ 28%</option>
                    </select>
                  </div>
                </div>

                {/* Calculations preview box */}
                <div className="bg-[#2563EB]/5 p-4.5 rounded-2xl border border-blue-100/70 space-y-2 text-sm text-slate-600 shadow-2xs">
                  <div className="flex justify-between font-medium">
                    <span>Invoiced Subtotal:</span>
                    <span className="font-extrabold text-slate-900">₹{calculations.subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {calculations.discountAmount > 0 && (
                    <div className="flex justify-between font-medium">
                      <span>Applied Discount:</span>
                      <span className="font-extrabold text-rose-600">-₹{calculations.discountAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {calculations.taxAmount > 0 && (
                    <div className="flex justify-between font-medium">
                      <span>Calculated CGST/SGST ({taxPercent}%):</span>
                      <span className="font-extrabold text-slate-900">₹{calculations.taxAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-blue-200/50 pt-2.5 text-base font-extrabold text-slate-950 font-sans">
                    <span>Grand Invoiced Total:</span>
                    <span className="text-lg">₹{calculations.grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Payment parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
                  {/* Paid amount */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Paid Amount (₹)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        required
                        min={0}
                        max={calculations.grandTotal}
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-7 pr-3 text-sm text-emerald-600 font-extrabold focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/5 focus:outline-none transition-all duration-150"
                      />
                    </div>
                  </div>

                  {/* Payment status */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Payment Status</label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    >
                      <option value="unpaid">Unpaid</option>
                      <option value="partially_paid">Partially Paid</option>
                      <option value="paid">Fully Paid</option>
                    </select>
                  </div>

                  {/* Payment method */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Payment Method</label>
                    <select
                      disabled={paymentStatus === 'unpaid'}
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm text-slate-800 font-bold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none disabled:opacity-50 transition-all duration-150"
                    >
                      <option value="upi">UPI (GPay/PhonePe)</option>
                      <option value="cash">Cash Handover</option>
                      <option value="card">Debit/Credit Card</option>
                      <option value="bank_transfer">Direct IMPS/Bank</option>
                    </select>
                  </div>
                </div>

                {/* Payment Terms & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Payment Terms</label>
                    <input
                      type="text"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      placeholder="e.g. Due on Delivery, Net 7 Days"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 font-semibold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Invoice Note / Thank You</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional note for client"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 font-semibold focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all duration-150"
                    />
                  </div>
                </div>

                {/* Footer buttons */}
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      clearPreselectedBooking();
                    }}
                    className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-all duration-150"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] hover:from-[#1D4ED8] hover:to-[#2563EB] px-5 py-2.5 text-sm font-bold text-white hover:shadow-md hover:shadow-blue-500/10 active:scale-95 disabled:opacity-50 transition-all duration-150"
                  >
                    {isSubmitting ? 'Saving...' : 'Save Invoice'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
