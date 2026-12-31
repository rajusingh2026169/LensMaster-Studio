import React, { useMemo, useState } from 'react';
import {
  Printer,
  MessageSquare,
  Search,
  Plus,
  X,
  Edit3,
  Trash2,
  ArrowLeft,
  Check,
  Send,
  Eye,
  FileText,
  Clock,
  Calendar,
  MapPin,
  Phone,
  Mail,
  QrCode,
  BarChart3,
  Bell,
  BellOff,
  AlertCircle,
  CheckCircle2,
  Briefcase,
  StickyNote,
  History,
  Image as ImageIcon,
  Filter,
} from 'lucide-react';
import {
  Booking,
  Customer,
  Inquiry,
  InquirySource,
  InquiryStatus,
  ServiceCategory,
  StudioPackage,
  StudioService,
} from '../types';
import { dbInquiries, dbPublicCatalog } from '../services/dbService';
import { printElement } from '../utils/printPdfUtils';
import {
  buildWhatsAppChatUrl,
  classifyFollowUp,
  cleanPhoneDigits,
  DYNAMIC_SERVICE_CATEGORIES,
  generateInquiryNumber,
  getSourceLabel,
  INQUIRY_STATUS_META,
  INQUIRY_STATUS_OPTIONS,
  normalizeInquirySource,
  normalizeInquiryStatus,
} from '../utils/inquiryUtils';
import QrInquirySharePanel from './QrInquirySharePanel';
import InquiryAnalyticsPanel from './InquiryAnalyticsPanel';

interface InquiriesProps {
  inquiries: Inquiry[];
  bookings?: Booking[];
  customers?: Customer[];
  services?: StudioService[];
  categories?: ServiceCategory[];
  packages?: StudioPackage[];
  studioId?: string;
  studioProfile?: any;
  currentUserLabel?: string;
  onCreateQuotationFromInquiry: (inquiry: Inquiry) => void;
  onBookingConverted?: (bookingId: string) => void;
}

const SOURCE_OPTIONS: { key: InquirySource; label: string }[] = [
  { key: 'walk_in', label: 'Walk-in' },
  { key: 'qr', label: 'QR Code' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'website', label: 'Website' },
  { key: 'phone', label: 'Phone Call' },
  { key: 'reference', label: 'Reference' },
];

const POPULAR_SERVICES: string[] = [
  'Candid Photography',
  'Traditional Photography',
  'Cinematic Videography',
  'Traditional Videography',
  'Drone Aerial Shoot',
  'Pre-Wedding Shoot',
  'LED Video Wall (8x12)',
  'Live 4K Streaming',
  'Custom Photo Album (Canvera)',
  'Photo Album Designing',
  'Jimmy Jib / Crane Operator',
  'Reels & Teaser Editing',
  'Printing & Gifts',
];

type MainTab = 'all' | 'follow_ups' | 'qr' | 'analytics';
type SortOption = 'newest' | 'oldest' | 'event_date' | 'budget_desc' | 'follow_up';

export default function Inquiries({
  inquiries,
  bookings = [],
  customers = [],
  services = [],
  categories = [],
  packages = [],
  studioId = '',
  studioProfile,
  currentUserLabel = 'Studio Admin',
  onCreateQuotationFromInquiry,
  onBookingConverted,
}: InquiriesProps) {
  const [activeTab, setActiveTab] = useState<MainTab>('all');
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [editingInquiryId, setEditingInquiryId] = useState<string | null>(null);
  const [selectedForPrint, setSelectedForPrint] = useState<Inquiry | null>(null);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(null);

  // Filters & Sorting
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showFilters, setShowFilters] = useState(false);

  // Catalog Sync State
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    try {
      return studioId ? localStorage.getItem(`lensmaster_catalog_sync_${studioId}`) : null;
    } catch {
      return null;
    }
  });

  // Browser notification state (honest permission handling)
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Internal Note & Follow-up form inside Detail Modal
  const [newNoteText, setNewNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('');
  const [fuChannel, setFuChannel] = useState<'call' | 'whatsapp' | 'email' | 'visit' | 'other'>('call');
  const [fuNotes, setFuNotes] = useState('');
  const [savingFu, setSavingFu] = useState(false);

  // Explicit Convert-to-Booking Confirmation Modal State
  const [bookingModalInquiry, setBookingModalInquiry] = useState<Inquiry | null>(null);
  const [convertAmount, setConvertAmount] = useState('');
  const [convertAdvance, setConvertAdvance] = useState('');
  const [convertDeliveryDate, setConvertDeliveryDate] = useState('');
  const [convertingBooking, setConvertingBooking] = useState(false);

  // Add/Edit Manual Form State
  const [formState, setFormState] = useState({
    inquiryNumber: '',
    inquiryDate: new Date().toISOString().split('T')[0],
    customerName: '',
    mobileNumber: '',
    whatsappNumber: '',
    email: '',
    address: '',
    eventType: 'Wedding Photography',
    eventDate: '',
    venue: '',
    budget: '',
    interestedServices: [] as string[],
    notes: '',
    followUpDate: '',
    source: 'walk_in' as InquirySource,
    status: 'new' as InquiryStatus,
  });

  const [notification, setNotification] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const studioName = studioProfile?.businessName || studioProfile?.studioName || 'Lens Master Studio';

  // Always read fresh live inquiry object from snapshot array
  const selectedInquiry = useMemo(
    () => (selectedInquiryId ? inquiries.find((i) => i.id === selectedInquiryId) || null : null),
    [inquiries, selectedInquiryId]
  );

  // 7 KPI Counts
  const kpis = useMemo(() => {
    const counts = {
      total: inquiries.length,
      newCount: 0,
      pendingFollowUps: 0,
      overdueFollowUps: 0,
      contacted: 0,
      quotationsSent: 0,
      confirmed: 0,
      notInterested: 0,
    };
    inquiries.forEach((inq) => {
      const s = normalizeInquiryStatus(inq.status);
      if (s === 'new') counts.newCount += 1;
      if (s === 'contacted') counts.contacted += 1;
      if (s === 'quotation_sent') counts.quotationsSent += 1;
      if (s === 'confirmed') counts.confirmed += 1;
      if (s === 'not_interested') counts.notInterested += 1;

      const fu = classifyFollowUp(inq, todayStr);
      if (fu === 'overdue') {
        counts.pendingFollowUps += 1;
        counts.overdueFollowUps += 1;
      } else if (fu === 'today' || fu === 'upcoming' || s === 'contact_later') {
        counts.pendingFollowUps += 1;
      }
    });
    return counts;
  }, [inquiries, todayStr]);

  // Filtered & Sorted Inquiries
  const filteredInquiries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = inquiries.filter((inq) => {
      if (statusFilter !== 'all' && normalizeInquiryStatus(inq.status) !== statusFilter) return false;
      if (sourceFilter !== 'all' && normalizeInquirySource(inq.source) !== sourceFilter) return false;
      const inqDate = (inq.inquiryDate || inq.createdAt || '').slice(0, 10);
      if (dateFrom && inqDate && inqDate < dateFrom) return false;
      if (dateTo && inqDate && inqDate > dateTo) return false;
      if (!q) return true;
      return (
        (inq.customerName || '').toLowerCase().includes(q) ||
        (inq.mobileNumber || '').toLowerCase().includes(q) ||
        (inq.inquiryNumber || '').toLowerCase().includes(q) ||
        (inq.email || '').toLowerCase().includes(q) ||
        (inq.venue || '').toLowerCase().includes(q) ||
        (inq.address || '').toLowerCase().includes(q) ||
        (inq.eventType || '').toLowerCase().includes(q) ||
        (inq.selectedPackageName || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return (a.createdAt || '').localeCompare(b.createdAt || '');
      if (sortBy === 'event_date') return (a.eventDate || '9999-99-99').localeCompare(b.eventDate || '9999-99-99');
      if (sortBy === 'budget_desc') return Number(b.budget || b.selectedPackagePrice || 0) - Number(a.budget || a.selectedPackagePrice || 0);
      if (sortBy === 'follow_up') return (a.followUpDate || '9999-99-99').localeCompare(b.followUpDate || '9999-99-99');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [inquiries, searchTerm, statusFilter, sourceFilter, dateFrom, dateTo, sortBy]);

  // Follow-up Buckets
  const followUpBuckets = useMemo(() => {
    const overdue: Inquiry[] = [];
    const today: Inquiry[] = [];
    const upcoming: Inquiry[] = [];
    inquiries.forEach((inq) => {
      const cls = classifyFollowUp(inq, todayStr);
      if (cls === 'overdue') overdue.push(inq);
      else if (cls === 'today') today.push(inq);
      else if (cls === 'upcoming') upcoming.push(inq);
    });
    const byDate = (a: Inquiry, b: Inquiry) => (a.followUpDate || '').localeCompare(b.followUpDate || '');
    return {
      overdue: overdue.sort(byDate),
      today: today.sort(byDate),
      upcoming: upcoming.sort(byDate),
    };
  }, [inquiries, todayStr]);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      showToast('Browser notifications are not supported on this device.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        showToast('Desktop alerts enabled for new client inquiries.');
      } else if (result === 'denied') {
        showToast('Notifications blocked by browser settings. In-app alerts remain active.');
      }
    } catch {
      showToast('Could not enable browser notifications.');
    }
  };

  const handleSyncCatalog = async () => {
    if (!studioId || studioId === 'admin') {
      showToast('Missing active studio ID.');
      return;
    }
    setSyncingCatalog(true);
    try {
      await dbPublicCatalog.sync(studioId, studioProfile, categories, services, packages);
      const now = new Date().toISOString();
      setLastSyncedAt(now);
      try {
        localStorage.setItem(`lensmaster_catalog_sync_${studioId}`, now);
      } catch {
        // ignore storage errors
      }
      showToast('Public inquiry catalog synced with your latest services & packages!');
    } catch (err: any) {
      showToast(`Sync failed: ${err?.message || err}`);
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleOpenDetail = (inq: Inquiry) => {
    setSelectedInquiryId(inq.id);
    setFuDate(inq.followUpDate || '');
    setFuTime(inq.followUpTime || '');
    setFuNotes('');
    setNewNoteText('');
    if (normalizeInquiryStatus(inq.status) === 'new') {
      dbInquiries.markViewed(inq.id, currentUserLabel).catch(() => {});
    }
  };

  const handleOpenAdd = () => {
    setEditingInquiryId(null);
    setFormState({
      inquiryNumber: generateInquiryNumber(),
      inquiryDate: new Date().toISOString().split('T')[0],
      customerName: '',
      mobileNumber: '',
      whatsappNumber: '',
      email: '',
      address: '',
      eventType: 'Wedding Photography',
      eventDate: '',
      venue: '',
      budget: '',
      interestedServices: ['Candid Photography', 'Cinematic Videography'],
      notes: '',
      followUpDate: '',
      source: 'walk_in',
      status: 'new',
    });
    setViewMode('form');
  };

  const handleOpenEdit = (inq: Inquiry) => {
    setEditingInquiryId(inq.id);
    setFormState({
      inquiryNumber: inq.inquiryNumber || generateInquiryNumber(),
      inquiryDate: inq.inquiryDate || new Date().toISOString().split('T')[0],
      customerName: inq.customerName || '',
      mobileNumber: inq.mobileNumber || '',
      whatsappNumber: inq.whatsappNumber || inq.mobileNumber || '',
      email: inq.email || '',
      address: inq.address || '',
      eventType: inq.eventType || 'Wedding Photography',
      eventDate: inq.eventDate || '',
      venue: inq.venue || '',
      budget: inq.budget ? String(inq.budget) : '',
      interestedServices: inq.interestedServices || [],
      notes: inq.notes || '',
      followUpDate: inq.followUpDate || '',
      source: inq.source || 'walk_in',
      status: normalizeInquiryStatus(inq.status),
    });
    setSelectedInquiryId(null);
    setViewMode('form');
  };

  const toggleService = (srv: string) => {
    setFormState((prev) => ({
      ...prev,
      interestedServices: prev.interestedServices.includes(srv)
        ? prev.interestedServices.filter((s) => s !== srv)
        : [...prev.interestedServices, srv],
    }));
  };

  const handleSave = async (andCreateQuotation = false) => {
    if (!formState.customerName.trim()) {
      showToast('Please enter Customer Name.');
      return;
    }
    if (!formState.mobileNumber.trim()) {
      showToast('Please enter Mobile Number.');
      return;
    }

    try {
      const payload: Omit<Inquiry, 'id' | 'createdAt' | 'updatedAt'> = {
        inquiryNumber: formState.inquiryNumber || generateInquiryNumber(),
        inquiryDate: formState.inquiryDate,
        customerName: formState.customerName.trim(),
        mobileNumber: formState.mobileNumber.trim(),
        whatsappNumber: (formState.whatsappNumber || formState.mobileNumber).trim(),
        email: formState.email.trim(),
        address: formState.address.trim(),
        eventType: formState.eventType,
        eventCategory: formState.eventType,
        eventDate: formState.eventDate,
        venue: formState.venue.trim(),
        source: formState.source,
        budget: formState.budget ? Number(formState.budget) : 0,
        interestedServices: formState.interestedServices,
        notes: formState.notes.trim(),
        status: formState.status,
        followUpDate: formState.followUpDate,
        followUpNotes: formState.notes.trim(),
      };

      let savedId = editingInquiryId;
      if (editingInquiryId) {
        await dbInquiries.update(editingInquiryId, payload);
        showToast(`Enquiry ${payload.inquiryNumber} updated.`);
      } else {
        savedId = await dbInquiries.add(payload);
        showToast(`Enquiry ${payload.inquiryNumber} created.`);
      }

      if (andCreateQuotation) {
        onCreateQuotationFromInquiry({
          ...payload,
          id: savedId || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        setViewMode('list');
      }
    } catch (err: any) {
      showToast(`Error: ${err?.message || err}`);
    }
  };

  const handleDelete = async (id: string, inqNum: string) => {
    if (!window.confirm(`Delete enquiry ${inqNum}?`)) return;
    try {
      await dbInquiries.delete(id);
      showToast(`Enquiry ${inqNum} deleted.`);
      if (selectedInquiryId === id) setSelectedInquiryId(null);
    } catch (err: any) {
      showToast(`Failed to delete: ${err?.message || err}`);
    }
  };

  const handleStatusChange = async (inquiryId: string, newStatus: string) => {
    try {
      await dbInquiries.updateStatus(inquiryId, newStatus as InquiryStatus, currentUserLabel);
      const label = INQUIRY_STATUS_META[normalizeInquiryStatus(newStatus)]?.label || newStatus;
      showToast(`Status updated to ${label}`);
    } catch (err: any) {
      showToast(`Failed to update status: ${err?.message || err}`);
    }
  };

  const handleWhatsApp = (inq: Inquiry) => {
    const phone = inq.whatsappNumber || inq.mobileNumber || '';
    const amountStr = inq.budget || inq.selectedPackagePrice
      ? `₹${Number(inq.budget || inq.selectedPackagePrice).toLocaleString('en-IN')}`
      : 'TBD';
    const message =
      `📸 *${studioName.toUpperCase()}*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `Hello *${inq.customerName}*,\n` +
      `Thank you for your inquiry regarding *${inq.eventCategory || inq.eventType || 'Photography Shoot'}*!\n\n` +
      `• *Inquiry ID:* ${inq.inquiryNumber}\n` +
      `${inq.selectedPackageName ? `• *Package:* ${inq.selectedPackageName}\n` : ''}` +
      `• *Event Date:* ${inq.eventDate || 'Upcoming'}\n` +
      `• *Venue:* ${inq.venue || inq.address || 'To be confirmed'}\n` +
      `• *Estimated Budget:* ${amountStr}\n\n` +
      `We would love to share availability and a customized quotation with you!`;
    window.open(buildWhatsAppChatUrl(phone, message), '_blank', 'noopener,noreferrer');
    showToast(`Opening WhatsApp for ${inq.customerName}`);
  };

  const handlePrint = (inq: Inquiry) => {
    setSelectedForPrint(inq);
    setTimeout(() => {
      printElement('print-area', `Enquiry-${inq.inquiryNumber || inq.id.slice(0, 6)}`);
    }, 200);
  };

  const handleAddInternalNote = async () => {
    if (!selectedInquiry || !newNoteText.trim()) return;
    setSavingNote(true);
    try {
      await dbInquiries.addInternalNote(selectedInquiry.id, newNoteText.trim(), currentUserLabel);
      setNewNoteText('');
      showToast('Internal note saved.');
    } catch (err: any) {
      showToast(`Could not save note: ${err?.message || err}`);
    } finally {
      setSavingNote(false);
    }
  };

  const handleScheduleFollowUp = async () => {
    if (!selectedInquiry || !fuDate) {
      showToast('Please select a follow-up date.');
      return;
    }
    setSavingFu(true);
    try {
      await dbInquiries.scheduleFollowUp(selectedInquiry.id, {
        date: fuDate,
        time: fuTime,
        channel: fuChannel,
        notes: fuNotes.trim() || `Follow-up scheduled via ${fuChannel}`,
        status: 'contact_later',
        createdBy: currentUserLabel,
      });
      setFuNotes('');
      showToast(`Follow-up scheduled for ${fuDate}.`);
    } catch (err: any) {
      showToast(`Failed to schedule follow-up: ${err?.message || err}`);
    } finally {
      setSavingFu(false);
    }
  };

  const handleCompleteFollowUp = async (inqId: string, fuId: string) => {
    try {
      await dbInquiries.completeFollowUp(inqId, fuId, currentUserLabel);
      showToast('Follow-up marked as completed.');
    } catch (err: any) {
      showToast(`Failed to update follow-up: ${err?.message || err}`);
    }
  };

  const openConvertBookingModal = (inq: Inquiry) => {
    setBookingModalInquiry(inq);
    setConvertAmount(String(inq.selectedPackagePrice || inq.budget || 0));
    setConvertAdvance('0');
    setConvertDeliveryDate(inq.eventDate || todayStr);
  };

  const handleConfirmConvertToBooking = async () => {
    if (!bookingModalInquiry) return;
    setConvertingBooking(true);
    try {
      const result = await dbInquiries.convertToBooking(bookingModalInquiry, {
        totalAmount: Number(convertAmount) || 0,
        advancePaid: Number(convertAdvance) || 0,
        deliveryDate: convertDeliveryDate || todayStr,
        updatedBy: currentUserLabel,
        existingCustomers: customers,
      });
      setBookingModalInquiry(null);
      setSelectedInquiryId(null);
      showToast(`Inquiry converted to Booking successfully!`);
      if (onBookingConverted) onBookingConverted(result.bookingId);
    } catch (err: any) {
      showToast(`Conversion failed: ${err?.message || err}`);
    } finally {
      setConvertingBooking(false);
    }
  };

  // =========================================================================
  // VIEW: FULL PAGE ADD / EDIT FORM
  // =========================================================================
  if (viewMode === 'form') {
    return (
      <div className="space-y-6" id="enquiry-form">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
              <span className="hover:text-slate-600 cursor-pointer" onClick={() => setViewMode('list')}>
                Client Inquiries
              </span>
              <span>→</span>
              <span className="text-blue-600">{editingInquiryId ? 'Edit Inquiry' : 'Add Inquiry'}</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {editingInquiryId ? 'Edit Inquiry' : 'Add New Inquiry'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium text-xs hover:bg-slate-50 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" /> Save Inquiry
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave(false);
          }}
          className="space-y-5"
        >
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2.5">
              Inquiry Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Inquiry ID</label>
                <input
                  type="text"
                  value={formState.inquiryNumber}
                  onChange={(e) => setFormState({ ...formState, inquiryNumber: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-blue-700 focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Inquiry Date</label>
                <input
                  type="date"
                  value={formState.inquiryDate}
                  onChange={(e) => setFormState({ ...formState, inquiryDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Category</label>
                <select
                  value={formState.eventType}
                  onChange={(e) => setFormState({ ...formState, eventType: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                >
                  {DYNAMIC_SERVICE_CATEGORIES.map((ev) => (
                    <option key={ev.id} value={ev.label}>
                      {ev.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Source</label>
                <select
                  value={formState.source}
                  onChange={(e) => setFormState({ ...formState, source: e.target.value as InquirySource })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                >
                  {SOURCE_OPTIONS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Event Date</label>
                <input
                  type="date"
                  value={formState.eventDate}
                  onChange={(e) => setFormState({ ...formState, eventDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Date</label>
                <input
                  type="date"
                  value={formState.followUpDate}
                  onChange={(e) => setFormState({ ...formState, followUpDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={normalizeInquiryStatus(formState.status)}
                  onChange={(e) => setFormState({ ...formState, status: e.target.value as InquiryStatus })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                >
                  {INQUIRY_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Budget (₹)</label>
                <input
                  type="number"
                  value={formState.budget}
                  onChange={(e) => setFormState({ ...formState, budget: e.target.value })}
                  placeholder="e.g. 85000"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2.5">
              Customer Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={formState.customerName}
                  onChange={(e) => setFormState({ ...formState, customerName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={formState.mobileNumber}
                  onChange={(e) => setFormState({ ...formState, mobileNumber: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Number</label>
                <input
                  type="tel"
                  value={formState.whatsappNumber}
                  onChange={(e) => setFormState({ ...formState, whatsappNumber: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Event Venue</label>
                <input
                  type="text"
                  value={formState.venue}
                  onChange={(e) => setFormState({ ...formState, venue: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2.5">
              Services &amp; Requirements
            </h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR_SERVICES.map((srv) => {
                const isSelected = formState.interestedServices.includes(srv);
                return (
                  <button
                    type="button"
                    key={srv}
                    onClick={() => toggleService(srv)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white border border-blue-600'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {srv}
                  </button>
                );
              })}
            </div>
            <textarea
              rows={3}
              value={formState.notes}
              onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
              placeholder="Special notes or shoot requirements..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" /> Save &amp; Create Quotation
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" /> Save Inquiry
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // MAIN CLIENT INQUIRIES WORKSPACE
  // =========================================================================
  return (
    <div className="space-y-5" id="enquiry-line-view">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-5 right-5 z-[60] bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-medium flex items-center gap-2">
          <Check className="h-4 w-4 text-emerald-400" />
          {notification}
        </div>
      )}

      {/* Top Action Header & Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Client Inquiries &amp; QR Leads</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage walk-in, QR code, WhatsApp, and social media inquiries from lead to booking.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleRequestNotifications}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                notifPermission === 'granted'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title={
                notifPermission === 'granted'
                  ? 'Browser alerts active'
                  : notifPermission === 'denied'
                  ? 'Browser alerts blocked in settings'
                  : 'Enable desktop alerts for new inquiries'
              }
            >
              {notifPermission === 'granted' ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              {notifPermission === 'granted'
                ? 'Alerts On'
                : notifPermission === 'denied'
                ? 'Alerts Blocked'
                : 'Enable Alerts'}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5 text-blue-600" /> Share QR
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add Inquiry
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 overflow-x-auto">
          {[
            { id: 'all' as MainTab, label: 'All Inquiries', count: kpis.total, icon: FileText },
            { id: 'follow_ups' as MainTab, label: 'Follow-ups', count: kpis.pendingFollowUps, icon: Clock, alert: kpis.overdueFollowUps > 0 },
            { id: 'qr' as MainTab, label: 'QR Code & Links', icon: QrCode },
            { id: 'analytics' as MainTab, label: 'Analytics Reports', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : tab.alert
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 7 KPI Cards Strip (shown on All & Follow-ups tabs) */}
      {(activeTab === 'all' || activeTab === 'follow_ups') && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Total', value: kpis.total, accent: 'text-slate-900', filter: 'all' },
            { label: 'New', value: kpis.newCount, accent: 'text-blue-700', filter: 'new' },
            { label: 'Follow-ups', value: kpis.pendingFollowUps, accent: kpis.overdueFollowUps > 0 ? 'text-rose-700' : 'text-amber-700', filter: 'contact_later' },
            { label: 'Contacted', value: kpis.contacted, accent: 'text-sky-700', filter: 'contacted' },
            { label: 'Quotes Sent', value: kpis.quotationsSent, accent: 'text-indigo-700', filter: 'quotation_sent' },
            { label: 'Confirmed', value: kpis.confirmed, accent: 'text-emerald-700', filter: 'confirmed' },
            { label: 'Not Interested', value: kpis.notInterested, accent: 'text-slate-500', filter: 'not_interested' },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => {
                setActiveTab('all');
                setStatusFilter(card.filter);
              }}
              className={`bg-white rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                activeTab === 'all' && statusFilter === card.filter
                  ? 'border-blue-500 ring-1 ring-blue-500/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-500 truncate">{card.label}</p>
              <p className={`text-xl font-extrabold mt-1 tabular-nums ${card.accent}`}>{card.value}</p>
            </button>
          ))}
        </div>
      )}

      {/* TAB: QR CODE & TRACKABLE LINKS */}
      {activeTab === 'qr' && (
        <QrInquirySharePanel
          studioId={studioId}
          studioName={studioName}
          studioPhone={studioProfile?.phone || studioProfile?.mobile || studioProfile?.mobileNumber}
          studioAddress={studioProfile?.address}
          studioTagline={studioProfile?.tagline}
          lastSyncedAt={lastSyncedAt}
          syncing={syncingCatalog}
          onSyncCatalog={handleSyncCatalog}
          onToast={showToast}
        />
      )}

      {/* TAB: ANALYTICS REPORTS */}
      {activeTab === 'analytics' && <InquiryAnalyticsPanel inquiries={inquiries} bookings={bookings} />}

      {/* TAB: FOLLOW-UPS */}
      {activeTab === 'follow_ups' && (
        <div className="space-y-5">
          {[
            { title: 'Overdue Follow-ups', items: followUpBuckets.overdue, tone: 'rose', empty: 'No overdue follow-ups. Great job!' },
            { title: 'Due Today', items: followUpBuckets.today, tone: 'amber', empty: 'No follow-ups scheduled for today.' },
            { title: 'Upcoming Reminders', items: followUpBuckets.upcoming, tone: 'blue', empty: 'No upcoming follow-ups scheduled.' },
          ].map((section) => (
            <div key={section.title} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      section.tone === 'rose'
                        ? 'bg-rose-500'
                        : section.tone === 'amber'
                        ? 'bg-amber-500'
                        : 'bg-blue-500'
                    }`}
                  />
                  <h3 className="text-sm font-bold text-slate-900">{section.title}</h3>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                  {section.items.length}
                </span>
              </div>
              {section.items.length === 0 ? (
                <p className="p-5 text-xs text-slate-400">{section.empty}</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {section.items.map((inq) => (
                    <div
                      key={inq.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(inq)}
                            className="text-sm font-bold text-slate-900 hover:text-blue-600 cursor-pointer"
                          >
                            {inq.customerName}
                          </button>
                          <span className="text-[11px] font-mono text-slate-500">{inq.inquiryNumber}</span>
                          <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            {inq.followUpDate} {inq.followUpTime || ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {inq.eventCategory || inq.eventType} • {inq.mobileNumber}
                        </p>
                        {inq.followUpNotes && (
                          <p className="text-xs text-slate-500 italic line-clamp-1">{inq.followUpNotes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${cleanPhoneDigits(inq.mobileNumber)}`}
                          className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                          title="Call Customer"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(inq)}
                          className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title="WhatsApp"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(inq)}
                          className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB: ALL INQUIRIES LIST */}
      {activeTab === 'all' && (
        <>
          {/* Search & Filter Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search name, phone, inquiry ID, event, package..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500 focus:bg-white"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    showFilters ? 'bg-blue-50 border-blue-200 text-blue-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" /> Filters
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="oldest">Sort: Oldest First</option>
                  <option value="event_date">Sort: Event Date</option>
                  <option value="follow_up">Sort: Follow-up Date</option>
                  <option value="budget_desc">Sort: Highest Budget</option>
                </select>
                <button
                  type="button"
                  onClick={() => onCreateQuotationFromInquiry({} as any)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" /> New Quotation
                </button>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  >
                    <option value="all">All Statuses</option>
                    {INQUIRY_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Source</label>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  >
                    <option value="all">All Sources</option>
                    <option value="qr">QR Code</option>
                    <option value="instagram">Instagram</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="facebook">Facebook</option>
                    <option value="website">Website</option>
                    <option value="walk_in">Walk-in</option>
                    <option value="phone">Phone Call</option>
                    <option value="reference">Reference</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-bold">
                    <th className="py-3.5 px-4 whitespace-nowrap">Inquiry</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Customer</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Event &amp; Package</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Source</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Budget</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInquiries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-400">
                        No inquiries match your filters. Click <strong className="text-blue-600">Add Inquiry</strong> or share your <strong className="text-blue-600">QR Code</strong>.
                      </td>
                    </tr>
                  ) : (
                    filteredInquiries.map((inq) => {
                      const canonicalStatus = normalizeInquiryStatus(inq.status);
                      const statusMeta = INQUIRY_STATUS_META[canonicalStatus];
                      const fuClass = classifyFollowUp(inq, todayStr);
                      const amount = Number(inq.budget || inq.selectedPackagePrice || 0);

                      return (
                        <tr key={inq.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(inq)}
                              className="font-mono font-bold text-blue-700 hover:underline cursor-pointer"
                            >
                              {inq.inquiryNumber || inq.id.slice(0, 8)}
                            </button>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {inq.inquiryDate || inq.createdAt?.slice(0, 10) || '—'}
                            </p>
                          </td>

                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(inq)}
                              className="font-semibold text-slate-900 hover:text-blue-600 text-left cursor-pointer"
                            >
                              {inq.customerName}
                            </button>
                            <p className="text-[11px] text-slate-500 font-mono">{inq.mobileNumber}</p>
                            {fuClass === 'overdue' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 mt-0.5">
                                <AlertCircle className="h-3 w-3" /> Follow-up overdue ({inq.followUpDate})
                              </span>
                            )}
                            {fuClass === 'today' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 mt-0.5">
                                <Clock className="h-3 w-3" /> Follow-up today
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-800">{inq.eventCategory || inq.eventType}</p>
                            <p className="text-[11px] text-slate-500">
                              {inq.selectedPackageName ? `${inq.selectedPackageName} • ` : ''}
                              {inq.eventDate || 'Date TBD'}
                            </p>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-block text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                              {getSourceLabel(inq.source)}
                            </span>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-900 tabular-nums">
                            {amount > 0 ? `₹${amount.toLocaleString('en-IN')}` : '—'}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <select
                              value={canonicalStatus}
                              onChange={(e) => handleStatusChange(inq.id, e.target.value)}
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer focus:outline-none ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
                            >
                              {INQUIRY_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(inq)}
                                title="View Details"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onCreateQuotationFromInquiry(inq)}
                                title="Create Quotation"
                                className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleWhatsApp(inq)}
                                title="WhatsApp"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrint(inq)}
                                title="Print"
                                className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(inq)}
                                title="Edit"
                                className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-200 text-slate-600 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(inq.id, inq.inquiryNumber || inq.id)}
                                title="Delete"
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* INQUIRY DETAILS MODAL */}
      {selectedInquiry && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
            {/* Header */}
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-slate-900">{selectedInquiry.customerName}</h2>
                  <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                    {selectedInquiry.inquiryNumber}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                    Source: {getSourceLabel(selectedInquiry.source)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Submitted {selectedInquiry.createdAt ? new Date(selectedInquiry.createdAt).toLocaleString('en-IN') : selectedInquiry.inquiryDate}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={normalizeInquiryStatus(selectedInquiry.status)}
                  onChange={(e) => handleStatusChange(selectedInquiry.id, e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
                >
                  {INQUIRY_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSelectedInquiryId(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-6">
              {/* Primary Action Bar */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={`tel:${cleanPhoneDigits(selectedInquiry.mobileNumber)}`}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Customer
                </a>
                <button
                  type="button"
                  onClick={() => handleWhatsApp(selectedInquiry)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> WhatsApp Chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedInquiry;
                    setSelectedInquiryId(null);
                    onCreateQuotationFromInquiry(target);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" /> Create Quotation
                </button>
                {!selectedInquiry.convertedBookingId && normalizeInquiryStatus(selectedInquiry.status) !== 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => openConvertBookingModal(selectedInquiry)}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Briefcase className="h-3.5 w-3.5" /> Convert to Booking
                  </button>
                )}
                {normalizeInquiryStatus(selectedInquiry.status) !== 'contacted' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange(selectedInquiry.id, 'contacted')}
                    className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Contacted
                  </button>
                )}
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                  <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">Customer Contact</h4>
                  <p className="font-semibold text-slate-900 flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> {selectedInquiry.mobileNumber}
                  </p>
                  {selectedInquiry.whatsappNumber && (
                    <p className="text-slate-700 flex items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-500" /> WhatsApp: {selectedInquiry.whatsappNumber}
                    </p>
                  )}
                  {selectedInquiry.email && (
                    <p className="text-slate-700 flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> {selectedInquiry.email}
                    </p>
                  )}
                  {(selectedInquiry.preferredContactMethod || selectedInquiry.preferredContactTime) && (
                    <p className="text-slate-600 pt-1">
                      Preferred: <strong className="capitalize">{selectedInquiry.preferredContactMethod || 'Any'}</strong>
                      {selectedInquiry.preferredContactTime ? ` • ${selectedInquiry.preferredContactTime}` : ''}
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                  <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">Event &amp; Package</h4>
                  <p className="font-semibold text-slate-900">
                    {selectedInquiry.eventCategory || selectedInquiry.eventType}
                  </p>
                  <p className="text-slate-700 flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" /> Date: {selectedInquiry.eventDate || 'Not specified'}
                  </p>
                  {selectedInquiry.venue && (
                    <p className="text-slate-700 flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" /> {selectedInquiry.venue}
                    </p>
                  )}
                  <p className="text-slate-700">
                    Budget: <strong className="tabular-nums">
                      {selectedInquiry.budget || selectedInquiry.selectedPackagePrice
                        ? `₹${Number(selectedInquiry.budget || selectedInquiry.selectedPackagePrice).toLocaleString('en-IN')}`
                        : 'Not specified'}
                    </strong>
                  </p>
                  {selectedInquiry.selectedPackageName && (
                    <p className="text-blue-700 font-semibold">Package: {selectedInquiry.selectedPackageName}</p>
                  )}
                </div>
              </div>

              {/* Required Services & Notes */}
              {((selectedInquiry.interestedServices && selectedInquiry.interestedServices.length > 0) || selectedInquiry.notes) && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                  {selectedInquiry.interestedServices && selectedInquiry.interestedServices.length > 0 && (
                    <div>
                      <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mb-2">
                        Requested Services
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedInquiry.interestedServices.map((srv, idx) => (
                          <span key={idx} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                            {srv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedInquiry.notes && (
                    <div>
                      <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mb-1">
                        Customer Requirements
                      </h4>
                      <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">{selectedInquiry.notes}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Attachments */}
              {selectedInquiry.attachments && selectedInquiry.attachments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5" /> Reference Images ({selectedInquiry.attachments.length})
                  </h4>
                  <div className="flex flex-wrap gap-3">
                    {selectedInquiry.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setPreviewAttachmentUrl(att.url)}
                        className="h-24 w-24 rounded-xl overflow-hidden border border-slate-200 hover:border-blue-500 transition cursor-pointer"
                      >
                        <img src={att.url} alt={att.name} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Follow-up Scheduler & Internal Notes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-amber-600" /> Schedule Follow-up
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="time"
                      value={fuTime}
                      onChange={(e) => setFuTime(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <select
                    value={fuChannel}
                    onChange={(e) => setFuChannel(e.target.value as any)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <option value="call">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="visit">Studio Visit</option>
                  </select>
                  <input
                    type="text"
                    value={fuNotes}
                    onChange={(e) => setFuNotes(e.target.value)}
                    placeholder="Follow-up note..."
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleScheduleFollowUp}
                    disabled={savingFu}
                    className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingFu ? 'Saving...' : 'Save Follow-up Reminder'}
                  </button>

                  {selectedInquiry.followUpTimeline && selectedInquiry.followUpTimeline.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      {selectedInquiry.followUpTimeline.map((fu) => (
                        <div
                          key={fu.id}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className={`font-semibold ${fu.completed ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                              {fu.date} {fu.time || ''} ({fu.channel || 'call'})
                            </p>
                            <p className="text-slate-500 text-[11px]">{fu.notes}</p>
                          </div>
                          {!fu.completed && (
                            <button
                              type="button"
                              onClick={() => handleCompleteFollowUp(selectedInquiry.id, fu.id)}
                              className="shrink-0 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Done
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Internal Notes */}
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <StickyNote className="h-3.5 w-3.5 text-blue-600" /> Internal Notes
                  </h4>
                  <textarea
                    rows={2}
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Private team notes (never visible to customers)..."
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddInternalNote}
                    disabled={savingNote || !newNoteText.trim()}
                    className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingNote ? 'Adding...' : 'Add Internal Note'}
                  </button>

                  {selectedInquiry.internalNotes && selectedInquiry.internalNotes.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200 max-h-40 overflow-y-auto">
                      {selectedInquiry.internalNotes.map((note) => (
                        <div key={note.id} className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                          <p className="text-slate-800">{note.text}</p>
                          <p className="text-[10px] text-slate-400 mt-1">
                            {note.author} • {new Date(note.createdAt).toLocaleString('en-IN')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Status History */}
              {selectedInquiry.history && selectedInquiry.history.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" /> Status Timeline
                  </h4>
                  <div className="space-y-1.5">
                    {[...selectedInquiry.history].reverse().map((item, idx) => (
                      <div key={item.id || idx} className="text-xs text-slate-600 flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl">
                        <span>
                          <strong className="text-slate-800">
                            {INQUIRY_STATUS_META[normalizeInquiryStatus(item.toStatus)]?.label || item.toStatus}
                          </strong>
                          {item.notes ? ` — ${item.notes}` : ''}
                        </span>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          {new Date(item.timestamp).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONVERT TO BOOKING CONFIRMATION MODAL */}
      {bookingModalInquiry && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Confirm Booking Conversion</h3>
              <button
                type="button"
                onClick={() => setBookingModalInquiry(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Create a confirmed booking for <strong>{bookingModalInquiry.customerName}</strong> ({bookingModalInquiry.eventCategory || bookingModalInquiry.eventType})? A customer profile will be linked automatically.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Total Booking Amount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={convertAmount}
                  onChange={(e) => setConvertAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Advance Received (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={convertAdvance}
                  onChange={(e) => setConvertAdvance(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={convertDeliveryDate}
                  onChange={(e) => setConvertDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingModalInquiry(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmConvertToBooking}
                disabled={convertingBooking}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {convertingBooking ? 'Converting...' : 'Confirm & Create Booking'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {previewAttachmentUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewAttachmentUrl(null)}
        >
          <img
            src={previewAttachmentUrl}
            alt="Reference attachment"
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl"
          />
        </div>
      )}

      {/* Print Preview Modal */}
      {selectedForPrint && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">
                Inquiry Estimate ({selectedForPrint.inquiryNumber})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedForPrint(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-8 space-y-6 text-slate-800" id="print-area">
              <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 uppercase tracking-wide">
                    {studioName}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {studioProfile?.phone || ''} {studioProfile?.email ? `• ${studioProfile.email}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold px-3 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    INQUIRY SUMMARY
                  </span>
                  <p className="text-xs font-bold text-slate-800 mt-2 font-mono">
                    Ref: {selectedForPrint.inquiryNumber}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-xs">
                <div>
                  <h4 className="font-bold text-slate-500 uppercase mb-1">Customer</h4>
                  <p className="font-bold text-slate-900">{selectedForPrint.customerName}</p>
                  <p>{selectedForPrint.mobileNumber}</p>
                  {selectedForPrint.email && <p>{selectedForPrint.email}</p>}
                </div>
                <div>
                  <h4 className="font-bold text-slate-500 uppercase mb-1">Event</h4>
                  <p className="font-bold text-slate-900">{selectedForPrint.eventCategory || selectedForPrint.eventType}</p>
                  <p>Date: {selectedForPrint.eventDate || 'TBD'}</p>
                  <p>Venue: {selectedForPrint.venue || selectedForPrint.address || 'TBD'}</p>
                </div>
              </div>
              <div className="text-xs space-y-2">
                {selectedForPrint.selectedPackageName && (
                  <p><strong>Package:</strong> {selectedForPrint.selectedPackageName}</p>
                )}
                <p>
                  <strong>Estimated Budget:</strong> ₹
                  {Number(selectedForPrint.budget || selectedForPrint.selectedPackagePrice || 0).toLocaleString('en-IN')}
                </p>
                {selectedForPrint.notes && (
                  <p><strong>Notes:</strong> {selectedForPrint.notes}</p>
                )}
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedForPrint(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => printElement('print-area', `Enquiry-${selectedForPrint.inquiryNumber}`)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
