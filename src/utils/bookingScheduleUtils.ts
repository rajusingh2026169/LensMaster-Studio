import { Booking, BookingScheduleDates, BookingServiceItem, PaymentMethod } from '../types';
import { roundCurrency } from './paymentUtils';

export const SERVICE_PRESETS = [
  'Photography',
  'Videography',
  'Cinematic Video',
  'Candid Photography',
  'Pre-Wedding Shoot',
  'Drone Photography',
  'Album',
  'Photo Frames',
  'Other Custom Services',
] as const;

export const PAYMENT_MODE_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export const GST_RATE_PRESETS = [0, 5, 12, 18, 28];

export type ScheduleDateKey = keyof BookingScheduleDates;

export interface ScheduleDateFieldMeta {
  key: ScheduleDateKey;
  label: string;
  group: 'Booking & Event' | 'Shooting & Editing' | 'Deliveries';
  required?: boolean;
  helper?: string;
}

export const SCHEDULE_DATE_FIELDS: ScheduleDateFieldMeta[] = [
  {
    key: 'bookingDate',
    label: 'Booking Date',
    group: 'Booking & Event',
    required: true,
    helper: 'Defaults to today. Does not change Event Date.',
  },
  {
    key: 'eventDate',
    label: 'Event Date',
    group: 'Booking & Event',
    helper: 'Main event start date (independent of Booking Date).',
  },
  {
    key: 'eventEndDate',
    label: 'Event End Date',
    group: 'Booking & Event',
    helper: 'Optional for multi-day events.',
  },
  {
    key: 'shootingStartDate',
    label: 'Shooting Start Date',
    group: 'Shooting & Editing',
  },
  {
    key: 'shootingEndDate',
    label: 'Shooting End Date',
    group: 'Shooting & Editing',
  },
  {
    key: 'editingStartDate',
    label: 'Editing Start Date',
    group: 'Shooting & Editing',
  },
  {
    key: 'firstPreviewDeliveryDate',
    label: 'First Preview Delivery Date',
    group: 'Deliveries',
  },
  {
    key: 'finalPhotoDeliveryDate',
    label: 'Final Photo Delivery Date',
    group: 'Deliveries',
  },
  {
    key: 'finalVideoDeliveryDate',
    label: 'Final Video Delivery Date',
    group: 'Deliveries',
  },
  {
    key: 'albumSubmissionDate',
    label: 'Album Submission Date',
    group: 'Deliveries',
  },
  {
    key: 'albumDeliveryDate',
    label: 'Album Delivery Date',
    group: 'Deliveries',
  },
  {
    key: 'finalProjectDeliveryDate',
    label: 'Final Project Delivery Date',
    group: 'Deliveries',
    helper: 'Final overall handover date.',
  },
];

export function getTodayIsoDate(): string {
  return new Date().toISOString().split('T')[0];
}

export function getEmptyScheduleDates(defaultBookingDate?: string): Required<BookingScheduleDates> {
  return {
    bookingDate: defaultBookingDate || getTodayIsoDate(),
    eventDate: '',
    eventEndDate: '',
    shootingStartDate: '',
    shootingEndDate: '',
    editingStartDate: '',
    firstPreviewDeliveryDate: '',
    finalPhotoDeliveryDate: '',
    finalVideoDeliveryDate: '',
    albumSubmissionDate: '',
    albumDeliveryDate: '',
    finalProjectDeliveryDate: '',
  };
}

export function extractBookingScheduleDates(booking: Booking): Required<BookingScheduleDates> {
  const s = booking.scheduleDates || {};
  const req = booking.requirements;
  return {
    bookingDate: s.bookingDate || booking.bookingDate || '',
    eventDate: s.eventDate || booking.eventDate || req?.eventDate || '',
    eventEndDate: s.eventEndDate || booking.eventEndDate || req?.eventEndDate || '',
    shootingStartDate: s.shootingStartDate || '',
    shootingEndDate: s.shootingEndDate || '',
    editingStartDate: s.editingStartDate || '',
    firstPreviewDeliveryDate: s.firstPreviewDeliveryDate || '',
    finalPhotoDeliveryDate: s.finalPhotoDeliveryDate || '',
    finalVideoDeliveryDate: s.finalVideoDeliveryDate || '',
    albumSubmissionDate: s.albumSubmissionDate || '',
    albumDeliveryDate: s.albumDeliveryDate || '',
    finalProjectDeliveryDate:
      s.finalProjectDeliveryDate || booking.deliveryDate || req?.requiredDeliveryDate || '',
  };
}

export function buildPersistableScheduleDates(
  dates: Required<BookingScheduleDates>
): BookingScheduleDates {
  const out: BookingScheduleDates = {};
  (Object.keys(dates) as ScheduleDateKey[]).forEach((key) => {
    const val = (dates[key] || '').trim();
    if (val) {
      out[key] = val;
    }
  });
  return out;
}

export function resolveScheduleDateChange(
  key: ScheduleDateKey,
  nextValue: string,
  savedSnapshot: Partial<Record<ScheduleDateKey, string>>,
  allowClearKeys: Partial<Record<ScheduleDateKey, boolean>>
): { value: string; blocked: boolean } {
  const trimmedNext = (nextValue || '').trim();
  const originalSaved = (savedSnapshot[key] || '').trim();
  if (!trimmedNext && originalSaved && !allowClearKeys[key]) {
    return { value: originalSaved, blocked: true };
  }
  return { value: trimmedNext, blocked: false };
}

export function getPrimaryEventDate(booking: Booking): string {
  return (
    booking.scheduleDates?.eventDate ||
    booking.eventDate ||
    booking.requirements?.eventDate ||
    booking.bookingDate ||
    ''
  );
}

export function getPrimaryDeliveryDate(booking: Booking): string {
  return (
    booking.scheduleDates?.finalProjectDeliveryDate ||
    booking.deliveryDate ||
    booking.requirements?.requiredDeliveryDate ||
    ''
  );
}

export function computeServicesSubtotal(services: BookingServiceItem[]): number {
  return roundCurrency(
    services.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const price = Math.max(0, Number(item.price) || 0);
      return sum + qty * price;
    }, 0)
  );
}

export function sanitizeServiceItems(services: BookingServiceItem[]): BookingServiceItem[] {
  return services
    .filter((item) => item.serviceName.trim().length > 0)
    .map((item) => ({
      id: item.id,
      serviceName: item.serviceName.trim(),
      quantity: Math.max(1, Number(item.quantity) || 1),
      price: Math.max(0, roundCurrency(Number(item.price) || 0)),
      ...(item.workStartDate?.trim() ? { workStartDate: item.workStartDate.trim() } : {}),
      ...(item.expectedCompletionDate?.trim()
        ? { expectedCompletionDate: item.expectedCompletionDate.trim() }
        : {}),
      ...(item.deliveryDate?.trim() ? { deliveryDate: item.deliveryDate.trim() } : {}),
      ...(item.workNotes?.trim() ? { workNotes: item.workNotes.trim() } : {}),
    }));
}

export function createEmptyServiceItem(): BookingServiceItem {
  return {
    id: `svc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    serviceName: 'Photography',
    quantity: 1,
    price: 0,
    workStartDate: '',
    expectedCompletionDate: '',
    deliveryDate: '',
    workNotes: '',
  };
}

export interface BookingPricingSummary {
  baseAmount: number;
  discountAmount: number;
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  finalTotal: number;
  advancePaid: number;
  remainingDue: number;
}

export function computeBookingPricingSummary(
  baseAmountInput: number,
  discountInput: number,
  gstRateInput: number,
  advancePaidInput: number
): BookingPricingSummary {
  const baseAmount = Math.max(0, roundCurrency(Number(baseAmountInput) || 0));
  const rawDiscount = Math.max(0, roundCurrency(Number(discountInput) || 0));
  const discountAmount = Math.min(rawDiscount, baseAmount);
  const taxableAmount = Math.max(0, roundCurrency(baseAmount - discountAmount));
  const gstRate = Math.max(0, Math.min(100, Number(gstRateInput) || 0));
  const gstAmount = gstRate > 0 ? roundCurrency((taxableAmount * gstRate) / 100) : 0;
  const finalTotal = roundCurrency(taxableAmount + gstAmount);
  const advancePaid = Math.max(0, roundCurrency(Number(advancePaidInput) || 0));
  const remainingDue = Math.max(0, roundCurrency(finalTotal - advancePaid));

  return {
    baseAmount,
    discountAmount,
    taxableAmount,
    gstRate,
    gstAmount,
    finalTotal,
    advancePaid,
    remainingDue,
  };
}

export function countPopulatedScheduleDates(schedule?: BookingScheduleDates | null): number {
  if (!schedule) return 0;
  return Object.values(schedule).filter((v) => typeof v === 'string' && v.trim().length > 0).length;
}

export function formatTimeDisplay(
  startTime?: string,
  endTime?: string,
  legacyEventTime?: string
): string {
  const s = (startTime || '').trim();
  const e = (endTime || '').trim();
  if (s && e) return `${s} – ${e}`;
  if (s) return s;
  if (e) return `Until ${e}`;
  return (legacyEventTime || '').trim();
}

import type {
  BookingCustomRequirement,
  BookingCustomerRequirements,
  BookingProgramItem,
  ProgramType,
} from '../types';

export const PROGRAM_TYPES: ProgramType[] = [
  'Wedding',
  'Engagement',
  'Reception',
  'Haldi',
  'Mehndi',
  'Birthday',
  'Anniversary',
  'Pre-Wedding',
  'Maternity',
  'Baby Shoot',
  'Corporate Event',
  'Other',
];

export const PHOTOGRAPHY_REQUIREMENTS = [
  'Traditional Photography',
  'Candid Photography',
  'Pre-Wedding Photography',
  'Drone Photography',
  'Other Photography',
] as const;

export const VIDEOGRAPHY_REQUIREMENTS = [
  'Traditional Videography',
  'Cinematic Video',
  'Full Event Video',
  'Short Highlight Video',
  'Teaser Video',
  'Instagram Reels',
] as const;

export const VIDEO_FORMAT_PRESETS = [
  '4K MP4',
  'Full HD 1080p MP4',
  '4K MOV',
  'Full HD + 4K Highlight',
  'Pen Drive / Hard Disk Copy',
  'Cloud Link (Google Drive)',
] as const;

export const ALBUM_SIZE_PRESETS = ['12×36', '12×30', '12×18', '10×14', '14×40'];

export const CUSTOM_REQUIREMENT_CATEGORIES = [
  'Photography',
  'Videography',
  'Album & Printing',
  'Digital Deliverables',
  'Live / Equipment',
  'Other',
] as const;

export const PROGRAM_SERVICE_OPTIONS = [
  'Traditional Photography',
  'Candid Photography',
  'Traditional Videography',
  'Cinematic Video',
  'Drone Photography',
  'Pre-Wedding Shoot',
  'Instagram Reels',
  'Teaser / Highlight Video',
  'LED Wall',
  'Crane',
  'Live Streaming',
  'Album',
  'Photo Frames',
] as const;

export function createEmptyProgram(defaultType: ProgramType = 'Wedding'): BookingProgramItem {
  return {
    id: `prg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    programType: defaultType,
    programName: '',
    brideName: '',
    groomName: '',
    contactPersonName: '',
    venue: '',
    venueAddress: '',
    programDate: '',
    startTime: '',
    endTime: '',
    services: [],
    customServices: '',
    description: '',
    specialInstructions: '',
  };
}

export function createEmptyCustomRequirement(): BookingCustomRequirement {
  return {
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category: 'Other',
    title: '',
    details: '',
  };
}

export function createEmptyCustomerRequirements(): BookingCustomerRequirements {
  return {
    photographyRequirements: [],
    otherPhotographyNotes: '',
    videographyRequirements: [],
    otherVideographyNotes: '',
    albumRequired: false,
    numberOfAlbums: undefined,
    albumSize: '',
    albumPages: '',
    numberOfSelectedPhotos: undefined,
    photoFrames: '',
    frameSizes: '',
    otherPrintingRequirements: '',
    numberOfEditedPhotos: undefined,
    rawPhotosRequired: false,
    rawFootageRequired: false,
    numberOfReels: undefined,
    videoDuration: '',
    videoFormat: '',
    specialCustomerDemands: '',
    referenceFiles: [],
    customRequirements: [],
  };
}

export function sanitizePrograms(programs: BookingProgramItem[]): BookingProgramItem[] {
  return programs
    .filter(
      (p) =>
        p.programName.trim().length > 0 ||
        p.programDate?.trim() ||
        p.venue?.trim() ||
        (p.services && p.services.length > 0) ||
        p.customServices?.trim() ||
        p.description?.trim()
    )
    .map((p) => ({
      id: p.id,
      programType: (p.programType || 'Other').trim(),
      programName: p.programName.trim() || String(p.programType || 'Program'),
      ...(p.brideName?.trim() ? { brideName: p.brideName.trim() } : {}),
      ...(p.groomName?.trim() ? { groomName: p.groomName.trim() } : {}),
      ...(p.contactPersonName?.trim() ? { contactPersonName: p.contactPersonName.trim() } : {}),
      ...(p.venue?.trim() ? { venue: p.venue.trim() } : {}),
      ...(p.venueAddress?.trim() ? { venueAddress: p.venueAddress.trim() } : {}),
      ...(p.programDate?.trim() ? { programDate: p.programDate.trim() } : {}),
      ...(p.startTime?.trim() ? { startTime: p.startTime.trim() } : {}),
      ...(p.endTime?.trim() ? { endTime: p.endTime.trim() } : {}),
      services: Array.isArray(p.services) ? p.services.filter(Boolean) : [],
      ...(p.customServices?.trim() ? { customServices: p.customServices.trim() } : {}),
      ...(p.description?.trim() ? { description: p.description.trim() } : {}),
      ...(p.specialInstructions?.trim()
        ? { specialInstructions: p.specialInstructions.trim() }
        : {}),
    }));
}

export function sanitizeCustomerRequirements(
  req: BookingCustomerRequirements
): BookingCustomerRequirements {
  const cleanCustom = (req.customRequirements || [])
    .filter((c) => c.title.trim().length > 0 || (c.details || '').trim().length > 0)
    .map((c) => ({
      id: c.id,
      ...(c.category?.trim() ? { category: c.category.trim() } : {}),
      title: c.title.trim() || 'Custom Requirement',
      ...(c.details?.trim() ? { details: c.details.trim() } : {}),
    }));

  const parseOptionalNumber = (val?: number): number | undefined => {
    if (val === undefined || val === null || Number.isNaN(Number(val))) return undefined;
    const n = Number(val);
    return n >= 0 ? n : undefined;
  };

  return {
    photographyRequirements: Array.from(
      new Set((req.photographyRequirements || []).filter(Boolean))
    ),
    ...(req.otherPhotographyNotes?.trim()
      ? { otherPhotographyNotes: req.otherPhotographyNotes.trim() }
      : {}),
    videographyRequirements: Array.from(
      new Set((req.videographyRequirements || []).filter(Boolean))
    ),
    ...(req.otherVideographyNotes?.trim()
      ? { otherVideographyNotes: req.otherVideographyNotes.trim() }
      : {}),
    albumRequired: Boolean(req.albumRequired),
    ...(parseOptionalNumber(req.numberOfAlbums) !== undefined
      ? { numberOfAlbums: parseOptionalNumber(req.numberOfAlbums) }
      : {}),
    ...(req.albumSize?.trim() ? { albumSize: req.albumSize.trim() } : {}),
    ...(req.albumPages?.trim() ? { albumPages: req.albumPages.trim() } : {}),
    ...(parseOptionalNumber(req.numberOfSelectedPhotos) !== undefined
      ? { numberOfSelectedPhotos: parseOptionalNumber(req.numberOfSelectedPhotos) }
      : {}),
    ...(req.photoFrames?.trim() ? { photoFrames: req.photoFrames.trim() } : {}),
    ...(req.frameSizes?.trim() ? { frameSizes: req.frameSizes.trim() } : {}),
    ...(req.otherPrintingRequirements?.trim()
      ? { otherPrintingRequirements: req.otherPrintingRequirements.trim() }
      : {}),
    ...(parseOptionalNumber(req.numberOfEditedPhotos) !== undefined
      ? { numberOfEditedPhotos: parseOptionalNumber(req.numberOfEditedPhotos) }
      : {}),
    rawPhotosRequired: Boolean(req.rawPhotosRequired),
    rawFootageRequired: Boolean(req.rawFootageRequired),
    ...(parseOptionalNumber(req.numberOfReels) !== undefined
      ? { numberOfReels: parseOptionalNumber(req.numberOfReels) }
      : {}),
    ...(req.videoDuration?.trim() ? { videoDuration: req.videoDuration.trim() } : {}),
    ...(req.videoFormat?.trim() ? { videoFormat: req.videoFormat.trim() } : {}),
    ...(req.specialCustomerDemands?.trim()
      ? { specialCustomerDemands: req.specialCustomerDemands.trim() }
      : {}),
    referenceFiles: Array.isArray(req.referenceFiles) ? req.referenceFiles : [],
    customRequirements: cleanCustom,
  };
}

export function getProgramServicesList(program: BookingProgramItem): string[] {
  const base = Array.isArray(program.services) ? program.services.filter(Boolean) : [];
  const custom = (program.customServices || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([...base, ...custom]));
}

export function hasDetailedRequirementsData(
  req?: BookingCustomerRequirements | null
): boolean {
  if (!req) return false;
  return Boolean(
    (req.photographyRequirements && req.photographyRequirements.length > 0) ||
      req.otherPhotographyNotes?.trim() ||
      (req.videographyRequirements && req.videographyRequirements.length > 0) ||
      req.otherVideographyNotes?.trim() ||
      req.albumRequired ||
      req.numberOfAlbums ||
      req.albumSize?.trim() ||
      req.albumPages?.trim() ||
      req.numberOfSelectedPhotos ||
      req.photoFrames?.trim() ||
      req.frameSizes?.trim() ||
      req.otherPrintingRequirements?.trim() ||
      req.numberOfEditedPhotos ||
      req.rawPhotosRequired ||
      req.rawFootageRequired ||
      req.numberOfReels ||
      req.videoDuration?.trim() ||
      req.videoFormat?.trim() ||
      req.specialCustomerDemands?.trim() ||
      (req.referenceFiles && req.referenceFiles.length > 0) ||
      (req.customRequirements && req.customRequirements.length > 0)
  );
}

