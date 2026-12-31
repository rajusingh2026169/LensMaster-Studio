import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  Calendar, 
  CalendarDays,
  Camera, 
  Printer, 
  CheckCircle, 
  Clock, 
  DollarSign, 
  FileText, 
  Trash2, 
  Edit, 
  X,
  User,
  Filter,
  Users,
  Video,
  Sparkles,
  AlertTriangle,
  MapPin,
  Send,
  Sliders,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  History,
  Phone,
  Briefcase,
  CreditCard,
  Lock,
  RotateCcw,
  ClipboardList,
  CheckCircle2
} from 'lucide-react';
import { 
  Customer, 
  Booking, 
  BookingCustomerRequirements,
  BookingProgramItem,
  BookingScheduleDates,
  BookingServiceItem,
  JobType, 
  BookingStatus, 
  Employee, 
  Team, 
  CustomerRequirements, 
  TeamAssignment,
  PaymentMethod,
  PaymentRecord
} from '../types';
import { dbBookings, dbAssignments, dbPayments } from '../services/dbService';
import { useToast } from './Toast';
import OrderTrackingModal from './OrderTrackingModal';
import PaymentCollectionModal from './PaymentCollectionModal';
import BookingProgramsSection from './bookings/BookingProgramsSection';
import BookingRequirementsSection from './bookings/BookingRequirementsSection';
import BookingSummarySection from './bookings/BookingSummarySection';
import {
  computeBookingPaymentSummary,
  formatInrAmount,
  generateReceiptNumber,
  getBookingOrderNumber,
  getPaymentStatusMeta,
  roundCurrency,
} from '../utils/paymentUtils';
import {
  buildPersistableScheduleDates,
  computeBookingPricingSummary,
  computeServicesSubtotal,
  countPopulatedScheduleDates,
  createEmptyCustomerRequirements,
  createEmptyServiceItem,
  extractBookingScheduleDates,
  formatTimeDisplay,
  getEmptyScheduleDates,
  getPrimaryDeliveryDate,
  getPrimaryEventDate,
  getTodayIsoDate,
  GST_RATE_PRESETS,
  hasDetailedRequirementsData,
  PAYMENT_MODE_OPTIONS,
  resolveScheduleDateChange,
  sanitizeCustomerRequirements,
  sanitizePrograms,
  sanitizeServiceItems,
  SCHEDULE_DATE_FIELDS,
  ScheduleDateKey,
  SERVICE_PRESETS,
} from '../utils/bookingScheduleUtils';

interface BookingsProps {
  bookings: Booking[];
  customers: Customer[];
  employees?: Employee[];
  teams?: Team[];
  payments?: PaymentRecord[];
  studioProfile?: any;
  studioSettings?: any;
  currentUserLabel?: string;
  preselectedCustomer: Customer | null;
  clearPreselectedCustomer: () => void;
  openCreateTrigger?: number;
  onGenerateInvoice: (booking: Booking) => void;
}

const EVENT_TYPES = [
  'Wedding',
  'Pre-Wedding',
  'Birthday Party',
  'Corporate Event',
  'Anniversary',
  'Baby Shower / Naming Ceremony',
  'Maternity Shoot',
  'Product / Fashion Shoot',
  'Industrial Flex Printing',
  'Other'
];

export default function Bookings({
  bookings,
  customers,
  employees = [],
  teams = [],
  payments = [],
  studioProfile,
  studioSettings,
  currentUserLabel,
  preselectedCustomer,
  clearPreselectedCustomer,
  openCreateTrigger,
  onGenerateInvoice,
}: BookingsProps) {
  const { showSuccess, showError } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterJobType, setFilterJobType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(preselectedCustomer !== null || Boolean(openCreateTrigger && openCreateTrigger > 0));
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);

  // Tracking & Payment Modal Targets
  const [trackingBooking, setTrackingBooking] = useState<Booking | null>(null);
  const [paymentModalTarget, setPaymentModalTarget] = useState<{ booking: Booking; tab: 'collect' | 'history' } | null>(null);

  // Modal Tab
  type ModalTabId =
    | 'customer_dates'
    | 'programs'
    | 'requirements'
    | 'event_services'
    | 'payment'
    | 'assignment'
    | 'summary';
  const [modalTab, setModalTab] = useState<ModalTabId>('customer_dates');
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);

  // Core & Customer Form State
  const [customerId, setCustomerId] = useState(preselectedCustomer?.id || '');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [jobType, setJobType] = useState<JobType>('studio_shoot');
  const [subType, setSubType] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<BookingStatus>('pending');
  const [notes, setNotes] = useState('');

  // Independent Booking & Schedule Dates (12 separate fields)
  const [scheduleDates, setScheduleDates] = useState<Required<BookingScheduleDates>>(() =>
    getEmptyScheduleDates()
  );
  const [savedDatesSnapshot, setSavedDatesSnapshot] = useState<Partial<Record<ScheduleDateKey, string>>>({});
  const [allowClearDateKeys, setAllowClearDateKeys] = useState<Partial<Record<ScheduleDateKey, boolean>>>({});
  const [protectedDateNotice, setProtectedDateNotice] = useState('');

  // Event Information & Requirement Form State
  const [eventName, setEventName] = useState('');
  const [eventType, setEventType] = useState('Wedding');
  const [eventTime, setEventTime] = useState('10:00 AM');
  const [eventStartTime, setEventStartTime] = useState('');
  const [eventEndTime, setEventEndTime] = useState('');
  const [venue, setVenue] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [numberOfDays, setNumberOfDays] = useState(1);
  const [numberOfCameras, setNumberOfCameras] = useState(2);
  const [droneRequired, setDroneRequired] = useState(false);
  const [ledWallRequired, setLedWallRequired] = useState(false);
  const [craneRequired, setCraneRequired] = useState(false);
  const [liveStreamingRequired, setLiveStreamingRequired] = useState(false);
  const [photoEditingRequired, setPhotoEditingRequired] = useState(true);
  const [albumDesignRequired, setAlbumDesignRequired] = useState(true);
  const [albumPrintingRequired, setAlbumPrintingRequired] = useState(true);
  const [videoEditingRequired, setVideoEditingRequired] = useState(true);
  const [highlightReelRequired, setHighlightReelRequired] = useState(true);
  const [specialInstructions, setSpecialInstructions] = useState('');

  // Multi-row Work / Service Details State
  const [serviceItems, setServiceItems] = useState<BookingServiceItem[]>([]);

  // Section 1: Multiple Programs / Events State
  const [programs, setPrograms] = useState<BookingProgramItem[]>([]);

  // Section 2: Detailed Customer Requirements & Separate Internal Studio Notes
  const [detailedRequirements, setDetailedRequirements] =
    useState<BookingCustomerRequirements>(() => createEmptyCustomerRequirements());
  const [internalStudioNotes, setInternalStudioNotes] = useState('');

  // Payment Details Form State
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [gstRate, setGstRate] = useState<number>(0);
  const [advancePaid, setAdvancePaid] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState<string>(getTodayIsoDate());
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('cash');

  // Team & Staff Assignment Form State
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [assignedLeaderId, setAssignedLeaderId] = useState('');
  const [assignedPhotographerIds, setAssignedPhotographerIds] = useState<string[]>([]);
  const [assignedCinematographerIds, setAssignedCinematographerIds] = useState<string[]>([]);
  const [assignedDroneOperatorId, setAssignedDroneOperatorId] = useState('');
  const [assignedVideoEditorId, setAssignedVideoEditorId] = useState('');
  const [assignedPhotoEditorId, setAssignedPhotoEditorId] = useState('');
  const [assignedAlbumDesignerId, setAssignedAlbumDesignerId] = useState('');
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [assignedHelperId, setAssignedHelperId] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-filled customer reference
  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  // Existing recorded transactions for the booking being edited (prevents overwriting payment history)
  const editingBookingPayments = useMemo(() => {
    if (!editingBooking) return [];
    return payments.filter(
      (p) => p.bookingId === editingBooking.id && p.status !== 'refund' && (Number(p.amount) || 0) > 0
    );
  }, [editingBooking, payments]);

  const hasRecordedPaymentsOnEdit = editingBookingPayments.length > 0;

  // Services subtotal helper
  const servicesSubtotal = useMemo(
    () => computeServicesSubtotal(serviceItems),
    [serviceItems]
  );

  // Pricing summary helper (Base -> Discount -> GST -> Final Payable -> Remaining Due)
  const pricingSummary = useMemo(
    () => computeBookingPricingSummary(totalAmount, discountAmount, gstRate, advancePaid),
    [totalAmount, discountAmount, gstRate, advancePaid]
  );

  // Active Event Date used for double-booking conflict detection (independent of Booking Date)
  const activeConflictDate = scheduleDates.eventDate || scheduleDates.bookingDate;

  // DOUBLE BOOKING PREVENTION DETECTOR
  // Checks which teams and staff are already booked on the selected Event Date
  const doubleBookingConflicts = useMemo(() => {
    if (!activeConflictDate) return [];
    const conflicts: string[] = [];

    // Filter existing bookings on same event date (excluding current edited booking)
    const sameDateBookings = bookings.filter(
      (b) =>
        getPrimaryEventDate(b) === activeConflictDate &&
        b.id !== editingBooking?.id &&
        b.status !== 'cancelled'
    );

    if (sameDateBookings.length === 0) return [];

    // Check Team conflict
    if (selectedTeamId) {
      const busyTeamBooking = sameDateBookings.find(b => b.assignment?.teamId === selectedTeamId);
      if (busyTeamBooking) {
        const teamObj = teams.find(t => t.id === selectedTeamId);
        conflicts.push(`Team "${teamObj?.name || 'Selected Team'}" is already booked for "${busyTeamBooking.subType}" on ${activeConflictDate}.`);
      }
    }

    // Consolidated assigned staff
    const selectedStaffIds = [
      assignedLeaderId,
      ...assignedPhotographerIds,
      ...assignedCinematographerIds,
      assignedDroneOperatorId,
      assignedVideoEditorId,
      assignedPhotoEditorId,
      assignedAlbumDesignerId,
      assignedDriverId,
      assignedHelperId,
    ].filter(Boolean);

    // Check Staff conflicts
    selectedStaffIds.forEach((empId) => {
      const busyBooking = sameDateBookings.find(b => 
        b.assignment?.assignedEmployeeIds?.includes(empId) ||
        b.assignment?.teamLeaderId === empId ||
        b.assignment?.photographerIds?.includes(empId) ||
        b.assignment?.cinematographerIds?.includes(empId) ||
        b.assignment?.droneOperatorId === empId
      );

      if (busyBooking) {
        const emp = employees.find(e => e.id === empId);
        if (emp) {
          conflicts.push(`Employee ${emp.name} (${emp.role}) is already assigned to "${busyBooking.subType}" on ${activeConflictDate}.`);
        }
      }
    });

    return conflicts;
  }, [
    activeConflictDate,
    selectedTeamId,
    assignedLeaderId,
    assignedPhotographerIds,
    assignedCinematographerIds,
    assignedDroneOperatorId,
    assignedVideoEditorId,
    assignedPhotoEditorId,
    assignedAlbumDesignerId,
    assignedDriverId,
    assignedHelperId,
    bookings,
    editingBooking,
    employees,
    teams
  ]);

  React.useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      handleOpenCreate();
    }
  }, [openCreateTrigger]);

  // Handle independent schedule date change with accidental-deletion guard on edit
  const handleScheduleDateChange = (key: ScheduleDateKey, nextValue: string) => {
    const result = resolveScheduleDateChange(
      key,
      nextValue,
      editingBooking ? savedDatesSnapshot : {},
      allowClearDateKeys
    );
    if (result.blocked) {
      const fieldMeta = SCHEDULE_DATE_FIELDS.find((f) => f.key === key);
      setProtectedDateNotice(
        `"${fieldMeta?.label || key}" has a previously saved date (${result.value}). Click "Clear" next to the field to remove it intentionally.`
      );
      return;
    }
    setProtectedDateNotice('');
    setScheduleDates((prev) => ({
      ...prev,
      [key]: result.value,
    }));
  };

  const handleToggleExplicitClear = (key: ScheduleDateKey) => {
    setAllowClearDateKeys((prev) => ({ ...prev, [key]: true }));
    setScheduleDates((prev) => ({ ...prev, [key]: '' }));
    setProtectedDateNotice('');
  };

  const handleRestoreSavedDate = (key: ScheduleDateKey) => {
    const original = savedDatesSnapshot[key];
    if (!original) return;
    setAllowClearDateKeys((prev) => ({ ...prev, [key]: false }));
    setScheduleDates((prev) => ({ ...prev, [key]: original }));
    setProtectedDateNotice('');
  };

  // Service rows helpers
  const handleAddServiceRow = () => {
    setServiceItems((prev) => [...prev, createEmptyServiceItem()]);
  };

  const handleUpdateServiceRow = (
    id: string,
    patch: Partial<BookingServiceItem>
  ) => {
    setServiceItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveServiceRow = (id: string) => {
    setServiceItems((prev) => prev.filter((row) => row.id !== id));
  };

  // Handle open modal for create
  const handleOpenCreate = () => {
    const today = getTodayIsoDate();
    setEditingBooking(null);
    setCustomerId(preselectedCustomer?.id || '');
    setAlternatePhone('');
    setJobType('studio_shoot');
    setSubType('');
    setDescription('');
    setStatus('pending');
    setNotes('');

    // Independent dates: Booking Date defaults to today; all other dates stay blank
    setScheduleDates(getEmptyScheduleDates(today));
    setSavedDatesSnapshot({});
    setAllowClearDateKeys({});
    setProtectedDateNotice('');

    // Event Info & Requirements reset
    setEventName('');
    setEventType('Wedding');
    setEventTime('10:00 AM');
    setEventStartTime('');
    setEventEndTime('');
    setVenue('');
    setVenueAddress('');
    setNumberOfDays(1);
    setNumberOfCameras(2);
    setDroneRequired(false);
    setLedWallRequired(false);
    setCraneRequired(false);
    setLiveStreamingRequired(false);
    setPhotoEditingRequired(true);
    setAlbumDesignRequired(true);
    setAlbumPrintingRequired(true);
    setVideoEditingRequired(true);
    setHighlightReelRequired(true);
    setSpecialInstructions('');

    // Services reset
    setServiceItems([]);

    // Programs & Detailed Requirements reset
    setPrograms([]);
    setDetailedRequirements(createEmptyCustomerRequirements());
    setInternalStudioNotes('');

    // Payment reset
    setTotalAmount(0);
    setDiscountAmount(0);
    setGstRate(0);
    setAdvancePaid(0);
    setPaymentDate(today);
    setPaymentMode('cash');

    // Assignments reset
    setSelectedTeamId('');
    setAssignedLeaderId('');
    setAssignedPhotographerIds([]);
    setAssignedCinematographerIds([]);
    setAssignedDroneOperatorId('');
    setAssignedVideoEditorId('');
    setAssignedPhotoEditorId('');
    setAssignedAlbumDesignerId('');
    setAssignedDriverId('');
    setAssignedHelperId('');

    setModalTab('customer_dates');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Handle open modal for edit
  const handleOpenEdit = (booking: Booking) => {
    const extractedDates = extractBookingScheduleDates(booking);
    setEditingBooking(booking);
    setCustomerId(booking.customerId);
    setAlternatePhone(booking.alternatePhone || '');
    setJobType(booking.jobType);
    setSubType(booking.subType);
    setDescription(booking.description || '');
    setStatus(booking.status);
    setNotes(booking.notes || '');

    // Preload ALL saved dates accurately with accidental-deletion snapshot
    setScheduleDates(extractedDates);
    setSavedDatesSnapshot({ ...extractedDates });
    setAllowClearDateKeys({});
    setProtectedDateNotice('');

    // Event Info & Requirements preload (reset defaults first so prior edit state never leaks)
    const req = booking.requirements;
    setEventName(booking.eventName || req?.eventName || '');
    setEventType(req?.eventType || 'Wedding');
    setEventTime(req?.eventTime || '10:00 AM');
    setEventStartTime(booking.eventStartTime || req?.eventStartTime || '');
    setEventEndTime(booking.eventEndTime || req?.eventEndTime || '');
    setVenue(req?.venue || '');
    setVenueAddress(booking.venueAddress || req?.venueAddress || '');
    setNumberOfDays(req?.numberOfDays || 1);
    setNumberOfCameras(req?.numberOfCameras || 2);
    setDroneRequired(!!req?.droneRequired);
    setLedWallRequired(!!req?.ledWallRequired);
    setCraneRequired(!!req?.craneRequired);
    setLiveStreamingRequired(!!req?.liveStreamingRequired);
    setPhotoEditingRequired(req ? !!req.photoEditingRequired : true);
    setAlbumDesignRequired(req ? !!req.albumDesignRequired : true);
    setAlbumPrintingRequired(req ? !!req.albumPrintingRequired : true);
    setVideoEditingRequired(req ? !!req.videoEditingRequired : true);
    setHighlightReelRequired(req ? !!req.highlightReelRequired : true);
    setSpecialInstructions(req?.specialInstructions || '');

    // Services preload
    setServiceItems(
      Array.isArray(booking.services)
        ? booking.services.map((item) => ({
            ...item,
            workStartDate: item.workStartDate || '',
            expectedCompletionDate: item.expectedCompletionDate || '',
            deliveryDate: item.deliveryDate || '',
            workNotes: item.workNotes || '',
          }))
        : []
    );

    // Programs & Detailed Requirements preload
    setPrograms(
      Array.isArray(booking.programs)
        ? booking.programs.map((p) => ({
            ...p,
            services: Array.isArray(p.services) ? [...p.services] : [],
          }))
        : []
    );
    const savedDetailed = booking.detailedRequirements;
    setDetailedRequirements(
      savedDetailed
        ? {
            ...createEmptyCustomerRequirements(),
            ...savedDetailed,
            photographyRequirements: Array.isArray(savedDetailed.photographyRequirements)
              ? [...savedDetailed.photographyRequirements]
              : [],
            videographyRequirements: Array.isArray(savedDetailed.videographyRequirements)
              ? [...savedDetailed.videographyRequirements]
              : [],
            referenceFiles: Array.isArray(savedDetailed.referenceFiles)
              ? [...savedDetailed.referenceFiles]
              : [],
            customRequirements: Array.isArray(savedDetailed.customRequirements)
              ? savedDetailed.customRequirements.map((c) => ({ ...c }))
              : [],
          }
        : createEmptyCustomerRequirements()
    );
    setInternalStudioNotes(booking.internalStudioNotes || '');

    // Payment preload (preserve legacy bookings with no subtotalAmount/discount/GST)
    setTotalAmount(
      booking.subtotalAmount !== undefined ? booking.subtotalAmount : booking.totalAmount
    );
    setDiscountAmount(booking.discountAmount || 0);
    setGstRate(booking.gstRate || 0);
    setAdvancePaid(booking.advancePaid);
    setPaymentDate(booking.paymentDate || getTodayIsoDate());
    setPaymentMode(booking.paymentMode || 'cash');

    // Assignments preload (reset first so prior edit state never leaks)
    const asgn = booking.assignment;
    setSelectedTeamId(asgn?.teamId || '');
    setAssignedLeaderId(asgn?.teamLeaderId || '');
    setAssignedPhotographerIds(asgn?.photographerIds || []);
    setAssignedCinematographerIds(asgn?.cinematographerIds || []);
    setAssignedDroneOperatorId(asgn?.droneOperatorId || '');
    setAssignedVideoEditorId(asgn?.videoEditorId || '');
    setAssignedPhotoEditorId(asgn?.photoEditorId || '');
    setAssignedAlbumDesignerId(asgn?.albumDesignerId || '');
    setAssignedDriverId(asgn?.driverId || '');
    setAssignedHelperId(asgn?.helperId || '');

    setModalTab('customer_dates');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Submit Booking Form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!customerId) {
      setModalTab('customer_dates');
      setErrorMsg('Please select a customer.');
      return;
    }
    if (!subType.trim()) {
      setModalTab('customer_dates');
      setErrorMsg('Please enter a job title or event subtype.');
      return;
    }
    if (!scheduleDates.bookingDate) {
      setModalTab('customer_dates');
      setErrorMsg('Please select a Booking Date.');
      return;
    }

    const customer = customers.find(c => c.id === customerId);
    if (!customer) {
      setModalTab('customer_dates');
      setErrorMsg('Selected customer is invalid.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    const persistableDates = buildPersistableScheduleDates(scheduleDates);
    const cleanBookingDate = scheduleDates.bookingDate || getTodayIsoDate();
    const cleanEventDate = scheduleDates.eventDate || '';
    const cleanEventEndDate = scheduleDates.eventEndDate || '';
    const cleanFinalDelivery = scheduleDates.finalProjectDeliveryDate || '';
    const cleanServices = sanitizeServiceItems(serviceItems);
    const displayEventTime = formatTimeDisplay(eventStartTime, eventEndTime, eventTime);

    // Prepare Requirements Payload (never overwrite eventDate with bookingDate)
    const requirementsObj: CustomerRequirements = {
      eventType,
      eventName: eventName.trim() || undefined,
      eventDate: cleanEventDate,
      eventEndDate: cleanEventEndDate || undefined,
      eventTime: displayEventTime,
      eventStartTime: eventStartTime.trim() || undefined,
      eventEndTime: eventEndTime.trim() || undefined,
      venue: venue.trim(),
      venueAddress: venueAddress.trim() || undefined,
      numberOfDays: Number(numberOfDays) || 1,
      numberOfCameras: Number(numberOfCameras) || 1,
      droneRequired,
      ledWallRequired,
      craneRequired,
      liveStreamingRequired,
      photoEditingRequired,
      albumDesignRequired,
      albumPrintingRequired,
      videoEditingRequired,
      highlightReelRequired,
      requiredDeliveryDate: cleanFinalDelivery,
      specialInstructions: specialInstructions.trim() || undefined,
    };

    // Prepare Team Assignment Payload
    const teamObj = teams.find(t => t.id === selectedTeamId);
    const leaderObj = employees.find(e => e.id === assignedLeaderId);
    const photoObjs = employees.filter(e => assignedPhotographerIds.includes(e.id));
    const cineObjs = employees.filter(e => assignedCinematographerIds.includes(e.id));
    const droneObj = employees.find(e => e.id === assignedDroneOperatorId);
    const vEditObj = employees.find(e => e.id === assignedVideoEditorId);
    const pEditObj = employees.find(e => e.id === assignedPhotoEditorId);
    const albumObj = employees.find(e => e.id === assignedAlbumDesignerId);
    const driverObj = employees.find(e => e.id === assignedDriverId);
    const helperObj = employees.find(e => e.id === assignedHelperId);

    const allAssignedEmpIds = Array.from(new Set([
      assignedLeaderId,
      ...assignedPhotographerIds,
      ...assignedCinematographerIds,
      assignedDroneOperatorId,
      assignedVideoEditorId,
      assignedPhotoEditorId,
      assignedAlbumDesignerId,
      assignedDriverId,
      assignedHelperId
    ].filter(Boolean)));

    const assignmentObj: TeamAssignment = {
      teamId: selectedTeamId || undefined,
      teamName: teamObj ? teamObj.name : undefined,
      teamLeaderId: assignedLeaderId || undefined,
      teamLeaderName: leaderObj ? leaderObj.name : undefined,
      photographerIds: assignedPhotographerIds,
      photographerNames: photoObjs.map(p => p.name),
      cinematographerIds: assignedCinematographerIds,
      cinematographerNames: cineObjs.map(c => c.name),
      droneOperatorId: assignedDroneOperatorId || undefined,
      droneOperatorName: droneObj ? droneObj.name : undefined,
      videoEditorId: assignedVideoEditorId || undefined,
      videoEditorName: vEditObj ? vEditObj.name : undefined,
      photoEditorId: assignedPhotoEditorId || undefined,
      photoEditorName: pEditObj ? pEditObj.name : undefined,
      albumDesignerId: assignedAlbumDesignerId || undefined,
      albumDesignerName: albumObj ? albumObj.name : undefined,
      driverId: assignedDriverId || undefined,
      driverName: driverObj ? driverObj.name : undefined,
      helperId: assignedHelperId || undefined,
      helperName: helperObj ? helperObj.name : undefined,
      assignedEmployeeIds: allAssignedEmpIds
    };

    try {
      let savedBookingId = '';
      const cleanTotal = pricingSummary.finalTotal;
      const cleanAdvanceInput = pricingSummary.advancePaid;
      const studioIdVal = studioProfile?.id || studioProfile?.uid || studioProfile?.studioId;

      if (editingBooking) {
        savedBookingId = editingBooking.id;
        const existingSummary = computeBookingPaymentSummary(editingBooking, editingBookingPayments);
        // Preserve payment history: if recorded transactions exist, do not allow arbitrary edit overwrite
        const effectivePaid = hasRecordedPaymentsOnEdit
          ? existingSummary.paidAmount
          : Math.min(cleanAdvanceInput, cleanTotal > 0 ? cleanTotal : cleanAdvanceInput);
        const recalculatedBalance = Math.max(0, roundCurrency(cleanTotal - effectivePaid));
        const recalculatedSummary = computeBookingPaymentSummary(
          {
            ...editingBooking,
            totalAmount: cleanTotal,
            advancePaid: effectivePaid,
            balanceDue: recalculatedBalance,
          },
          editingBookingPayments
        );

        await dbBookings.update(editingBooking.id, {
          customerId,
          customerName: customer.name,
          customerPhone: customer.phone,
          alternatePhone: alternatePhone.trim() || '',
          jobType,
          subType: subType.trim(),
          description: description.trim() || '',
          bookingDate: cleanBookingDate,
          eventDate: cleanEventDate,
          eventEndDate: cleanEventEndDate,
          deliveryDate: cleanFinalDelivery,
          eventName: eventName.trim() || '',
          venueAddress: venueAddress.trim() || '',
          eventStartTime: eventStartTime.trim() || '',
          eventEndTime: eventEndTime.trim() || '',
          scheduleDates: persistableDates,
          services: cleanServices,
          programs: sanitizePrograms(programs),
          detailedRequirements: sanitizeCustomerRequirements(detailedRequirements),
          internalStudioNotes: internalStudioNotes.trim() || '',
          status,
          subtotalAmount: pricingSummary.baseAmount,
          discountAmount: pricingSummary.discountAmount,
          gstRate: pricingSummary.gstRate,
          gstAmount: pricingSummary.gstAmount,
          paymentDate: paymentDate || '',
          paymentMode,
          totalAmount: cleanTotal,
          advancePaid: effectivePaid,
          balanceDue: recalculatedBalance,
          paymentStatus: recalculatedSummary.status,
          notes: notes.trim() || '',
          requirements: requirementsObj,
          assignment: assignmentObj,
        });
        showSuccess(`Updated order "${subType.trim()}"`);
      } else {
        if (cleanTotal > 0 && cleanAdvanceInput > cleanTotal) {
          setModalTab('payment');
          setErrorMsg('Advance received cannot exceed the final payable order amount.');
          setIsSubmitting(false);
          return;
        }
        const initialBalance = Math.max(0, roundCurrency(cleanTotal - cleanAdvanceInput));
        const initialPaymentStatus =
          cleanTotal > 0 && initialBalance <= 0
            ? 'paid'
            : cleanAdvanceInput > 0
            ? 'advance_received'
            : 'unpaid';

        savedBookingId = await dbBookings.add({
          ...(studioIdVal ? { studioId: studioIdVal } : {}),
          customerId,
          customerName: customer.name,
          customerPhone: customer.phone,
          alternatePhone: alternatePhone.trim() || '',
          jobType,
          subType: subType.trim(),
          description: description.trim() || '',
          bookingDate: cleanBookingDate,
          eventDate: cleanEventDate,
          eventEndDate: cleanEventEndDate,
          deliveryDate: cleanFinalDelivery,
          eventName: eventName.trim() || '',
          venueAddress: venueAddress.trim() || '',
          eventStartTime: eventStartTime.trim() || '',
          eventEndTime: eventEndTime.trim() || '',
          scheduleDates: persistableDates,
          services: cleanServices,
          programs: sanitizePrograms(programs),
          detailedRequirements: sanitizeCustomerRequirements(detailedRequirements),
          internalStudioNotes: internalStudioNotes.trim() || '',
          status,
          subtotalAmount: pricingSummary.baseAmount,
          discountAmount: pricingSummary.discountAmount,
          gstRate: pricingSummary.gstRate,
          gstAmount: pricingSummary.gstAmount,
          paymentDate: paymentDate || '',
          paymentMode,
          totalAmount: cleanTotal,
          advancePaid: cleanAdvanceInput,
          balanceDue: initialBalance,
          paymentStatus: initialPaymentStatus,
          notes: notes.trim() || '',
          requirements: requirementsObj,
          assignment: assignmentObj,
        });

        // Log initial advance payment as a separate transaction in Firestore
        if (savedBookingId && cleanAdvanceInput > 0) {
          const orderNo = getBookingOrderNumber({ id: savedBookingId });
          const payDate = paymentDate || getTodayIsoDate();
          const isFull = cleanTotal > 0 && initialBalance <= 0;
          await dbPayments.add({
            ...(studioIdVal ? { studioId: studioIdVal } : {}),
            bookingId: savedBookingId,
            bookingNumber: orderNo,
            receiptNumber: generateReceiptNumber(payDate),
            customerId,
            customerName: customer.name,
            customerPhone: customer.phone,
            serviceTitle: subType.trim(),
            amount: cleanAdvanceInput,
            orderTotalAmount: cleanTotal,
            previousBalance: cleanTotal,
            remainingBalance: initialBalance,
            paymentMethod: paymentMode,
            paymentType: isFull ? 'full' : 'advance',
            paymentDate: payDate,
            status: isFull ? 'fully_paid' : 'advance_received',
            notes: 'Initial advance received at booking creation',
            collectedBy: currentUserLabel || 'Studio Admin',
          });
        }

        showSuccess(`Created order "${subType.trim()}"`);
      }

      // Sync to assignments subcollection
      if (savedBookingId) {
        await dbAssignments.setAssignment(savedBookingId, {
          ...assignmentObj,
          bookingDate: cleanEventDate || cleanBookingDate,
        });
      }

      setIsModalOpen(false);
      clearPreselectedCustomer();
    } catch (error: any) {
      console.error(error);
      const msg = error?.message || 'Failed to save order.';
      setErrorMsg(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete booking
  const handleDelete = async (id: string) => {
    if (isDeleting) return;
    const targetBooking = bookings.find(b => b.id === id);
    const label = targetBooking ? `order "${targetBooking.subType}"` : 'this order';

    if (confirm(`Are you sure you want to delete ${label}?`)) {
      setIsDeleting(id);
      try {
        await dbBookings.delete(id);
        await dbAssignments.deleteAssignment(id);
        showSuccess(`Deleted ${label}`);
      } catch (error: any) {
        showError('Failed to delete order.');
      } finally {
        setIsDeleting(null);
      }
    }
  };

  // Filtered Bookings
  const filteredBookings = bookings.filter((b) => {
    const matchesSearch =
      b.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.customerPhone.includes(searchQuery) ||
      b.subType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.description && b.description.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesJobType = filterJobType === 'all' || b.jobType === filterJobType;
    const matchesStatus = filterStatus === 'all' || b.status === filterStatus;

    return matchesSearch && matchesJobType && matchesStatus;
  });

  const getStatusBadge = (s: BookingStatus) => {
    switch (s) {
      case 'completed': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'delivered': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'designing': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'printing': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'cancelled': return 'bg-rose-50 text-rose-700 border-rose-200';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600 font-bold">
              <Camera className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              Orders & Event Bookings
            </h1>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Define customer requirements, assign photography teams & track production.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-blue-500/20"
        >
          <Plus className="h-4 w-4 stroke-[3]" />
          New Order / Booking
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search bookings by customer name, phone, or event type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterJobType}
            onChange={(e) => setFilterJobType(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Units</option>
            <option value="studio_shoot">Photo Studio</option>
            <option value="printing_press">Printing Press</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="designing">Designing</option>
            <option value="printing">Printing</option>
            <option value="completed">Completed</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Orders List */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-100">
          <Calendar className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">No orders found</h3>
          <p className="text-slate-500 text-xs mt-1">Create an order or adjust your search filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredBookings.map((b) => {
            const bookingPayments = payments.filter((p) => p.bookingId === b.id);
            const paySummary = computeBookingPaymentSummary(b, bookingPayments);
            const payMeta = getPaymentStatusMeta(paySummary.status);
            const orderNo = getBookingOrderNumber(b);

            return (
            <motion.div
              layout
              key={b.id}
              className="bg-white rounded-2xl border border-[#E1EAF5] shadow-2xs hover:shadow-md hover:border-[#087BFF]/40 transition overflow-hidden"
            >
              {/* 1. BOOKING HEADER */}
              <div className="px-4 sm:px-5 py-3 bg-[#F5F8FC] border-b border-[#E1EAF5] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono font-extrabold text-[#071B3A] bg-white border border-[#E1EAF5] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                    #{orderNo}
                  </span>

                  <span className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full border whitespace-nowrap ${getStatusBadge(b.status)}`}>
                    {b.status}
                  </span>
                </div>

                <span className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full border whitespace-nowrap ${payMeta.badgeClass}`}>
                  {payMeta.label}
                </span>
              </div>

              {/* MAIN CONTENT: 2. BOOKING INFO | 3. EVENT DETAILS | 4. PAYMENT SUMMARY */}
              <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* 2. BOOKING INFORMATION */}
                <div className="lg:col-span-4 min-w-0 space-y-2.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                      Booking Information
                    </p>
                    <h3 className="text-base font-black text-[#14233F] font-display leading-snug break-words">
                      {b.subType}
                    </h3>
                  </div>

                  <div className="space-y-1 text-xs">
                    <p className="flex items-center gap-1.5 text-[#14233F] font-semibold min-w-0">
                      <User className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                      <span className="truncate">{b.customerName}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-[#718096] font-medium tabular-nums min-w-0">
                      <Phone className="h-3.5 w-3.5 text-[#0B2450]/70 shrink-0" />
                      <span className="truncate">{b.customerPhone}</span>
                    </p>
                  </div>

                  <div className="pt-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0B2450] bg-[#EAF3FF] border border-[#D5E8FF] px-2.5 py-1 rounded-lg">
                      {b.jobType === 'studio_shoot' ? (
                        <>
                          <Camera className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                          <span>Photo Studio</span>
                        </>
                      ) : (
                        <>
                          <Printer className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                          <span>Printing Press</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* 3. EVENT DETAILS */}
                <div className="lg:col-span-5 min-w-0 pt-4 border-t border-[#E1EAF5] lg:pt-0 lg:border-t-0 lg:border-l lg:pl-5 space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
                    Event Details
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#718096] font-medium flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#0B2450]/70 shrink-0" />
                        <span>Event Date</span>
                      </p>
                      <p className="font-bold text-[#14233F] tabular-nums mt-0.5 truncate">
                        {getPrimaryEventDate(b) || '—'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] text-[#718096] font-medium flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                        <span>Delivery Date</span>
                      </p>
                      <p className="font-bold text-[#087BFF] tabular-nums mt-0.5 truncate">
                        {getPrimaryDeliveryDate(b) || '—'}
                      </p>
                    </div>

                    {b.requirements && (
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#718096] font-medium flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#0B2450]/70 shrink-0" />
                          <span>Event Location</span>
                        </p>
                        <p
                          className="font-semibold text-[#14233F] mt-0.5 truncate"
                          title={b.requirements.venue || 'No Venue'}
                        >
                          {b.requirements.venue || 'No Venue'}
                        </p>
                      </div>
                    )}

                    {(b.assignment?.teamName || b.requirements) && (
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#718096] font-medium flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                          <span>Team / Camera</span>
                        </p>
                        <div className="mt-0.5 space-y-1">
                          {b.assignment?.teamName && (
                            <p
                              className="font-bold text-[#0B2450] truncate"
                              title={`Team: ${b.assignment.teamName}`}
                            >
                              {b.assignment.teamName}
                            </p>
                          )}
                          {b.requirements && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-[#4A5B75]">
                              <span className="bg-[#F5F8FC] border border-[#E1EAF5] px-2 py-0.5 rounded whitespace-nowrap">
                                🎥 {b.requirements.numberOfCameras || 1} Cameras
                              </span>
                              {b.requirements.droneRequired && (
                                <span className="bg-[#EAF3FF] text-[#087BFF] px-2 py-0.5 rounded font-bold whitespace-nowrap">
                                  🛸 Drone
                                </span>
                              )}
                              {b.requirements.albumPrintingRequired && (
                                <span className="bg-[#EAF3FF] text-[#0B2450] px-2 py-0.5 rounded font-bold whitespace-nowrap">
                                  📖 Album
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. PAYMENT SUMMARY */}
                <div className="lg:col-span-3 min-w-0 pt-4 border-t border-[#E1EAF5] lg:pt-0 lg:border-t-0 lg:border-l lg:pl-5 space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
                    Payment Summary
                  </p>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#718096] font-medium">Total</span>
                      <span className="text-sm font-black text-[#14233F] tabular-nums">
                        {formatInrAmount(paySummary.totalAmount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#718096] font-medium">Paid</span>
                      <span className="font-bold text-emerald-600 tabular-nums">
                        {formatInrAmount(paySummary.paidAmount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#718096] font-medium">Remaining Due</span>
                      {paySummary.remainingBalance > 0 ? (
                        <span className="font-bold text-rose-600 tabular-nums">
                          {formatInrAmount(paySummary.remainingBalance)}
                        </span>
                      ) : (
                        <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          Cleared
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#718096]">
                      <span>Progress</span>
                      <span className="tabular-nums text-[#14233F] font-bold">
                        {paySummary.progressPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#EAF3FF] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${payMeta.barClass}`}
                        style={{ width: `${paySummary.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. ACTION BUTTONS */}
              <div className="px-4 sm:px-5 py-3 bg-[#F5F8FC]/70 border-t border-[#E1EAF5] flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {paySummary.remainingBalance > 0 && b.status !== 'cancelled' && (
                    <button
                      onClick={() => setPaymentModalTarget({ booking: b, tab: 'collect' })}
                      className="px-3.5 py-2 text-xs font-bold bg-[#087BFF] text-white hover:bg-[#0663D1] rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap"
                      title="Collect Payment"
                    >
                      <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                      <span>Collect Payment</span>
                    </button>
                  )}

                  <button
                    onClick={() => setPaymentModalTarget({ booking: b, tab: 'history' })}
                    className="px-3 py-2 text-xs font-bold bg-white text-[#071B3A] border border-[#E1EAF5] hover:bg-[#EAF3FF] hover:border-[#B3D4FF] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="View Payment History & Receipts"
                  >
                    <History className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                    <span>History ({paySummary.transactionCount})</span>
                  </button>

                  <button
                    onClick={() => setTrackingBooking(b)}
                    className="px-3.5 py-2 text-xs font-bold bg-[#071B3A] text-white hover:bg-[#0B2450] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="Track Order Progress"
                  >
                    <Sliders className="h-3.5 w-3.5 shrink-0" />
                    <span>Track</span>
                  </button>

                  {(countPopulatedScheduleDates(b.scheduleDates) > 0 ||
                    (b.services && b.services.length > 0) ||
                    (b.programs && b.programs.length > 0) ||
                    hasDetailedRequirementsData(b.detailedRequirements) ||
                    Boolean(b.internalStudioNotes?.trim()) ||
                    b.alternatePhone ||
                    b.venueAddress ||
                    b.eventName) && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedScheduleId((prev) => (prev === b.id ? null : b.id))
                      }
                      className="px-3 py-2 text-xs font-bold bg-white text-[#0B2450] border border-[#E1EAF5] hover:bg-[#EAF3FF] hover:border-[#B3D4FF] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                      title="View Saved Programs, Requirements & Schedule"
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                      <span>
                        Details
                        {b.programs && b.programs.length > 0
                          ? ` (${b.programs.length})`
                          : b.services && b.services.length > 0
                          ? ` (${b.services.length})`
                          : ''}
                      </span>
                      {expandedScheduleId === b.id ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <button
                    onClick={() => onGenerateInvoice(b)}
                    className="px-3 py-2 text-xs font-bold text-[#087BFF] bg-[#EAF3FF] hover:bg-[#087BFF] hover:text-white border border-[#B3D4FF] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="Generate Invoice"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>Invoice</span>
                  </button>

                  <button
                    onClick={() => handleOpenEdit(b)}
                    className="px-3 py-2 text-xs font-bold text-[#14233F] bg-white hover:bg-[#EAF3FF] border border-[#E1EAF5] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="Edit Order"
                  >
                    <Edit className="h-3.5 w-3.5 text-[#0B2450] shrink-0" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => handleDelete(b.id)}
                    className="px-3 py-2 text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="Delete Order"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* EXPANDABLE SAVED PROGRAMS, REQUIREMENTS, SCHEDULE & SERVICES DETAILS */}
              {expandedScheduleId === b.id && (() => {
                const allDates = extractBookingScheduleDates(b);
                const populatedDateFields = SCHEDULE_DATE_FIELDS.filter(
                  (f) => Boolean(allDates[f.key])
                );
                const timeText = formatTimeDisplay(
                  b.eventStartTime || b.requirements?.eventStartTime,
                  b.eventEndTime || b.requirements?.eventEndTime,
                  b.requirements?.eventTime
                );
                const hasSavedProgramsOrReqs =
                  (b.programs && b.programs.length > 0) ||
                  hasDetailedRequirementsData(b.detailedRequirements) ||
                  Boolean(b.internalStudioNotes?.trim());
                return (
                  <div className="px-4 sm:px-5 py-4 bg-white border-t border-[#E1EAF5] space-y-4">
                    {hasSavedProgramsOrReqs && (
                      <BookingSummarySection
                        compact
                        programs={b.programs || []}
                        requirements={b.detailedRequirements}
                        specialInstructions={b.requirements?.specialInstructions}
                        internalStudioNotes={b.internalStudioNotes}
                      />
                    )}
                    {(b.eventName || b.requirements?.eventName || b.alternatePhone || b.venueAddress || b.requirements?.venueAddress || timeText) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl p-3">
                        {(b.eventName || b.requirements?.eventName) && (
                          <div>
                            <p className="text-[10px] font-bold uppercase text-[#718096]">Event Name</p>
                            <p className="font-bold text-[#14233F] mt-0.5">{b.eventName || b.requirements?.eventName}</p>
                          </div>
                        )}
                        {b.alternatePhone && (
                          <div>
                            <p className="text-[10px] font-bold uppercase text-[#718096]">Alternate Mobile</p>
                            <p className="font-bold text-[#14233F] tabular-nums mt-0.5">{b.alternatePhone}</p>
                          </div>
                        )}
                        {timeText && (
                          <div>
                            <p className="text-[10px] font-bold uppercase text-[#718096]">Event Time</p>
                            <p className="font-bold text-[#14233F] tabular-nums mt-0.5">{timeText}</p>
                          </div>
                        )}
                        {(b.venueAddress || b.requirements?.venueAddress) && (
                          <div className="sm:col-span-2 lg:col-span-1">
                            <p className="text-[10px] font-bold uppercase text-[#718096]">Venue Address</p>
                            <p className="font-semibold text-[#14233F] mt-0.5 break-words">{b.venueAddress || b.requirements?.venueAddress}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {populatedDateFields.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-2">
                          Saved Booking & Delivery Schedule
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
                          {populatedDateFields.map((field) => (
                            <div
                              key={field.key}
                              className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl px-3 py-2"
                            >
                              <p className="text-[10px] font-semibold text-[#718096] truncate">
                                {field.label}
                              </p>
                              <p className="font-bold text-[#14233F] tabular-nums mt-0.5">
                                {allDates[field.key]}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {b.services && b.services.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-2">
                          Work / Service Items ({b.services.length})
                        </p>
                        <div className="overflow-x-auto border border-[#E1EAF5] rounded-xl">
                          <table className="w-full text-left text-xs min-w-[540px]">
                            <thead className="bg-[#F5F8FC] text-[#0B2450] border-b border-[#E1EAF5]">
                              <tr>
                                <th className="px-3 py-2 font-bold">Service</th>
                                <th className="px-3 py-2 font-bold text-center">Qty</th>
                                <th className="px-3 py-2 font-bold text-right">Price</th>
                                <th className="px-3 py-2 font-bold">Work Dates</th>
                                <th className="px-3 py-2 font-bold">Delivery</th>
                                <th className="px-3 py-2 font-bold">Notes</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E1EAF5]">
                              {b.services.map((svc) => (
                                <tr key={svc.id} className="bg-white">
                                  <td className="px-3 py-2 font-bold text-[#14233F]">{svc.serviceName}</td>
                                  <td className="px-3 py-2 text-center tabular-nums text-[#14233F]">{svc.quantity}</td>
                                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#14233F]">
                                    {formatInrAmount(svc.price)}
                                  </td>
                                  <td className="px-3 py-2 text-[#718096] tabular-nums whitespace-nowrap">
                                    {svc.workStartDate || '—'}
                                    {svc.expectedCompletionDate ? ` → ${svc.expectedCompletionDate}` : ''}
                                  </td>
                                  <td className="px-3 py-2 text-[#087BFF] font-semibold tabular-nums whitespace-nowrap">
                                    {svc.deliveryDate || '—'}
                                  </td>
                                  <td className="px-3 py-2 text-[#718096]">{svc.workNotes || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {((b.discountAmount || 0) > 0 || (b.gstAmount || 0) > 0) && (
                      <div className="flex flex-wrap items-center gap-4 text-xs bg-[#EAF3FF]/60 border border-[#D5E8FF] rounded-xl px-3.5 py-2">
                        <span className="text-[#718096]">
                          Base Amount:{' '}
                          <strong className="text-[#14233F] tabular-nums">
                            {formatInrAmount(b.subtotalAmount ?? b.totalAmount)}
                          </strong>
                        </span>
                        {(b.discountAmount || 0) > 0 && (
                          <span className="text-[#718096]">
                            Discount:{' '}
                            <strong className="text-emerald-700 tabular-nums">
                              -{formatInrAmount(b.discountAmount || 0)}
                            </strong>
                          </span>
                        )}
                        {(b.gstAmount || 0) > 0 && (
                          <span className="text-[#718096]">
                            GST ({b.gstRate || 0}%):{' '}
                            <strong className="text-[#0B2450] tabular-nums">
                              +{formatInrAmount(b.gstAmount || 0)}
                            </strong>
                          </span>
                        )}
                        {b.paymentMode && (
                          <span className="text-[#718096] uppercase">
                            Mode: <strong className="text-[#14233F]">{b.paymentMode.replace('_', ' ')}</strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </motion.div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT ORDER MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-[#071B3A]/70 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-3xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-[#E1EAF5] my-4 sm:my-6 space-y-4"
            >
              {/* Modal Header */}
              <div className="flex justify-between items-center gap-3 pb-3 border-b border-[#E1EAF5]">
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-black text-[#071B3A] font-display truncate">
                    {editingBooking ? 'Edit Booking Order' : 'Create Customer Booking Order'}
                  </h3>
                  <p className="text-xs text-[#718096] mt-0.5">
                    Manage customer details, independent booking & delivery schedule, services, and payment.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 text-[#718096] hover:text-[#071B3A] rounded-full hover:bg-[#EAF3FF] transition shrink-0"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Double Booking Warning Alert */}
              {doubleBookingConflicts.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-800 font-extrabold">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Double Booking Conflict Warning!</span>
                  </div>
                  <ul className="list-disc pl-5 text-amber-700 space-y-0.5 font-medium">
                    {doubleBookingConflicts.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Modal Tab Headers */}
              <div className="flex flex-wrap gap-1.5 bg-[#F5F8FC] border border-[#E1EAF5] p-1.5 rounded-2xl text-[11px] font-bold">
                {(
                  [
                    { id: 'customer_dates', label: '1. Customer & Dates', icon: CalendarDays },
                    {
                      id: 'programs',
                      label: `2. Programs${programs.length > 0 ? ` (${programs.length})` : ''}`,
                      icon: Sparkles,
                    },
                    { id: 'requirements', label: '3. Requirements', icon: ClipboardList },
                    {
                      id: 'event_services',
                      label: `4. Event & Services${serviceItems.length > 0 ? ` (${serviceItems.length})` : ''}`,
                      icon: Briefcase,
                    },
                    { id: 'payment', label: '5. Payment', icon: CreditCard },
                    { id: 'assignment', label: '6. Team & Gear', icon: Users },
                    { id: 'summary', label: '7. Summary', icon: CheckCircle2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = modalTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setModalTab(tab.id)}
                      className={`flex-1 min-w-[125px] sm:min-w-0 py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        active
                          ? 'bg-[#087BFF] text-white shadow-sm'
                          : 'text-[#14233F] hover:bg-[#EAF3FF]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {errorMsg && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
                    {errorMsg}
                  </div>
                )}

                {protectedDateNotice && (
                  <div className="p-3 bg-[#EAF3FF] border border-[#B3D4FF] text-[#0B2450] text-xs font-semibold rounded-xl flex items-start gap-2">
                    <Lock className="h-4 w-4 text-[#087BFF] shrink-0 mt-0.5" />
                    <span>{protectedDateNotice}</span>
                  </div>
                )}

                {/* TAB 1: CUSTOMER DETAILS + BOOKING & DATE MANAGEMENT */}
                {modalTab === 'customer_dates' && (
                  <div className="space-y-5 max-h-[64vh] overflow-y-auto pr-1">
                    {/* Section 1: Customer Details */}
                    <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3.5">
                      <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
                        <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
                          <User className="h-4 w-4" />
                        </span>
                        <div>
                          <h4 className="text-sm font-extrabold text-[#071B3A]">1. Customer Details</h4>
                          <p className="text-[11px] text-[#718096]">Select an existing customer to auto-fill contact info.</p>
                        </div>
                      </div>

                      {/* Existing mandatory Select Customer field preserved as-is */}
                      <div>
                        <label className="block text-xs font-bold text-[#14233F] mb-1">Select Customer *</label>
                        <select
                          required
                          value={customerId}
                          onChange={(e) => setCustomerId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                        >
                          <option value="">-- Choose Client Profile --</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.phone})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Customer Name (Auto-fill)</label>
                          <input
                            type="text"
                            readOnly
                            value={selectedCustomer?.name || ''}
                            placeholder="Select a customer above"
                            className="w-full px-3 py-2.5 bg-[#EAF3FF]/50 border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] cursor-default"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Mobile Number (Auto-fill)</label>
                          <input
                            type="text"
                            readOnly
                            value={selectedCustomer?.phone || ''}
                            placeholder="Select a customer above"
                            className="w-full px-3 py-2.5 bg-[#EAF3FF]/50 border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums cursor-default"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">
                            Alternate Mobile Number <span className="text-[#718096] font-normal">(Optional)</span>
                          </label>
                          <input
                            type="tel"
                            placeholder="e.g. 9876543210"
                            value={alternatePhone}
                            onChange={(e) => setAlternatePhone(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Business Unit *</label>
                          <select
                            value={jobType}
                            onChange={(e) => setJobType(e.target.value as JobType)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="studio_shoot">Photo Studio Shoot</option>
                            <option value="printing_press">Printing Press</option>
                          </select>
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event Subtype / Job Title *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Royal Wedding Shoot or Flex Printing 20x10"
                            value={subType}
                            onChange={(e) => setSubType(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>
                      </div>
                    </section>

                    {/* Section 2: Booking & Date Management (12 independent dates) */}
                    <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
                            <CalendarDays className="h-4 w-4" />
                          </span>
                          <div>
                            <h4 className="text-sm font-extrabold text-[#071B3A]">2. Booking & Date Management</h4>
                            <p className="text-[11px] text-[#718096]">
                              All 12 dates are completely independent. Optional dates may stay blank.
                            </p>
                          </div>
                        </div>
                        {editingBooking && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B2450] bg-[#EAF3FF] border border-[#D5E8FF] px-2.5 py-1 rounded-full">
                            <Lock className="h-3 w-3 text-[#087BFF]" />
                            Saved dates protected
                          </span>
                        )}
                      </div>

                      {(['Booking & Event', 'Shooting & Editing', 'Deliveries'] as const).map((group) => (
                        <div key={group} className="space-y-2.5">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B2450]">
                            {group}
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {SCHEDULE_DATE_FIELDS.filter((f) => f.group === group).map((field) => {
                              const currentVal = scheduleDates[field.key] || '';
                              const originalSaved = editingBooking ? savedDatesSnapshot[field.key] || '' : '';
                              const isProtected = Boolean(originalSaved && !allowClearDateKeys[field.key] && !field.required);
                              const wasCleared = Boolean(originalSaved && allowClearDateKeys[field.key] && !currentVal);

                              return (
                                <div key={field.key} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="text-xs font-bold text-[#14233F]">
                                      {field.label}
                                      {field.required ? ' *' : ''}
                                    </label>
                                    {isProtected && currentVal && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleExplicitClear(field.key)}
                                        className="text-[10px] font-bold text-rose-600 hover:text-rose-700 underline"
                                      >
                                        Clear
                                      </button>
                                    )}
                                    {wasCleared && (
                                      <button
                                        type="button"
                                        onClick={() => handleRestoreSavedDate(field.key)}
                                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#087BFF] hover:underline"
                                      >
                                        <RotateCcw className="h-2.5 w-2.5" />
                                        Restore ({originalSaved})
                                      </button>
                                    )}
                                  </div>
                                  <input
                                    type="date"
                                    required={field.required}
                                    value={currentVal}
                                    onChange={(e) => handleScheduleDateChange(field.key, e.target.value)}
                                    className="w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:bg-white focus:border-[#087BFF]"
                                  />
                                  {field.helper && (
                                    <p className="text-[10px] text-[#718096]">{field.helper}</p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </section>
                  </div>
                )}

                {/* TAB 2: EVENT INFORMATION + WORK / SERVICE DETAILS */}
                {modalTab === 'event_services' && (
                  <div className="space-y-5 max-h-[64vh] overflow-y-auto pr-1">
                    {/* Section 3: Event Information */}
                    <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3.5">
                      <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
                        <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
                          <MapPin className="h-4 w-4" />
                        </span>
                        <div>
                          <h4 className="text-sm font-extrabold text-[#071B3A]">3. Event Information</h4>
                          <p className="text-[11px] text-[#718096]">Event venue, timings, duration, and special client notes.</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Sharma–Verma Wedding"
                            value={eventName}
                            onChange={(e) => setEventName(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event Type</label>
                          <select
                            value={eventType}
                            onChange={(e) => setEventType(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            {EVENT_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event Location</label>
                          <input
                            type="text"
                            placeholder="e.g. Hotel Grand Resort, Civil Lines"
                            value={venue}
                            onChange={(e) => setVenue(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Number of Event Days</label>
                          <input
                            type="number"
                            min={1}
                            value={numberOfDays}
                            onChange={(e) => setNumberOfDays(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Complete Venue Address</label>
                          <textarea
                            rows={2}
                            placeholder="Full street address, landmark, city, pincode..."
                            value={venueAddress}
                            onChange={(e) => setVenueAddress(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event Start Time</label>
                          <input
                            type="time"
                            value={eventStartTime}
                            onChange={(e) => setEventStartTime(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                          {!eventStartTime && eventTime && editingBooking && (
                            <p className="text-[10px] text-[#718096] mt-0.5">Saved time: {eventTime}</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Event End Time</label>
                          <input
                            type="time"
                            value={eventEndTime}
                            onChange={(e) => setEventEndTime(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Special Instructions</label>
                          <textarea
                            rows={2}
                            placeholder="Client preferences, shot list reminders, tone, etc."
                            value={specialInstructions}
                            onChange={(e) => setSpecialInstructions(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>
                      </div>
                    </section>

                    {/* Section 4: Work / Service Details (Multi-row Builder) */}
                    <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
                            <Briefcase className="h-4 w-4" />
                          </span>
                          <div>
                            <h4 className="text-sm font-extrabold text-[#071B3A]">4. Work / Service Details</h4>
                            <p className="text-[11px] text-[#718096]">Add multiple services with individual work & delivery dates.</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleAddServiceRow}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#087BFF] hover:bg-[#0663D1] text-white text-xs font-bold rounded-xl transition"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Service
                        </button>
                      </div>

                      {serviceItems.length === 0 ? (
                        <div className="bg-[#F5F8FC] border border-dashed border-[#CBD8EB] rounded-2xl p-5 text-center space-y-2">
                          <p className="text-xs font-semibold text-[#718096]">
                            No services added yet. Add Photography, Videography, Cinematic Video, Album, Drone, or custom services.
                          </p>
                          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                            {SERVICE_PRESETS.slice(0, 6).map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  setServiceItems((prev) => [
                                    ...prev,
                                    { ...createEmptyServiceItem(), serviceName: preset },
                                  ])
                                }
                                className="px-2.5 py-1 bg-white border border-[#E1EAF5] hover:border-[#087BFF] hover:text-[#087BFF] rounded-lg text-[11px] font-bold text-[#14233F] transition"
                              >
                                + {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {serviceItems.map((row, idx) => {
                            const isPreset = SERVICE_PRESETS.includes(
                              row.serviceName as (typeof SERVICE_PRESETS)[number]
                            );
                            const selectVal = isPreset ? row.serviceName : 'Other Custom Services';
                            const lineTotal = roundCurrency(
                              (Number(row.quantity) || 0) * (Number(row.price) || 0)
                            );

                            return (
                              <div
                                key={row.id}
                                className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-3.5 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-extrabold text-[#0B2450] uppercase tracking-wider">
                                    Service #{idx + 1}
                                  </span>
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs font-black text-[#071B3A] tabular-nums">
                                      {formatInrAmount(lineTotal)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveServiceRow(row.id)}
                                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                      title="Remove service"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Service Type
                                    </label>
                                    <select
                                      value={selectVal}
                                      onChange={(e) => {
                                        const chosen = e.target.value;
                                        handleUpdateServiceRow(row.id, {
                                          serviceName:
                                            chosen === 'Other Custom Services' ? '' : chosen,
                                        });
                                      }}
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                                    >
                                      {SERVICE_PRESETS.map((preset) => (
                                        <option key={preset} value={preset}>
                                          {preset}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Service Name *
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Enter service name"
                                      value={row.serviceName}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          serviceName: e.target.value,
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Quantity
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      value={row.quantity}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          quantity: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Price (₹)
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={row.price}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          price: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Work Start Date
                                    </label>
                                    <input
                                      type="date"
                                      value={row.workStartDate || ''}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          workStartDate: e.target.value,
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Expected Completion Date
                                    </label>
                                    <input
                                      type="date"
                                      value={row.expectedCompletionDate || ''}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          expectedCompletionDate: e.target.value,
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Delivery Date
                                    </label>
                                    <input
                                      type="date"
                                      value={row.deliveryDate || ''}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          deliveryDate: e.target.value,
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-bold text-[#14233F] mb-1">
                                      Work Notes
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Deliverable specs or remarks..."
                                      value={row.workNotes || ''}
                                      onChange={(e) =>
                                        handleUpdateServiceRow(row.id, {
                                          workNotes: e.target.value,
                                        })
                                      }
                                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EAF3FF] border border-[#D5E8FF] rounded-xl px-4 py-2.5">
                            <span className="text-xs font-bold text-[#0B2450]">
                              Services Subtotal:{' '}
                              <strong className="text-[#071B3A] text-sm tabular-nums">
                                {formatInrAmount(servicesSubtotal)}
                              </strong>
                            </span>
                            {servicesSubtotal > 0 && (
                              <button
                                type="button"
                                onClick={() => setTotalAmount(servicesSubtotal)}
                                className="px-3 py-1.5 bg-[#087BFF] hover:bg-[#0663D1] text-white text-xs font-bold rounded-lg transition"
                              >
                                Apply to Total Amount
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 3: PAYMENT DETAILS */}
                {modalTab === 'payment' && (
                  <div className="space-y-4 max-h-[64vh] overflow-y-auto pr-1">
                    <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
                            <CreditCard className="h-4 w-4" />
                          </span>
                          <div>
                            <h4 className="text-sm font-extrabold text-[#071B3A]">5. Payment Details</h4>
                            <p className="text-[11px] text-[#718096]">Configure order pricing, discount, GST, and advance received.</p>
                          </div>
                        </div>
                        {servicesSubtotal > 0 && servicesSubtotal !== totalAmount && (
                          <button
                            type="button"
                            onClick={() => setTotalAmount(servicesSubtotal)}
                            className="px-3 py-1.5 bg-white border border-[#B3D4FF] text-[#087BFF] hover:bg-[#EAF3FF] text-[11px] font-bold rounded-lg transition"
                          >
                            Use Services Total ({formatInrAmount(servicesSubtotal)})
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Total Amount (₹) *</label>
                          <input
                            type="number"
                            required
                            min={0}
                            value={totalAmount}
                            onChange={(e) => setTotalAmount(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Discount (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={discountAmount}
                            onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">GST (%)</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={gstRate}
                              onChange={(e) => setGstRate(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                              className="w-24 px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                            />
                            <div className="flex flex-wrap gap-1">
                              {GST_RATE_PRESETS.map((rate) => (
                                <button
                                  key={rate}
                                  type="button"
                                  onClick={() => setGstRate(rate)}
                                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                    gstRate === rate
                                      ? 'bg-[#087BFF] text-white border-[#087BFF]'
                                      : 'bg-white text-[#14233F] border-[#E1EAF5] hover:bg-[#EAF3FF]'
                                  }`}
                                >
                                  {rate}%
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">
                            {hasRecordedPaymentsOnEdit ? 'Total Paid (₹) — Locked' : 'Advance Received (₹)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={!hasRecordedPaymentsOnEdit && pricingSummary.finalTotal > 0 ? pricingSummary.finalTotal : undefined}
                            value={advancePaid}
                            readOnly={hasRecordedPaymentsOnEdit}
                            disabled={hasRecordedPaymentsOnEdit}
                            onChange={(e) => setAdvancePaid(Math.max(0, Number(e.target.value) || 0))}
                            className={`w-full px-3 py-2.5 border rounded-xl text-xs font-semibold tabular-nums focus:outline-none ${
                              hasRecordedPaymentsOnEdit
                                ? 'bg-slate-100 border-[#E1EAF5] text-[#718096] cursor-not-allowed'
                                : 'bg-white border-[#E1EAF5] text-[#14233F] focus:border-[#087BFF]'
                            }`}
                          />
                          {hasRecordedPaymentsOnEdit && (
                            <p className="text-[10px] text-[#718096] mt-1">
                              Payment history is preserved. Use <strong>Collect Payment</strong> to record new payments.
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Payment Date</label>
                          <input
                            type="date"
                            value={paymentDate}
                            onChange={(e) => setPaymentDate(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Payment Mode</label>
                          <select
                            value={paymentMode}
                            onChange={(e) => setPaymentMode(e.target.value as PaymentMethod)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            {PAYMENT_MODE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Order Status</label>
                          <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as BookingStatus)}
                            className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="pending">Pending</option>
                            <option value="designing">Designing</option>
                            <option value="printing">Printing</option>
                            <option value="completed">Completed</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Remaining Due Amount</label>
                          <div className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-[#718096]">Auto-calculated</span>
                            <span className={`text-sm font-black tabular-nums ${pricingSummary.remainingDue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                              {formatInrAmount(pricingSummary.remainingDue)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Live Calculation Breakdown Card */}
                      <div className="bg-white border border-[#D5E8FF] rounded-2xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#718096]">Base Total</p>
                          <p className="font-bold text-[#14233F] tabular-nums mt-0.5">{formatInrAmount(pricingSummary.baseAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#718096]">Discount</p>
                          <p className="font-bold text-emerald-600 tabular-nums mt-0.5">-{formatInrAmount(pricingSummary.discountAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#718096]">GST ({pricingSummary.gstRate}%)</p>
                          <p className="font-bold text-[#0B2450] tabular-nums mt-0.5">+{formatInrAmount(pricingSummary.gstAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#087BFF]">Final Payable</p>
                          <p className="font-black text-[#071B3A] text-sm tabular-nums mt-0.5">{formatInrAmount(pricingSummary.finalTotal)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Description / Job Summary</label>
                          <textarea
                            rows={2}
                            placeholder="Order description..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Internal Payment / Booking Notes</label>
                          <textarea
                            rows={2}
                            placeholder="Additional internal notes..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 4: EQUIPMENT & TEAM ASSIGNMENT */}
                {modalTab === 'assignment' && (
                  <div className="space-y-4 max-h-[64vh] overflow-y-auto pr-1">
                    {/* Equipment & Deliverable Requirements */}
                    <section className="bg-[#F5F8FC] p-4 rounded-2xl border border-[#E1EAF5] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B2450]">
                          Equipment & Deliverable Requirements
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-bold text-[#14233F]">Cameras Required:</label>
                          <input
                            type="number"
                            min={1}
                            value={numberOfCameras}
                            onChange={(e) => setNumberOfCameras(Math.max(1, Number(e.target.value) || 1))}
                            className="w-16 px-2.5 py-1 bg-white border border-[#E1EAF5] rounded-lg text-xs font-bold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-semibold text-[#14233F]">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={droneRequired} onChange={(e) => setDroneRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Drone Needed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={ledWallRequired} onChange={(e) => setLedWallRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>LED Wall</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={craneRequired} onChange={(e) => setCraneRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Crane Needed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={liveStreamingRequired} onChange={(e) => setLiveStreamingRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Live Stream</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={photoEditingRequired} onChange={(e) => setPhotoEditingRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Photo Editing</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={albumDesignRequired} onChange={(e) => setAlbumDesignRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Album Design</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={albumPrintingRequired} onChange={(e) => setAlbumPrintingRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Album Print</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={videoEditingRequired} onChange={(e) => setVideoEditingRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Video Editing</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={highlightReelRequired} onChange={(e) => setHighlightReelRequired(e.target.checked)} className="rounded text-[#087BFF]" />
                          <span>Highlight Reel</span>
                        </label>
                      </div>
                    </section>

                    <div className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#14233F] mb-1">Assign Team</label>
                        <select
                          value={selectedTeamId}
                          onChange={(e) => setSelectedTeamId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                        >
                          <option value="">-- Select Team --</option>
                          {teams.map(t => (
                            <option key={t.id} value={t.id}>{t.name} ({t.availability})</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Team Leader</label>
                          <select
                            value={assignedLeaderId}
                            onChange={(e) => setAssignedLeaderId(e.target.value)}
                            className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="">Select Team Leader</option>
                            {employees.map(e => (
                              <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Drone Pilot</label>
                          <select
                            value={assignedDroneOperatorId}
                            onChange={(e) => setAssignedDroneOperatorId(e.target.value)}
                            className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="">Select Drone Operator</option>
                            {employees.filter(e => e.role === 'drone_operator' || e.role === 'photographer').map(e => (
                              <option key={e.id} value={e.id}>{e.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Assigned Photographers</label>
                          <div className="max-h-28 overflow-y-auto border border-[#E1EAF5] rounded-xl p-2.5 bg-[#F5F8FC] space-y-1.5">
                            {employees.filter(e => e.role === 'photographer').length === 0 ? (
                              <p className="text-[11px] text-[#718096]">No photographers found.</p>
                            ) : (
                              employees.filter(e => e.role === 'photographer').map(emp => {
                                const isChecked = assignedPhotographerIds.includes(emp.id);
                                return (
                                  <label key={emp.id} className="flex items-center gap-2 text-xs text-[#14233F] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(e) => {
                                        if (e.target.checked) setAssignedPhotographerIds([...assignedPhotographerIds, emp.id]);
                                        else setAssignedPhotographerIds(assignedPhotographerIds.filter(id => id !== emp.id));
                                      }}
                                      className="rounded text-[#087BFF]"
                                    />
                                    <span>{emp.name}</span>
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Assigned Cinematographers</label>
                          <div className="max-h-28 overflow-y-auto border border-[#E1EAF5] rounded-xl p-2.5 bg-[#F5F8FC] space-y-1.5">
                            {employees.filter(e => e.role === 'cinematographer').length === 0 ? (
                              <p className="text-[11px] text-[#718096]">No cinematographers found.</p>
                            ) : (
                              employees.filter(e => e.role === 'cinematographer').map(emp => {
                                const isChecked = assignedCinematographerIds.includes(emp.id);
                                return (
                                  <label key={emp.id} className="flex items-center gap-2 text-xs text-[#14233F] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(e) => {
                                        if (e.target.checked) setAssignedCinematographerIds([...assignedCinematographerIds, emp.id]);
                                        else setAssignedCinematographerIds(assignedCinematographerIds.filter(id => id !== emp.id));
                                      }}
                                      className="rounded text-[#087BFF]"
                                    />
                                    <span>{emp.name}</span>
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Video Editor</label>
                          <select
                            value={assignedVideoEditorId}
                            onChange={(e) => setAssignedVideoEditorId(e.target.value)}
                            className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="">Select Video Editor</option>
                            {employees.filter(e => e.role === 'video_editor').map(e => (
                              <option key={e.id} value={e.id}>{e.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#14233F] mb-1">Album Designer</label>
                          <select
                            value={assignedAlbumDesignerId}
                            onChange={(e) => setAssignedAlbumDesignerId(e.target.value)}
                            className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                          >
                            <option value="">Select Album Designer</option>
                            {employees.filter(e => e.role === 'album_designer' || e.role === 'photo_editor').map(e => (
                              <option key={e.id} value={e.id}>{e.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: PROGRAM / EVENT DETAILS (MULTIPLE PROGRAMS) */}
                {modalTab === 'programs' && (
                  <div className="max-h-[64vh] overflow-y-auto pr-1">
                    <BookingProgramsSection
                      programs={programs}
                      onChange={setPrograms}
                    />
                  </div>
                )}

                {/* TAB 3: DETAILED CUSTOMER REQUIREMENTS */}
                {modalTab === 'requirements' && (
                  <div className="max-h-[64vh] overflow-y-auto pr-1">
                    <BookingRequirementsSection
                      requirements={detailedRequirements}
                      internalStudioNotes={internalStudioNotes}
                      studioId={
                        studioProfile?.id ||
                        studioProfile?.uid ||
                        studioProfile?.studioId ||
                        'default'
                      }
                      onChange={setDetailedRequirements}
                      onInternalNotesChange={setInternalStudioNotes}
                    />
                  </div>
                )}

                {/* TAB 7: FINAL CUSTOMER REQUIREMENT SUMMARY */}
                {modalTab === 'summary' && (
                  <div className="max-h-[64vh] overflow-y-auto pr-1">
                    <BookingSummarySection
                      programs={programs}
                      requirements={detailedRequirements}
                      specialInstructions={specialInstructions}
                      internalStudioNotes={internalStudioNotes}
                    />
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="pt-4 border-t border-[#E1EAF5] flex flex-wrap items-center justify-between gap-2">
                  {(() => {
                    const tabOrder: ModalTabId[] = [
                      'customer_dates',
                      'programs',
                      'requirements',
                      'event_services',
                      'payment',
                      'assignment',
                      'summary',
                    ];
                    const currentIdx = tabOrder.indexOf(modalTab);
                    const prevTab = currentIdx > 0 ? tabOrder[currentIdx - 1] : null;
                    const nextTab =
                      currentIdx >= 0 && currentIdx < tabOrder.length - 1
                        ? tabOrder[currentIdx + 1]
                        : null;

                    return (
                      <>
                        {prevTab ? (
                          <button
                            type="button"
                            onClick={() => setModalTab(prevTab)}
                            className="px-4 py-2.5 text-xs font-bold text-[#071B3A] bg-white border border-[#E1EAF5] hover:bg-[#EAF3FF] rounded-xl transition"
                          >
                            ← Back
                          </button>
                        ) : (
                          <div />
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {nextTab && (
                            <button
                              type="button"
                              onClick={() => setModalTab(nextTab)}
                              className="px-4 py-2.5 text-xs font-bold text-[#087BFF] bg-[#EAF3FF] border border-[#B3D4FF] hover:bg-[#D5E8FF] rounded-xl transition"
                            >
                              {nextTab === 'summary' ? 'Review Summary →' : 'Next Step →'}
                            </button>
                          )}

                          <button
                            type="submit"
                            disabled={isSubmitting}
                            className="px-5 py-2.5 bg-[#087BFF] text-white text-xs font-bold rounded-xl hover:bg-[#0663D1] disabled:opacity-60 transition shadow-sm"
                          >
                            {isSubmitting
                              ? 'Saving Order...'
                              : editingBooking
                              ? 'Update Order'
                              : 'Save Order'}
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ORDER TRACKING MODAL */}
      {trackingBooking && (() => {
        const liveTracked = bookings.find((item) => item.id === trackingBooking.id) || trackingBooking;
        return (
          <OrderTrackingModal
            booking={liveTracked}
            payments={payments}
            customer={customers.find((c) => c.id === liveTracked.customerId)}
            studioProfile={studioProfile}
            studioSettings={studioSettings}
            onCollectPayment={() => {
              setTrackingBooking(null);
              setPaymentModalTarget({ booking: liveTracked, tab: 'collect' });
            }}
            onViewPaymentHistory={() => {
              setTrackingBooking(null);
              setPaymentModalTarget({ booking: liveTracked, tab: 'history' });
            }}
            onClose={() => setTrackingBooking(null)}
          />
        );
      })()}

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
