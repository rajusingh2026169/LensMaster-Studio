import { Booking, BookingPaymentStatus, PaymentMethod, PaymentRecord } from '../types';

export function roundCurrency(value: number): number {
  const num = Number(value) || 0;
  return Math.round(num * 100) / 100;
}

export function formatInrAmount(value: number): string {
  const num = roundCurrency(value);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getBookingOrderNumber(booking: Pick<Booking, 'id' | 'bookingNumber'>): string {
  if (booking.bookingNumber && booking.bookingNumber.trim()) {
    return booking.bookingNumber.trim();
  }
  const suffix = (booking.id || '000000').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `ORD-${suffix || '000000'}`;
}

export function getReceiptDisplayNumber(payment: Pick<PaymentRecord, 'id' | 'receiptNumber'>): string {
  if (payment.receiptNumber && payment.receiptNumber.trim()) {
    return payment.receiptNumber.trim();
  }
  const suffix = (payment.id || '000000').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `RCP-${suffix || '000000'}`;
}

export function generateReceiptNumber(dateStr?: string): string {
  const cleanDate = (dateStr || new Date().toISOString().split('T')[0]).replace(/[^0-9]/g, '').slice(0, 8);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RCP-${cleanDate || '00000000'}-${rand}`;
}

export const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export function formatPaymentMethodLabel(method?: string): string {
  switch ((method || '').toLowerCase()) {
    case 'cash':
      return 'Cash';
    case 'upi':
      return 'UPI';
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'card':
      return 'Card';
    case 'other':
      return 'Other';
    default:
      return method ? method.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Cash';
  }
}

export interface BookingPaymentSummary {
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  progressPercent: number;
  status: BookingPaymentStatus;
  transactionCount: number;
  transactionsTotal: number;
  legacyOpeningPaid: number;
}

/**
 * Resolves a booking's authoritative payment summary.
 * Preserves backward compatibility for legacy bookings created with an advancePaid
 * before separate payment records existed, without double-counting new transactions.
 */
export function computeBookingPaymentSummary(
  booking: Pick<Booking, 'id' | 'totalAmount' | 'advancePaid' | 'balanceDue' | 'paymentStatus'>,
  bookingPayments: PaymentRecord[] = []
): BookingPaymentSummary {
  const totalAmount = Math.max(0, roundCurrency(booking.totalAmount));
  const validPayments = bookingPayments.filter(
    (p) => p.bookingId === booking.id && p.status !== 'refund' && (Number(p.amount) || 0) > 0
  );
  const transactionsTotal = roundCurrency(
    validPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
  const storedPaid = Math.max(0, roundCurrency(booking.advancePaid));
  const paidAmount = Math.max(storedPaid, transactionsTotal);
  const legacyOpeningPaid = Math.max(0, roundCurrency(paidAmount - transactionsTotal));
  const remainingBalance = Math.max(0, roundCurrency(totalAmount - paidAmount));
  const progressPercent =
    totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : paidAmount > 0 ? 100 : 0;

  let status: BookingPaymentStatus = 'unpaid';
  if (totalAmount > 0 && remainingBalance <= 0) {
    status = 'paid';
  } else if (paidAmount > 0) {
    const onlyAdvance =
      (validPayments.length === 1 && validPayments[0].paymentType === 'advance') ||
      (validPayments.length === 0 && storedPaid > 0 && booking.paymentStatus === 'advance_received') ||
      (validPayments.length === 0 && storedPaid > 0 && !booking.paymentStatus);
    status = onlyAdvance ? 'advance_received' : 'partially_paid';
  }

  return {
    totalAmount,
    paidAmount,
    remainingBalance,
    progressPercent,
    status,
    transactionCount: validPayments.length,
    transactionsTotal,
    legacyOpeningPaid,
  };
}

export function getPaymentStatusMeta(status: BookingPaymentStatus): {
  label: string;
  badgeClass: string;
  barClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        barClass: 'bg-emerald-500',
        dotClass: 'bg-emerald-500',
      };
    case 'advance_received':
      return {
        label: 'Advance Received',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        barClass: 'bg-sky-500',
        dotClass: 'bg-sky-500',
      };
    case 'partially_paid':
      return {
        label: 'Partially Paid',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        barClass: 'bg-amber-500',
        dotClass: 'bg-amber-500',
      };
    case 'unpaid':
    default:
      return {
        label: 'Unpaid',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        barClass: 'bg-rose-400',
        dotClass: 'bg-rose-500',
      };
  }
}

export function derivePaymentStatusAfterCollection(params: {
  totalAmount: number;
  previousPaid: number;
  collectedAmount: number;
  existingTransactionCount: number;
}): {
  newPaid: number;
  newBalance: number;
  bookingPaymentStatus: BookingPaymentStatus;
  paymentType: 'advance' | 'partial' | 'full';
  recordStatus: 'advance_received' | 'partial_payment' | 'fully_paid';
} {
  const total = Math.max(0, roundCurrency(params.totalAmount));
  const prevPaid = Math.max(0, roundCurrency(params.previousPaid));
  const collected = Math.max(0, roundCurrency(params.collectedAmount));
  const newPaid = roundCurrency(prevPaid + collected);
  const newBalance = Math.max(0, roundCurrency(total - newPaid));

  if (total > 0 && newBalance <= 0) {
    return {
      newPaid,
      newBalance: 0,
      bookingPaymentStatus: 'paid',
      paymentType: 'full',
      recordStatus: 'fully_paid',
    };
  }

  if (prevPaid === 0 && params.existingTransactionCount === 0) {
    return {
      newPaid,
      newBalance,
      bookingPaymentStatus: 'advance_received',
      paymentType: 'advance',
      recordStatus: 'advance_received',
    };
  }

  return {
    newPaid,
    newBalance,
    bookingPaymentStatus: 'partially_paid',
    paymentType: 'partial',
    recordStatus: 'partial_payment',
  };
}
