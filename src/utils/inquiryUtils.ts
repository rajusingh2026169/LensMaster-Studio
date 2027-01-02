import { Booking, Inquiry, InquirySource, InquiryStatus, PublicCatalogPackage, PublicCatalogService } from '../types';

export const DYNAMIC_SERVICE_CATEGORIES = [
  { id: 'wedding', label: 'Wedding Photography', shortLabel: 'Wedding', keywords: ['wedding', 'bridal', 'groom', 'shaadi', 'candid', 'cinematic', 'traditional', 'drone'] },
  { id: 'pre_wedding', label: 'Pre-Wedding', shortLabel: 'Pre-Wedding', keywords: ['pre-wedding', 'pre wedding', 'prewedding', 'couple', 'teaser', 'outdoor'] },
  { id: 'engagement', label: 'Engagement / Ring Ceremony', shortLabel: 'Engagement', keywords: ['engagement', 'ring', 'roka', 'sagai', 'ceremony'] },
  { id: 'birthday', label: 'Birthday', shortLabel: 'Birthday', keywords: ['birthday', 'party', 'cake', 'celebration', 'bday'] },
  { id: 'baby_shoot', label: 'Baby Shoot', shortLabel: 'Baby Shoot', keywords: ['baby', 'newborn', 'kids', 'toddler', 'first year'] },
  { id: 'maternity_shoot', label: 'Maternity Shoot', shortLabel: 'Maternity', keywords: ['maternity', 'pregnancy', 'baby shower', 'godh'] },
  { id: 'other_photography', label: 'Other Photography', shortLabel: 'Other Shoot', keywords: ['corporate', 'event', 'passport', 'portrait', 'product', 'fashion', 'anniversary', 'haldi', 'mehendi', 'reception'] },
  { id: 'printing_gifts', label: 'Printing & Gifts', shortLabel: 'Printing & Gifts', keywords: ['print', 'printing', 'mug', 'frame', 'album', 'flex', 'banner', 'card', 'gift', 't-shirt', 'acrylic', 'photobook', 'canvera', 'sticker'] },
  { id: 'custom', label: 'Custom Requirements', shortLabel: 'Custom', keywords: [] },
] as const;

export type DynamicServiceCategoryId = (typeof DYNAMIC_SERVICE_CATEGORIES)[number]['id'];

export type CanonicalInquiryStatus =
  | 'new'
  | 'viewed'
  | 'contact_later'
  | 'contacted'
  | 'quotation_sent'
  | 'negotiation'
  | 'confirmed'
  | 'not_interested';

export const INQUIRY_STATUS_META: Record<
  CanonicalInquiryStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  new: { label: 'New', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
  viewed: { label: 'Viewed', bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', dot: 'bg-slate-500' },
  contact_later: { label: 'Contact Later', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
  contacted: { label: 'Contacted', bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200', dot: 'bg-sky-500' },
  quotation_sent: { label: 'Quotation Sent', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-500' },
  negotiation: { label: 'Negotiation', bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200', dot: 'bg-violet-500' },
  confirmed: { label: 'Confirmed', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
  not_interested: { label: 'Not Interested', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-500' },
};

export const INQUIRY_STATUS_OPTIONS: { value: CanonicalInquiryStatus; label: string }[] = (
  Object.keys(INQUIRY_STATUS_META) as CanonicalInquiryStatus[]
).map((key) => ({ value: key, label: INQUIRY_STATUS_META[key].label }));

export function normalizeInquiryStatus(status?: InquiryStatus | string | null): CanonicalInquiryStatus {
  switch ((status || '').toLowerCase()) {
    case 'new':
    case 'new_inquiry':
      return 'new';
    case 'viewed':
      return 'viewed';
    case 'contact_later':
    case 'follow_up':
      return 'contact_later';
    case 'contacted':
      return 'contacted';
    case 'quotation_sent':
      return 'quotation_sent';
    case 'negotiation':
      return 'negotiation';
    case 'confirmed':
      return 'confirmed';
    case 'not_interested':
    case 'cancelled':
      return 'not_interested';
    default:
      return 'new';
  }
}

export type TrackableSource = 'qr' | 'instagram' | 'whatsapp' | 'facebook' | 'website';

export const TRACKABLE_SOURCES: { id: TrackableSource; label: string; description: string; color: string }[] = [
  { id: 'qr', label: 'QR Code', description: 'In-studio standee, album sticker & printed poster', color: '#0f172a' },
  { id: 'instagram', label: 'Instagram', description: 'Bio link, story sticker & reels CTA', color: '#db2777' },
  { id: 'whatsapp', label: 'WhatsApp', description: 'Broadcast message, status & quick reply link', color: '#16a34a' },
  { id: 'facebook', label: 'Facebook', description: 'Page button, ads & event posts', color: '#2563eb' },
  { id: 'website', label: 'Website', description: 'Website header, portfolio & contact page', color: '#4f46e5' },
];

export function normalizeInquirySource(source?: InquirySource | string | null): string {
  const s = (source || '').trim().toLowerCase();
  if (s === 'qr' || s === 'qr_code' || s === 'qr code') return 'qr';
  if (s === 'instagram' || s === 'ig') return 'instagram';
  if (s === 'whatsapp' || s === 'wa') return 'whatsapp';
  if (s === 'facebook' || s === 'fb') return 'facebook';
  if (s === 'website' || s === 'web') return 'website';
  if (s === 'walk_in' || s === 'walk-in' || s === 'walkin') return 'walk_in';
  if (s === 'phone' || s === 'call') return 'phone';
  if (s === 'reference' || s === 'referral') return 'reference';
  return 'direct';
}

export function getSourceLabel(source?: InquirySource | string | null): string {
  const normalized = normalizeInquirySource(source);
  const map: Record<string, string> = {
    qr: 'QR Code',
    instagram: 'Instagram',
    whatsapp: 'WhatsApp',
    facebook: 'Facebook',
    website: 'Website',
    walk_in: 'Walk-in',
    phone: 'Phone Call',
    reference: 'Reference',
    direct: 'Direct Link',
  };
  return map[normalized] || 'Direct Link';
}

export function parsePublicInquiryRoute(
  search: string,
  pathname: string,
  hash: string = ''
): { studioId: string; source: TrackableSource | 'direct' } | null {
  try {
    const validSources: TrackableSource[] = ['qr', 'instagram', 'whatsapp', 'facebook', 'website'];
    const resolveSource = (raw: string): TrackableSource | 'direct' => {
      const normalized = normalizeInquirySource(raw);
      return validSources.includes(normalized as TrackableSource)
        ? (normalized as TrackableSource)
        : 'direct';
    };

    const params = new URLSearchParams(search || '');
    const queryStudioId = (params.get('inquiry') || params.get('studio') || '').trim();
    const rawSource = (params.get('src') || params.get('source') || '').trim().toLowerCase();

    if (queryStudioId && /^[a-zA-Z0-9_-]{3,128}$/.test(queryStudioId)) {
      return { studioId: queryStudioId, source: resolveSource(rawSource) };
    }

    const match = (pathname || '').match(/^\/inquiry\/([a-zA-Z0-9_-]{3,128})\/?$/);
    if (match && match[1]) {
      return { studioId: match[1], source: resolveSource(rawSource) };
    }

    if (hash) {
      const cleanHash = hash.replace(/^#/, '');
      const hashPathMatch = cleanHash.match(/^\/?inquiry\/([a-zA-Z0-9_-]{3,128})(?:\/|\?|$)/);
      const hashQueryIndex = cleanHash.indexOf('?');
      const hashParams = hashQueryIndex >= 0 ? new URLSearchParams(cleanHash.slice(hashQueryIndex + 1)) : new URLSearchParams(cleanHash.replace(/^\//, ''));
      const hashSource = resolveSource((hashParams.get('src') || hashParams.get('source') || rawSource || '').trim().toLowerCase());

      if (hashPathMatch && hashPathMatch[1]) {
        return { studioId: hashPathMatch[1], source: hashSource };
      }

      const hashStudioId = (hashParams.get('inquiry') || hashParams.get('studio') || '').trim();
      if (hashStudioId && /^[a-zA-Z0-9_-]{3,128}$/.test(hashStudioId)) {
        return { studioId: hashStudioId, source: hashSource };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function buildPublicInquiryUrl(origin: string, studioId: string, source?: TrackableSource): string {
  const safeOrigin = (origin || 'https://lensmaster.studio').trim().replace(/\/+$/, '');
  const base = `${safeOrigin}/?inquiry=${encodeURIComponent((studioId || '').trim())}`;
  return source ? `${base}&src=${encodeURIComponent(source)}` : base;
}

export function generateInquiryNumber(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INQ-${y}${m}${d}-${rand}`;
}

export function cleanPhoneDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

export function validateMobileNumber(value: string): { valid: boolean; digits: string; error?: string } {
  const digits = cleanPhoneDigits(value);
  if (!digits) {
    return { valid: false, digits: '', error: 'Mobile number is required.' };
  }
  if (digits.length < 10 || digits.length > 15) {
    return { valid: false, digits, error: 'Enter a valid 10-digit mobile number.' };
  }
  return { valid: true, digits };
}

export function buildSubmissionFingerprint(studioId: string, mobile: string, eventType: string, eventDate: string): string {
  const cleanMobile = cleanPhoneDigits(mobile).slice(-10);
  return `${studioId}|${cleanMobile}|${(eventType || '').trim().toLowerCase()}|${(eventDate || '').trim()}`;
}

export function classifyFollowUp(
  inquiry: Pick<Inquiry, 'followUpDate' | 'status'>,
  todayStr: string = new Date().toISOString().split('T')[0]
): 'overdue' | 'today' | 'upcoming' | 'none' {
  const canonical = normalizeInquiryStatus(inquiry.status);
  if (canonical === 'confirmed' || canonical === 'not_interested') return 'none';
  if (!inquiry.followUpDate) return 'none';
  const datePart = inquiry.followUpDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return 'none';
  if (datePart < todayStr) return 'overdue';
  if (datePart === todayStr) return 'today';
  return 'upcoming';
}

export function matchPackagesToCategory(
  categoryLabel: string,
  packages: PublicCatalogPackage[]
): PublicCatalogPackage[] {
  if (!categoryLabel || categoryLabel === 'Custom Requirements') return [];
  const catMeta = DYNAMIC_SERVICE_CATEGORIES.find((c) => c.label === categoryLabel);
  if (!catMeta || catMeta.keywords.length === 0) return packages;

  const matched = packages.filter((pkg) => {
    const haystack = [
      pkg.packageName,
      pkg.description,
      ...(pkg.includedServices || []).map((s) => s.serviceName),
    ]
      .join(' ')
      .toLowerCase();
    return catMeta.keywords.some((kw) => haystack.includes(kw));
  });

  // Never drop available studio packages if keyword naming is custom (e.g. "Royal Gold") — show all with best matches first
  return matched.length > 0 ? matched : packages;
}

export function matchServicesToCategory(
  categoryLabel: string,
  services: PublicCatalogService[]
): PublicCatalogService[] {
  if (!categoryLabel || categoryLabel === 'Custom Requirements') return services;
  const catMeta = DYNAMIC_SERVICE_CATEGORIES.find((c) => c.label === categoryLabel);
  if (!catMeta || catMeta.keywords.length === 0) return services;

  const matched = services.filter((srv) => {
    const haystack = `${srv.name} ${srv.categoryName} ${srv.shortDescription || ''}`.toLowerCase();
    return catMeta.keywords.some((kw) => haystack.includes(kw));
  });
  return matched.length > 0 ? matched : services;
}

export interface InquiryAnalyticsSummary {
  total: number;
  confirmed: number;
  conversionRate: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  bySource: { name: string; key: string; count: number; confirmed: number }[];
  byCategory: { name: string; count: number }[];
  byPackage: { name: string; count: number }[];
  monthlyTrends: { month: string; inquiries: number; confirmed: number }[];
}

export function computeInquiryAnalytics(
  inquiries: Inquiry[],
  bookings: Booking[] = [],
  todayStr: string = new Date().toISOString().split('T')[0]
): InquiryAnalyticsSummary {
  const sourceMap = new Map<string, { name: string; key: string; count: number; confirmed: number }>();
  const categoryMap = new Map<string, number>();
  const packageMap = new Map<string, number>();
  const monthMap = new Map<string, { month: string; inquiries: number; confirmed: number; sortKey: string }>();

  const bookingInquiryIds = new Set(
    inquiries
      .filter((inq) => Boolean(inq.convertedBookingId) || normalizeInquiryStatus(inq.status) === 'confirmed')
      .map((inq) => inq.id)
  );
  // Also count matching bookings linked via notes if needed
  bookings.forEach((b) => {
    const found = inquiries.find((i) => i.convertedBookingId === b.id);
    if (found) bookingInquiryIds.add(found.id);
  });

  let pendingFollowUps = 0;
  let overdueFollowUps = 0;

  inquiries.forEach((inq) => {
    const canonical = normalizeInquiryStatus(inq.status);
    const isConfirmed = bookingInquiryIds.has(inq.id) || canonical === 'confirmed';

    const fuClass = classifyFollowUp(inq, todayStr);
    if (fuClass === 'overdue') {
      pendingFollowUps += 1;
      overdueFollowUps += 1;
    } else if (fuClass === 'today' || fuClass === 'upcoming') {
      pendingFollowUps += 1;
    }

    // Source breakdown
    const srcKey = normalizeInquirySource(inq.source);
    const srcEntry = sourceMap.get(srcKey) || { name: getSourceLabel(srcKey), key: srcKey, count: 0, confirmed: 0 };
    srcEntry.count += 1;
    if (isConfirmed) srcEntry.confirmed += 1;
    sourceMap.set(srcKey, srcEntry);

    // Category breakdown
    const cat = (inq.eventCategory || inq.eventType || 'Other Photography').trim();
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);

    // Package interest
    const pkgName = (inq.selectedPackageName || (inq.customRequirement ? 'Custom Requirement' : 'No Package Selected')).trim();
    packageMap.set(pkgName, (packageMap.get(pkgName) || 0) + 1);

    // Monthly trend
    const dateStr = inq.inquiryDate || inq.createdAt || '';
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const entry = monthMap.get(sortKey) || { month: label, inquiries: 0, confirmed: 0, sortKey };
      entry.inquiries += 1;
      if (isConfirmed) entry.confirmed += 1;
      monthMap.set(sortKey, entry);
    }
  });

  const total = inquiries.length;
  const confirmed = bookingInquiryIds.size;

  return {
    total,
    confirmed,
    conversionRate: total > 0 ? Math.round((confirmed / total) * 1000) / 10 : 0,
    pendingFollowUps,
    overdueFollowUps,
    bySource: Array.from(sourceMap.values()).sort((a, b) => b.count - a.count),
    byCategory: Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    byPackage: Array.from(packageMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    monthlyTrends: Array.from(monthMap.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .slice(-12)
      .map(({ month, inquiries: inqCount, confirmed: confCount }) => ({ month, inquiries: inqCount, confirmed: confCount })),
  };
}

export function buildWhatsAppChatUrl(phone: string, message: string): string {
  const digits = cleanPhoneDigits(phone);
  const encoded = encodeURIComponent(message);
  if (digits.length >= 10) {
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://api.whatsapp.com/send?phone=${normalized}&text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
}
