import html2pdf from 'html2pdf.js';

export interface PDFExportOptions {
  filename: string;
  elementId: string;
  orientation?: 'portrait' | 'landscape';
  margin?: number | [number, number, number, number];
  onStart?: () => void;
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

// Global lock to prevent duplicate simultaneous PDF generation
let isGeneratingPDF = false;

// Helper functions to convert OKLCH color function to RGB for html2canvas compatibility
function oklchToRgb(lStr: string, cStr: string, hStr: string, aStr?: string): string {
  let L = 0;
  if (lStr.endsWith('%')) {
    L = parseFloat(lStr) / 100;
  } else {
    L = parseFloat(lStr);
  }

  let C = 0;
  if (cStr.endsWith('%')) {
    C = (parseFloat(cStr) / 100) * 0.4;
  } else {
    C = parseFloat(cStr);
  }

  let H = 0;
  if (hStr.endsWith('deg')) {
    H = parseFloat(hStr);
  } else if (hStr.endsWith('rad')) {
    H = parseFloat(hStr) * (180 / Math.PI);
  } else if (hStr.endsWith('turn')) {
    H = parseFloat(hStr) * 360;
  } else {
    H = parseFloat(hStr);
  }

  const hRad = (H * Math.PI) / 180;
  const a_lab = C * Math.cos(hRad);
  const b_lab = C * Math.sin(hRad);

  const L_lms = L + 0.3963377774 * a_lab + 0.2158037573 * b_lab;
  const M_lms = L - 0.1055613458 * a_lab - 0.0638541728 * b_lab;
  const S_lms = L - 0.0894841775 * a_lab - 1.2914855480 * b_lab;

  const lms_L = Math.pow(Math.max(0, L_lms), 3);
  const lms_M = Math.pow(Math.max(0, M_lms), 3);
  const lms_S = Math.pow(Math.max(0, S_lms), 3);

  const r_lin = +4.0767416621 * lms_L - 3.3077115913 * lms_M + 0.2309699292 * lms_S;
  const g_lin = -1.2684380046 * lms_L + 2.6097574011 * lms_M - 0.3413193965 * lms_S;
  const b_lin = -0.0041960863 * lms_L - 0.7034186145 * lms_M + 1.7076147010 * lms_S;

  const gamma = (x: number) => {
    const clipped = Math.max(0, Math.min(1, x));
    return clipped <= 0.0031308
      ? 12.92 * clipped
      : 1.055 * Math.pow(clipped, 1 / 2.4) - 0.055;
  };

  const r = Math.round(gamma(r_lin) * 255);
  const g = Math.round(gamma(g_lin) * 255);
  const b = Math.round(gamma(b_lin) * 255);

  if (aStr !== undefined) {
    let alpha = 1;
    if (aStr.endsWith('%')) {
      alpha = parseFloat(aStr) / 100;
    } else {
      alpha = parseFloat(aStr);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  return `rgb(${r}, ${g}, ${b})`;
}

function resolveOklchContent(content: string): string {
  const parts = content.split('/');
  const colorPart = parts[0].trim();
  const alphaPart = parts[1] ? parts[1].trim() : undefined;

  const colorValues = colorPart.split(/\s+/);
  if (colorValues.length < 3) {
    return 'rgb(59, 130, 246)'; // Safe Tailwind blue-500 fallback
  }

  const lStr = colorValues[0];
  const cStr = colorValues[1];
  const hStr = colorValues[2];

  if (lStr.includes('var') || cStr.includes('var') || hStr.includes('var')) {
    return 'rgb(59, 130, 246)';
  }

  let resolvedAlpha: string | undefined = undefined;
  if (alphaPart) {
    if (alphaPart.includes('var')) {
      const fallbackMatch = alphaPart.match(/,\s*([0-9.]+)/);
      if (fallbackMatch) {
        resolvedAlpha = fallbackMatch[1];
      } else {
        resolvedAlpha = '1';
      }
    } else {
      resolvedAlpha = alphaPart;
    }
  }

  try {
    return oklchToRgb(lStr, cStr, hStr, resolvedAlpha);
  } catch (e) {
    return 'rgb(59, 130, 246)';
  }
}

export function replaceOklchWithRgb(text: string): string {
  if (!text || typeof text !== 'string') return text;
  let index = 0;
  let result = '';

  while (index < text.length) {
    const oklchIndex = text.toLowerCase().indexOf('oklch(', index);
    if (oklchIndex === -1) {
      result += text.slice(index);
      break;
    }

    result += text.slice(index, oklchIndex);

    let parenCount = 1;
    let scanIndex = oklchIndex + 6;
    while (scanIndex < text.length && parenCount > 0) {
      const char = text[scanIndex];
      if (char === '(') {
        parenCount++;
      } else if (char === ')') {
        parenCount--;
      }
      scanIndex++;
    }

    const oklchContent = text.slice(oklchIndex + 6, scanIndex - 1);
    const resolvedColor = resolveOklchContent(oklchContent);
    result += resolvedColor;

    index = scanIndex;
  }

  return result;
}

/**
 * Downloads an HTML element as a high-quality A4 PDF file.
 */
export async function downloadElementAsPDF({
  elementId,
  filename,
  orientation = 'portrait',
  margin = [10, 10, 10, 10],
  onStart,
  onSuccess,
  onError,
}: PDFExportOptions): Promise<boolean> {
  if (isGeneratingPDF) {
    console.warn('PDF generation already in progress...');
    return false;
  }

  const element = document.getElementById(elementId);
  if (!element) {
    const error = new Error(`Element with id "${elementId}" not found for PDF export.`);
    console.error(error);
    if (onError) onError(error);
    return false;
  }

  try {
    isGeneratingPDF = true;
    if (onStart) onStart();

    const cleanFilename = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;

    const opt = {
      margin,
      filename: cleanFilename,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        logging: false,
        letterRendering: true,
        backgroundColor: '#FFFFFF',
        onclone: (clonedDoc: Document) => {
          // 1. Sanitize all <style> blocks in cloned document
          const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
          styleTags.forEach((styleTag) => {
            if (styleTag.textContent) {
              styleTag.textContent = replaceOklchWithRgb(styleTag.textContent);
            }
          });

          // 2. Replace any <link rel="stylesheet"> with sanitized <style> tags if cssRules are readable
          const linkTags = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"]'));
          linkTags.forEach((link) => {
            try {
              const href = (link as HTMLLinkElement).href;
              const sheet = Array.from(document.styleSheets).find((s) => s.href === href);
              if (sheet) {
                const rules = Array.from(sheet.cssRules || []).map((r) => r.cssText).join('\n');
                if (rules && rules.toLowerCase().includes('oklch')) {
                  const newStyle = clonedDoc.createElement('style');
                  newStyle.textContent = replaceOklchWithRgb(rules);
                  link.parentNode?.replaceChild(newStyle, link);
                }
              }
            } catch (e) {
              // ignore cross-origin sheet errors
            }
          });

          // 3. Convert all inline styles with oklch
          const elementsWithStyle = Array.from(clonedDoc.querySelectorAll('[style]'));
          elementsWithStyle.forEach((el) => {
            const styleAttr = el.getAttribute('style');
            if (styleAttr && styleAttr.toLowerCase().includes('oklch')) {
              el.setAttribute('style', replaceOklchWithRgb(styleAttr));
            }
          });

          // 4. Inspect computed styles on all elements and convert any property containing oklch
          const allElements = Array.from(clonedDoc.querySelectorAll('*')) as HTMLElement[];
          const win = clonedDoc.defaultView || window;
          allElements.forEach((el) => {
            try {
              const computed = win.getComputedStyle(el);
              const colorProps = [
                'color',
                'background-color',
                'border-color',
                'border-top-color',
                'border-right-color',
                'border-bottom-color',
                'border-left-color',
                'outline-color',
                'fill',
                'stroke',
                'box-shadow',
              ] as const;

              colorProps.forEach((prop) => {
                const val = computed.getPropertyValue(prop);
                if (val && val.toLowerCase().includes('oklch')) {
                  el.style.setProperty(prop, replaceOklchWithRgb(val), 'important');
                }
              });
            } catch (e) {
              // ignore
            }
          });
        },
      },
      jsPDF: {
        unit: 'mm' as const,
        format: 'a4' as const,
        orientation,
      },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
    };

    // Execute html2pdf save
    await html2pdf().set(opt).from(element).save();

    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error('Failed to generate PDF:', err);
    if (onError) onError(err instanceof Error ? err : new Error(String(err)));
    return false;
  } finally {
    isGeneratingPDF = false;
  }
}

/**
 * Triggers standard browser print dialog targeting a pure standalone HTML document using an isolated iframe.
 * This guarantees the browser print preview renders instantly and cleanly with all printer drivers.
 */
export function printHtmlDocument(htmlContent: string, documentTitle: string = 'Document'): void {
  // Remove any previous print frame if left behind
  const existingFrame = document.getElementById('lensmaster-print-frame');
  if (existingFrame && existingFrame.parentNode) {
    existingFrame.parentNode.removeChild(existingFrame);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'lensmaster-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0px';
  iframe.style.height = '0px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('title', documentTitle);
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc) {
    window.print();
    return;
  }

  frameDoc.open();
  frameDoc.write(htmlContent);
  frameDoc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Iframe print error:', e);
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 6000);
    }
  };

  // Wait for images in the iframe to finish loading before opening print dialog
  const images = frameDoc.images;
  if (!images || images.length === 0) {
    setTimeout(triggerPrint, 150);
  } else {
    let loadedCount = 0;
    const totalImages = images.length;
    let timer: any = null;

    const checkComplete = () => {
      loadedCount++;
      if (loadedCount >= totalImages) {
        if (timer) clearTimeout(timer);
        setTimeout(triggerPrint, 120);
      }
    };

    for (let i = 0; i < totalImages; i++) {
      if (images[i].complete) {
        loadedCount++;
      } else {
        images[i].onload = checkComplete;
        images[i].onerror = checkComplete;
      }
    }

    if (loadedCount >= totalImages) {
      setTimeout(triggerPrint, 150);
    } else {
      timer = setTimeout(triggerPrint, 1000);
    }
  }
}

export interface PrintInvoiceParams {
  invoice: any;
  studioProfile?: any;
  studioSettings?: any;
  customer?: any;
}

export function printInvoiceDocument({
  invoice,
  studioProfile,
  studioSettings,
  customer,
}: PrintInvoiceParams): void {
  const bName = studioSettings?.businessName || studioProfile?.businessName || studioProfile?.studioName || 'LensMaster Studio';
  const owner = studioSettings?.ownerName || studioProfile?.ownerName || '';
  const bAddress = studioSettings?.address || studioProfile?.address || '';
  const mobile = studioSettings?.phone || studioProfile?.mobileNumber || studioProfile?.phone || '';
  const bEmail = studioSettings?.email || studioProfile?.emailAddress || studioProfile?.email || '';
  const gst = studioSettings?.gstNumber || studioProfile?.gstNumber || '';
  const panVal = studioSettings?.panNumber || studioProfile?.panNumber || '';
  const logo = studioSettings?.logoUrl || studioProfile?.logoUrl || '';
  const authSig = studioSettings?.ownerName || studioProfile?.ownerName || 'Authorized Signatory';
  const sigImg = studioSettings?.signatureUrl || studioProfile?.signatureUrl || '';
  const upi = studioSettings?.upiId || studioProfile?.upiId || '';
  const qrSrc = studioSettings?.qrCodeUrl || studioProfile?.qrCodeUrl || '';
  const terms = studioSettings?.terms || studioProfile?.terms || '1. All disputes are subject to local jurisdiction.\n2. Goods once printed/delivered cannot be returned or cancelled.\n3. Please pay dues before delivery.';
  const termsArray = terms.split('\n').filter((t: string) => t.trim().length > 0);
  const invoiceFooter = studioSettings?.invoiceFooter || studioProfile?.invoiceFooter || '';
  const bankDetails = studioSettings?.bankDetails || studioProfile?.bankDetails || '';

  const outstanding = Math.max(0, (invoice.grandTotal || 0) - (invoice.paidAmount || 0));
  const isSettled = invoice.paymentStatus === 'paid' || outstanding === 0;

  const paymentBadge = invoice.paymentStatus === 'paid'
    ? '<span style="background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase;">PAID</span>'
    : invoice.paymentStatus === 'partially_paid'
    ? '<span style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase;">PARTIALLY PAID</span>'
    : '<span style="background: #ffe4e6; color: #9f1239; border: 1px solid #fecdd3; padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase;">UNPAID</span>';

  const rowsHtml = (invoice.items || []).map((item: any, idx: number) => `
    <tr style="border-bottom: 1px solid #f1f5f9;">
      <td style="padding: 10px 12px; color: #64748b; font-size: 12px; text-align: center;">${idx + 1}</td>
      <td style="padding: 10px 12px; font-weight: 600; color: #0f172a; font-size: 12px;">${item.description || item.serviceName || 'Service'}</td>
      <td style="padding: 10px 12px; text-align: right; color: #334155; font-size: 12px; font-family: monospace;">₹${(item.rate || item.unitPrice || 0).toLocaleString('en-IN')}</td>
      <td style="padding: 10px 12px; text-align: center; color: #334155; font-size: 12px;">${item.qty || item.quantity || 1}</td>
      <td style="padding: 10px 12px; text-align: right; font-weight: 700; color: #0f172a; font-size: 12px; font-family: monospace;">₹${(item.total || 0).toLocaleString('en-IN')}</td>
    </tr>
  `).join('');

  const termsHtml = termsArray.map((t: string) => `<li style="margin-bottom: 3px;">${t}</li>`).join('');

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>Invoice - ${invoice.invoiceNumber}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          *, *::before, *::after {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            margin: 0;
            padding: 10px;
            background: #ffffff;
            color: #0f172a;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-size: 12px;
            line-height: 1.5;
          }
          .invoice-box {
            max-width: 100%;
            margin: 0 auto;
            background: #ffffff;
          }
          .header-table, .customer-table, .items-table, .totals-table, .footer-table {
            width: 100%;
            border-collapse: collapse;
          }
          .items-table {
            margin-top: 18px;
            margin-bottom: 18px;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            overflow: hidden;
          }
          .items-table th {
            background-color: #f8fafc;
            color: #475569;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 10px 12px;
            border-bottom: 1px solid #cbd5e1;
          }
        </style>
      </head>
      <body>
        <div class="invoice-box">
          <!-- Header Section -->
          <table class="header-table" style="border-bottom: 2px solid #e2e8f0; padding-bottom: 16px;">
            <tr>
              <td style="vertical-align: top; width: 60%;">
                <table style="border-collapse: collapse;">
                  <tr>
                    ${logo ? `
                      <td style="vertical-align: top; padding-right: 14px;">
                        <img src="${logo}" alt="Logo" style="height: 60px; width: 60px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0;" />
                      </td>
                    ` : `
                      <td style="vertical-align: top; padding-right: 14px;">
                        <div style="height: 56px; width: 56px; border-radius: 10px; background: #eff6ff; color: #2563eb; font-weight: 800; font-size: 24px; text-align: center; line-height: 56px; border: 1px solid #bfdbfe;">
                          ${bName.charAt(0).toUpperCase()}
                        </div>
                      </td>
                    `}
                    <td style="vertical-align: top;">
                      <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: -0.5px;">${bName}</h1>
                      ${owner ? `<div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 2px;">Proprietor: ${owner}</div>` : ''}
                      ${bAddress ? `<div style="font-size: 11px; color: #475569; margin-top: 3px; max-width: 320px;">${bAddress}</div>` : ''}
                      <div style="font-size: 11px; color: #475569; margin-top: 3px;">
                        ${mobile ? `<span>Call: <strong>${mobile}</strong></span>` : ''}
                        ${mobile && bEmail ? '<span style="margin: 0 6px;">|</span>' : ''}
                        ${bEmail ? `<span>Email: ${bEmail}</span>` : ''}
                      </div>
                      ${(gst || panVal) ? `
                        <div style="margin-top: 4px; font-size: 10px; font-weight: 700; color: #334155; text-transform: uppercase;">
                          ${gst ? `<span style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px; margin-right: 6px;">GSTIN: ${gst}</span>` : ''}
                          ${panVal ? `<span style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px;">PAN: ${panVal}</span>` : ''}
                        </div>
                      ` : ''}
                    </td>
                  </tr>
                </table>
              </td>
              <td style="vertical-align: top; text-align: right; width: 40%;">
                <div style="font-size: 20px; font-weight: 900; color: #1e293b; letter-spacing: 1px; margin-bottom: 6px;">TAX INVOICE</div>
                <div style="margin-bottom: 8px;">${paymentBadge}</div>
                <div style="font-size: 12px; color: #475569; line-height: 1.6;">
                  <div>Bill No: <strong style="color: #0f172a; font-family: monospace;">${invoice.invoiceNumber}</strong></div>
                  <div>Date: <strong style="color: #0f172a;">${invoice.invoiceDate || 'N/A'}</strong></div>
                </div>
              </td>
            </tr>
          </table>

          <!-- Customer & Job Details -->
          <table class="customer-table" style="margin-top: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
            <tr>
              <td style="vertical-align: top; width: 55%; padding: 8px 12px;">
                <div style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">BILLED TO (CUSTOMER):</div>
                <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 3px;">${invoice.customerName}</div>
                ${customer?.phone ? `<div style="color: #475569; font-size: 11px; margin-top: 2px;">Phone: <strong>${customer.phone}</strong></div>` : ''}
                ${customer?.email ? `<div style="color: #475569; font-size: 11px;">Email: ${customer.email}</div>` : ''}
                ${customer?.address ? `<div style="color: #475569; font-size: 11px; margin-top: 2px;">${customer.address}</div>` : ''}
              </td>
              <td style="vertical-align: top; width: 45%; text-align: right; padding: 8px 12px;">
                <div style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">JOB REFERENCE:</div>
                <div style="font-size: 12px; color: #334155; margin-top: 3px;">Job ID: <strong style="color: #0f172a; font-family: monospace;">${(invoice.bookingId || '').slice(0, 10)}</strong></div>
                <div style="font-size: 12px; color: #334155; margin-top: 2px;">Payment Method: <strong style="color: #0f172a; text-transform: uppercase;">${invoice.paymentMethod || 'UPI / Cash'}</strong></div>
              </td>
            </tr>
          </table>

          <!-- Items Table -->
          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">#</th>
                <th style="text-align: left;">Description of Service / Goods</th>
                <th style="width: 100px; text-align: right;">Rate (₹)</th>
                <th style="width: 60px; text-align: center;">Qty</th>
                <th style="width: 110px; text-align: right;">Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <!-- Financial Breakdown & Bank Details -->
          <table class="totals-table" style="margin-top: 10px;">
            <tr>
              <td style="vertical-align: top; width: 50%; padding-right: 20px;">
                ${bankDetails ? `
                  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; font-size: 11px; color: #475569;">
                    <div style="font-weight: 800; color: #334155; text-transform: uppercase; font-size: 10px; margin-bottom: 4px;">Bank Account Details:</div>
                    <div style="white-space: pre-line; line-height: 1.5;">${bankDetails}</div>
                  </div>
                ` : ''}
                
                ${!isSettled && upi ? `
                  <div style="margin-top: 10px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px; display: flex; align-items: center; gap: 10px;">
                    <div>
                      <div style="font-weight: 800; font-size: 11px; color: #1e40af; text-transform: uppercase;">UPI Quick Pay</div>
                      <div style="font-size: 11px; color: #1e3a8a; font-weight: 700; font-family: monospace;">UPI ID: ${upi}</div>
                    </div>
                  </div>
                ` : ''}
              </td>

              <td style="vertical-align: top; width: 50%;">
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 12px;">
                  <table style="width: 100%; border-collapse: collapse; line-height: 1.8;">
                    <tr>
                      <td style="color: #64748b;">Subtotal:</td>
                      <td style="text-align: right; font-weight: 600; font-family: monospace;">₹${(invoice.subtotal || 0).toLocaleString('en-IN')}</td>
                    </tr>
                    ${(invoice.discount || 0) > 0 ? `
                      <tr>
                        <td style="color: #e11d48;">Discount:</td>
                        <td style="text-align: right; font-weight: 600; color: #e11d48; font-family: monospace;">-₹${invoice.discount.toLocaleString('en-IN')}</td>
                      </tr>
                    ` : ''}
                    ${(invoice.tax || 0) > 0 ? `
                      <tr>
                        <td style="color: #64748b;">CGST/SGST (18%):</td>
                        <td style="text-align: right; font-weight: 600; font-family: monospace;">₹${invoice.tax.toLocaleString('en-IN')}</td>
                      </tr>
                    ` : ''}
                    <tr style="border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; font-size: 14px;">
                      <td style="padding: 6px 0; font-weight: 800; color: #0f172a;">Grand Total:</td>
                      <td style="padding: 6px 0; text-align: right; font-weight: 900; color: #0f172a; font-family: monospace;">₹${(invoice.grandTotal || 0).toLocaleString('en-IN')}</td>
                    </tr>
                    <tr>
                      <td style="padding-top: 4px; color: #16a34a; font-weight: 700;">Paid Amount:</td>
                      <td style="padding-top: 4px; text-align: right; font-weight: 800; color: #16a34a; font-family: monospace;">₹${(invoice.paidAmount || 0).toLocaleString('en-IN')}</td>
                    </tr>
                    <tr>
                      <td style="font-weight: 800; color: ${outstanding > 0 ? '#e11d48' : '#16a34a'};">Payable Due:</td>
                      <td style="text-align: right; font-weight: 900; font-size: 13px; color: ${outstanding > 0 ? '#e11d48' : '#16a34a'}; font-family: monospace;">₹${outstanding.toLocaleString('en-IN')}</td>
                    </tr>
                  </table>
                </div>
              </td>
            </tr>
          </table>

          <!-- Terms & Signatures -->
          <table class="footer-table" style="margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            <tr>
              <td style="vertical-align: top; width: 55%; padding-right: 20px;">
                <div style="font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase;">Terms & Conditions:</div>
                <ul style="margin: 4px 0 0 0; padding-left: 14px; font-size: 10px; color: #64748b; line-height: 1.4;">
                  ${termsHtml}
                </ul>
              </td>
              <td style="vertical-align: bottom; width: 45%;">
                <table style="width: 100%; text-align: center;">
                  <tr>
                    <td style="width: 45%; vertical-align: bottom; padding: 0 10px;">
                      <div style="height: 36px; border-bottom: 1px solid #94a3b8;"></div>
                      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-top: 4px;">Customer Signature</div>
                    </td>
                    <td style="width: 55%; vertical-align: bottom; padding: 0 10px;">
                      <div style="height: 36px; display: flex; align-items: flex-end; justify-content: center;">
                        ${sigImg ? `<img src="${sigImg}" alt="Sign" style="max-height: 36px; max-width: 100%; object-fit: contain;" />` : `<div style="font-style: italic; font-weight: 700; color: #334155;">${authSig}</div>`}
                      </div>
                      <div style="border-top: 1px solid #94a3b8; padding-top: 4px;">
                        <div style="font-size: 10px; font-weight: 800; color: #0f172a; text-transform: uppercase;">Authorized Signatory</div>
                        <div style="font-size: 9px; color: #64748b;">For ${bName}</div>
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- Footer brand note -->
          <div style="margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 8px; text-align: center;">
            ${invoiceFooter ? `<div style="font-size: 10px; color: #64748b; font-style: italic; text-transform: uppercase; margin-bottom: 2px;">${invoiceFooter}</div>` : ''}
            <div style="font-size: 9px; color: #94a3b8; font-weight: 600; letter-spacing: 0.5px;">Powered by LensMaster Studio ERP</div>
          </div>
        </div>
      </body>
    </html>
  `;

  printHtmlDocument(html, `Invoice_${invoice.invoiceNumber}`);
}

export interface PrintQuotationParams {
  quotation: any;
  studioProfile?: any;
}

export function printQuotationDocument({
  quotation,
  studioProfile,
}: PrintQuotationParams): void {
  const bName = studioProfile?.businessName || studioProfile?.studioName || 'LensMaster Studio';
  const owner = studioProfile?.ownerName || '';
  const bAddress = studioProfile?.address || '';
  const mobile = studioProfile?.mobileNumber || studioProfile?.phone || '';
  const bEmail = studioProfile?.email || studioProfile?.emailAddress || '';
  const gst = studioProfile?.gstNumber || '';
  const logo = studioProfile?.studioLogo || studioProfile?.logoUrl || '';
  const authSig = studioProfile?.ownerName || 'Authorized Signatory';
  const sigImg = studioProfile?.signatureUrl || quotation?.digitalSignatureUrl || '';
  const terms = quotation?.termsAndConditions || studioProfile?.terms || '1. 50% advance required for booking confirmation.\n2. Balance due on the event date.\n3. Raw footage & edited album deliverable within 15-20 days.';
  const termsArray = terms.split('\n').filter((t: string) => t.trim().length > 0);

  const scheduleHtml = Array.isArray(quotation.eventSchedule) && quotation.eventSchedule.length > 0
    ? `
      <div style="margin-top: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px;">
        <div style="font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">Event Schedule</div>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          ${quotation.eventSchedule.map((ev: any) => `
            <tr style="border-top: 1px solid #e2e8f0;">
              <td style="padding: 5px 4px; font-weight: 700; color: #0f172a;">${ev.eventName || 'Event'}</td>
              <td style="padding: 5px 4px; color: #475569;">${ev.eventDate || 'TBD'} ${ev.startTime ? `(${ev.startTime})` : ''}</td>
              <td style="padding: 5px 4px; color: #475569;">${ev.venue || ''}</td>
            </tr>
          `).join('')}
        </table>
      </div>
    `
    : '';

  const packageHtml = quotation.selectedPackageName
    ? `
      <div style="margin-top: 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px 14px;">
        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: 800; color: #1e3a8a;">
          <span>Package: ${quotation.selectedPackageName}</span>
          ${quotation.packagePrice ? `<span>₹${Number(quotation.packagePrice).toLocaleString('en-IN')}</span>` : ''}
        </div>
        ${Array.isArray(quotation.packageDeliverables) && quotation.packageDeliverables.length > 0
          ? `<div style="font-size: 11px; color: #334155; margin-top: 4px;">Includes: ${quotation.packageDeliverables.join(' · ')}</div>`
          : ''}
      </div>
    `
    : '';

  const paymentPlanHtml = Array.isArray(quotation.paymentPlan) && quotation.paymentPlan.length > 0
    ? quotation.paymentPlan.map((inst: any) => `
        <div style="display: flex; justify-content: space-between; font-size: 11px; color: #475569; margin-top: 3px;">
          <span>${inst.title}${inst.percentage ? ` (${inst.percentage}%)` : ''}</span>
          <strong style="color: #0f172a; font-family: monospace;">₹${Number(inst.amount || 0).toLocaleString('en-IN')}</strong>
        </div>
      `).join('')
    : '<div style="font-size: 11px; color: #64748b; margin-top: 4px; line-height: 1.5;">50% advance payment required upon quote approval to reserve dates & crew schedule.</div>';

  const rowsHtml = (quotation.items || []).map((item: any, idx: number) => `
    <tr style="border-bottom: 1px solid #f1f5f9;">
      <td style="padding: 10px 12px; color: #64748b; font-size: 12px; text-align: center;">${idx + 1}</td>
      <td style="padding: 10px 12px; font-weight: 600; color: #0f172a; font-size: 12px;">
        <div>${item.serviceName || 'Service'}</div>
        ${item.description ? `<div style="font-size: 10px; color: #64748b; font-weight: normal; margin-top: 2px;">${item.description}</div>` : ''}
      </td>
      <td style="padding: 10px 12px; text-align: center; color: #334155; font-size: 12px;">${item.quantity || 1} ${item.unit || ''}</td>
      <td style="padding: 10px 12px; text-align: right; color: #334155; font-size: 12px; font-family: monospace;">₹${(item.unitPrice || 0).toLocaleString('en-IN')}</td>
      <td style="padding: 10px 12px; text-align: right; color: #64748b; font-size: 12px; font-family: monospace;">${item.gstPercent || 0}%</td>
      <td style="padding: 10px 12px; text-align: right; font-weight: 700; color: #0f172a; font-size: 12px; font-family: monospace;">₹${(item.total || 0).toLocaleString('en-IN')}</td>
    </tr>
  `).join('');

  const termsHtml = termsArray.map((t: string) => `<li style="margin-bottom: 3px;">${t}</li>`).join('');

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>Quotation - ${quotation.quotationNumber}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          *, *::before, *::after {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            margin: 0;
            padding: 10px;
            background: #ffffff;
            color: #0f172a;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-size: 12px;
            line-height: 1.5;
          }
          .quote-box {
            max-width: 100%;
            margin: 0 auto;
            background: #ffffff;
          }
          .header-table, .customer-table, .items-table, .totals-table, .footer-table {
            width: 100%;
            border-collapse: collapse;
          }
          .items-table {
            margin-top: 18px;
            margin-bottom: 18px;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            overflow: hidden;
          }
          .items-table th {
            background-color: #0f172a;
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 10px 12px;
          }
        </style>
      </head>
      <body>
        <div class="quote-box">
          <!-- Header Section -->
          <table class="header-table" style="border-bottom: 2px solid #e2e8f0; padding-bottom: 16px;">
            <tr>
              <td style="vertical-align: top; width: 60%;">
                <table style="border-collapse: collapse;">
                  <tr>
                    ${logo ? `
                      <td style="vertical-align: top; padding-right: 14px;">
                        <img src="${logo}" alt="Logo" style="height: 60px; width: 60px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0;" />
                      </td>
                    ` : `
                      <td style="vertical-align: top; padding-right: 14px;">
                        <div style="height: 56px; width: 56px; border-radius: 10px; background: #eff6ff; color: #2563eb; font-weight: 800; font-size: 24px; text-align: center; line-height: 56px; border: 1px solid #bfdbfe;">
                          ${bName.charAt(0).toUpperCase()}
                        </div>
                      </td>
                    `}
                    <td style="vertical-align: top;">
                      <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: -0.5px;">${bName}</h1>
                      ${owner ? `<div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 2px;">Proprietor: ${owner}</div>` : ''}
                      ${bAddress ? `<div style="font-size: 11px; color: #475569; margin-top: 3px; max-width: 320px;">${bAddress}</div>` : ''}
                      <div style="font-size: 11px; color: #475569; margin-top: 3px;">
                        ${mobile ? `<span>Mobile: <strong>${mobile}</strong></span>` : ''}
                        ${mobile && bEmail ? '<span style="margin: 0 6px;">|</span>' : ''}
                        ${bEmail ? `<span>Email: ${bEmail}</span>` : ''}
                      </div>
                      ${gst ? `
                        <div style="margin-top: 4px; font-size: 10px; font-weight: 700; color: #334155;">
                          <span style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px;">GSTIN: ${gst}</span>
                        </div>
                      ` : ''}
                    </td>
                  </tr>
                </table>
              </td>
              <td style="vertical-align: top; text-align: right; width: 40%;">
                <div style="display: inline-block; background: #2563eb; color: #ffffff; font-weight: 800; font-size: 11px; text-transform: uppercase; padding: 4px 10px; border-radius: 6px; letter-spacing: 0.5px;">
                  PHOTOGRAPHY QUOTATION
                </div>
                <div style="font-size: 14px; font-weight: 800; color: #0f172a; font-family: monospace; margin-top: 8px;">
                  #${quotation.quotationNumber}
                </div>
                <div style="font-size: 11px; color: #475569; margin-top: 3px;">
                  Date: <strong style="color: #0f172a;">${quotation.createdAt ? quotation.createdAt.split('T')[0] : 'N/A'}</strong>
                </div>
                <div style="font-size: 11px; color: #475569; margin-top: 2px;">
                  Valid Until: <strong style="color: #0f172a;">${quotation.validUntilDate || 'N/A'}</strong>
                </div>
              </td>
            </tr>
          </table>

          <!-- Customer & Event Details Grid -->
          <table class="customer-table" style="margin-top: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
            <tr>
              <td style="vertical-align: top; width: 50%; padding: 12px 14px;">
                <div style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">PREPARED FOR (CUSTOMER):</div>
                <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 3px;">${quotation.customerName}</div>
                ${quotation.customerPhone ? `<div style="color: #475569; font-size: 11px; margin-top: 2px;">Mobile: <strong>${quotation.customerPhone}</strong></div>` : ''}
                ${quotation.customerEmail ? `<div style="color: #475569; font-size: 11px;">Email: ${quotation.customerEmail}</div>` : ''}
                ${quotation.customerAddress ? `<div style="color: #475569; font-size: 11px; margin-top: 2px;">Address: ${quotation.customerAddress}</div>` : ''}
              </td>
              <td style="vertical-align: top; width: 50%; padding: 12px 14px; border-left: 1px solid #e2e8f0;">
                <div style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">EVENT DETAILS:</div>
                <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 3px;">${quotation.eventType || 'Photography / Videography'}</div>
                <div style="color: #475569; font-size: 11px; margin-top: 2px;">Event Date: <strong>${quotation.eventDate || 'TBD'}</strong></div>
                ${quotation.eventVenue ? `<div style="color: #475569; font-size: 11px; margin-top: 2px;">Venue: ${quotation.eventVenue}</div>` : ''}
              </td>
            </tr>
          </table>

          ${scheduleHtml}
          ${packageHtml}

          <!-- Items Table -->
          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">#</th>
                <th style="text-align: left;">Service / Item Description</th>
                <th style="width: 60px; text-align: center;">Qty</th>
                <th style="width: 90px; text-align: right;">Price (₹)</th>
                <th style="width: 60px; text-align: right;">GST</th>
                <th style="width: 100px; text-align: right;">Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <!-- Totals Breakdown -->
          <table class="totals-table" style="margin-top: 10px;">
            <tr>
              <td style="vertical-align: top; width: 50%; padding-right: 20px;">
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
                  <div style="font-weight: 800; font-size: 11px; color: #334155; text-transform: uppercase; margin-bottom: 4px;">Payment Schedule</div>
                  ${paymentPlanHtml}
                </div>
              </td>

              <td style="vertical-align: top; width: 50%;">
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 12px;">
                  <table style="width: 100%; border-collapse: collapse; line-height: 1.8;">
                    <tr>
                      <td style="color: #64748b;">Subtotal:</td>
                      <td style="text-align: right; font-weight: 600; font-family: monospace;">₹${(quotation.subTotal || 0).toLocaleString('en-IN')}</td>
                    </tr>
                    ${(quotation.totalDiscount || 0) > 0 ? `
                      <tr>
                        <td style="color: #e11d48;">Discount:</td>
                        <td style="text-align: right; font-weight: 600; color: #e11d48; font-family: monospace;">-₹${quotation.totalDiscount.toLocaleString('en-IN')}</td>
                      </tr>
                    ` : ''}
                    <tr>
                      <td style="color: #64748b;">Total GST:</td>
                      <td style="text-align: right; font-weight: 600; font-family: monospace;">₹${(quotation.totalGst || 0).toLocaleString('en-IN')}</td>
                    </tr>
                    <tr style="border-top: 1px solid #cbd5e1; font-size: 14px;">
                      <td style="padding: 6px 0; font-weight: 800; color: #0f172a;">Grand Total:</td>
                      <td style="padding: 6px 0; text-align: right; font-weight: 900; color: #1d4ed8; font-family: monospace;">₹${(quotation.grandTotal || 0).toLocaleString('en-IN')}</td>
                    </tr>
                  </table>
                </div>
              </td>
            </tr>
          </table>

          <!-- Terms & Signatures -->
          <table class="footer-table" style="margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            <tr>
              <td style="vertical-align: top; width: 55%; padding-right: 20px;">
                <div style="font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase;">Terms & Conditions:</div>
                <ul style="margin: 4px 0 0 0; padding-left: 14px; font-size: 10px; color: #64748b; line-height: 1.4;">
                  ${termsHtml}
                </ul>
              </td>
              <td style="vertical-align: bottom; width: 45%;">
                <table style="width: 100%; text-align: center;">
                  <tr>
                    <td style="width: 45%; vertical-align: bottom; padding: 0 10px;">
                      <div style="height: 36px; border-bottom: 1px solid #94a3b8;"></div>
                      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-top: 4px;">Customer Signature</div>
                    </td>
                    <td style="width: 55%; vertical-align: bottom; padding: 0 10px;">
                      <div style="height: 36px; display: flex; align-items: flex-end; justify-content: center;">
                        ${sigImg ? `<img src="${sigImg}" alt="Sign" style="max-height: 36px; max-width: 100%; object-fit: contain;" />` : `<div style="font-style: italic; font-weight: 700; color: #334155;">${authSig}</div>`}
                      </div>
                      <div style="border-top: 1px solid #94a3b8; padding-top: 4px;">
                        <div style="font-size: 10px; font-weight: 800; color: #0f172a; text-transform: uppercase;">Authorized Signatory</div>
                        <div style="font-size: 9px; color: #64748b;">For ${bName}</div>
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- Footer brand note -->
          <div style="margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 8px; text-align: center;">
            <div style="font-size: 9px; color: #94a3b8; font-weight: 600; letter-spacing: 0.5px;">Powered by LensMaster Studio ERP</div>
          </div>
        </div>
      </body>
    </html>
  `;

  printHtmlDocument(html, `Quotation_${quotation.quotationNumber}`);
}

/**
 * Triggers standard browser print dialog targeting the specified element using an isolated iframe.
 * This guarantees the browser print preview renders instantly and cleanly without background UI clutter.
 */
export function printElement(elementId: string, documentTitle?: string): boolean {
  const element = document.getElementById(elementId);
  const title = documentTitle || document.title || 'Print Document';

  if (!element) {
    console.warn(`Element with id "${elementId}" not found for printing. Falling back to window.print()`);
    try {
      window.print();
      return true;
    } catch (err) {
      console.error('Print failed:', err);
      return false;
    }
  }

  try {
    // Collect all stylesheet tags from the current document
    let stylesHtml = '';
    const styleElements = document.querySelectorAll('link[rel="stylesheet"], style');
    styleElements.forEach((el) => {
      stylesHtml += el.outerHTML;
    });

    const printStyles = `
      <style>
        @page {
          size: A4 portrait;
          margin: 10mm 12mm;
        }
        *, *::before, *::after {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }
        html, body {
          margin: 0 !important;
          padding: 8px !important;
          background: #ffffff !important;
          color: #0f172a !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
          width: 100% !important;
          min-height: 100% !important;
          overflow: visible !important;
        }
        .no-print, button, nav, aside, header, [data-print="false"], .modal-close {
          display: none !important;
        }
        table {
          width: 100% !important;
          border-collapse: collapse !important;
        }
        tr, .no-break {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        img {
          max-width: 100% !important;
          height: auto !important;
        }
      </style>
    `;

    const fullHtml = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>${title}</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          ${stylesHtml}
          ${printStyles}
        </head>
        <body>
          <div id="print-wrapper" class="print-wrapper">
            ${element.outerHTML}
          </div>
        </body>
      </html>
    `;

    printHtmlDocument(fullHtml, title);
    return true;
  } catch (err) {
    console.error('Print execution failed:', err);
    try {
      window.print();
      return true;
    } catch {
      return false;
    }
  }
}


