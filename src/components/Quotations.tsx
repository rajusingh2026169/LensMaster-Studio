import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  Edit2,
  Eye,
  FileText,
  Filter,
  HelpCircle,
  LayoutGrid,
  List,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Booking,
  Customer,
  Inquiry,
  Quotation,
  QuotationStatus,
  StudioPackage,
  StudioService,
} from '../types';
import { convertQuotationToBooking, dbQuotations } from '../services/dbService';
import { useToast } from './Toast';
import { downloadElementAsPDF, printQuotationDocument } from '../utils/printPdfUtils';
import StatusBadgeDropdown from './StatusBadgeDropdown';
import QuotationDetailsView from './quotations/QuotationDetailsView';
import ClientQuotationPreview from './quotations/ClientQuotationPreview';
import QuotationBuilderModal from './quotations/QuotationBuilderModal';
import {
  formatDateDisplay,
  formatINR,
  isQuotationBooked,
  normalizeQuotationStatus,
  NormalizedQuotationStatus,
  QUOTATION_FILTER_STATUSES,
  QUOTATION_STATUS_META,
} from './quotations/quotationUtils';

interface QuotationsProps {
  quotations: Quotation[];
  customers: Customer[];
  inquiries: Inquiry[];
  bookings?: Booking[];
  studioServices?: StudioService[];
  studioPackages?: StudioPackage[];
  studioProfile?: any;
  preselectedInquiry?: Inquiry | null;
  openCreateTrigger?: number;
  onBookingConverted?: () => void;
  onNavigateToBookings?: () => void;
}

type ModuleTab = 'quotations' | 'bookings' | 'library';
type ActiveScreen = 'listing' | 'details' | 'client_preview';
type ViewMode = 'grid' | 'list';
type SortOption = 'latest' | 'amount_desc' | 'amount_asc' | 'event_date';

export default function Quotations({
  quotations,
  customers,
  inquiries,
  bookings = [],
  studioServices = [],
  studioPackages = [],
  studioProfile,
  preselectedInquiry,
  openCreateTrigger,
  onBookingConverted,
  onNavigateToBookings,
}: QuotationsProps) {
  const { showSuccess, showError } = useToast();

  // Top Module Tabs & Sub-screens
  const [activeTab, setActiveTab] = useState<ModuleTab>('quotations');
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('listing');
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);

  // Listing Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | NormalizedQuotationStatus>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Secondary tab searches
  const [bookingSearch, setBookingSearch] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');

  // Builder Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [builderInquiry, setBuilderInquiry] = useState<Inquiry | null>(null);
  const [builderPackage, setBuilderPackage] = useState<StudioPackage | null>(null);
  const [builderService, setBuilderService] = useState<StudioService | null>(null);

  // PDF Export & Conversion & Delete Modals
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [convertModalQuotation, setConvertModalQuotation] = useState<Quotation | null>(null);
  const [advanceAmountInput, setAdvanceAmountInput] = useState<number>(0);
  const [paymentMethodInput, setPaymentMethodInput] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('upi');
  const [isConverting, setIsConverting] = useState(false);

  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Always derive the currently selected quotation live from Firestore state
  const selectedQuotation = useMemo(
    () => quotations.find((q) => q.id === selectedQuotationId) || null,
    [quotations, selectedQuotationId]
  );

  // If a selected quotation was deleted externally, gracefully return to listing
  useEffect(() => {
    if (activeScreen !== 'listing' && selectedQuotationId && !selectedQuotation) {
      setActiveScreen('listing');
      setSelectedQuotationId(null);
    }
  }, [activeScreen, selectedQuotationId, selectedQuotation]);

  // Open builder when triggered from Enquiry or Quick Create
  useEffect(() => {
    if (preselectedInquiry) {
      setEditingQuotation(null);
      setBuilderPackage(null);
      setBuilderService(null);
      setBuilderInquiry(preselectedInquiry);
      setActiveTab('quotations');
      setIsBuilderOpen(true);
    }
  }, [preselectedInquiry]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      openNewQuotationModal();
    }
  }, [openCreateTrigger]);

  const openNewQuotationModal = () => {
    setEditingQuotation(null);
    setBuilderInquiry(null);
    setBuilderPackage(null);
    setBuilderService(null);
    setIsBuilderOpen(true);
  };

  const openEditQuotationModal = (q: Quotation) => {
    setBuilderInquiry(null);
    setBuilderPackage(null);
    setBuilderService(null);
    setEditingQuotation(q);
    setIsBuilderOpen(true);
  };

  // Status counts for filter bar
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: quotations.length };
    quotations.forEach((q) => {
      const norm = normalizeQuotationStatus(q.status);
      counts[norm] = (counts[norm] || 0) + 1;
    });
    return counts;
  }, [quotations]);

  // Filtered & Sorted Quotations
  const filteredQuotations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = quotations.filter((q) => {
      const norm = normalizeQuotationStatus(q.status);
      if (statusFilter !== 'all' && norm !== statusFilter) return false;

      if (term) {
        const scheduleMatch = (q.eventSchedule || []).some(
          (ev) =>
            ev.eventName.toLowerCase().includes(term) ||
            (ev.venue || '').toLowerCase().includes(term)
        );
        const matchesText =
          (q.customerName || '').toLowerCase().includes(term) ||
          (q.customerPhone || '').toLowerCase().includes(term) ||
          (q.whatsappNumber || '').toLowerCase().includes(term) ||
          (q.quotationNumber || '').toLowerCase().includes(term) ||
          (q.eventType || '').toLowerCase().includes(term) ||
          (q.eventVenue || '').toLowerCase().includes(term) ||
          scheduleMatch;
        if (!matchesText) return false;
      }

      if (dateFrom && q.eventDate && q.eventDate < dateFrom) return false;
      if (dateTo && q.eventDate && q.eventDate > dateTo) return false;

      return true;
    });

    if (sortBy === 'amount_desc') {
      return [...list].sort((a, b) => (b.grandTotal || 0) - (a.grandTotal || 0));
    }
    if (sortBy === 'amount_asc') {
      return [...list].sort((a, b) => (a.grandTotal || 0) - (b.grandTotal || 0));
    }
    if (sortBy === 'event_date') {
      return [...list].sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999'));
    }
    return list; // Firestore default is createdAt desc
  }, [quotations, searchTerm, statusFilter, dateFrom, dateTo, sortBy]);

  // Filtered Bookings for the Bookings tab
  const filteredBookings = useMemo(() => {
    const term = bookingSearch.trim().toLowerCase();
    if (!term) return bookings;
    return bookings.filter(
      (b) =>
        (b.customerName || '').toLowerCase().includes(term) ||
        (b.customerPhone || '').toLowerCase().includes(term) ||
        (b.subType || '').toLowerCase().includes(term) ||
        (b.notes || '').toLowerCase().includes(term)
    );
  }, [bookings, bookingSearch]);

  // Filtered Library items
  const filteredPackages = useMemo(() => {
    const term = librarySearch.trim().toLowerCase();
    if (!term) return studioPackages;
    return studioPackages.filter(
      (p) =>
        p.packageName.toLowerCase().includes(term) ||
        (p.description || '').toLowerCase().includes(term)
    );
  }, [studioPackages, librarySearch]);

  const filteredServices = useMemo(() => {
    const term = librarySearch.trim().toLowerCase();
    if (!term) return studioServices;
    return studioServices.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        (s.shortDescription || '').toLowerCase().includes(term)
    );
  }, [studioServices, librarySearch]);

  // Handlers
  const handleSaveQuotation = async (
    payload: Omit<Quotation, 'id' | 'createdAt' | 'updatedAt' | 'quotationNumber'> & {
      quotationNumber?: string;
    },
    editingId?: string
  ) => {
    if (editingId) {
      const existing = quotations.find((q) => q.id === editingId);
      const statusChanged = existing && existing.status !== payload.status;
      const updatedHistory = existing?.history ? [...existing.history] : [];
      if (statusChanged || payload.status === 'revised') {
        updatedHistory.push({
          id: `hist-${Date.now()}`,
          fromStatus: existing?.status,
          toStatus: payload.status,
          timestamp: new Date().toISOString(),
          updatedBy: 'Studio Admin',
          notes:
            payload.status === 'revised'
              ? `Quotation revised (Rev #${payload.revisionCount || 1})`
              : 'Quotation updated',
        });
      }
      await dbQuotations.update(editingId, {
        ...payload,
        history: updatedHistory,
      });
      showSuccess(`Quotation ${existing?.quotationNumber || ''} updated`);
    } else {
      const newId = await dbQuotations.add(payload);
      showSuccess('New quotation created successfully');
      setSelectedQuotationId(newId);
      setActiveScreen('details');
    }
  };

  const handleStatusChange = async (
    q: Quotation,
    newStatus: QuotationStatus,
    notes?: string,
    extraFields?: Partial<Quotation>
  ) => {
    try {
      await dbQuotations.updateStatus(q.id, newStatus, 'Studio Admin', notes, extraFields);
      const label = QUOTATION_STATUS_META[normalizeQuotationStatus(newStatus)]?.label || newStatus;
      showSuccess(`${q.quotationNumber} marked as ${label}`);
    } catch (err: any) {
      showError(`Failed to update status: ${err.message}`);
    }
  };

  const handleSendToClient = async (q: Quotation) => {
    const norm = normalizeQuotationStatus(q.status);
    try {
      if (norm === 'draft' || norm === 'revised') {
        await dbQuotations.updateStatus(q.id, 'sent', 'Studio Admin', 'Sent to client');
      }
      showSuccess(`Quotation ${q.quotationNumber} is ready & marked Sent`);
      setSelectedQuotationId(q.id);
      setActiveScreen('client_preview');
    } catch (err: any) {
      showError(`Failed to send quotation: ${err.message}`);
    }
  };

  const handleDuplicate = async (q: Quotation) => {
    try {
      const { id, quotationNumber, createdAt, updatedAt, convertedBookingId, counterOffer, history, ...rest } = q;
      const newId = await dbQuotations.add({
        ...rest,
        status: 'draft',
        revisionCount: 0,
        history: [
          {
            id: `hist-${Date.now()}`,
            toStatus: 'draft',
            timestamp: new Date().toISOString(),
            updatedBy: 'Studio Admin',
            notes: `Duplicated from ${quotationNumber}`,
          },
        ],
      });
      showSuccess(`Duplicated ${quotationNumber} into a new draft`);
      setSelectedQuotationId(newId);
      setActiveScreen('details');
    } catch (err: any) {
      showError(`Duplicate failed: ${err.message}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmIds || deleteConfirmIds.length === 0) return;
    setIsDeleting(true);
    try {
      await Promise.all(deleteConfirmIds.map((id) => dbQuotations.delete(id)));
      showSuccess(
        deleteConfirmIds.length === 1
          ? 'Quotation deleted'
          : `${deleteConfirmIds.length} quotations deleted`
      );
      setSelectedIds((prev) => prev.filter((id) => !deleteConfirmIds.includes(id)));
      if (selectedQuotationId && deleteConfirmIds.includes(selectedQuotationId)) {
        setSelectedQuotationId(null);
        setActiveScreen('listing');
      }
      setDeleteConfirmIds(null);
    } catch (err: any) {
      showError(`Failed to delete: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkSend = async () => {
    if (selectedIds.length === 0) return;
    try {
      const targets = quotations.filter(
        (q) => selectedIds.includes(q.id) && !isQuotationBooked(q.status)
      );
      await Promise.all(
        targets.map((q) => dbQuotations.updateStatus(q.id, 'sent', 'Studio Admin', 'Bulk sent to client'))
      );
      showSuccess(`Marked ${targets.length} quotation(s) as Sent`);
      setSelectedIds([]);
    } catch (err: any) {
      showError(`Bulk send failed: ${err.message}`);
    }
  };

  const handleDownloadPDF = async (q: Quotation, elementId = 'quotation-preview-doc') => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const ok = await downloadElementAsPDF({
        elementId,
        filename: `Quotation-${q.quotationNumber}.pdf`,
        onSuccess: () => showSuccess(`Quotation-${q.quotationNumber}.pdf downloaded`),
        onError: (err) => showError(`PDF export failed: ${err.message}`),
      });
      if (!ok) showError('Failed to generate PDF');
    } catch (err: any) {
      showError(`PDF error: ${err.message}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = (q: Quotation) => {
    showSuccess(`Preparing print view for ${q.quotationNumber}`);
    printQuotationDocument({ quotation: q, studioProfile });
  };

  const handleConvertQuotation = async () => {
    if (!convertModalQuotation) return;
    setIsConverting(true);
    try {
      await convertQuotationToBooking(convertModalQuotation, advanceAmountInput, paymentMethodInput);
      setIsConverting(false);
      showSuccess(
        `Quotation ${convertModalQuotation.quotationNumber} converted to Booking, Work Order & Invoice!`
      );
      setConvertModalQuotation(null);
      if (onBookingConverted) onBookingConverted();
    } catch (err: any) {
      setIsConverting(false);
      showError(`Error converting quotation: ${err.message}`);
    }
  };

  const toggleSelectId = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredQuotations.map((q) => q.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const openConvertModal = (q: Quotation) => {
    setConvertModalQuotation(q);
    setAdvanceAmountInput(Math.round((q.grandTotal || 0) * 0.3));
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation & Primary CTA (shown on Listing; compact when viewing details/preview) */}
      {activeScreen === 'listing' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-display">
                Quotations & Proposals
              </h1>
              <p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
                Create studio proposals, track client responses, preview quotes, and convert accepted deals to bookings.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewQuotationModal}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-blue-500/20 transition cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              New Quotation
            </button>
          </div>

          {/* Module Tabs: Quotations | Bookings | Library */}
          <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('quotations')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === 'quotations'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Quotations
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  activeTab === 'quotations' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {quotations.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === 'bookings'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Bookings
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  activeTab === 'bookings' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {bookings.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === 'library'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Library
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  activeTab === 'library' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {studioPackages.length + studioServices.length}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 3: CLIENT QUOTATION PREVIEW */}
      {activeScreen === 'client_preview' && selectedQuotation && (
        <ClientQuotationPreview
          quotation={selectedQuotation}
          studioProfile={studioProfile}
          mode="interactive"
          isExportingPdf={isExportingPdf}
          onBack={() => setActiveScreen('details')}
          onAcceptQuotation={async (q) => {
            await handleStatusChange(q, 'accepted', 'Client accepted quotation from Client Preview');
          }}
          onSubmitCounterOffer={async (q, offeredAmount, notes) => {
            await handleStatusChange(
              q,
              'countered',
              `Client counter-offered ${formatINR(offeredAmount)}${notes ? `: ${notes}` : ''}`,
              {
                counterOffer: {
                  offeredAmount,
                  notes,
                  requestedAt: new Date().toISOString(),
                  requestedBy: q.customerName,
                  status: 'pending',
                },
              }
            );
          }}
          onDownloadPDF={(q) => handleDownloadPDF(q, 'quotation-preview-doc')}
          onPrint={handlePrint}
          onEdit={openEditQuotationModal}
          onConvertToBooking={openConvertModal}
        />
      )}

      {/* VIEW 2: QUOTATION DETAILS PAGE */}
      {activeScreen === 'details' && selectedQuotation && (
        <QuotationDetailsView
          quotation={selectedQuotation}
          studioProfile={studioProfile}
          isExportingPdf={isExportingPdf}
          onBack={() => {
            setActiveScreen('listing');
            setSelectedQuotationId(null);
          }}
          onSendToClient={handleSendToClient}
          onPreviewAsClient={() => setActiveScreen('client_preview')}
          onDownloadPDF={(q, elId) => handleDownloadPDF(q, elId)}
          onPrint={handlePrint}
          onEdit={openEditQuotationModal}
          onDuplicate={handleDuplicate}
          onDeleteRequest={(q) => setDeleteConfirmIds([q.id])}
          onStatusChange={handleStatusChange}
          onConvertToBooking={openConvertModal}
        />
      )}

      {/* VIEW 1: QUOTATIONS LISTING TAB */}
      {activeScreen === 'listing' && activeTab === 'quotations' && (
        <div className="space-y-4">
          {/* Search, Filter Button, Grid/List Toggle & Status Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by customer, mobile, QUO #, or event..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 focus:bg-white transition"
                />
              </div>

              {/* Controls: Filter & Grid/List Toggle */}
              <div className="flex items-center gap-2 self-end md:self-auto">
                <button
                  type="button"
                  onClick={() => setShowFiltersPanel((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    showFiltersPanel || dateFrom || dateTo || sortBy !== 'latest'
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  Filter
                </button>

                <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Grid View"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="List View"
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Expandable Filter Panel */}
            {showFiltersPanel && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 bg-slate-50/70 p-3 rounded-xl">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Event Date From
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Event Date To
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Sort By
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value="latest">Latest Created</option>
                    <option value="amount_desc">Amount: High to Low</option>
                    <option value="amount_asc">Amount: Low to High</option>
                    <option value="event_date">Nearest Event Date</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                      setSortBy('latest');
                      setStatusFilter('all');
                      setSearchTerm('');
                    }}
                    className="w-full py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-600 cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                </div>
              </div>
            )}

            {/* Status Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUOTATION_FILTER_STATUSES.map((st) => {
                const count = statusCounts[st.key] || 0;
                const active = statusFilter === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatusFilter(st.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{st.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Select Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white">
                  {selectedIds.length} Selected
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="text-slate-300 hover:text-white underline cursor-pointer"
                >
                  Toggle Select All Visible
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBulkSend}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send to Client
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmIds(selectedIds)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Selected
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Quotations Empty State */}
          {filteredQuotations.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
              <HelpCircle className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">No quotations match your criteria</h3>
              <p className="text-xs text-slate-500">
                Create a new quotation or adjust your search and status filters.
              </p>
              <button
                type="button"
                onClick={openNewQuotationModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition cursor-pointer"
              >
                <Plus className="h-4 w-4" /> New Quotation
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* GRID VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredQuotations.map((q) => {
                const norm = normalizeQuotationStatus(q.status);
                const meta = QUOTATION_STATUS_META[norm];
                const isSelected = selectedIds.includes(q.id);
                const booked = isQuotationBooked(q.status);

                return (
                  <div
                    key={q.id}
                    onClick={() => {
                      setSelectedQuotationId(q.id);
                      setActiveScreen('details');
                    }}
                    className={`bg-white rounded-2xl border shadow-xs hover:shadow-md transition-all p-5 flex flex-col justify-between space-y-4 cursor-pointer group ${
                      isSelected ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Card Top Row: Checkbox + Quote Number + Status */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelectId(q.id)}
                            aria-label={`Select quotation ${q.quotationNumber}`}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                          />
                          <span className="text-xs font-black font-mono text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                            {q.quotationNumber}
                          </span>
                        </div>

                        <div onClick={(e) => e.stopPropagation()}>
                          <StatusBadgeDropdown
                            module="quotation"
                            currentStatus={q.status}
                            history={q.history}
                            size="sm"
                            onStatusChange={(newSt) =>
                              handleStatusChange(q, newSt as QuotationStatus)
                            }
                          />
                        </div>
                      </div>

                      {/* Customer Info */}
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-base leading-tight group-hover:text-blue-700 transition">
                          {q.customerName}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {q.customerPhone}
                        </p>
                      </div>

                      {/* Event & Amount Box */}
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 truncate">{q.eventType}</span>
                          <span className="text-sm font-black font-mono text-blue-700 shrink-0">
                            {formatINR(q.grandTotal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 gap-2">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Calendar className="h-3 w-3 text-slate-400 shrink-0" />
                            {formatDateDisplay(q.eventDate)}
                          </span>
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                            {q.eventVenue || 'Venue TBD'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleSendToClient(q)}
                        className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send to Client
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQuotationId(q.id);
                          setActiveScreen('client_preview');
                        }}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                        title="Preview as Client"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {!booked && (
                        <button
                          type="button"
                          onClick={() => openEditQuotationModal(q)}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                          title="Edit Quotation"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmIds([q.id])}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                        title="Delete Quotation"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* LIST VIEW */
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="p-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={
                            filteredQuotations.length > 0 &&
                            filteredQuotations.every((q) => selectedIds.includes(q.id))
                          }
                          onChange={toggleSelectAllVisible}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="p-3.5">Quotation #</th>
                      <th className="p-3.5">Customer</th>
                      <th className="p-3.5">Event & Location</th>
                      <th className="p-3.5">Event Date</th>
                      <th className="p-3.5 text-right">Amount</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQuotations.map((q) => {
                      const isSelected = selectedIds.includes(q.id);
                      return (
                        <tr
                          key={q.id}
                          onClick={() => {
                            setSelectedQuotationId(q.id);
                            setActiveScreen('details');
                          }}
                          className={`hover:bg-slate-50/80 transition cursor-pointer ${
                            isSelected ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectId(q.id)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                          </td>
                          <td className="p-3.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                            {q.quotationNumber}
                          </td>
                          <td className="p-3.5">
                            <p className="font-bold text-slate-900">{q.customerName}</p>
                            <p className="text-[11px] text-slate-500">{q.customerPhone}</p>
                          </td>
                          <td className="p-3.5">
                            <p className="font-semibold text-slate-800">{q.eventType}</p>
                            <p className="text-[11px] text-slate-500">{q.eventVenue || 'Venue TBD'}</p>
                          </td>
                          <td className="p-3.5 text-slate-600 whitespace-nowrap">
                            {formatDateDisplay(q.eventDate)}
                          </td>
                          <td className="p-3.5 text-right font-mono font-extrabold text-slate-900 whitespace-nowrap">
                            {formatINR(q.grandTotal)}
                          </td>
                          <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                            <StatusBadgeDropdown
                              module="quotation"
                              currentStatus={q.status}
                              history={q.history}
                              size="sm"
                              onStatusChange={(newSt) =>
                                handleStatusChange(q, newSt as QuotationStatus)
                              }
                            />
                          </td>
                          <td
                            className="p-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSendToClient(q)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="h-3 w-3" /> Send
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedQuotationId(q.id);
                                  setActiveScreen('client_preview');
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Client Preview"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicate(q)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Duplicate"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmIds([q.id])}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
        </div>
      )}

      {/* TAB 2: BOOKINGS TAB */}
      {activeScreen === 'listing' && activeTab === 'bookings' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search studio bookings by client, phone, or event..."
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>
            {onNavigateToBookings && (
              <button
                type="button"
                onClick={onNavigateToBookings}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                Open Full Bookings Module
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
              <Briefcase className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">No bookings found</h3>
              <p className="text-xs text-slate-500">
                Convert an accepted quotation to automatically create a confirmed booking.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBookings.map((b) => {
                const linkedQuo = quotations.find((q) => q.convertedBookingId === b.id);
                return (
                  <div
                    key={b.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">{b.customerName}</h3>
                        <p className="text-xs text-slate-500">{b.customerPhone}</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200">
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{b.subType || b.jobType}</span>
                        <span className="font-mono text-blue-700">{formatINR(b.totalAmount)}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Event Date: {formatDateDisplay(b.bookingDate)}
                      </p>
                      <div className="flex justify-between text-[11px] pt-1 border-t border-slate-200/70">
                        <span className="text-emerald-700 font-semibold">
                          Paid: {formatINR(b.advancePaid)}
                        </span>
                        <span className="text-rose-600 font-semibold">
                          Due: {formatINR(b.balanceDue)}
                        </span>
                      </div>
                    </div>

                    {linkedQuo && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQuotationId(linkedQuo.id);
                          setActiveScreen('details');
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Source Quote ({linkedQuo.quotationNumber})
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LIBRARY TAB (Studio Packages & Services Catalog) */}
      {activeScreen === 'listing' && activeTab === 'library' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search studio packages & services..."
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Select any studio package or service to start a quotation instantly.
            </p>
          </div>

          {/* Packages Section */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Package className="h-4 w-4 text-blue-600" />
              Studio Packages ({filteredPackages.length})
            </h2>
            {filteredPackages.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                No packages found in your studio library.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-extrabold text-slate-900 text-sm">{pkg.packageName}</h3>
                        <span className="font-mono font-black text-blue-700 text-sm shrink-0">
                          {formatINR(pkg.packagePrice)}
                        </span>
                      </div>
                      {pkg.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{pkg.description}</p>
                      )}
                      {pkg.includedServices && pkg.includedServices.length > 0 && (
                        <div className="space-y-1 pt-2 border-t border-slate-100">
                          {pkg.includedServices.slice(0, 4).map((s, idx) => (
                            <div key={idx} className="flex items-center gap-1.5 text-[11px] text-slate-600">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {s.serviceName} {s.quantity > 1 ? `(x${s.quantity})` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuotation(null);
                        setBuilderInquiry(null);
                        setBuilderService(null);
                        setBuilderPackage(pkg);
                        setIsBuilderOpen(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Quote with Package
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Individual Services Section */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              Studio Services ({filteredServices.length})
            </h2>
            {filteredServices.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                No individual services found in your studio library.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {filteredServices.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1">
                      <h3 className="font-bold text-slate-900 text-sm">{srv.name}</h3>
                      <p className="font-mono font-black text-blue-700 text-sm">
                        {formatINR(srv.basePrice)}{' '}
                        <span className="text-[11px] font-normal text-slate-400">/ {srv.unit}</span>
                      </p>
                      {srv.shortDescription && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">{srv.shortDescription}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuotation(null);
                        setBuilderInquiry(null);
                        setBuilderPackage(null);
                        setBuilderService(srv);
                        setIsBuilderOpen(true);
                      }}
                      className="w-full py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 font-bold text-xs transition cursor-pointer"
                    >
                      + Use in Quote
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quotation Builder / Revision Modal */}
      <QuotationBuilderModal
        isOpen={isBuilderOpen}
        editingQuotation={editingQuotation}
        preselectedInquiry={builderInquiry}
        preselectedPackage={builderPackage}
        preselectedService={builderService}
        customers={customers}
        studioServices={studioServices}
        studioPackages={studioPackages}
        studioProfile={studioProfile}
        onClose={() => {
          setIsBuilderOpen(false);
          setEditingQuotation(null);
        }}
        onSave={handleSaveQuotation}
      />

      {/* Convert to Booking 1-Click Modal */}
      {convertModalQuotation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-emerald-600" />
                Convert to Booking
              </h3>
              <button
                type="button"
                onClick={() => setConvertModalQuotation(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-full cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Converting quotation <strong>{convertModalQuotation.quotationNumber}</strong> for{' '}
              <strong>{convertModalQuotation.customerName}</strong> (
              {formatINR(convertModalQuotation.grandTotal)}).
            </p>

            <div className="bg-blue-50 p-3.5 rounded-2xl border border-blue-100 text-xs text-blue-900 space-y-1">
              <div className="font-bold">Automated 1-Click Creation:</div>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                <li>Customer Profile & Confirmed Booking</li>
                <li>Production Work Order & Calendar Schedule</li>
                <li>Official Invoice & Advance Payment Receipt</li>
              </ul>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Initial Advance Payment Received (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={advanceAmountInput}
                  onChange={(e) => setAdvanceAmountInput(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={paymentMethodInput}
                  onChange={(e) => setPaymentMethodInput(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                >
                  <option value="upi">UPI / GPay / PhonePe</option>
                  <option value="cash">Cash</option>
                  <option value="card">Credit / Debit Card</option>
                  <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConvertModalQuotation(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConverting}
                onClick={handleConvertQuotation}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
              >
                {isConverting ? 'Converting...' : 'Confirm & Create Booking'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmIds && deleteConfirmIds.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isDeleting && setDeleteConfirmIds(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Delete {deleteConfirmIds.length === 1 ? 'Quotation' : `${deleteConfirmIds.length} Quotations`}?
                </h3>
                <p className="text-xs text-slate-500">
                  This action permanently removes the selected quotation record from Firestore.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmIds(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
