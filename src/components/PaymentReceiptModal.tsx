import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Printer, Download, CheckCircle2, Receipt } from 'lucide-react';
import { Booking, Customer, PaymentRecord } from '../types';
import {
  formatInrAmount,
  formatPaymentMethodLabel,
  getBookingOrderNumber,
  getReceiptDisplayNumber,
} from '../utils/paymentUtils';
import { downloadElementAsPDF, printPaymentReceiptDocument } from '../utils/printPdfUtils';
import { useToast } from './Toast';

interface PaymentReceiptModalProps {
  payment: PaymentRecord;
  booking?: Booking;
  customer?: Customer;
  studioProfile?: any;
  studioSettings?: any;
  onClose: () => void;
  autoDownloadPdf?: boolean;
}

export default function PaymentReceiptModal({
  payment,
  booking,
  customer,
  studioProfile,
  studioSettings,
  onClose,
  autoDownloadPdf = false,
}: PaymentReceiptModalProps) {
  const { showSuccess, showError } = useToast();
  const [isDownloading, setIsDownloading] = useState(false);

  const studioName =
    studioSettings?.businessName ||
    studioProfile?.businessName ||
    studioSettings?.studioName ||
    studioProfile?.studioName ||
    'Studio';
  const studioLogo =
    studioSettings?.studioLogo ||
    studioProfile?.studioLogo ||
    studioSettings?.logoUrl ||
    studioProfile?.logoUrl ||
    '';
  const studioAddress = studioSettings?.address || studioProfile?.address || '';
  const studioMobile =
    studioSettings?.mobileNumber ||
    studioProfile?.mobileNumber ||
    studioSettings?.phone ||
    studioProfile?.phone ||
    '';
  const studioEmail = studioSettings?.email || studioProfile?.email || '';
  const gstin = studioSettings?.gstNumber || studioProfile?.gstNumber || '';
  const signatureImage = studioSettings?.signatureImage || studioSettings?.signatureUrl || '';
  const authorizedSignatory =
    studioSettings?.authorizedSignatory ||
    studioSettings?.ownerName ||
    studioProfile?.ownerName ||
    'Authorized Signatory';
  const thankYouMessage =
    studioSettings?.invoiceFooter ||
    studioProfile?.invoiceFooter ||
    `Thank you for your payment! We appreciate your trust in ${studioName}.`;

  const receiptNo = getReceiptDisplayNumber(payment);
  const bookingNo =
    payment.bookingNumber ||
    (booking ? getBookingOrderNumber(booking) : `ORD-${payment.bookingId.slice(0, 6).toUpperCase()}`);
  const serviceTitle =
    payment.serviceTitle ||
    booking?.subType ||
    booking?.requirements?.eventType ||
    'Studio Order';
  const customerPhone = payment.customerPhone || customer?.phone || booking?.customerPhone || '';
  const customerEmail = customer?.email || '';
  const customerAddress = [customer?.address, customer?.city, customer?.state, customer?.pincode]
    .filter(Boolean)
    .join(', ');

  const amountReceived = Number(payment.amount) || 0;
  const orderTotal = Number(payment.orderTotalAmount ?? booking?.totalAmount ?? 0) || 0;
  const remainingBalance =
    typeof payment.remainingBalance === 'number'
      ? Math.max(0, payment.remainingBalance)
      : Math.max(0, Number(booking?.balanceDue ?? 0));
  const previousBalance =
    typeof payment.previousBalance === 'number'
      ? Math.max(0, payment.previousBalance)
      : Math.max(amountReceived, remainingBalance + amountReceived);
  const methodLabel = formatPaymentMethodLabel(payment.paymentMethod);

  const handlePrint = () => {
    printPaymentReceiptDocument({
      payment,
      booking,
      customer,
      studioProfile,
      studioSettings,
    });
  };

  const handleDownloadPdf = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await new Promise((res) => setTimeout(res, 80));
      const ok = await downloadElementAsPDF({
        elementId: 'payment-receipt-preview-doc',
        filename: `Payment-Receipt-${receiptNo}.pdf`,
        format: 'a4',
        orientation: 'portrait',
      });
      if (ok) {
        showSuccess(`Downloaded Payment-Receipt-${receiptNo}.pdf`);
      } else {
        showError('Failed to generate receipt PDF.');
      }
    } catch (err: any) {
      showError(err?.message || 'Could not export receipt PDF.');
    } finally {
      setIsDownloading(false);
    }
  };

  React.useEffect(() => {
    if (autoDownloadPdf) {
      const t = setTimeout(() => {
        void handleDownloadPdf();
      }, 220);
      return () => clearTimeout(t);
    }
  }, [autoDownloadPdf]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-900/65 backdrop-blur-sm overflow-y-auto print:bg-transparent print:p-0 print:static"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 8 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-2xl max-h-[94vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Receipt className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 leading-tight">Payment Receipt</h3>
              <p className="text-[11px] font-mono font-bold text-slate-500">{receiptNo}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-xs transition"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {isDownloading ? 'Saving...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition"
              title="Close Receipt"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Document */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div
            id="payment-receipt-preview-doc"
            className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden text-slate-900 font-sans"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 border-b-2 border-slate-900 bg-slate-50/80 flex flex-wrap justify-between items-start gap-4">
              <div className="flex items-start gap-3.5 max-w-[65%]">
                {studioLogo ? (
                  <img
                    src={studioLogo}
                    alt={`${studioName} Logo`}
                    className="h-13 w-13 rounded-lg object-cover border border-slate-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="h-13 w-13 rounded-lg bg-slate-900 text-white flex items-center justify-center font-extrabold text-xl shrink-0">
                    {studioName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 uppercase tracking-tight leading-tight">
                    {studioName}
                  </h2>
                  {studioAddress && (
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{studioAddress}</p>
                  )}
                  {(studioMobile || studioEmail) && (
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {studioMobile && (
                        <span>
                          Ph: <strong className="text-slate-900">{studioMobile}</strong>
                        </span>
                      )}
                      {studioMobile && studioEmail && <span className="mx-1.5 text-slate-300">|</span>}
                      {studioEmail && <span>{studioEmail}</span>}
                    </p>
                  )}
                  {gstin && (
                    <p className="text-[10px] font-bold text-slate-700 uppercase mt-1">GSTIN: {gstin}</p>
                  )}
                </div>
              </div>

              <div className="text-right ml-auto">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Payment Receipt
                </div>
                <div className="mt-2 space-y-0.5 text-[11px] text-slate-600">
                  <div>
                    Receipt No:{' '}
                    <span className="font-mono font-extrabold text-slate-900">{receiptNo}</span>
                  </div>
                  <div>
                    Payment Date:{' '}
                    <span className="font-bold text-slate-900">{payment.paymentDate}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5">
              {/* Customer & Order Meta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-200 rounded-lg bg-slate-50/70">
                <div className="p-3.5 sm:border-r border-b sm:border-b-0 border-slate-200">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Received From (Customer)
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 mt-1">{payment.customerName}</p>
                  {customerPhone && (
                    <p className="text-xs text-slate-700 mt-0.5">
                      Mobile: <strong className="text-slate-900">{customerPhone}</strong>
                    </p>
                  )}
                  {customerEmail && <p className="text-xs text-slate-600">Email: {customerEmail}</p>}
                  {customerAddress && (
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">{customerAddress}</p>
                  )}
                </div>

                <div className="p-3.5 text-xs space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Order &amp; Payment Details
                  </p>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Booking / Order No:</span>
                    <span className="font-mono font-extrabold text-slate-900">{bookingNo}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Service:</span>
                    <span className="font-semibold text-slate-900 text-right">{serviceTitle}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Payment Method:</span>
                    <span className="font-bold text-slate-900">{methodLabel}</span>
                  </div>
                  {payment.transactionRef && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Transaction / UTR:</span>
                      <span className="font-mono font-bold text-slate-900 break-all text-right">
                        {payment.transactionRef}
                      </span>
                    </div>
                  )}
                  {payment.collectedBy && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Collected By:</span>
                      <span className="font-semibold text-slate-700 text-right">{payment.collectedBy}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Summary Table */}
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-900 text-white">
                    <tr className="text-[10px] font-bold uppercase tracking-wider">
                      <th className="px-4 py-2.5">Payment Summary</th>
                      <th className="px-4 py-2.5 text-right">Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {orderTotal > 0 && (
                      <tr>
                        <td className="px-4 py-2.5 text-slate-600">Total Order Amount</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatInrAmount(orderTotal)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="px-4 py-2.5 text-slate-600">Previous Balance</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatInrAmount(previousBalance)}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50">
                      <td className="px-4 py-3 font-extrabold text-sm text-emerald-900">
                        Amount Received ({methodLabel})
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-black text-base text-emerald-700 tabular-nums">
                        {formatInrAmount(amountReceived)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50/90">
                      <td
                        className={`px-4 py-2.5 font-extrabold ${
                          remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        Remaining Balance
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-black text-sm tabular-nums ${
                          remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatInrAmount(remainingBalance)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {payment.notes && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                  <strong className="text-slate-900">Notes:</strong> {payment.notes}
                </div>
              )}

              {/* Thank You & Signatory Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-sm">
                  <p className="text-xs font-bold text-slate-900">{thankYouMessage}</p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    This is a computer-generated payment receipt.
                  </p>
                </div>

                <div className="w-44 text-center sm:ml-auto">
                  <div className="h-10 flex items-end justify-center mb-1">
                    {signatureImage ? (
                      <img
                        src={signatureImage}
                        alt="Authorized Signature"
                        className="max-h-9 max-w-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="text-xs italic font-bold text-slate-500">
                        {authorizedSignatory}
                      </span>
                    )}
                  </div>
                  <div className="border-t border-slate-400 pt-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                      Authorized Signatory
                    </p>
                    <p className="text-[9px] text-slate-500 font-semibold">For {studioName}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
