import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Package,
  Phone,
  Printer,
  QrCode,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { Quotation } from '../../types';
import {
  buildWhatsAppShareUrl,
  formatDateDisplay,
  formatINR,
  getEffectiveEventSchedule,
  getEffectivePaymentPlan,
  getStudioDisplayName,
  getStudioLogoUrl,
  isQuotationAccepted,
  isQuotationBooked,
  normalizeQuotationStatus,
  QUOTATION_STATUS_META,
} from './quotationUtils';

interface ClientQuotationPreviewProps {
  quotation: Quotation;
  studioProfile?: any;
  mode?: 'interactive' | 'pdf_capture';
  elementId?: string;
  isExportingPdf?: boolean;
  onBack?: () => void;
  onAcceptQuotation?: (quotation: Quotation) => Promise<void> | void;
  onSubmitCounterOffer?: (quotation: Quotation, offeredAmount: number, notes: string) => Promise<void> | void;
  onDownloadPDF?: (quotation: Quotation) => void;
  onPrint?: (quotation: Quotation) => void;
  onEdit?: (quotation: Quotation) => void;
  onConvertToBooking?: (quotation: Quotation) => void;
}

export default function ClientQuotationPreview({
  quotation,
  studioProfile,
  mode = 'interactive',
  elementId = 'quotation-preview-doc',
  isExportingPdf = false,
  onBack,
  onAcceptQuotation,
  onSubmitCounterOffer,
  onDownloadPDF,
  onPrint,
  onEdit,
  onConvertToBooking,
}: ClientQuotationPreviewProps) {
  const [isAccepting, setIsAccepting] = useState(false);
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [counterAmount, setCounterAmount] = useState<number>(Math.round((quotation.grandTotal || 0) * 0.9));
  const [counterNotes, setCounterNotes] = useState('');
  const [isSubmittingCounter, setIsSubmittingCounter] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);

  const logoUrl = getStudioLogoUrl(studioProfile);
  const studioName = getStudioDisplayName(studioProfile);
  const ownerName = studioProfile?.ownerName || '';
  const studioAddress = studioProfile?.address || '';
  const studioPhone = studioProfile?.mobileNumber || studioProfile?.phone || '';
  const studioEmail = studioProfile?.email || studioProfile?.emailAddress || '';
  const studioGst = studioProfile?.gstNumber || '';

  const normStatus = normalizeQuotationStatus(quotation.status);
  const statusMeta = QUOTATION_STATUS_META[normStatus];
  const booked = isQuotationBooked(quotation.status);
  const accepted = isQuotationAccepted(quotation.status);
  const schedule = getEffectiveEventSchedule(quotation);
  const paymentPlan = getEffectivePaymentPlan(quotation);
  const deliverables = quotation.packageDeliverables || [];

  const isExpired =
    quotation.validUntilDate &&
    new Date(quotation.validUntilDate) < new Date(new Date().toISOString().split('T')[0]) &&
    !booked &&
    !accepted;

  const handleAcceptClick = async () => {
    if (!onAcceptQuotation || isAccepting || booked || accepted) return;
    setIsAccepting(true);
    try {
      await onAcceptQuotation(quotation);
    } finally {
      setIsAccepting(false);
    }
  };

  const handleCounterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitCounterOffer || isSubmittingCounter) return;
    setIsSubmittingCounter(true);
    try {
      await onSubmitCounterOffer(quotation, counterAmount, counterNotes);
      setShowCounterModal(false);
      setCounterNotes('');
    } finally {
      setIsSubmittingCounter(false);
    }
  };

  const documentSheet = (
    <div
      id={elementId}
      className="printable-area bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-10 space-y-7 relative overflow-hidden"
    >
      {/* Subtle Watermark */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.025] select-none -rotate-24">
        <span className="text-5xl sm:text-7xl font-black text-slate-900 tracking-widest uppercase">
          {quotation.watermarkText || studioName}
        </span>
      </div>

      {/* Studio Branding & Quotation Meta */}
      <div className="relative flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 pb-6">
        <div className="flex items-start gap-4">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={studioName}
              className="h-16 w-16 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="h-16 w-16 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-2xl shadow-sm shrink-0">
              {studioName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
              {studioName}
            </h1>
            {ownerName && (
              <p className="text-xs font-semibold text-slate-500">Proprietor: {ownerName}</p>
            )}
            {studioAddress && (
              <p className="text-xs text-slate-600 max-w-sm leading-relaxed">{studioAddress}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-0.5">
              {studioPhone && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Phone className="h-3 w-3 text-blue-600" /> {studioPhone}
                </span>
              )}
              {studioEmail && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Mail className="h-3 w-3 text-blue-600" /> {studioEmail}
                </span>
              )}
            </div>
            {studioGst && (
              <p className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 inline-block px-2 py-0.5 rounded mt-1">
                GSTIN: {studioGst}
              </p>
            )}
          </div>
        </div>

        <div className="w-full sm:w-auto sm:text-right space-y-1.5 bg-slate-50 sm:bg-transparent p-3.5 sm:p-0 rounded-xl border sm:border-0 border-slate-200">
          <div className="flex sm:justify-end items-center gap-2">
            <span className="inline-block px-3 py-1 bg-blue-600 text-white font-bold text-[11px] uppercase tracking-wider rounded-md">
              QUOTATION PROPOSAL
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border ${statusMeta.badgeBg} ${statusMeta.badgeText} ${statusMeta.badgeBorder}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotColor}`} />
              {statusMeta.label}
            </span>
          </div>
          <p className="text-base font-black text-slate-900 font-mono pt-1">
            #{quotation.quotationNumber}
            {quotation.revisionCount && quotation.revisionCount > 0 ? ` (Rev ${quotation.revisionCount})` : ''}
          </p>
          <p className="text-xs text-slate-600">
            Issued Date: <strong className="text-slate-900">{formatDateDisplay(quotation.createdAt?.split('T')[0])}</strong>
          </p>
          <p className={`text-xs font-semibold ${isExpired ? 'text-rose-600' : 'text-slate-600'}`}>
            Valid Until:{' '}
            <strong className={isExpired ? 'text-rose-700' : 'text-slate-900'}>
              {formatDateDisplay(quotation.validUntilDate)}
            </strong>
            {isExpired && ' (Expired)'}
          </p>
        </div>
      </div>

      {/* Client & Primary Event Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/90 p-4 sm:p-5 rounded-2xl border border-slate-200/80">
        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <User className="h-3 w-3" /> Prepared For
          </p>
          <p className="text-base font-extrabold text-slate-900">{quotation.customerName}</p>
          <div className="space-y-0.5 text-xs text-slate-600">
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-800">{quotation.customerPhone}</span>
            </p>
            {quotation.customerEmail && (
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                <span>{quotation.customerEmail}</span>
              </p>
            )}
            {quotation.customerAddress && (
              <p className="flex items-start gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{quotation.customerAddress}</span>
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5 sm:border-l sm:border-slate-200 sm:pl-5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Calendar className="h-3 w-3" /> Event Summary
          </p>
          <p className="text-base font-extrabold text-slate-900">
            {quotation.eventType || 'Photography & Videography'}
          </p>
          <div className="space-y-0.5 text-xs text-slate-600">
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>
                Primary Date: <strong className="text-slate-800">{formatDateDisplay(quotation.eventDate)}</strong>
              </span>
            </p>
            {quotation.eventVenue && (
              <p className="flex items-start gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>Venue: {quotation.eventVenue}</span>
              </p>
            )}
            <p className="text-[11px] text-slate-500 pt-0.5">
              {schedule.length} scheduled {schedule.length === 1 ? 'session' : 'sessions'} covered
            </p>
          </div>
        </div>
      </div>

      {/* Event Schedule */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-blue-600" />
          Event Schedule
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {schedule.map((ev, idx) => (
            <div
              key={ev.id || idx}
              className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start gap-3"
            >
              <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-700 font-extrabold text-xs flex items-center justify-center shrink-0 border border-blue-100">
                {idx + 1}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-slate-900 truncate">{ev.eventName}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">{formatDateDisplay(ev.eventDate)}</span>
                  {(ev.startTime || ev.endTime) && (
                    <span>
                      {ev.startTime || ''}
                      {ev.startTime && ev.endTime ? ' - ' : ''}
                      {ev.endTime || ''}
                    </span>
                  )}
                </div>
                {ev.venue && (
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                    <span className="truncate">{ev.venue}</span>
                  </p>
                )}
                {ev.notes && <p className="text-[11px] text-slate-500 italic">{ev.notes}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Selected Package & Deliverables */}
      {(quotation.selectedPackageName || deliverables.length > 0) && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-600 text-white">
                <Package className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  Selected Studio Package
                </p>
                <h4 className="text-base font-extrabold text-slate-900">
                  {quotation.selectedPackageName || 'Custom Photography Package'}
                </h4>
              </div>
            </div>
            {typeof quotation.packagePrice === 'number' && quotation.packagePrice > 0 && (
              <div className="sm:text-right">
                <p className="text-[10px] font-bold uppercase text-slate-500">Package Base Value</p>
                <p className="text-lg font-black text-blue-700 font-mono">
                  {formatINR(quotation.packagePrice)}
                </p>
              </div>
            )}
          </div>
          {deliverables.length > 0 && (
            <div className="pt-2 border-t border-blue-200/70">
              <p className="text-[11px] font-bold text-slate-700 mb-2">Package Deliverables Included:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {deliverables.map((deliv, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-slate-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{deliv}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pricing Breakdown Table */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-blue-600" />
          Pricing Breakdown
        </h3>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3 w-10 text-center">#</th>
                <th className="p-3">Service / Item Description</th>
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
                  <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                  <td className="p-3">
                    <p className="font-bold text-slate-900">{item.serviceName}</p>
                    {item.description && (
                      <p className="text-slate-500 text-[11px] mt-0.5">{item.description}</p>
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
      </div>

      {/* Payment Schedule & Grand Total Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
        {/* Payment Schedule */}
        <div className="lg:col-span-7 space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Payment Schedule
          </h3>
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/50">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[10px] font-extrabold uppercase">
                  <th className="px-3 py-2">Installment</th>
                  <th className="px-3 py-2 text-center">Share</th>
                  <th className="px-3 py-2">Due / Milestone</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {paymentPlan.map((inst, idx) => (
                  <tr key={inst.id || idx}>
                    <td className="px-3 py-2.5 font-bold text-slate-800">{inst.title}</td>
                    <td className="px-3 py-2.5 text-center text-slate-600 font-semibold">
                      {inst.percentage ? `${inst.percentage}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">
                      {inst.dueDate ? formatDateDisplay(inst.dueDate) : 'As scheduled'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                      {formatINR(inst.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Grand Total Card */}
        <div className="lg:col-span-5 bg-slate-900 text-white rounded-2xl p-5 space-y-2.5">
          <div className="flex justify-between text-xs text-slate-300">
            <span>Subtotal</span>
            <span className="font-mono font-semibold text-white">{formatINR(quotation.subTotal)}</span>
          </div>
          {quotation.totalDiscount > 0 && (
            <div className="flex justify-between text-xs text-emerald-400 font-semibold">
              <span>Discount</span>
              <span className="font-mono">- {formatINR(quotation.totalDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs text-slate-300">
            <span>GST & Taxes</span>
            <span className="font-mono font-semibold text-white">{formatINR(quotation.totalGst)}</span>
          </div>
          <div className="border-t border-slate-700 pt-3 flex justify-between items-baseline">
            <span className="text-sm font-bold text-slate-200">Grand Total</span>
            <span className="text-2xl font-black font-mono text-blue-400">
              {formatINR(quotation.grandTotal)}
            </span>
          </div>

          {quotation.counterOffer && (
            <div className="mt-2 pt-2 border-t border-slate-700/80 flex justify-between items-center text-xs text-amber-300">
              <span>Client Counter Offer:</span>
              <span className="font-mono font-bold">{formatINR(quotation.counterOffer.offeredAmount)}</span>
            </div>
          )}

          <div className="pt-2 flex items-center gap-2.5 border-t border-slate-800 text-[11px] text-slate-400">
            <div className="h-9 w-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <QrCode className="h-7 w-7 text-slate-900" />
            </div>
            <span>Confirm booking by accepting this proposal or paying the booking advance.</span>
          </div>
        </div>
      </div>

      {/* Terms & Signatures */}
      <div className="border-t border-slate-200 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
        <div className="space-y-1.5">
          <p className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">
            Terms & Conditions
          </p>
          <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
            {quotation.termsAndConditions ||
              '1. 50% advance required for booking confirmation.\n2. Balance due on the event date.\n3. Raw footage & edited album deliverable within 15-20 days.'}
          </p>
        </div>

        <div className="flex justify-start sm:justify-end gap-6 text-center items-end">
          <div className="w-36 pt-6">
            <div className="h-9 border-b border-slate-300 mb-1" />
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
              Client Acceptance
            </p>
          </div>
          <div className="w-44">
            <div className="h-9 flex items-end justify-center mb-1">
              <p className="font-serif italic text-sm text-slate-800 font-bold">
                {quotation.digitalSignatureUrl || ownerName || 'Authorized Signatory'}
              </p>
            </div>
            <div className="border-t border-slate-300 pt-1">
              <p className="text-[10px] text-slate-700 font-bold uppercase tracking-wider">
                Authorized Signatory
              </p>
              <p className="text-[9px] text-slate-400 uppercase font-semibold">For {studioName}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Brand Footer */}
      <div className="border-t border-dashed border-slate-200 pt-3 text-center">
        <p className="text-[10px] text-slate-400 font-medium tracking-wide">
          Powered by LensMaster Studio ERP
        </p>
      </div>
    </div>
  );

  if (mode === 'pdf_capture') {
    return documentSheet;
  }

  return (
    <div className="space-y-5 pb-24">
      {/* Top Preview Control Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-xs print:hidden">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Details
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
                Client Quotation Preview
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-mono font-bold text-slate-700">
                #{quotation.quotationNumber}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Live client-facing proposal synced with studio database
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onPrint && (
            <button
              type="button"
              onClick={() => onPrint(quotation)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          )}
          {onDownloadPDF && (
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={() => onDownloadPDF(quotation)}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingPdf ? 'Generating...' : 'Download PDF'}
            </button>
          )}
        </div>
      </div>

      {/* Centered Responsive Quotation Sheet */}
      <div className="max-w-4xl mx-auto">{documentSheet}</div>

      {/* Bottom Client Interactive Bar */}
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl p-4 shadow-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Proposal Total</p>
            <p className="text-xl font-black text-slate-900 font-mono">{formatINR(quotation.grandTotal)}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.badgeBg} ${statusMeta.badgeText} ${statusMeta.badgeBorder}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotColor}`} />
            {statusMeta.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 relative">
          {/* Accept Quotation */}
          {booked ? (
            <div className="px-4 py-2.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 font-bold text-xs inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" />
              Converted to Booking
            </div>
          ) : accepted ? (
            <div className="flex items-center gap-2">
              <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Quotation Accepted
              </div>
              {onConvertToBooking && (
                <button
                  type="button"
                  onClick={() => onConvertToBooking(quotation)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  Convert to Booking
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={isAccepting}
              onClick={handleAcceptClick}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isAccepting ? 'Accepting...' : 'Accept Quotation'}
            </button>
          )}

          {/* Counter Offer */}
          {!booked && (
            <button
              type="button"
              onClick={() => {
                setCounterAmount(quotation.counterOffer?.offeredAmount || Math.round((quotation.grandTotal || 0) * 0.9));
                setCounterNotes(quotation.counterOffer?.notes || '');
                setShowCounterModal(true);
              }}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
              Counter Offer
            </button>
          )}

          {/* More Actions Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreActions((prev) => !prev)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" />
              More Actions
            </button>

            {showMoreActions && (
              <div className="absolute right-0 bottom-full mb-2 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30">
                {onDownloadPDF && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      onDownloadPDF(quotation);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-600" /> Download PDF
                  </button>
                )}
                {onPrint && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      onPrint(quotation);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-600" /> Print Quotation
                  </button>
                )}
                <a
                  href={buildWhatsAppShareUrl(quotation, studioProfile)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowMoreActions(false)}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-emerald-600" /> Share on WhatsApp
                </a>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      onEdit(quotation);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5 text-violet-600" /> Revise / Edit Quote
                  </button>
                )}
                {!booked && onConvertToBooking && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      onConvertToBooking(quotation);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-bold text-emerald-700 hover:bg-emerald-50 border-t border-slate-100 mt-1 pt-2 flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Convert to Booking
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Counter Offer Modal */}
      {showCounterModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCounterModal(false)}
        >
          <form
            onSubmit={handleCounterSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Submit Counter Offer</h3>
                <p className="text-xs text-slate-500">
                  Current Quote Total: <strong className="font-mono">{formatINR(quotation.grandTotal)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCounterModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Proposed Offer Amount (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={counterAmount}
                  onChange={(e) => setCounterAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notes / Deliverable Request
                </label>
                <textarea
                  rows={3}
                  value={counterNotes}
                  onChange={(e) => setCounterNotes(e.target.value)}
                  placeholder="E.g. Looking for a slight discount on full package or extra candid coverage..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCounterModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingCounter}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs shadow-sm"
              >
                {isSubmittingCounter ? 'Submitting...' : 'Submit Counter Offer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
