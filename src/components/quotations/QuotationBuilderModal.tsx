import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CreditCard,
  Package,
  Plus,
  Receipt,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  Customer,
  Inquiry,
  Quotation,
  QuotationEventScheduleItem,
  QuotationExpenseItem,
  QuotationItem,
  QuotationPaymentInstallment,
  QuotationStatus,
  StudioPackage,
  StudioService,
} from '../../types';
import { formatINR } from './quotationUtils';

interface QuotationBuilderModalProps {
  isOpen: boolean;
  editingQuotation: Quotation | null;
  preselectedInquiry?: Inquiry | null;
  preselectedPackage?: StudioPackage | null;
  preselectedService?: StudioService | null;
  customers: Customer[];
  studioServices: StudioService[];
  studioPackages: StudioPackage[];
  studioProfile?: any;
  onClose: () => void;
  onSave: (
    payload: Omit<Quotation, 'id' | 'createdAt' | 'updatedAt' | 'quotationNumber'> & {
      quotationNumber?: string;
    },
    editingId?: string
  ) => Promise<void>;
}

const DEFAULT_TERMS =
  '1. 50% advance required upon booking confirmation.\n2. Raw photo & video files delivered within 7 working days.\n3. Complete balance dues payable prior to album printing & final video dispatch.';

export default function QuotationBuilderModal({
  isOpen,
  editingQuotation,
  preselectedInquiry,
  preselectedPackage,
  preselectedService,
  customers,
  studioServices,
  studioPackages,
  studioProfile,
  onClose,
  onSave,
}: QuotationBuilderModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [markAsRevised, setMarkAsRevised] = useState(true);

  const [formHeader, setFormHeader] = useState({
    inquiryId: '',
    customerId: '',
    customerName: '',
    customerPhone: '',
    whatsappNumber: '',
    customerEmail: '',
    customerAddress: '',
    eventType: 'Wedding Photography',
    eventDate: new Date().toISOString().split('T')[0],
    eventVenue: '',
    validUntilDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
    termsAndConditions: DEFAULT_TERMS,
    status: 'draft' as QuotationStatus,
    watermarkText: 'LENSMASTER STUDIO',
    digitalSignatureUrl: 'Authorized Signatory',
    selectedPackageId: '',
    selectedPackageName: '',
    packagePrice: 0,
    packageDeliverables: [] as string[],
  });

  const [formItems, setFormItems] = useState<QuotationItem[]>([]);
  const [eventSchedule, setEventSchedule] = useState<QuotationEventScheduleItem[]>([]);
  const [eventExpenses, setEventExpenses] = useState<QuotationExpenseItem[]>([]);
  const [paymentPlan, setPaymentPlan] = useState<QuotationPaymentInstallment[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    const defaultSig = studioProfile?.ownerName || 'Authorized Signatory';
    const defaultWatermark = studioProfile?.businessName || studioProfile?.studioName || 'LENSMASTER STUDIO';
    const today = new Date().toISOString().split('T')[0];
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];

    if (editingQuotation) {
      setMarkAsRevised(['sent', 'viewed', 'countered'].includes(editingQuotation.status));
      setFormHeader({
        inquiryId: editingQuotation.inquiryId || '',
        customerId: editingQuotation.customerId || '',
        customerName: editingQuotation.customerName || '',
        customerPhone: editingQuotation.customerPhone || '',
        whatsappNumber: editingQuotation.whatsappNumber || editingQuotation.customerPhone || '',
        customerEmail: editingQuotation.customerEmail || '',
        customerAddress: editingQuotation.customerAddress || '',
        eventType: editingQuotation.eventType || 'Wedding Photography',
        eventDate: editingQuotation.eventDate || today,
        eventVenue: editingQuotation.eventVenue || '',
        validUntilDate: editingQuotation.validUntilDate || in14Days,
        termsAndConditions: editingQuotation.termsAndConditions || DEFAULT_TERMS,
        status: editingQuotation.status || 'draft',
        watermarkText: editingQuotation.watermarkText || defaultWatermark,
        digitalSignatureUrl: editingQuotation.digitalSignatureUrl || defaultSig,
        selectedPackageId: editingQuotation.selectedPackageId || '',
        selectedPackageName: editingQuotation.selectedPackageName || '',
        packagePrice: editingQuotation.packagePrice || 0,
        packageDeliverables: editingQuotation.packageDeliverables || [],
      });
      setFormItems(editingQuotation.items || []);
      setEventSchedule(
        editingQuotation.eventSchedule && editingQuotation.eventSchedule.length > 0
          ? editingQuotation.eventSchedule
          : [
              {
                id: 'ev-1',
                eventName: editingQuotation.eventType || 'Main Event',
                eventDate: editingQuotation.eventDate || today,
                venue: editingQuotation.eventVenue || '',
                startTime: '09:00 AM',
                endTime: '09:00 PM',
              },
            ]
      );
      setEventExpenses(editingQuotation.eventExpenses || []);
      setPaymentPlan(
        editingQuotation.paymentPlan && editingQuotation.paymentPlan.length > 0
          ? editingQuotation.paymentPlan
          : buildDefaultPaymentPlan(editingQuotation.grandTotal || 0, editingQuotation.eventDate || today)
      );
    } else if (preselectedInquiry) {
      const evDate = preselectedInquiry.eventDate || today;
      setFormHeader({
        inquiryId: preselectedInquiry.id,
        customerId: '',
        customerName: preselectedInquiry.customerName,
        customerPhone: preselectedInquiry.mobileNumber,
        whatsappNumber: preselectedInquiry.whatsappNumber || preselectedInquiry.mobileNumber,
        customerEmail: preselectedInquiry.email || '',
        customerAddress: preselectedInquiry.address || '',
        eventType: preselectedInquiry.eventType || 'Wedding Photography',
        eventDate: evDate,
        eventVenue: preselectedInquiry.venue || '',
        validUntilDate: in14Days,
        termsAndConditions: DEFAULT_TERMS,
        status: 'draft',
        watermarkText: defaultWatermark,
        digitalSignatureUrl: defaultSig,
        selectedPackageId: '',
        selectedPackageName: '',
        packagePrice: 0,
        packageDeliverables: [],
      });
      const initialItem: QuotationItem = {
        id: String(Date.now()),
        serviceName: preselectedInquiry.eventType || 'Photography Coverage',
        description: preselectedInquiry.notes || 'Full event photography & videography coverage',
        quantity: 1,
        unit: 'Days',
        unitPrice: preselectedInquiry.budget || 45000,
        discount: 0,
        gstPercent: 18,
        total: Math.round((preselectedInquiry.budget || 45000) * 1.18),
      };
      setFormItems([initialItem]);
      setEventSchedule([
        {
          id: 'ev-1',
          eventName: preselectedInquiry.eventType || 'Main Event',
          eventDate: evDate,
          venue: preselectedInquiry.venue || '',
          startTime: '09:00 AM',
          endTime: '09:00 PM',
        },
      ]);
      setEventExpenses([]);
      setPaymentPlan(buildDefaultPaymentPlan(initialItem.total, evDate));
    } else if (preselectedPackage) {
      const pkgDeliverables = (preselectedPackage.includedServices || []).map(
        (s) => `${s.serviceName}${s.quantity > 1 ? ` (x${s.quantity})` : ''}`
      );
      const net = Math.max(0, preselectedPackage.packagePrice - (preselectedPackage.discount || 0));
      const pkgTotal = Math.round(net * 1.18);
      setFormHeader({
        inquiryId: '',
        customerId: '',
        customerName: '',
        customerPhone: '',
        whatsappNumber: '',
        customerEmail: '',
        customerAddress: '',
        eventType: preselectedPackage.packageName || 'Wedding Photography',
        eventDate: today,
        eventVenue: '',
        validUntilDate: in14Days,
        termsAndConditions: DEFAULT_TERMS,
        status: 'draft',
        watermarkText: defaultWatermark,
        digitalSignatureUrl: defaultSig,
        selectedPackageId: preselectedPackage.id,
        selectedPackageName: preselectedPackage.packageName,
        packagePrice: preselectedPackage.packagePrice,
        packageDeliverables: pkgDeliverables,
      });
      setFormItems([
        {
          id: String(Date.now()),
          serviceName: preselectedPackage.packageName,
          description: preselectedPackage.description || pkgDeliverables.join(', '),
          quantity: 1,
          unit: 'Package',
          unitPrice: preselectedPackage.packagePrice,
          discount: preselectedPackage.discount || 0,
          gstPercent: 18,
          total: pkgTotal,
        },
      ]);
      setEventSchedule([
        {
          id: 'ev-1',
          eventName: preselectedPackage.packageName || 'Main Event',
          eventDate: today,
          venue: '',
          startTime: '09:00 AM',
          endTime: '09:00 PM',
        },
      ]);
      setEventExpenses([]);
      setPaymentPlan(buildDefaultPaymentPlan(pkgTotal, today));
    } else if (preselectedService) {
      const net = Math.max(0, preselectedService.basePrice - (preselectedService.discount || 0));
      const gst = preselectedService.gst || 18;
      const total = Math.round(net * (1 + gst / 100));
      setFormHeader({
        inquiryId: '',
        customerId: '',
        customerName: '',
        customerPhone: '',
        whatsappNumber: '',
        customerEmail: '',
        customerAddress: '',
        eventType: preselectedService.name || 'Photography Service',
        eventDate: today,
        eventVenue: '',
        validUntilDate: in14Days,
        termsAndConditions: DEFAULT_TERMS,
        status: 'draft',
        watermarkText: defaultWatermark,
        digitalSignatureUrl: defaultSig,
        selectedPackageId: '',
        selectedPackageName: '',
        packagePrice: 0,
        packageDeliverables: [],
      });
      setFormItems([
        {
          id: String(Date.now()),
          serviceName: preselectedService.name,
          description: preselectedService.shortDescription || preselectedService.fullDescription || '',
          quantity: 1,
          unit: preselectedService.unit || 'Units',
          unitPrice: preselectedService.basePrice,
          discount: preselectedService.discount || 0,
          gstPercent: gst,
          total,
        },
      ]);
      setEventSchedule([
        {
          id: 'ev-1',
          eventName: preselectedService.name || 'Main Event',
          eventDate: today,
          venue: '',
          startTime: '09:00 AM',
          endTime: '09:00 PM',
        },
      ]);
      setEventExpenses([]);
      setPaymentPlan(buildDefaultPaymentPlan(total, today));
    } else {
      setFormHeader({
        inquiryId: '',
        customerId: '',
        customerName: '',
        customerPhone: '',
        whatsappNumber: '',
        customerEmail: '',
        customerAddress: '',
        eventType: 'Wedding Photography',
        eventDate: today,
        eventVenue: '',
        validUntilDate: in14Days,
        termsAndConditions: DEFAULT_TERMS,
        status: 'draft',
        watermarkText: defaultWatermark,
        digitalSignatureUrl: defaultSig,
        selectedPackageId: '',
        selectedPackageName: '',
        packagePrice: 0,
        packageDeliverables: [],
      });
      setFormItems([
        {
          id: '1',
          serviceName: 'Wedding Photography',
          description: 'Full day candid & traditional photography',
          quantity: 1,
          unit: 'Days',
          unitPrice: 45000,
          discount: 0,
          gstPercent: 18,
          total: 53100,
        },
      ]);
      setEventSchedule([
        {
          id: 'ev-1',
          eventName: 'Wedding Ceremony',
          eventDate: today,
          venue: '',
          startTime: '09:00 AM',
          endTime: '10:00 PM',
        },
      ]);
      setEventExpenses([]);
      setPaymentPlan(buildDefaultPaymentPlan(53100, today));
    }
  }, [isOpen, editingQuotation, preselectedInquiry, preselectedPackage, preselectedService, studioProfile]);

  if (!isOpen) return null;

  function buildDefaultPaymentPlan(total: number, eventDate: string): QuotationPaymentInstallment[] {
    const a1 = Math.round(total * 0.5);
    const a2 = Math.round(total * 0.3);
    const a3 = Math.max(0, total - a1 - a2);
    return [
      { id: 'inst-1', title: 'Booking Advance', percentage: 50, amount: a1, dueDate: '', status: 'pending' },
      { id: 'inst-2', title: 'On Event Date', percentage: 30, amount: a2, dueDate: eventDate, status: 'pending' },
      { id: 'inst-3', title: 'Before Final Delivery', percentage: 20, amount: a3, dueDate: '', status: 'pending' },
    ];
  }

  const calculateItemTotal = (item: QuotationItem) => {
    const rawSubtotal = Math.max(0, item.quantity * item.unitPrice - item.discount);
    const gstAmt = (rawSubtotal * (item.gstPercent || 0)) / 100;
    return Math.round(rawSubtotal + gstAmt);
  };

  const updateItemField = (index: number, field: keyof QuotationItem, value: any) => {
    const updated = [...formItems];
    const curr = { ...updated[index], [field]: value };
    curr.total = calculateItemTotal(curr);
    updated[index] = curr;
    setFormItems(updated);
  };

  const addItemRow = (preset?: {
    name: string;
    desc?: string;
    price: number;
    discount?: number;
    gst?: number;
    unit?: string;
  }) => {
    const gst = preset?.gst ?? 18;
    const discount = preset?.discount ?? 0;
    const price = preset?.price ?? 0;
    const newItem: QuotationItem = {
      id: String(Date.now() + Math.random()),
      serviceName: preset?.name || '',
      description: preset?.desc || '',
      quantity: 1,
      unit: preset?.unit || 'Units',
      unitPrice: price,
      discount,
      gstPercent: gst,
      total: Math.round(Math.max(0, price - discount) * (1 + gst / 100)),
    };
    setFormItems((prev) => [...prev, newItem]);
  };

  const removeItemRow = (index: number) => {
    if (formItems.length <= 1) return;
    setFormItems(formItems.filter((_, i) => i !== index));
  };

  const handleSelectPackage = (pkgId: string) => {
    if (!pkgId) {
      setFormHeader((prev) => ({
        ...prev,
        selectedPackageId: '',
        selectedPackageName: '',
        packagePrice: 0,
        packageDeliverables: [],
      }));
      return;
    }
    const pkg = studioPackages.find((p) => p.id === pkgId);
    if (!pkg) return;
    const delivs = (pkg.includedServices || []).map(
      (s) => `${s.serviceName}${s.quantity > 1 ? ` (x${s.quantity})` : ''}`
    );
    setFormHeader((prev) => ({
      ...prev,
      selectedPackageId: pkg.id,
      selectedPackageName: pkg.packageName,
      packagePrice: pkg.packagePrice,
      packageDeliverables: delivs,
    }));
    addItemRow({
      name: pkg.packageName,
      desc: pkg.description || `Includes: ${delivs.join(', ')}`,
      price: pkg.packagePrice,
      discount: pkg.discount || 0,
      gst: 18,
      unit: 'Package',
    });
  };

  const handleSelectExistingCustomer = (customerId: string) => {
    if (!customerId) {
      setFormHeader((prev) => ({ ...prev, customerId: '' }));
      return;
    }
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    setFormHeader((prev) => ({
      ...prev,
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      whatsappNumber: cust.phone,
      customerEmail: cust.email || '',
      customerAddress: cust.address || '',
    }));
  };

  const subTotal = formItems.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0);
  const totalDiscount = formItems.reduce((acc, i) => acc + Number(i.discount || 0), 0);
  const totalGst = formItems.reduce((acc, i) => {
    const net = Math.max(0, i.quantity * i.unitPrice - i.discount);
    return acc + Math.round((net * (i.gstPercent || 0)) / 100);
  }, 0);
  const grandTotal = Math.max(0, subTotal - totalDiscount + totalGst);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formHeader.customerName.trim() || !formHeader.customerPhone.trim()) {
      setFormError('Customer Name and Mobile Number are required.');
      return;
    }
    if (formItems.length === 0) {
      setFormError('Please add at least one service line item.');
      return;
    }

    const primaryEvent = eventSchedule[0];
    const nextStatus: QuotationStatus =
      editingQuotation && markAsRevised && ['sent', 'viewed', 'countered'].includes(editingQuotation.status)
        ? 'revised'
        : formHeader.status;

    const nextRevisionCount =
      editingQuotation && nextStatus === 'revised'
        ? (editingQuotation.revisionCount || 0) + 1
        : editingQuotation?.revisionCount || 0;

    setIsSaving(true);
    try {
      await onSave(
        {
          inquiryId: formHeader.inquiryId || undefined,
          customerId: formHeader.customerId || undefined,
          customerName: formHeader.customerName.trim(),
          customerPhone: formHeader.customerPhone.trim(),
          whatsappNumber: (formHeader.whatsappNumber || formHeader.customerPhone).trim(),
          customerEmail: formHeader.customerEmail.trim() || undefined,
          customerAddress: formHeader.customerAddress.trim() || undefined,
          eventType: formHeader.eventType.trim() || primaryEvent?.eventName || 'Photography Event',
          eventDate: primaryEvent?.eventDate || formHeader.eventDate,
          eventVenue: primaryEvent?.venue || formHeader.eventVenue || undefined,
          eventSchedule,
          eventExpenses,
          selectedPackageId: formHeader.selectedPackageId || undefined,
          selectedPackageName: formHeader.selectedPackageName || undefined,
          packagePrice: formHeader.packagePrice || undefined,
          packageDeliverables:
            formHeader.packageDeliverables.length > 0 ? formHeader.packageDeliverables : undefined,
          items: formItems,
          subTotal,
          totalDiscount,
          totalGst,
          grandTotal,
          paymentPlan,
          termsAndConditions: formHeader.termsAndConditions,
          validUntilDate: formHeader.validUntilDate,
          status: nextStatus,
          revisionCount: nextRevisionCount,
          watermarkText: formHeader.watermarkText,
          digitalSignatureUrl: formHeader.digitalSignatureUrl,
        },
        editingQuotation?.id
      );
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save quotation');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl max-w-5xl w-full p-5 sm:p-7 shadow-2xl space-y-6 relative max-h-[92vh] overflow-y-auto my-auto border border-slate-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {editingQuotation
                ? `Edit Quotation (${editingQuotation.quotationNumber})`
                : 'New Quotation Builder'}
            </h2>
            <p className="text-xs text-slate-500">
              Configure customer details, multi-day event schedule, package deliverables, pricing, and payment schedule
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {formError}
          </div>
        )}

        {/* Section 1: Customer & Overview */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/70 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-blue-600" />
              Client & Quotation Details
            </h3>
            {customers.length > 0 && (
              <select
                value={formHeader.customerId}
                onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="">-- Autofill from Existing Client --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={formHeader.customerName}
                onChange={(e) => setFormHeader({ ...formHeader, customerName: e.target.value })}
                placeholder="Client full name"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number *</label>
              <input
                type="tel"
                required
                value={formHeader.customerPhone}
                onChange={(e) => setFormHeader({ ...formHeader, customerPhone: e.target.value })}
                placeholder="9876543210"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">WhatsApp Number</label>
              <input
                type="tel"
                value={formHeader.whatsappNumber}
                onChange={(e) => setFormHeader({ ...formHeader, whatsappNumber: e.target.value })}
                placeholder="Same as mobile if blank"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={formHeader.customerEmail}
                onChange={(e) => setFormHeader({ ...formHeader, customerEmail: e.target.value })}
                placeholder="client@example.com"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Primary Event Type *</label>
              <input
                type="text"
                value={formHeader.eventType}
                onChange={(e) => setFormHeader({ ...formHeader, eventType: e.target.value })}
                placeholder="Wedding / Pre-Wedding / Corporate"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Valid Until Date</label>
              <input
                type="date"
                value={formHeader.validUntilDate}
                onChange={(e) => setFormHeader({ ...formHeader, validUntilDate: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Client Address</label>
              <input
                type="text"
                value={formHeader.customerAddress}
                onChange={(e) => setFormHeader({ ...formHeader, customerAddress: e.target.value })}
                placeholder="City / Street address"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Initial Status</label>
              <select
                value={formHeader.status}
                onChange={(e) => setFormHeader({ ...formHeader, status: e.target.value as QuotationStatus })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:border-blue-500"
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="viewed">Viewed</option>
                <option value="revised">Revised</option>
                <option value="accepted">Accepted</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Multi-Event Schedule */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/70 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-blue-600" />
              Event Schedule ({eventSchedule.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                setEventSchedule((prev) => [
                  ...prev,
                  {
                    id: `ev-${Date.now()}`,
                    eventName: 'Reception / Sangeet',
                    eventDate: formHeader.eventDate,
                    startTime: '06:00 PM',
                    endTime: '11:00 PM',
                    venue: '',
                  },
                ])
              }
              className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Event Day
            </button>
          </div>

          <div className="space-y-2.5">
            {eventSchedule.map((ev, idx) => (
              <div
                key={ev.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-white p-3 rounded-xl border border-slate-200 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Event Name</label>
                  <input
                    type="text"
                    value={ev.eventName}
                    onChange={(e) => {
                      const next = [...eventSchedule];
                      next[idx] = { ...next[idx], eventName: e.target.value };
                      setEventSchedule(next);
                    }}
                    placeholder="Haldi / Wedding"
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    value={ev.eventDate}
                    onChange={(e) => {
                      const next = [...eventSchedule];
                      next[idx] = { ...next[idx], eventDate: e.target.value };
                      setEventSchedule(next);
                    }}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Start - End</label>
                  <input
                    type="text"
                    value={ev.startTime || ''}
                    onChange={(e) => {
                      const next = [...eventSchedule];
                      next[idx] = { ...next[idx], startTime: e.target.value };
                      setEventSchedule(next);
                    }}
                    placeholder="09:00 AM - 09:00 PM"
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Venue / Location</label>
                  <input
                    type="text"
                    value={ev.venue || ''}
                    onChange={(e) => {
                      const next = [...eventSchedule];
                      next[idx] = { ...next[idx], venue: e.target.value };
                      setEventSchedule(next);
                    }}
                    placeholder="Hotel / Lawn / Studio"
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={eventSchedule.length <= 1}
                    onClick={() => setEventSchedule(eventSchedule.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Studio Package & Quick Service Presets */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-blue-600" />
              Selected Studio Package & Services Library
            </h3>
            {studioPackages.length > 0 && (
              <select
                value={formHeader.selectedPackageId}
                onChange={(e) => handleSelectPackage(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="">-- Attach Studio Package --</option>
                {studioPackages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.packageName} ({formatINR(p.packagePrice)})
                  </option>
                ))}
              </select>
            )}
          </div>

          {formHeader.selectedPackageName && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-extrabold text-blue-900">
                  Package: {formHeader.selectedPackageName} ({formatINR(formHeader.packagePrice)})
                </p>
                {formHeader.packageDeliverables.length > 0 && (
                  <p className="text-[11px] text-blue-700 mt-0.5">
                    Deliverables: {formHeader.packageDeliverables.join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleSelectPackage('')}
                className="text-xs font-bold text-rose-600 hover:underline self-start sm:self-center cursor-pointer"
              >
                Clear Package
              </button>
            </div>
          )}

          {studioServices.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {studioServices.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    addItemRow({
                      name: s.name,
                      desc: s.shortDescription || s.fullDescription || '',
                      price: s.basePrice,
                      discount: s.discount || 0,
                      gst: s.gst || 18,
                      unit: s.unit || 'Units',
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition cursor-pointer"
                >
                  + {s.name} ({formatINR(s.basePrice)})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Section 4: Line Items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Quotation Line Items</h3>
            <button
              type="button"
              onClick={() => addItemRow()}
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs hover:bg-blue-100 transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Custom Item
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 uppercase tracking-wider font-extrabold text-[10px]">
                  <th className="p-2.5">Service</th>
                  <th className="p-2.5">Qty</th>
                  <th className="p-2.5">Unit</th>
                  <th className="p-2.5">Rate (₹)</th>
                  <th className="p-2.5">Discount (₹)</th>
                  <th className="p-2.5">GST %</th>
                  <th className="p-2.5 text-right">Total (₹)</th>
                  <th className="p-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {formItems.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="p-2 min-w-[180px]">
                      <input
                        type="text"
                        value={item.serviceName}
                        onChange={(e) => updateItemField(idx, 'serviceName', e.target.value)}
                        placeholder="Service Name"
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg font-bold"
                      />
                      <input
                        type="text"
                        value={item.description || ''}
                        onChange={(e) => updateItemField(idx, 'description', e.target.value)}
                        placeholder="Optional description"
                        className="w-full px-2 py-1 mt-1 bg-slate-50 border border-slate-100 rounded text-[11px] text-slate-500"
                      />
                    </td>
                    <td className="p-2 w-16">
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => updateItemField(idx, 'quantity', Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-center font-bold"
                      />
                    </td>
                    <td className="p-2 w-24">
                      <input
                        type="text"
                        value={item.unit}
                        onChange={(e) => updateItemField(idx, 'unit', e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-center"
                      />
                    </td>
                    <td className="p-2 w-28">
                      <input
                        type="number"
                        min={0}
                        value={item.unitPrice}
                        onChange={(e) => updateItemField(idx, 'unitPrice', Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-right font-bold"
                      />
                    </td>
                    <td className="p-2 w-24">
                      <input
                        type="number"
                        min={0}
                        value={item.discount}
                        onChange={(e) => updateItemField(idx, 'discount', Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-right"
                      />
                    </td>
                    <td className="p-2 w-20">
                      <select
                        value={item.gstPercent}
                        onChange={(e) => updateItemField(idx, 'gstPercent', Number(e.target.value))}
                        className="w-full px-1.5 py-1.5 bg-white border border-slate-200 rounded-lg text-center"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                      </select>
                    </td>
                    <td className="p-2 font-black text-right text-slate-900 w-28 font-mono">
                      {formatINR(item.total)}
                    </td>
                    <td className="p-2 text-center w-10">
                      <button
                        type="button"
                        disabled={formItems.length <= 1}
                        onClick={() => removeItemRow(idx)}
                        className="text-slate-400 hover:text-rose-600 disabled:opacity-30 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 5: Payment Plan & Event Expenses */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Payment Plan */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/70 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-blue-600" />
                Payment Installments
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentPlan(buildDefaultPaymentPlan(grandTotal, formHeader.eventDate))}
                  className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Auto 50/30/20
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPaymentPlan((prev) => [
                      ...prev,
                      {
                        id: `inst-${Date.now()}`,
                        title: 'Installment',
                        percentage: 0,
                        amount: 0,
                        dueDate: '',
                        status: 'pending',
                      },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {paymentPlan.map((inst, idx) => (
                <div key={inst.id} className="grid grid-cols-12 gap-2 bg-white p-2 rounded-xl border border-slate-200 items-center">
                  <input
                    type="text"
                    value={inst.title}
                    onChange={(e) => {
                      const next = [...paymentPlan];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setPaymentPlan(next);
                    }}
                    placeholder="Milestone"
                    className="col-span-5 px-2 py-1 border border-slate-200 rounded-lg text-xs font-semibold"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={inst.percentage || 0}
                    onChange={(e) => {
                      const pct = Number(e.target.value);
                      const next = [...paymentPlan];
                      next[idx] = {
                        ...next[idx],
                        percentage: pct,
                        amount: Math.round((grandTotal * pct) / 100),
                      };
                      setPaymentPlan(next);
                    }}
                    placeholder="%"
                    className="col-span-2 px-1.5 py-1 border border-slate-200 rounded-lg text-xs text-center"
                  />
                  <input
                    type="number"
                    min={0}
                    value={inst.amount}
                    onChange={(e) => {
                      const next = [...paymentPlan];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) };
                      setPaymentPlan(next);
                    }}
                    placeholder="Amount"
                    className="col-span-4 px-2 py-1 border border-slate-200 rounded-lg text-xs text-right font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setPaymentPlan(paymentPlan.filter((_, i) => i !== idx))}
                    className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Event Expenses */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/70 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5 text-blue-600" />
                Event Expenses (Internal Estimate)
              </h3>
              <button
                type="button"
                onClick={() =>
                  setEventExpenses((prev) => [
                    ...prev,
                    { id: `exp-${Date.now()}`, title: 'Crew & Travel', category: 'Crew', amount: 0 },
                  ])
                }
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
              >
                + Add Expense
              </button>
            </div>
            {eventExpenses.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Optional: Track estimated crew, travel, equipment rental, or album printing costs.
              </p>
            ) : (
              <div className="space-y-2">
                {eventExpenses.map((exp, idx) => (
                  <div key={exp.id} className="grid grid-cols-12 gap-2 bg-white p-2 rounded-xl border border-slate-200 items-center">
                    <input
                      type="text"
                      value={exp.title}
                      onChange={(e) => {
                        const next = [...eventExpenses];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setEventExpenses(next);
                      }}
                      placeholder="Expense title"
                      className="col-span-5 px-2 py-1 border border-slate-200 rounded-lg text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={exp.category || ''}
                      onChange={(e) => {
                        const next = [...eventExpenses];
                        next[idx] = { ...next[idx], category: e.target.value };
                        setEventExpenses(next);
                      }}
                      placeholder="Category"
                      className="col-span-3 px-2 py-1 border border-slate-200 rounded-lg text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={exp.amount}
                      onChange={(e) => {
                        const next = [...eventExpenses];
                        next[idx] = { ...next[idx], amount: Number(e.target.value) };
                        setEventExpenses(next);
                      }}
                      placeholder="₹"
                      className="col-span-3 px-2 py-1 border border-slate-200 rounded-lg text-xs text-right font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setEventExpenses(eventExpenses.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Summary & Terms */}
        <div className="flex flex-col sm:flex-row items-start justify-between gap-6 bg-slate-900 text-white p-5 rounded-2xl">
          <div className="space-y-2 flex-1 w-full">
            <label className="block text-xs font-bold text-slate-300">Terms & Conditions</label>
            <textarea
              rows={3}
              value={formHeader.termsAndConditions}
              onChange={(e) => setFormHeader({ ...formHeader, termsAndConditions: e.target.value })}
              className="w-full p-2.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
            />
          </div>

          <div className="w-full sm:w-72 space-y-2 border-t sm:border-t-0 sm:border-l border-slate-800 pt-4 sm:pt-0 sm:pl-6 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Sub Total:</span>
              <span className="font-mono font-bold text-white">{formatINR(subTotal)}</span>
            </div>
            <div className="flex justify-between text-emerald-400">
              <span>Discount:</span>
              <span className="font-mono font-bold">- {formatINR(totalDiscount)}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>GST Amount:</span>
              <span className="font-mono font-bold text-white">{formatINR(totalGst)}</span>
            </div>
            <div className="border-t border-slate-700 pt-2 flex justify-between text-base font-black text-blue-400">
              <span>Grand Total:</span>
              <span className="font-mono">{formatINR(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div>
            {editingQuotation && ['sent', 'viewed', 'countered'].includes(editingQuotation.status) && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markAsRevised}
                  onChange={(e) => setMarkAsRevised(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Mark quotation status as Revised & increment revision number
              </label>
            )}
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer"
            >
              {isSaving ? 'Saving...' : editingQuotation ? 'Save Changes' : 'Save Quotation'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
