import React from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit2,
  Eye,
  FileText,
  History,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Printer,
  Receipt,
  Send,
  Sparkles,
  Trash2,
  User,
  AlertTriangle,
} from 'lucide-react';
import { Quotation, QuotationStatus } from '../../types';
import StatusBadgeDropdown from '../StatusBadgeDropdown';
import ClientQuotationPreview from './ClientQuotationPreview';
import {
  buildWhatsAppShareUrl,
  formatDateDisplay,
  formatINR,
  getEffectiveEventSchedule,
  getEffectivePaymentPlan,
  getJourneyStepIndex,
  isQuotationAccepted,
  isQuotationBooked,
  normalizeQuotationStatus,
  QUOTATION_JOURNEY_STEPS,
  QUOTATION_STATUS_META,
} from './quotationUtils';

interface QuotationDetailsViewProps {
  quotation: Quotation;
  studioProfile?: any;
  isExportingPdf?: boolean;
  onBack: () => void;
  onSendToClient: (quotation: Quotation) => Promise<void> | void;
  onPreviewAsClient: (quotation: Quotation) => void;
  onDownloadPDF: (quotation: Quotation, elementId: string) => void;
  onPrint: (quotation: Quotation) => void;
  onEdit: (quotation: Quotation) => void;
  onDuplicate: (quotation: Quotation) => Promise<void> | void;
  onDeleteRequest: (quotation: Quotation) => void;
  onStatusChange: (quotation: Quotation, newStatus: QuotationStatus, notes?: string) => Promise<void> | void;
  onConvertToBooking: (quotation: Quotation) => void;
}

export default function QuotationDetailsView({
  quotation,
  studioProfile,
  isExportingPdf = false,
  onBack,
  onSendToClient,
  onPreviewAsClient,
  onDownloadPDF,
  onPrint,
  onEdit,
  onDuplicate,
  onDeleteRequest,
  onStatusChange,
  onConvertToBooking,
}: QuotationDetailsViewProps) {
  const normStatus = normalizeQuotationStatus(quotation.status);
  const statusMeta = QUOTATION_STATUS_META[normStatus];
  const currentStepIdx = getJourneyStepIndex(quotation.status);
  const booked = isQuotationBooked(quotation.status);
  const accepted = isQuotationAccepted(quotation.status);

  const schedule = getEffectiveEventSchedule(quotation);
  const paymentPlan = getEffectivePaymentPlan(quotation);
  const expenses = quotation.eventExpenses || [];
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const deliverables = quotation.packageDeliverables || [];

  const isExpired =
    quotation.validUntilDate &&
    new Date(quotation.validUntilDate) < new Date(new Date().toISOString().split('T')[0]) &&
    !booked &&
    !accepted;

  const whatsappUrl = buildWhatsAppShareUrl(quotation, studioProfile);

  return (
    <div className="space-y-6">
      {/* Off-screen capture container so Download PDF from Details Page preserves the exact client quotation design */}
      <div
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[850px] pointer-events-none opacity-100"
      >
        <ClientQuotationPreview
          quotation={quotation}
          studioProfile={studioProfile}
          mode="pdf_capture"
          elementId="quotation-detail-pdf-doc"
        />
      </div>

      {/* Top Breadcrumb & Title Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0"
            title="Back to Quotations"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-black font-mono text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-100">
                {quotation.quotationNumber}
              </span>
              {quotation.revisionCount && quotation.revisionCount > 0 && (
                <span className="text-[11px] font-bold bg-violet-50 text-violet-700 px-2 py-0.5 rounded-md border border-violet-200">
                  Revision #{quotation.revisionCount}
                </span>
              )}
              <StatusBadgeDropdown
                module="quotation"
                currentStatus={quotation.status}
                history={quotation.history}
                showHistoryButton={true}
                entityTitle={`Quotation ${quotation.quotationNumber} (${quotation.customerName})`}
                onStatusChange={async (newStatus) => {
                  await onStatusChange(quotation, newStatus as QuotationStatus);
                }}
              />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1">
              {quotation.customerName} — {quotation.eventType}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Created {formatDateDisplay(quotation.createdAt?.split('T')[0])} · Valid Until{' '}
              <span className={isExpired ? 'text-rose-600 font-bold' : 'font-semibold text-slate-700'}>
                {formatDateDisplay(quotation.validUntilDate)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 border-t md:border-t-0 pt-3 md:pt-0">
          <div className="md:text-right">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quotation Value</p>
            <p className="text-2xl font-black text-slate-900 font-mono">{formatINR(quotation.grandTotal)}</p>
          </div>
        </div>
      </div>

      {/* Status Journey Stepper */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Quotation Status Journey
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {normStatus === 'countered' && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                Counter Offer Received
              </span>
            )}
            {normStatus === 'revised' && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                Revised Proposal Ready
              </span>
            )}
            {normStatus === 'rejected' && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                Declined by Client
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2 sm:gap-4 items-center">
          {QUOTATION_JOURNEY_STEPS.map((step, idx) => {
            const isCompleted = idx < currentStepIdx || (idx === currentStepIdx && booked);
            const isActive = idx === currentStepIdx && !booked;
            return (
              <div key={step.key} className="flex flex-col items-center relative">
                {idx > 0 && (
                  <div
                    className={`hidden sm:block absolute top-4 -left-1/2 w-full h-0.5 ${
                      idx <= currentStepIdx ? 'bg-blue-600' : 'bg-slate-200'
                    }`}
                    style={{ zIndex: 0 }}
                  />
                )}
                <button
                  type="button"
                  disabled={booked}
                  onClick={() => {
                    if (step.key === 'booked' && !booked) {
                      onConvertToBooking(quotation);
                    } else if (!booked && step.key !== normStatus) {
                      onStatusChange(quotation, step.key);
                    }
                  }}
                  title={
                    step.key === 'booked'
                      ? 'Click to convert to booking'
                      : `Mark status as ${step.label}`
                  }
                  className={`relative z-10 h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition cursor-pointer ${
                    isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isActive
                      ? 'bg-blue-600 border-blue-600 text-white ring-4 ring-blue-100'
                      : 'bg-white border-slate-300 text-slate-500 hover:border-blue-400'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : idx + 1}
                </button>
                <span
                  className={`mt-1.5 text-[11px] sm:text-xs font-bold text-center ${
                    isCompleted
                      ? 'text-emerald-700'
                      : isActive
                      ? 'text-blue-700'
                      : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Counter Offer Alert Banner */}
        {quotation.counterOffer && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                Client Counter Offer: {formatINR(quotation.counterOffer.offeredAmount)} (Original:{' '}
                {formatINR(quotation.grandTotal)})
              </div>
              {quotation.counterOffer.notes && (
                <p className="text-xs text-amber-800 pl-6">“{quotation.counterOffer.notes}”</p>
              )}
            </div>
            {!booked && (
              <div className="flex items-center gap-2 pl-6 sm:pl-0">
                <button
                  type="button"
                  onClick={() => onEdit(quotation)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-xs hover:bg-amber-100 transition cursor-pointer"
                >
                  Revise Quote
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStatusChange(
                      quotation,
                      'accepted',
                      `Counter offer of ${formatINR(quotation.counterOffer!.offeredAmount)} accepted`
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer"
                >
                  Accept Offer
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Grid: Details (Left 2/3) + Action Panel (Right 1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Customer Details Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600" />
                Customer Details
              </h3>
              <span className="text-xs font-mono font-semibold text-slate-400">
                {quotation.quotationNumber}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="space-y-1.5">
                <p className="text-slate-400 font-bold uppercase text-[10px]">Client Name</p>
                <p className="text-sm font-extrabold text-slate-900">{quotation.customerName}</p>
                <p className="flex items-center gap-1.5 text-slate-600">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-semibold text-slate-800">{quotation.customerPhone}</span>
                </p>
                {quotation.whatsappNumber && quotation.whatsappNumber !== quotation.customerPhone && (
                  <p className="flex items-center gap-1.5 text-emerald-700">
                    <MessageSquare className="h-3.5 w-3.5" />
                    WhatsApp: {quotation.whatsappNumber}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <p className="text-slate-400 font-bold uppercase text-[10px]">Contact & Location</p>
                <p className="flex items-center gap-1.5 text-slate-600">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{quotation.customerEmail || 'No email provided'}</span>
                </p>
                <p className="flex items-start gap-1.5 text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{quotation.customerAddress || 'No address provided'}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Event Schedule Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-600" />
                Event Schedule ({schedule.length})
              </h3>
              <button
                type="button"
                onClick={() => onEdit(quotation)}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                + Edit Schedule
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {schedule.map((ev, idx) => (
                <div
                  key={ev.id || idx}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{ev.eventName}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                      Event {idx + 1}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatDateDisplay(ev.eventDate)}
                    </span>
                    {(ev.startTime || ev.endTime) && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {ev.startTime || ''}
                        {ev.startTime && ev.endTime ? ' - ' : ''}
                        {ev.endTime || ''}
                      </span>
                    )}
                  </div>
                  {ev.venue && (
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      {ev.venue}
                    </p>
                  )}
                  {ev.notes && <p className="text-[11px] text-slate-500 italic">{ev.notes}</p>}
                </div>
              ))}
            </div>
          </div>

          {/* Selected Package Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Package className="h-4 w-4 text-blue-600" />
                Selected Package & Deliverables
              </h3>
              {quotation.selectedPackageName && typeof quotation.packagePrice === 'number' && (
                <span className="text-sm font-black font-mono text-blue-700">
                  {formatINR(quotation.packagePrice)}
                </span>
              )}
            </div>

            {quotation.selectedPackageName ? (
              <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-extrabold text-slate-900">{quotation.selectedPackageName}</p>
                  <span className="text-[11px] font-bold text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">
                    Studio Package
                  </span>
                </div>
                {deliverables.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {deliverables.map((d, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs text-slate-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>{d}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 text-xs text-slate-500 flex items-center justify-between">
                <span>Custom itemized quotation ({quotation.items.length} line items).</span>
                <button
                  type="button"
                  onClick={() => onEdit(quotation)}
                  className="text-blue-600 font-bold hover:underline cursor-pointer"
                >
                  Attach Package
                </button>
              </div>
            )}
          </div>

          {/* Pricing Breakdown Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              Pricing Breakdown
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px]">
                    <th className="p-3">#</th>
                    <th className="p-3">Service / Item</th>
                    <th className="p-3 text-center">Qty</th>
                    <th className="p-3 text-right">Rate</th>
                    <th className="p-3 text-right">Discount</th>
                    <th className="p-3 text-right">GST</th>
                    <th className="p-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quotation.items.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50/70">
                      <td className="p-3 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="p-3">
                        <p className="font-bold text-slate-900">{item.serviceName}</p>
                        {item.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>
                        )}
                      </td>
                      <td className="p-3 text-center font-semibold text-slate-700 whitespace-nowrap">
                        {item.quantity} {item.unit || ''}
                      </td>
                      <td className="p-3 text-right font-mono text-slate-700 whitespace-nowrap">
                        {formatINR(item.unitPrice)}
                      </td>
                      <td className="p-3 text-right font-mono text-rose-600 whitespace-nowrap">
                        {item.discount > 0 ? `- ${formatINR(item.discount)}` : '—'}
                      </td>
                      <td className="p-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {item.gstPercent}%
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900 font-mono whitespace-nowrap">
                        {formatINR(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-full sm:w-80 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono font-bold text-slate-900">{formatINR(quotation.subTotal)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Discount</span>
                  <span className="font-mono font-bold">- {formatINR(quotation.totalDiscount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST</span>
                  <span className="font-mono font-bold text-slate-900">{formatINR(quotation.totalGst)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between items-baseline text-sm font-black text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-lg text-blue-700 font-mono">{formatINR(quotation.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Event Expenses & Payment Plan Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Event Expenses */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-blue-600" />
                  Event Expenses
                </h3>
                <span className="text-xs font-mono font-bold text-slate-700">
                  {formatINR(totalExpenses)}
                </span>
              </div>
              {expenses.length === 0 ? (
                <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 text-center space-y-1.5">
                  <p className="text-xs text-slate-500">No event expenses added yet.</p>
                  <button
                    type="button"
                    onClick={() => onEdit(quotation)}
                    className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    + Add Crew / Travel / Print Costs
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {expenses.map((exp, idx) => (
                    <div
                      key={exp.id || idx}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-800">{exp.title}</p>
                        {exp.category && <p className="text-[11px] text-slate-500">{exp.category}</p>}
                      </div>
                      <span className="font-mono font-bold text-slate-900">{formatINR(exp.amount)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-slate-100 flex justify-between text-xs font-bold">
                    <span className="text-slate-500">Estimated Margin</span>
                    <span className="text-emerald-700 font-mono">
                      {formatINR((quotation.grandTotal || 0) - totalExpenses)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Payment Plan */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  Payment Plan ({paymentPlan.length})
                </h3>
              </div>
              <div className="space-y-2">
                {paymentPlan.map((inst, idx) => (
                  <div
                    key={inst.id || idx}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {inst.title}
                        {inst.percentage ? ` (${inst.percentage}%)` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {inst.dueDate ? `Due: ${formatDateDisplay(inst.dueDate)}` : 'Milestone based'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-slate-900">{formatINR(inst.amount)}</p>
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          inst.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {inst.status === 'paid' ? 'Paid' : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Terms & Validity */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">Terms & Conditions</h3>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                  isExpired
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Valid Until: {formatDateDisplay(quotation.validUntilDate)}
              </span>
            </div>
            <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
              {quotation.termsAndConditions ||
                '1. 50% advance required for booking confirmation.\n2. Balance due on the event date.\n3. Raw footage & edited album deliverable within 15-20 days.'}
            </p>
          </div>

          {/* History Log */}
          {quotation.history && quotation.history.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <History className="h-4 w-4 text-blue-600" />
                Quotation Activity History
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {quotation.history
                  .slice()
                  .reverse()
                  .map((item, idx) => {
                    const meta = QUOTATION_STATUS_META[normalizeQuotationStatus(item.toStatus)];
                    return (
                      <div
                        key={item.id || idx}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                            >
                              {meta.label}
                            </span>
                            <span className="font-semibold text-slate-700">
                              by {item.updatedBy || 'Studio Admin'}
                            </span>
                          </div>
                          {item.notes && <p className="text-[11px] text-slate-500">{item.notes}</p>}
                        </div>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          {item.timestamp
                            ? new Date(item.timestamp).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Right-Side Action Panel (Sticky) */}
        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">Quotation Actions</h3>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeBg} ${statusMeta.badgeText} ${statusMeta.badgeBorder}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotColor}`} />
                {statusMeta.label}
              </span>
            </div>

            <div className="space-y-2.5">
              {/* Send to Client */}
              <button
                type="button"
                onClick={() => onSendToClient(quotation)}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Send to Client
              </button>

              {/* Preview as Client */}
              <button
                type="button"
                onClick={() => onPreviewAsClient(quotation)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                Preview as Client
              </button>

              {/* WhatsApp Share */}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <MessageSquare className="h-4 w-4" />
                WhatsApp Share
              </a>

              {/* Download PDF & Print */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => onDownloadPDF(quotation, 'quotation-detail-pdf-doc')}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isExportingPdf ? 'Exporting...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => onPrint(quotation)}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
              </div>

              {/* Edit & Duplicate */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onEdit(quotation)}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit / Revise
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicate(quotation)}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
              </div>

              {/* Convert to Booking CTA */}
              {!booked ? (
                <button
                  type="button"
                  onClick={() => onConvertToBooking(quotation)}
                  className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    accepted
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  Convert to Booking
                </button>
              ) : (
                <div className="w-full py-2.5 px-4 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 font-bold text-xs flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  Booked & Synced to Orders
                </div>
              )}

              {/* Delete */}
              <button
                type="button"
                onClick={() => onDeleteRequest(quotation)}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer mt-1"
              >
                <Trash2 className="h-4 w-4" />
                Delete Quotation
              </button>
            </div>
          </div>

          {/* Quick Status Actions */}
          {!booked && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Quick Status Transitions
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onStatusChange(quotation, 'viewed', 'Marked as viewed by client')}
                  className="py-1.5 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition cursor-pointer"
                >
                  Mark Viewed
                </button>
                <button
                  type="button"
                  onClick={() => onStatusChange(quotation, 'accepted', 'Accepted for booking')}
                  className="py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition cursor-pointer"
                >
                  Mark Accepted
                </button>
                <button
                  type="button"
                  onClick={() => onStatusChange(quotation, 'revised', 'Marked as revised')}
                  className="py-1.5 px-2.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 font-bold text-[11px] transition cursor-pointer"
                >
                  Mark Revised
                </button>
                <button
                  type="button"
                  onClick={() => onStatusChange(quotation, 'rejected', 'Declined by client')}
                  className="py-1.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition cursor-pointer"
                >
                  Mark Rejected
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
