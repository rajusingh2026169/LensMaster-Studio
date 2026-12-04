import QRCode from 'qrcode';

export interface UpiValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/;

/**
 * Validates a UPI VPA (e.g. name@okaxis, 9876543210@ybl)
 */
export function validateUpiId(upiId?: string | null): UpiValidationResult {
  const normalized = (upiId || '').trim();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'UPI ID is required when UPI Payment is enabled.'
    };
  }
  if (!normalized.includes('@')) {
    return {
      valid: false,
      normalized,
      error: 'Invalid UPI ID format. Must include "@" (e.g. studio@okaxis or 9876543210@ybl).'
    };
  }
  if (!UPI_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Invalid UPI ID. Use letters, numbers, dots, underscores, or hyphens before "@" and a valid bank handle after "@".'
    };
  }
  return { valid: true, normalized };
}

export interface BuildUpiUriParams {
  upiId: string;
  accountName?: string;
  amount?: number;
  transactionNote?: string;
  transactionRef?: string;
}

/**
 * Builds an NPCI-compliant UPI payment URI compatible with GPay, PhonePe, Paytm, and BHIM.
 * Format: upi://pay?pa=UPI_ID&pn=ACCOUNT_NAME&am=AMOUNT&cu=INR
 */
export function buildUpiPaymentUri(params: BuildUpiUriParams): string {
  const check = validateUpiId(params.upiId);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid UPI ID');
  }

  const cleanName = (params.accountName || 'LensMaster Studio')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 50) || 'LensMaster Studio';

  const parts: string[] = [
    `pa=${check.normalized}`,
    `pn=${encodeURIComponent(cleanName)}`
  ];

  if (typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0) {
    parts.push(`am=${params.amount.toFixed(2)}`);
  }

  parts.push('cu=INR');

  if (params.transactionRef && params.transactionRef.trim()) {
    const cleanRef = params.transactionRef.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35);
    if (cleanRef) {
      parts.push(`tr=${encodeURIComponent(cleanRef)}`);
    }
  }

  if (params.transactionNote && params.transactionNote.trim()) {
    const cleanNote = params.transactionNote.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (cleanNote) {
      parts.push(`tn=${encodeURIComponent(cleanNote)}`);
    }
  }

  return `upi://pay?${parts.join('&')}`;
}

export interface GenerateUpiQrResult {
  uri: string;
  dataUrl: string;
}

/**
 * Generates a high-contrast PNG data URL QR code for a validated UPI payment URI.
 */
export async function generateUpiQrDataUrl(
  params: BuildUpiUriParams & { width?: number }
): Promise<GenerateUpiQrResult> {
  const uri = buildUpiPaymentUri(params);
  const dataUrl = await QRCode.toDataURL(uri, {
    width: params.width || 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
  return { uri, dataUrl };
}

/**
 * Synchronously generates an SVG Data URL QR code for a validated UPI payment URI.
 * Ideal for synchronous print flows where async/await would lose browser user activation.
 */
export function generateUpiQrSvgDataUrl(
  params: BuildUpiUriParams & { width?: number }
): GenerateUpiQrResult {
  const uri = buildUpiPaymentUri(params);
  const qr = QRCode.create(uri, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const margin = 2;
  const viewBoxSize = moduleCount + margin * 2;
  const size = params.width || 160;

  let pathData = '';
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.data[row * moduleCount + col]) {
        pathData += `M${col + margin},${row + margin}h1v1h-1z`;
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges"><rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#ffffff"/><path d="${pathData}" fill="#0f172a"/></svg>`;
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return { uri, dataUrl };
}

/**
 * Triggers a clean browser file download for a generated QR Data URL.
 */
export function downloadQrDataUrl(dataUrl: string, fileName = 'upi-payment-qr.png') {
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
