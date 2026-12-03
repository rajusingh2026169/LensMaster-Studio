import {
  Quotation,
  QuotationEventScheduleItem,
  QuotationPaymentInstallment,
  QuotationStatus,
} from '../../types';

export type NormalizedQuotationStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'countered'
  | 'revised'
  | 'accepted'
  | 'booked'
  | 'rejected'
  | 'expired';

export function normalizeQuotationStatus(status?: QuotationStatus | string): NormalizedQuotationStatus {
  const s = (status || 'draft').toLowerCase();
  if (s === 'approved' || s === 'accepted') return 'accepted';
  if (s === 'converted_to_booking' || s === 'converted' || s === 'booked') return 'booked';
  if (
    s === 'draft' ||
    s === 'sent' ||
    s === 'viewed' ||
    s === 'countered' ||
    s === 'revised' ||
    s === 'rejected' ||
    s === 'expired'
  ) {
    return s;
  }
  return 'draft';
}

export function isQuotationBooked(status?: QuotationStatus | string): boolean {
  return normalizeQuotationStatus(status) === 'booked';
}

export function isQuotationAccepted(status?: QuotationStatus | string): boolean {
  return normalizeQuotationStatus(status) === 'accepted';
}

export interface QuotationStatusMeta {
  value: NormalizedQuotationStatus;
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
}

export const QUOTATION_STATUS_META: Record<NormalizedQuotationStatus, QuotationStatusMeta> = {
  draft: {
    value: 'draft',
    label: 'Draft',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    badgeBorder: 'border-slate-200',
    dotColor: 'bg-slate-400',
  },
  sent: {
    value: 'sent',
    label: 'Sent',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700',
    badgeBorder: 'border-blue-200',
    dotColor: 'bg-blue-500',
  },
  viewed: {
    value: 'viewed',
    label: 'Viewed',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700',
    badgeBorder: 'border-indigo-200',
    dotColor: 'bg-indigo-500',
  },
  countered: {
    value: 'countered',
    label: 'Countered',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    badgeBorder: 'border-amber-200',
    dotColor: 'bg-amber-500',
  },
  revised: {
    value: 'revised',
    label: 'Revised',
    badgeBg: 'bg-violet-50',
    badgeText: 'text-violet-700',
    badgeBorder: 'border-violet-200',
    dotColor: 'bg-violet-500',
  },
  accepted: {
    value: 'accepted',
    label: 'Accepted',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    badgeBorder: 'border-emerald-200',
    dotColor: 'bg-emerald-500',
  },
  booked: {
    value: 'booked',
    label: 'Booked',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-purple-700',
    badgeBorder: 'border-purple-200',
    dotColor: 'bg-purple-500',
  },
  rejected: {
    value: 'rejected',
    label: 'Rejected',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    badgeBorder: 'border-rose-200',
    dotColor: 'bg-rose-500',
  },
  expired: {
    value: 'expired',
    label: 'Expired',
    badgeBg: 'bg-orange-50',
    badgeText: 'text-orange-700',
    badgeBorder: 'border-orange-200',
    dotColor: 'bg-orange-500',
  },
};

export const QUOTATION_FILTER_STATUSES: Array<{ key: 'all' | NormalizedQuotationStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'sent', label: 'Sent' },
  { key: 'viewed', label: 'Viewed' },
  { key: 'countered', label: 'Countered' },
  { key: 'revised', label: 'Revised' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'booked', label: 'Booked' },
  { key: 'rejected', label: 'Rejected' },
];

export const QUOTATION_JOURNEY_STEPS: Array<{
  key: 'draft' | 'sent' | 'viewed' | 'accepted' | 'booked';
  label: string;
}> = [
  { key: 'draft', label: 'Draft' },
  { key: 'sent', label: 'Sent' },
  { key: 'viewed', label: 'Viewed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'booked', label: 'Booked' },
];

export function getJourneyStepIndex(status?: QuotationStatus | string): number {
  const norm = normalizeQuotationStatus(status);
  if (norm === 'draft') return 0;
  if (norm === 'sent' || norm === 'revised') return 1;
  if (norm === 'viewed' || norm === 'countered') return 2;
  if (norm === 'accepted') return 3;
  if (norm === 'booked') return 4;
  if (norm === 'rejected' || norm === 'expired') return 2;
  return 0;
}

export function formatINR(amount: number | undefined): string {
  const val = Number(amount || 0);
  return `₹${val.toLocaleString('en-IN')}`;
}

export function formatDateDisplay(dateStr?: string): string {
  if (!dateStr) return 'TBD';
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getEffectiveEventSchedule(q: Quotation): QuotationEventScheduleItem[] {
  if (q.eventSchedule && q.eventSchedule.length > 0) {
    return q.eventSchedule;
  }
  return [
    {
      id: 'primary-event',
      eventName: q.eventType || 'Photography Event',
      eventDate: q.eventDate || '',
      venue: q.eventVenue || '',
    },
  ];
}

export function getEffectivePaymentPlan(q: Quotation): QuotationPaymentInstallment[] {
  if (q.paymentPlan && q.paymentPlan.length > 0) {
    return q.paymentPlan;
  }
  const total = Number(q.grandTotal || 0);
  const bookingAdv = Math.round(total * 0.5);
  const eventDay = Math.round(total * 0.3);
  const delivery = Math.max(0, total - bookingAdv - eventDay);
  return [
    {
      id: 'inst-1',
      title: 'Booking Advance',
      percentage: 50,
      amount: bookingAdv,
      dueDate: '',
      status: isQuotationBooked(q.status) ? 'paid' : 'pending',
    },
    {
      id: 'inst-2',
      title: 'On Event Date',
      percentage: 30,
      amount: eventDay,
      dueDate: q.eventDate || '',
      status: 'pending',
    },
    {
      id: 'inst-3',
      title: 'Before Final Delivery',
      percentage: 20,
      amount: delivery,
      dueDate: '',
      status: 'pending',
    },
  ];
}

export function getStudioLogoUrl(studioProfile?: any): string {
  return studioProfile?.studioLogo || studioProfile?.logoUrl || '';
}

export function getStudioDisplayName(studioProfile?: any): string {
  return studioProfile?.businessName || studioProfile?.studioName || 'LensMaster Studio';
}

export function buildWhatsAppShareUrl(q: Quotation, studioProfile?: any): string {
  const rawPhone = (q.whatsappNumber || q.customerPhone || '').replace(/[^\d+]/g, '');
  const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone.replace(/^\+/, '');
  const studioName = getStudioDisplayName(studioProfile);
  const msg = [
    `Hello ${q.customerName},`,
    `Here is your quotation *${q.quotationNumber}* from *${studioName}*.`,
    `Event: ${q.eventType || 'Photography Event'} (${formatDateDisplay(q.eventDate)})`,
    q.eventVenue ? `Venue: ${q.eventVenue}` : '',
    `Total Amount: ${formatINR(q.grandTotal)}`,
    `Valid Until: ${formatDateDisplay(q.validUntilDate)}`,
    `Please review and let us know if you would like to confirm your booking!`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
