import QRCode from 'qrcode';

export type InquiryQrStyle = 'dots' | 'classic' | 'sea_blue' | 'royal_gold';

export interface QrStyleConfig {
  id: InquiryQrStyle;
  label: string;
  description: string;
  fg: string;
  fgSecondary: string;
  bg: string;
  finderOuter: string;
  finderInner: string;
  shape: 'dot' | 'square' | 'rounded';
  posterAccent: string;
  posterHeaderBg: string;
}

export const QR_STYLE_PRESETS: Record<InquiryQrStyle, QrStyleConfig> = {
  dots: {
    id: 'dots',
    label: 'Dots',
    description: 'High-contrast rounded matrix',
    fg: '#071B3A',
    fgSecondary: '#071B3A',
    bg: '#ffffff',
    finderOuter: '#071B3A',
    finderInner: '#071B3A',
    shape: 'rounded',
    posterAccent: '#087BFF',
    posterHeaderBg: '#071B3A',
  },
  classic: {
    id: 'classic',
    label: 'Classic',
    description: 'Maximum-contrast print standard',
    fg: '#000000',
    fgSecondary: '#000000',
    bg: '#ffffff',
    finderOuter: '#000000',
    finderInner: '#000000',
    shape: 'square',
    posterAccent: '#111827',
    posterHeaderBg: '#111827',
  },
  sea_blue: {
    id: 'sea_blue',
    label: 'Sea Blue',
    description: 'Deep navy-blue scannable palette',
    fg: '#0c4a6e',
    fgSecondary: '#0c4a6e',
    bg: '#ffffff',
    finderOuter: '#0c4a6e',
    finderInner: '#0c4a6e',
    shape: 'rounded',
    posterAccent: '#0284c7',
    posterHeaderBg: '#0c4a6e',
  },
  royal_gold: {
    id: 'royal_gold',
    label: 'Royal Gold',
    description: 'Deep espresso-gold studio theme',
    fg: '#451a03',
    fgSecondary: '#451a03',
    bg: '#ffffff',
    finderOuter: '#451a03',
    finderInner: '#451a03',
    shape: 'rounded',
    posterAccent: '#b45309',
    posterHeaderBg: '#271408',
  },
};

function isInFinderPattern(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

/**
 * Generates a high-contrast, fast-scanning SVG using Error Correction Level M.
 * Level M keeps URL QR matrices significantly less dense (larger modules) so
 * phone cameras, Google Lens, WhatsApp, and payment apps lock on immediately.
 */
export function generateStyledQrSvg(url: string, style: InquiryQrStyle = 'dots', size = 360): string {
  const preset = QR_STYLE_PRESETS[style] || QR_STYLE_PRESETS.classic;
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const margin = 4;
  const viewSize = count + margin * 2;
  const data = qr.modules.data;

  const drawFinder = (originX: number, originY: number) => {
    const x = originX + margin;
    const y = originY + margin;
    const rxOuter = preset.shape === 'square' ? 0 : 0.7;
    const rxHole = preset.shape === 'square' ? 0 : 0.45;
    const rxInner = preset.shape === 'square' ? 0 : 0.35;
    return `
      <rect x="${x}" y="${y}" width="7" height="7" rx="${rxOuter}" fill="${preset.finderOuter}" />
      <rect x="${x + 1}" y="${y + 1}" width="5" height="5" rx="${rxHole}" fill="${preset.bg}" />
      <rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${rxInner}" fill="${preset.finderInner}" />
    `;
  };

  let modulesSvg = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (isInFinderPattern(row, col, count)) continue;
      if (!data[row * count + col]) continue;
      const x = col + margin;
      const y = row + margin;
      if (preset.shape === 'dot') {
        modulesSvg += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.48" fill="${preset.fg}" />`;
      } else if (preset.shape === 'rounded') {
        modulesSvg += `<rect x="${x + 0.02}" y="${y + 0.02}" width="0.96" height="0.96" rx="0.22" fill="${preset.fg}" />`;
      } else {
        modulesSvg += `<rect x="${x}" y="${y}" width="1" height="1" fill="${preset.fg}" />`;
      }
    }
  }

  const shapeRendering = preset.shape === 'square' ? ' shape-rendering="crispEdges"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewSize} ${viewSize}"${shapeRendering} role="img" aria-label="Studio Inquiry QR Code">
    <rect width="${viewSize}" height="${viewSize}" fill="${preset.bg}" />
    ${drawFinder(0, 0)}
    ${drawFinder(count - 7, 0)}
    ${drawFinder(0, count - 7)}
    ${modulesSvg}
  </svg>`;
}

/**
 * Converts a styled QR SVG into a high-resolution PNG Data URL via Canvas.
 */
export async function renderStyledQrPngDataUrl(
  url: string,
  style: InquiryQrStyle = 'dots',
  size = 1024
): Promise<string> {
  const svg = generateStyledQrSvg(url, style, size);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = QR_STYLE_PRESETS[style].bg;
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to render QR code image'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export interface PrintablePosterOptions {
  url: string;
  style: InquiryQrStyle;
  studioName: string;
  tagline?: string;
  phone?: string;
  address?: string;
  sourceLabel?: string;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = (text || '').split(/\s+/);
  let line = '';
  let y = startY;
  let lines = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, centerX, y);
      lines += 1;
      if (lines >= maxLines) return y + lineHeight;
      line = words[i];
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Generates an A5-proportioned printable standee QR poster as high-res PNG (1240 x 1748).
 */
export async function generatePrintableQrPosterPng(opts: PrintablePosterOptions): Promise<string> {
  const preset = QR_STYLE_PRESETS[opts.style] || QR_STYLE_PRESETS.dots;
  const qrDataUrl = await renderStyledQrPngDataUrl(opts.url, opts.style, 800);

  const width = 1240;
  const height = 1748;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer editorial border
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // Header Banner
  ctx.fillStyle = preset.posterHeaderBg;
  ctx.fillRect(48, 48, width - 96, 320);

  // Subtle accent bar
  ctx.fillStyle = preset.posterAccent;
  ctx.fillRect(48, 368, width - 96, 12);

  // Studio Name
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Plus Jakarta Sans", "DM Sans", sans-serif';
  drawWrappedText(ctx, (opts.studioName || 'Lens Master Studio').toUpperCase(), width / 2, 185, width - 190, 68, 2);

  // Tagline
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 28px "DM Sans", sans-serif';
  ctx.fillText(opts.tagline || 'Photography • Cinematography • Printing & Gifts', width / 2, 315);

  // Headline CTA
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 46px "Plus Jakarta Sans", "DM Sans", sans-serif';
  ctx.fillText('SCAN TO BOOK OR ENQUIRE', width / 2, 480);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 26px "DM Sans", sans-serif';
  ctx.fillText('Explore Packages • Check Prices • Send Your Requirements', width / 2, 530);

  // QR Frame Card
  const qrBoxSize = 680;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 585;

  ctx.fillStyle = preset.bg;
  ctx.strokeStyle = preset.posterAccent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.fill();
  ctx.stroke();

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load rendered QR code'));
    img.src = qrDataUrl;
  });

  ctx.drawImage(qrImg, qrBoxX + 40, qrBoxY + 40, qrBoxSize - 80, qrBoxSize - 80);

  // Source badge text
  ctx.fillStyle = preset.posterAccent;
  ctx.font = '700 24px "DM Sans", sans-serif';
  ctx.fillText(opts.sourceLabel ? `SOURCE: ${opts.sourceLabel.toUpperCase()}` : 'INSTANT CLIENT INQUIRY', width / 2, 1320);

  // Steps strip
  ctx.fillStyle = '#334155';
  ctx.font = '600 25px "DM Sans", sans-serif';
  ctx.fillText('1. Open Camera   •   2. Scan Code   •   3. Select Package & Submit', width / 2, 1390);

  // Divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 1455);
  ctx.lineTo(width - 140, 1455);
  ctx.stroke();

  // Contact footer
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 30px "DM Sans", sans-serif';
  if (opts.phone) {
    ctx.fillText(`Call / WhatsApp: ${opts.phone}`, width / 2, 1525);
  }
  if (opts.address) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 24px "DM Sans", sans-serif';
    drawWrappedText(ctx, opts.address, width / 2, 1575, width - 220, 32, 2);
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const shortUrl = opts.url.length > 68 ? `${opts.url.slice(0, 65)}...` : opts.url;
  ctx.fillText(shortUrl, width / 2, 1658);

  return canvas.toDataURL('image/png');
}

export function triggerFileDownload(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
