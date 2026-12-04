import React, { useEffect, useMemo, useState } from 'react';
import { Booking, Customer } from '../types';
import { buildNormalizedInvoiceData, InvoicePaperSize } from '../utils/printPdfUtils';
import { generateUpiQrDataUrl, validateUpiId } from '../utils/upiQrUtils';

interface InvoiceDocumentViewProps {
  id?: string;
  invoice: any;
  studioProfile?: any;
  studioSettings?: any;
  customer?: Customer;
  booking?: Booking;
  paperSize?: InvoicePaperSize;
}

function formatCurrency(val: number): string {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function InvoiceDocumentView({
  id = 'invoice-preview-doc',
  invoice,
  studioProfile,
  studioSettings,
  customer,
  booking,
  paperSize = 'A4',
}: InvoiceDocumentViewProps) {
  const data = useMemo(
    () =>
      buildNormalizedInvoiceData({
        invoice,
        studioProfile,
        studioSettings,
        customer,
        booking,
      }),
    [invoice, studioProfile, studioSettings, customer, booking]
  );

  const [generatedQrUrl, setGeneratedQrUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (data.qrCodeUrl || data.isSettled || !data.upiId || !validateUpiId(data.upiId).valid) {
      setGeneratedQrUrl('');
      return;
    }

    generateUpiQrDataUrl({
      upiId: data.upiId,
      accountName: data.studioName,
      amount: data.balanceDue,
      transactionRef: data.invoiceNumber,
      transactionNote: `Invoice ${data.invoiceNumber}`,
      width: 160,
    })
      .then((res) => {
        if (!cancelled) setGeneratedQrUrl(res.dataUrl);
      })
      .catch(() => {
        if (!cancelled) setGeneratedQrUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [data.qrCodeUrl, data.isSettled, data.upiId, data.studioName, data.balanceDue, data.invoiceNumber]);

  const activeQrUrl = data.qrCodeUrl || generatedQrUrl;
  const isA5 = paperSize === 'A5';

  const statusBadgeClasses =
    data.paymentStatus === 'paid'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : data.paymentStatus === 'partially_paid'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-rose-100 text-rose-800 border-rose-300';

  return (
    <div
      id={id}
      className={`w-full bg-white text-slate-900 shadow-2xl rounded-sm border border-slate-300/80 font-sans print:shadow-none print:border-none print:p-0 transition-all duration-200 ${
        isA5 ? 'max-w-[559px] p-5 sm:p-6 text-[11px]' : 'max-w-[794px] p-7 sm:p-9 text-xs'
      }`}
      style={{ boxSizing: 'border-box' }}
    >
      {/* 1. HEADER SECTION */}
      <div className={`flex flex-wrap justify-between items-start gap-4 border-b-2 border-slate-900 ${isA5 ? 'pb-3.5' : 'pb-5'}`}>
        <div className="flex gap-3.5 items-start max-w-[62%]">
          {data.showLogo &&
            (data.studioLogo ? (
              <img
                src={data.studioLogo}
                alt={`${data.studioName} Logo`}
                className={`${isA5 ? 'h-12 w-12' : 'h-15 w-15'} rounded-lg object-cover border border-slate-200 shrink-0`}
                referrerPolicy="no-referrer"
              />
            ) : (
              <div
                className={`${isA5 ? 'h-12 w-12 text-lg' : 'h-15 w-15 text-2xl'} rounded-lg bg-slate-900 text-white flex items-center justify-center font-extrabold shrink-0`}
              >
                {data.studioName.charAt(0).toUpperCase()}
              </div>
            ))}

          <div className="min-w-0">
            <h1 className={`${isA5 ? 'text-base' : 'text-xl'} font-extrabold tracking-tight text-slate-900 uppercase leading-tight`}>
              {data.studioName}
            </h1>
            {data.studioAddress && (
              <p className={`${isA5 ? 'text-[10px]' : 'text-[11px]'} text-slate-600 mt-1 leading-snug`}>
                {data.studioAddress}
              </p>
            )}
            {(data.studioMobile || data.studioEmail) && (
              <p className={`${isA5 ? 'text-[10px]' : 'text-[11px]'} text-slate-600 mt-0.5`}>
                {data.studioMobile && (
                  <span>
                    Ph: <strong className="text-slate-900">{data.studioMobile}</strong>
                  </span>
                )}
                {data.studioMobile && data.studioEmail && <span className="mx-1.5 text-slate-300">|</span>}
                {data.studioEmail && <span>Email: {data.studioEmail}</span>}
              </p>
            )}
            {(data.gstin || data.pan) && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {data.gstin && (
                  <span className="inline-block bg-slate-100 border border-slate-300 px-2 py-0.5 rounded text-[10px] font-bold text-slate-800 uppercase">
                    GSTIN: {data.gstin}
                  </span>
                )}
                {data.pan && (
                  <span className="inline-block bg-slate-100 border border-slate-300 px-2 py-0.5 rounded text-[10px] font-bold text-slate-800 uppercase">
                    PAN: {data.pan}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="text-right flex flex-col items-end">
          <h2 className={`${isA5 ? 'text-lg' : 'text-2xl'} font-black text-slate-900 tracking-wider leading-none`}>
            {data.invoiceTitle}
          </h2>
          <span
            className={`mt-1.5 inline-block px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded border ${statusBadgeClasses}`}
          >
            {data.paymentStatusLabel}
          </span>

          <div className={`mt-2.5 space-y-0.5 ${isA5 ? 'text-[10px]' : 'text-[11px]'} text-slate-600`}>
            <div className="flex justify-end gap-2">
              <span className="text-slate-500">Invoice No:</span>
              <span className="font-mono font-extrabold text-slate-900">{data.invoiceNumber}</span>
            </div>
            <div className="flex justify-end gap-2">
              <span className="text-slate-500">Issue Date:</span>
              <span className="font-semibold text-slate-900">{data.issueDate}</span>
            </div>
            <div className="flex justify-end gap-2">
              <span className="text-slate-500">Due Date:</span>
              <span className="font-semibold text-slate-900">{data.dueDate}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. CUSTOMER DETAILS & PAYMENT INFORMATION */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 border border-slate-300 rounded-md bg-slate-50/70 ${isA5 ? 'mt-3' : 'mt-4'}`}>
        <div className={`${isA5 ? 'p-2.5' : 'p-3.5'} sm:border-r border-b sm:border-b-0 border-slate-200`}>
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Bill To (Customer Details)
          </p>
          <p className={`${isA5 ? 'text-xs' : 'text-sm'} font-extrabold text-slate-900 mt-1`}>
            {data.customerName}
          </p>
          {data.customerPhone && (
            <p className="text-slate-700 mt-0.5">
              Mobile: <strong className="text-slate-900">{data.customerPhone}</strong>
            </p>
          )}
          {data.customerEmail && <p className="text-slate-700">Email: {data.customerEmail}</p>}
          {data.customerAddress && (
            <p className="text-slate-600 mt-1 leading-snug">Address: {data.customerAddress}</p>
          )}
        </div>

        <div className={`${isA5 ? 'p-2.5' : 'p-3.5'}`}>
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Payment Information
          </p>
          <div className="mt-1.5 space-y-1 text-slate-700">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Payment Method:</span>
              <span className="font-bold text-slate-900 text-right">{data.paymentMethodLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">UPI / Bank Transfer:</span>
              <span className="font-semibold text-slate-900 text-right">{data.paymentChannelLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Payment Terms:</span>
              <span className="font-semibold text-slate-900 text-right">{data.paymentTerms}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Due Date:</span>
              <span className="font-bold text-slate-900 text-right">{data.dueDate}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. SERVICE / PRODUCT TABLE */}
      <div className={`${isA5 ? 'mt-3' : 'mt-4'} border border-slate-300 rounded-md overflow-hidden`}>
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-900 text-white">
            <tr className="text-[10px] font-bold uppercase tracking-wider">
              <th className={`${isA5 ? 'px-2 py-2' : 'px-3 py-2.5'} text-center w-11`}>S.No</th>
              <th className={`${isA5 ? 'px-2 py-2' : 'px-3 py-2.5'}`}>Service / Product Description</th>
              <th className={`${isA5 ? 'px-2 py-2' : 'px-3 py-2.5'} text-center w-14`}>Qty</th>
              <th className={`${isA5 ? 'px-2 py-2' : 'px-3 py-2.5'} text-right w-24`}>Rate</th>
              <th className={`${isA5 ? 'px-2 py-2' : 'px-3 py-2.5'} text-right w-26`}>Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {data.items.map((item, idx) => (
              <tr key={`${item.sno}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                <td className={`${isA5 ? 'px-2 py-1.5' : 'px-3 py-2.5'} text-center text-slate-500 tabular-nums`}>
                  {item.sno}
                </td>
                <td className={`${isA5 ? 'px-2 py-1.5' : 'px-3 py-2.5'} font-semibold text-slate-900`}>
                  {item.description}
                </td>
                <td className={`${isA5 ? 'px-2 py-1.5' : 'px-3 py-2.5'} text-center text-slate-700 tabular-nums`}>
                  {item.qty}
                </td>
                <td className={`${isA5 ? 'px-2 py-1.5' : 'px-3 py-2.5'} text-right font-mono text-slate-700 tabular-nums`}>
                  {formatCurrency(item.rate)}
                </td>
                <td className={`${isA5 ? 'px-2 py-1.5' : 'px-3 py-2.5'} text-right font-mono font-bold text-slate-900 tabular-nums`}>
                  {formatCurrency(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 4. TERMS & CONDITIONS + PRICING SUMMARY */}
      <div className={`grid grid-cols-1 sm:grid-cols-12 gap-4 ${isA5 ? 'mt-3' : 'mt-4'}`}>
        <div className="sm:col-span-7 border border-slate-200 rounded-md p-3 bg-white">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
            Terms &amp; Conditions
          </p>
          <ul className="mt-1.5 list-none pl-0 space-y-1 text-[10.5px] text-slate-600 leading-snug">
            {data.termsArray.map((term, idx) => (
              <li key={idx}>{term}</li>
            ))}
          </ul>
        </div>

        <div className="sm:col-span-5 border border-slate-300 rounded-md p-3 bg-slate-50/80 space-y-1.5 self-start">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal:</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatCurrency(data.subtotal)}</span>
          </div>
          <div className={`flex justify-between ${data.discount > 0 ? 'text-rose-700' : 'text-slate-600'}`}>
            <span>Discount:</span>
            <span className="font-mono font-semibold tabular-nums">
              {data.discount > 0 ? '-' : ''}
              {formatCurrency(data.discount)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>GST Rate:</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">{data.gstRate}%</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>GST Amount:</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatCurrency(data.gstAmount)}</span>
          </div>

          <div className="flex justify-between border-t border-b border-slate-300 py-1.5 font-extrabold text-sm text-slate-900">
            <span>Grand Total:</span>
            <span className="font-mono tabular-nums">{formatCurrency(data.grandTotal)}</span>
          </div>

          <div className="flex justify-between text-emerald-700 font-bold pt-0.5">
            <span>Amount Paid:</span>
            <span className="font-mono tabular-nums">{formatCurrency(data.paidAmount)}</span>
          </div>
          <div className={`flex justify-between font-extrabold ${data.balanceDue > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            <span>Balance Due:</span>
            <span className="font-mono text-sm tabular-nums">{formatCurrency(data.balanceDue)}</span>
          </div>
        </div>
      </div>

      {/* 5. PAYMENT DETAILS FOOTER */}
      <div className={`border border-slate-300 rounded-md bg-slate-50/70 ${isA5 ? 'mt-3 p-2.5' : 'mt-4 p-3.5'}`}>
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
          Payment Details
        </p>
        <div className="flex items-start gap-3">
          {activeQrUrl && !data.isSettled && (
            <img
              src={activeQrUrl}
              alt="UPI Payment QR"
              className={`${isA5 ? 'h-14 w-14' : 'h-16 w-16'} object-contain bg-white p-1 rounded border border-slate-300 shrink-0`}
              referrerPolicy="no-referrer"
            />
          )}
          <div className="space-y-1 text-[11px] text-slate-700 leading-snug min-w-0">
            <div>
              <strong className="text-slate-900">UPI ID:</strong>{' '}
              <span className="font-mono text-slate-900">{data.upiId || 'Not configured'}</span>
            </div>
            <div>
              <strong className="text-slate-900">Bank Account Details:</strong>{' '}
              {data.bankDetails ? (
                <span className="whitespace-pre-line">{data.bankDetails}</span>
              ) : (
                <span className="text-slate-500">Not configured</span>
              )}
            </div>
            {data.ifscCode && (
              <div>
                <strong className="text-slate-900">IFSC Code:</strong>{' '}
                <span className="font-mono font-bold text-slate-900">{data.ifscCode}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6. SIGNATURES FOOTER (Customer Signature & Authorized Signatory) */}
      <div className={`grid grid-cols-2 gap-6 border border-slate-300 rounded-md bg-white ${isA5 ? 'mt-3 p-3' : 'mt-4 p-4'}`}>
        <div className="flex flex-col justify-end text-center pr-2">
          <div className={`${isA5 ? 'h-9' : 'h-12'} flex items-end justify-center mb-1`} />
          <div className="border-t border-slate-400 pt-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
              Customer Signature
            </p>
            <p className="text-[9px] text-slate-500 font-semibold">{data.customerName}</p>
          </div>
        </div>

        <div className="flex flex-col justify-end text-center pl-2">
          <div className={`${isA5 ? 'h-9' : 'h-12'} flex items-end justify-center mb-1`}>
            {data.showSignature && data.signatureImage ? (
              <img
                src={data.signatureImage}
                alt="Authorized Signature"
                className={`${isA5 ? 'max-h-9' : 'max-h-11'} max-w-full object-contain`}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-xs italic font-bold text-slate-500">{data.authorizedSignatory}</span>
            )}
          </div>
          <div className="border-t border-slate-400 pt-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
              Authorized Signatory
            </p>
            <p className="text-[9px] text-slate-500 font-semibold">For {data.studioName}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
