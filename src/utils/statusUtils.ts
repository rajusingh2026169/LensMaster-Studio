import { StatusHistoryItem } from '../types';

export type StatusModuleType = 
  | 'inquiry' 
  | 'order' 
  | 'quotation' 
  | 'invoice' 
  | 'payment' 
  | 'team' 
  | 'employee';

export interface StatusOption {
  value: string;
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
  description?: string;
}

export const MODULE_STATUS_OPTIONS: Record<StatusModuleType, StatusOption[]> = {
  inquiry: [
    {
      value: 'new_inquiry',
      label: 'New Inquiry',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Newly received lead/inquiry',
    },
    {
      value: 'follow_up',
      label: 'Follow-up',
      badgeBg: 'bg-orange-50',
      badgeText: 'text-orange-700',
      badgeBorder: 'border-orange-200',
      dotColor: 'bg-orange-500',
      description: 'Follow-up in progress',
    },
    {
      value: 'quotation_sent',
      label: 'Quotation Sent',
      badgeBg: 'bg-purple-50',
      badgeText: 'text-purple-700',
      badgeBorder: 'border-purple-200',
      dotColor: 'bg-purple-500',
      description: 'Estimate/quotation delivered to client',
    },
    {
      value: 'negotiation',
      label: 'Negotiation',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Price/service negotiation ongoing',
    },
    {
      value: 'confirmed',
      label: 'Confirmed',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Client confirmed and booked',
    },
    {
      value: 'cancelled',
      label: 'Cancelled',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Inquiry cancelled/lost',
    },
  ],

  order: [
    {
      value: 'pending',
      label: 'Pending',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Order created, awaiting initiation',
    },
    {
      value: 'assigned',
      label: 'Assigned',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Team or staff assigned',
    },
    {
      value: 'shooting_started',
      label: 'Shooting Started',
      badgeBg: 'bg-indigo-50',
      badgeText: 'text-indigo-700',
      badgeBorder: 'border-indigo-200',
      dotColor: 'bg-indigo-500',
      description: 'Event shoot in progress',
    },
    {
      value: 'editing',
      label: 'Editing',
      badgeBg: 'bg-purple-50',
      badgeText: 'text-purple-700',
      badgeBorder: 'border-purple-200',
      dotColor: 'bg-purple-500',
      description: 'Photos/videos editing in studio',
    },
    {
      value: 'album_designing',
      label: 'Album Designing',
      badgeBg: 'bg-pink-50',
      badgeText: 'text-pink-700',
      badgeBorder: 'border-pink-200',
      dotColor: 'bg-pink-500',
      description: 'Album layout & photobook designing',
    },
    {
      value: 'printing',
      label: 'Printing',
      badgeBg: 'bg-cyan-50',
      badgeText: 'text-cyan-700',
      badgeBorder: 'border-cyan-200',
      dotColor: 'bg-cyan-500',
      description: 'Sent to print lab/press',
    },
    {
      value: 'ready_for_delivery',
      label: 'Ready for Delivery',
      badgeBg: 'bg-teal-50',
      badgeText: 'text-teal-700',
      badgeBorder: 'border-teal-200',
      dotColor: 'bg-teal-500',
      description: 'Packaged & ready for client pick-up/courier',
    },
    {
      value: 'delivered',
      label: 'Delivered',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Handed over to customer',
    },
    {
      value: 'cancelled',
      label: 'Cancelled',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Order cancelled',
    },
  ],

  quotation: [
    {
      value: 'draft',
      label: 'Draft',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-700',
      badgeBorder: 'border-slate-200',
      dotColor: 'bg-slate-400',
      description: 'Draft estimate',
    },
    {
      value: 'sent',
      label: 'Sent',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Sent to client via WhatsApp/Email',
    },
    {
      value: 'viewed',
      label: 'Viewed',
      badgeBg: 'bg-indigo-50',
      badgeText: 'text-indigo-700',
      badgeBorder: 'border-indigo-200',
      dotColor: 'bg-indigo-500',
      description: 'Client viewed estimate',
    },
    {
      value: 'countered',
      label: 'Countered',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Client submitted a counter offer',
    },
    {
      value: 'revised',
      label: 'Revised',
      badgeBg: 'bg-violet-50',
      badgeText: 'text-violet-700',
      badgeBorder: 'border-violet-200',
      dotColor: 'bg-violet-500',
      description: 'Quote updated after client feedback',
    },
    {
      value: 'accepted',
      label: 'Accepted',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Accepted by client - Ready to Book',
    },
    {
      value: 'booked',
      label: 'Booked',
      badgeBg: 'bg-purple-50',
      badgeText: 'text-purple-700',
      badgeBorder: 'border-purple-200',
      dotColor: 'bg-purple-500',
      description: 'Converted into confirmed booking & invoice',
    },
    {
      value: 'rejected',
      label: 'Rejected',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Client declined proposal',
    },
    {
      value: 'expired',
      label: 'Expired',
      badgeBg: 'bg-orange-50',
      badgeText: 'text-orange-700',
      badgeBorder: 'border-orange-200',
      dotColor: 'bg-orange-500',
      description: 'Validity expired',
    },
  ],

  invoice: [
    {
      value: 'draft',
      label: 'Draft',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-700',
      badgeBorder: 'border-slate-200',
      dotColor: 'bg-slate-400',
      description: 'Invoice draft',
    },
    {
      value: 'unpaid',
      label: 'Unpaid',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Zero payment received',
    },
    {
      value: 'partially_paid',
      label: 'Partially Paid',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Advance received, balance remaining',
    },
    {
      value: 'paid',
      label: 'Paid',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: '100% amount cleared',
    },
    {
      value: 'overdue',
      label: 'Overdue',
      badgeBg: 'bg-purple-50',
      badgeText: 'text-purple-700',
      badgeBorder: 'border-purple-200',
      dotColor: 'bg-purple-500',
      description: 'Payment past due date',
    },
    {
      value: 'cancelled',
      label: 'Cancelled',
      badgeBg: 'bg-slate-200',
      badgeText: 'text-slate-800',
      badgeBorder: 'border-slate-300',
      dotColor: 'bg-slate-600',
      description: 'Invoice voided/cancelled',
    },
  ],

  payment: [
    {
      value: 'advance_received',
      label: 'Advance Received',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Booking advance payment',
    },
    {
      value: 'partial_payment',
      label: 'Partial Payment',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Interim installment received',
    },
    {
      value: 'fully_paid',
      label: 'Fully Paid',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Full settlement received',
    },
    {
      value: 'refund',
      label: 'Refund',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Refund returned to customer',
    },
  ],

  team: [
    {
      value: 'available',
      label: 'Available',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Ready to take upcoming shoots',
    },
    {
      value: 'busy',
      label: 'Busy',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      description: 'Busy with preparation or assignment',
    },
    {
      value: 'on_event',
      label: 'On Event',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Currently shooting at event venue',
    },
    {
      value: 'on_leave',
      label: 'On Leave',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200',
      dotColor: 'bg-rose-500',
      description: 'Team on scheduled holiday/leave',
    },
  ],

  employee: [
    {
      value: 'available',
      label: 'Available',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      description: 'Available for immediate assignment',
    },
    {
      value: 'assigned',
      label: 'Assigned',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      badgeBorder: 'border-blue-200',
      dotColor: 'bg-blue-500',
      description: 'Allocated to an active shoot/project',
    },
    {
      value: 'on_leave',
      label: 'On Leave',
      badgeBg: 'bg-orange-50',
      badgeText: 'text-orange-700',
      badgeBorder: 'border-orange-200',
      dotColor: 'bg-orange-500',
      description: 'On approved leave / absent',
    },
    {
      value: 'offline',
      label: 'Offline',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-700',
      badgeBorder: 'border-slate-200',
      dotColor: 'bg-slate-400',
      description: 'Off-duty / inactive',
    },
  ],
};

export function getStatusOption(module: StatusModuleType, rawValue: string): StatusOption {
  const options = MODULE_STATUS_OPTIONS[module] || [];
  
  // Normalization for legacy or converted statuses
  let normalizedValue = rawValue || '';
  if (module === 'quotation') {
    if (normalizedValue === 'converted' || normalizedValue === 'converted_to_booking') {
      normalizedValue = 'booked';
    } else if (normalizedValue === 'approved') {
      normalizedValue = 'accepted';
    }
  }
  if (module === 'order') {
    if (normalizedValue === 'completed') normalizedValue = 'delivered';
    if (normalizedValue === 'designing') normalizedValue = 'album_designing';
  }
  if (module === 'employee') {
    if (normalizedValue === 'leave') normalizedValue = 'on_leave';
    if (normalizedValue === 'busy') normalizedValue = 'assigned';
  }
  if (module === 'payment') {
    if (normalizedValue === 'advance') normalizedValue = 'advance_received';
    if (normalizedValue === 'partial') normalizedValue = 'partial_payment';
    if (normalizedValue === 'full') normalizedValue = 'fully_paid';
  }

  const match = options.find(
    (opt) => opt.value.toLowerCase() === normalizedValue.toLowerCase() || opt.label.toLowerCase() === normalizedValue.toLowerCase()
  );

  if (match) return match;

  // Fallback option
  return {
    value: rawValue || 'default',
    label: (rawValue || 'Status').replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    badgeBorder: 'border-slate-200',
    dotColor: 'bg-slate-400',
  };
}

export function createStatusHistoryItem(
  fromStatus: string | undefined,
  toStatus: string,
  updatedBy: string = 'Studio Admin',
  notes?: string
): StatusHistoryItem {
  return {
    id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    fromStatus: fromStatus || undefined,
    toStatus,
    timestamp: new Date().toISOString(),
    updatedBy: updatedBy || 'Studio Admin',
    notes,
  };
}
