import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  IndianRupee,
  CheckCircle2,
  History,
  CreditCard,
  Eye,
  Printer,
  Download,
  AlertCircle,
  Loader2,
  Receipt,
} from 'lucide-react';
import { Booking, Customer, PaymentMethod, PaymentRecord } from '../types';
import { dbPayments } from '../services/dbService';
import {
  computeBookingPaymentSummary,
  formatInrAmount,
  formatPaymentMethodLabel,
  getBookingOrderNumber,
  getPaymentStatusMeta,
  getReceiptDisplayNumber,
  PAYMENT_METHOD_OPTIONS,
  roundCurrency,
} from '../utils/paymentUtils';
import { printPaymentReceiptDocument } from '../utils/printPdfUtils';
import { useToast } from './Toast';
import PaymentReceiptModal from './PaymentReceiptModal';

interface PaymentCollectionModalProps {
  booking: Booking;
  payments: PaymentRecord[];
  customer?: Customer;
  studioProfile?: any;
  studioSettings?: any;
  currentUserLabel?: string;
  initialTab?: 'collect' | 'history';
  onClose: () => void;
  onPaymentCollected?: (record: PaymentRecord) => void;
}

function createIdempotencyKey(bookingId: string): string {
  return `pay-${bookingId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function PaymentCollectionModal({
  booking,
  payments = [],
  customer,
  studioProfile,
  studioSettings,
  currentUserLabel,
  initialTab = 'collect',
  onClose,
  onPaymentCollected,
}: PaymentCollectionModalProps) {
  const { showSuccess, showError } = useToast();

  const bookingPayments = useMemo(
    () =>
      payments
        .filter((p) => p.bookingId === booking.id)
        .sort((a, b) => {
          const dateDiff = (b.paymentDate || '').localeCompare(a.paymentDate || '');
          if (dateDiff !== 0) return dateDiff;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        }),
    [payments, booking.id]
  );

  const summary = useMemo(
    () => computeBookingPaymentSummary(booking, bookingPayments),
    [booking, bookingPayments]
  );
  const statusMeta = getPaymentStatusMeta(summary.status);
  const orderNumber = getBookingOrderNumber(booking);

  const [activeTab, setActiveTab] = useState<'collect' | 'history'>(() =>
    summary.remainingBalance <= 0 ? 'history' : initialTab
  );

  // Payment Form State
  const [amountInput, setAmountInput] = useState<string>(() =>
    summary.remainingBalance > 0 ? String(summary.remainingBalance) : ''
  );
  const [paymentDate, setPaymentDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(booking.id)
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string>('');

  // Receipt Preview State
  const [receiptTarget, setReceiptTarget] = useState<{
    payment: PaymentRecord;
    autoDownloadPdf?: boolean;
  } | null>(null);

  const parsedAmount = roundCurrency(parseFloat(amountInput) || 0);
  const projectedRemaining = Math.max(0, roundCurrency(summary.remainingBalance - parsedAmount));
  const exceedsBalance = parsedAmount > summary.remainingBalance + 0.001;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    if (booking.status === 'cancelled') {
      setFormError('Cannot collect payment for a cancelled order.');
      return;
    }
    if (summary.remainingBalance <= 0) {
      setFormError('This order is already paid in full.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid payment amount greater than ₹0.');
      return;
    }
    if (exceedsBalance) {
      setFormError(
        `Collected amount cannot exceed the remaining balance of ${formatInrAmount(
          summary.remainingBalance
        )}.`
      );
      return;
    }
    if (!paymentDate) {
      setFormError('Please select a payment date.');
      return;
    }

    const cleanTxRef = transactionRef.trim();
    if (cleanTxRef) {
      const localDup = payments.find(
        (p) =>
          p.status !== 'refund' &&
          p.transactionRef &&
          p.transactionRef.trim().toLowerCase() === cleanTxRef.toLowerCase()
      );
      if (localDup) {
        setFormError(
          `Transaction ID / UTR "${cleanTxRef}" already exists on receipt ${getReceiptDisplayNumber(
            localDup
          )}.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const record = await dbPayments.collectBookingPayment({
        bookingId: booking.id,
        amount: parsedAmount,
        paymentDate,
        paymentMethod,
        transactionRef: cleanTxRef || undefined,
        notes: notes.trim() || undefined,
        collectedBy: currentUserLabel,
        idempotencyKey,
      });

      showSuccess(
        `Collected ${formatInrAmount(record.amount)} (${getReceiptDisplayNumber(record)})`
      );

      // Reset form with a fresh idempotency key for any subsequent payment
      const nextRemaining = Math.max(0, roundCurrency(summary.remainingBalance - record.amount));
      setAmountInput(nextRemaining > 0 ? String(nextRemaining) : '');
      setTransactionRef('');
      setNotes('');
      setIdempotencyKey(createIdempotencyKey(booking.id));
      setActiveTab('history');
      setReceiptTarget({ payment: record });

      if (onPaymentCollected) {
        onPaymentCollected(record);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to record payment transaction.';
      setFormError(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSubmitting) onClose();
        }}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 10 }}
          transition={{ duration: 0.16 }}
          className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/90 px-6 py-4 shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-slate-900 text-white">
                  {orderNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${statusMeta.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight mt-1 truncate">
                {booking.subType || booking.requirements?.eventType || 'Order Payment'}
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Customer: <strong className="text-slate-800">{booking.customerName}</strong>
                {booking.customerPhone ? ` · ${booking.customerPhone}` : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Summary Strip + Progress Bar */}
          <div className="px-6 py-4 bg-white border-b border-slate-100 shrink-0 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Total Order Amount
                </p>
                <p className="text-base sm:text-lg font-black text-slate-900 tabular-nums mt-0.5">
                  {formatInrAmount(summary.totalAmount)}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Already Paid
                </p>
                <p className="text-base sm:text-lg font-black text-emerald-700 tabular-nums mt-0.5">
                  {formatInrAmount(summary.paidAmount)}
                </p>
              </div>
              <div
                className={`rounded-xl border p-3 ${
                  summary.remainingBalance > 0
                    ? 'bg-rose-50/70 border-rose-200/80'
                    : 'bg-emerald-50/70 border-emerald-200/80'
                }`}
              >
                <p
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    summary.remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  Remaining Balance
                </p>
                <p
                  className={`text-base sm:text-lg font-black tabular-nums mt-0.5 ${
                    summary.remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {formatInrAmount(summary.remainingBalance)}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Payment Progress</span>
                <span className="font-bold text-slate-800 tabular-nums">
                  {summary.progressPercent}% collected
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${statusMeta.barClass}`}
                  style={{ width: `${summary.progressPercent}%` }}
                />
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveTab('collect')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                  activeTab === 'collect'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Collect Payment
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                  activeTab === 'history'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Payment History ({bookingPayments.length})
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'collect' ? (
              summary.remainingBalance <= 0 ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-8 text-center space-y-2">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h3 className="text-base font-black text-emerald-900">Order Fully Paid</h3>
                  <p className="text-xs text-emerald-700 font-medium max-w-sm mx-auto">
                    The total order amount of {formatInrAmount(summary.totalAmount)} has been settled.
                    View or download receipts from the Payment History tab.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                  >
                    <History className="h-3.5 w-3.5" />
                    View Payment History
                  </button>
                </div>
              ) : booking.status === 'cancelled' ? (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-8 text-center space-y-2">
                  <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
                  <h3 className="text-base font-black text-rose-900">Cancelled Order</h3>
                  <p className="text-xs text-rose-700 font-medium">
                    Payments cannot be collected on a cancelled booking.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {formError && (
                    <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Read-only Order & Customer Reference */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Booking / Order Number
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={orderNumber}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-mono font-bold text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Customer Name
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={booking.customerName}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700"
                      />
                    </div>
                  </div>

                  {/* Collect Amount + Quick Fill */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Collect Payment Amount (₹) *
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setAmountInput(String(roundCurrency(summary.remainingBalance / 2)))
                            }
                            className="text-[10px] font-bold text-slate-600 hover:text-blue-600 underline"
                          >
                            50%
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() => setAmountInput(String(summary.remainingBalance))}
                            className="text-[10px] font-bold text-blue-600 hover:text-blue-700 underline"
                          >
                            Full Balance
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <IndianRupee className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          required
                          min={0.01}
                          step="0.01"
                          max={summary.remainingBalance}
                          value={amountInput}
                          onChange={(e) => {
                            setAmountInput(e.target.value);
                            setFormError('');
                          }}
                          placeholder={`Max ${summary.remainingBalance}`}
                          className={`w-full rounded-xl border bg-white pl-9 pr-3.5 py-2.5 text-sm font-black tabular-nums focus:outline-none focus:ring-4 transition ${
                            exceedsBalance
                              ? 'border-rose-400 text-rose-700 focus:ring-rose-500/10'
                              : 'border-slate-300 text-slate-900 focus:border-blue-600 focus:ring-blue-500/10'
                          }`}
                        />
                      </div>
                      {exceedsBalance ? (
                        <p className="text-[11px] font-semibold text-rose-600 mt-1">
                          Exceeds remaining balance ({formatInrAmount(summary.remainingBalance)})
                        </p>
                      ) : parsedAmount > 0 ? (
                        <p className="text-[11px] font-medium text-slate-500 mt-1">
                          Balance after payment:{' '}
                          <strong
                            className={
                              projectedRemaining === 0 ? 'text-emerald-600' : 'text-slate-800'
                            }
                          >
                            {formatInrAmount(projectedRemaining)}
                          </strong>
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Payment Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                      />
                    </div>
                  </div>

                  {/* Method + Transaction ID */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Payment Method *
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                      >
                        {PAYMENT_METHOD_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Transaction ID / UTR (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={transactionRef}
                        onChange={(e) => {
                          setTransactionRef(e.target.value);
                          setFormError('');
                        }}
                        placeholder="e.g. UTR412398745612"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-800 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition"
                      />
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Payment Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Second installment received before album printing"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition resize-none"
                    />
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={isSubmitting}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || parsedAmount <= 0 || exceedsBalance}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Recording Payment...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          Record Payment &amp; Generate Receipt
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )
            ) : (
              /* PAYMENT HISTORY TAB */
              <div className="space-y-4">
                {summary.legacyOpeningPaid > 0 && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs text-sky-800 font-medium flex items-center justify-between gap-2">
                    <span>
                      Initial advance recorded on booking creation (before transaction log):
                    </span>
                    <strong className="font-mono font-extrabold tabular-nums">
                      {formatInrAmount(summary.legacyOpeningPaid)}
                    </strong>
                  </div>
                )}

                {bookingPayments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center space-y-2">
                    <Receipt className="h-9 w-9 text-slate-300 mx-auto" />
                    <h4 className="text-sm font-bold text-slate-700">No payment transactions yet</h4>
                    <p className="text-xs text-slate-500">
                      Every payment collected for this order will appear here with a printable
                      receipt.
                    </p>
                    {summary.remainingBalance > 0 && booking.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('collect')}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Collect First Payment
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2.5">Receipt No</th>
                          <th className="px-3.5 py-2.5">Date</th>
                          <th className="px-3.5 py-2.5 text-right">Amount</th>
                          <th className="px-3.5 py-2.5">Method</th>
                          <th className="px-3.5 py-2.5">Transaction ID</th>
                          <th className="px-3.5 py-2.5">Collected By</th>
                          <th className="px-3.5 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {bookingPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/80 transition">
                            <td className="px-3.5 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {getReceiptDisplayNumber(p)}
                            </td>
                            <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                              {p.paymentDate}
                            </td>
                            <td className="px-3.5 py-3 text-right font-mono font-extrabold text-emerald-700 whitespace-nowrap tabular-nums">
                              {formatInrAmount(p.amount)}
                            </td>
                            <td className="px-3.5 py-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                                {formatPaymentMethodLabel(p.paymentMethod)}
                              </span>
                            </td>
                            <td className="px-3.5 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {p.transactionRef || '—'}
                            </td>
                            <td className="px-3.5 py-3 text-slate-600 max-w-[130px] truncate">
                              {p.collectedBy || p.updatedBy || 'Studio Admin'}
                            </td>
                            <td className="px-3.5 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setReceiptTarget({ payment: p })}
                                  className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition"
                                  title="View Receipt"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    printPaymentReceiptDocument({
                                      payment: p,
                                      booking,
                                      customer,
                                      studioProfile,
                                      studioSettings,
                                    })
                                  }
                                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                                  title="Print Receipt"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReceiptTarget({ payment: p, autoDownloadPdf: true })
                                  }
                                  className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white transition"
                                  title="Download PDF"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Receipt Preview Modal */}
      <AnimatePresence>
        {receiptTarget && (
          <PaymentReceiptModal
            payment={receiptTarget.payment}
            booking={booking}
            customer={customer}
            studioProfile={studioProfile}
            studioSettings={studioSettings}
            autoDownloadPdf={receiptTarget.autoDownloadPdf}
            onClose={() => setReceiptTarget(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
