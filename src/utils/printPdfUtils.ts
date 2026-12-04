import html2pdf from 'html2pdf.js';
import { generateUpiQrSvgDataUrl, validateUpiId } from './upiQrUtils';

export type InvoicePaperSize = 'A4' | 'A5';

export interface PDFExportOptions {
  filename: string;
  elementId: string;
  orientation?: 'portrait' | 'landscape';
  format?: 'a4' | 'a5';
  margin?: number | [number, number, number, number];
  onStart?: () => void;
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

// Global lock to prevent duplicate simultaneous PDF generation
let isGeneratingPDF = false;

// Helper functions to convert OKLCH / OKLab / modern CSS color functions to RGB for html2canvas compatibility
const UNSUPPORTED_COLOR_PATTERN = /(?:^|[^a-z0-9_-])(?:oklch|oklab|color-mix|lab|lch|hwb|color|light-dark)\s*\(|\bin\s+(?:oklab|oklch|lab|lch|srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65|hsl|hwb)\b/i;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function parseAlpha(aStr?: string): number | undefined {
  if (aStr === undefined) return undefined;
  const trimmed = aStr.trim().toLowerCase();
  if (!trimmed || trimmed === 'none') return 0;
  const val = trimmed.endsWith('%') ? parseFloat(trimmed) / 100 : parseFloat(trimmed);
  return Number.isFinite(val) ? clamp01(val) : 1;
}

function linearSrgbToRgbString(rLin: number, gLin: number, bLin: number, alpha?: number): string {
  const gamma = (x: number) => {
    const clipped = Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
    return clipped <= 0.0031308
      ? 12.92 * clipped
      : 1.055 * Math.pow(clipped, 1 / 2.4) - 0.055;
  };

  const r = Math.max(0, Math.min(255, Math.round(gamma(rLin) * 255)));
  const g = Math.max(0, Math.min(255, Math.round(gamma(gLin) * 255)));
  const b = Math.max(0, Math.min(255, Math.round(gamma(bLin) * 255)));

  if (alpha !== undefined && alpha < 1) {
    return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(4))})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function oklabValuesToRgb(L: number, aLab: number, bLab: number, alpha?: number): string {
  const safeL = Number.isFinite(L) ? L : 0;
  const safeA = Number.isFinite(aLab) ? aLab : 0;
  const safeB = Number.isFinite(bLab) ? bLab : 0;

  const l_ = safeL + 0.3963377774 * safeA + 0.2158037573 * safeB;
  const m_ = safeL - 0.1055613458 * safeA - 0.0638541728 * safeB;
  const s_ = safeL - 0.0894841775 * safeA - 1.2914855480 * safeB;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186145 * m + 1.7076147010 * s;

  return linearSrgbToRgbString(rLin, gLin, bLin, alpha);
}

function oklabToRgb(lStr: string, aStr: string, bStr: string, alphaStr?: string): string {
  const parseL = (s: string) => {
    const t = s.trim().toLowerCase();
    if (t === 'none') return 0;
    return t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t);
  };
  const parseAB = (s: string) => {
    const t = s.trim().toLowerCase();
    if (t === 'none') return 0;
    return t.endsWith('%') ? (parseFloat(t) / 100) * 0.4 : parseFloat(t);
  };

  return oklabValuesToRgb(parseL(lStr), parseAB(aStr), parseAB(bStr), parseAlpha(alphaStr));
}

function oklchToRgb(lStr: string, cStr: string, hStr: string, aStr?: string): string {
  const parseL = (s: string) => {
    const t = s.trim().toLowerCase();
    if (t === 'none') return 0;
    return t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t);
  };
  const parseC = (s: string) => {
    const t = s.trim().toLowerCase();
    if (t === 'none') return 0;
    return t.endsWith('%') ? (parseFloat(t) / 100) * 0.4 : parseFloat(t);
  };
  const parseH = (s: string) => {
    const t = s.trim().toLowerCase();
    if (t === 'none') return 0;
    if (t.endsWith('deg')) return parseFloat(t);
    if (t.endsWith('rad')) return parseFloat(t) * (180 / Math.PI);
    if (t.endsWith('grad')) return parseFloat(t) * 0.9;
    if (t.endsWith('turn')) return parseFloat(t) * 360;
    return parseFloat(t);
  };

  const L = parseL(lStr);
  const C = parseC(cStr);
  const H = parseH(hStr);
  const hRad = ((Number.isFinite(H) ? H : 0) * Math.PI) / 180;
  const aLab = C * Math.cos(hRad);
  const bLab = C * Math.sin(hRad);

  return oklabValuesToRgb(L, aLab, bLab, parseAlpha(aStr));
}

let sharedColorCanvasCtx: CanvasRenderingContext2D | null | undefined;
function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (sharedColorCanvasCtx !== undefined) return sharedColorCanvasCtx;
  if (typeof document === 'undefined') {
    sharedColorCanvasCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    sharedColorCanvasCtx = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    sharedColorCanvasCtx = null;
  }
  return sharedColorCanvasCtx;
}

function resolveColorViaCanvas(expr: string): string | null {
  const ctx = getColorCanvasCtx();
  if (!ctx) return null;

  const sentinelA = 'rgba(1, 2, 3, 0.5)';
  const sentinelB = 'rgba(4, 5, 6, 0.5)';

  ctx.fillStyle = sentinelA;
  ctx.fillStyle = expr;
  let parsed = ctx.fillStyle;

  if (parsed === sentinelA) {
    ctx.fillStyle = sentinelB;
    ctx.fillStyle = expr;
    parsed = ctx.fillStyle;
    if (parsed === sentinelB) {
      return null;
    }
  }

  if (typeof parsed === 'string') {
    const lower = parsed.trim().toLowerCase();
    if (lower.startsWith('#')) {
      const hex = lower.slice(1);
      if (hex.length === 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return `rgb(${r}, ${g}, ${b})`;
      }
      if (hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = Number((parseInt(hex.slice(6, 8), 16) / 255).toFixed(4));
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }
    }
    if (lower.startsWith('rgb(') || lower.startsWith('rgba(')) {
      return parsed;
    }
    if (lower.startsWith('oklab(')) {
      return resolveOklabContent(parsed.slice(6, -1));
    }
    if (lower.startsWith('oklch(')) {
      return resolveOklchContent(parsed.slice(6, -1));
    }
  }

  try {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const aByte = data[3];
    if (aByte === 0) return 'rgba(0, 0, 0, 0)';
    if (aByte === 255) return `rgb(${data[0]}, ${data[1]}, ${data[2]})`;
    const alpha = aByte / 255;
    const r = Math.min(255, Math.round(data[0] / alpha));
    const g = Math.min(255, Math.round(data[1] / alpha));
    const b = Math.min(255, Math.round(data[2] / alpha));
    return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(4))})`;
  } catch {
    return null;
  }
}

function splitSlashTopLevel(content: string): [string, string | undefined] {
  let depth = 0;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === '/' && depth === 0) {
      return [content.slice(0, i).trim(), content.slice(i + 1).trim()];
    }
  }
  return [content.trim(), undefined];
}

function extractAlphaFallback(alphaPart?: string): string | undefined {
  if (!alphaPart) return undefined;
  if (alphaPart.includes('var(')) {
    const fallbackMatch = alphaPart.match(/,\s*([0-9.]+%?)/);
    return fallbackMatch ? fallbackMatch[1] : '1';
  }
  return alphaPart;
}

function resolveOklchContent(content: string): string {
  const [colorPart, alphaPart] = splitSlashTopLevel(content);
  const colorValues = colorPart.split(/\s+/).filter(Boolean);

  if (
    colorValues.length < 3 ||
    colorPart.includes('var(') ||
    colorPart.includes('calc(') ||
    colorPart.toLowerCase().startsWith('from ')
  ) {
    if (!content.includes('var(')) {
      const viaCanvas = resolveColorViaCanvas(`oklch(${content})`);
      if (viaCanvas) return viaCanvas;
    }
    return 'rgb(59, 130, 246)';
  }

  try {
    return oklchToRgb(colorValues[0], colorValues[1], colorValues[2], extractAlphaFallback(alphaPart));
  } catch {
    return 'rgb(59, 130, 246)';
  }
}

function resolveOklabContent(content: string): string {
  const [colorPart, alphaPart] = splitSlashTopLevel(content);
  const colorValues = colorPart.split(/\s+/).filter(Boolean);

  if (
    colorValues.length < 3 ||
    colorPart.includes('var(') ||
    colorPart.includes('calc(') ||
    colorPart.toLowerCase().startsWith('from ')
  ) {
    if (!content.includes('var(')) {
      const viaCanvas = resolveColorViaCanvas(`oklab(${content})`);
      if (viaCanvas) return viaCanvas;
    }
    return 'rgb(59, 130, 246)';
  }

  try {
    return oklabToRgb(colorValues[0], colorValues[1], colorValues[2], extractAlphaFallback(alphaPart));
  } catch {
    return 'rgb(59, 130, 246)';
  }
}

function substituteRootVars(expr: string, rootStyle?: CSSStyleDeclaration | null): string {
  if (!rootStyle || !expr.includes('var(')) return expr;
  return expr.replace(/var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g, (full, varName, fallback) => {
    const resolved = rootStyle.getPropertyValue(varName)?.trim();
    if (resolved) return resolved;
    return fallback ? fallback.trim() : full;
  });
}

export function replaceUnsupportedColorsWithRgb(
  text: string,
  rootStyle?: CSSStyleDeclaration | null
): string {
  if (!text || typeof text !== 'string') return text;

  const fnPattern = /(^|[^a-z0-9_-])(oklch|oklab|color-mix|lab|lch|hwb|color|light-dark)\s*\(/gi;
  let index = 0;
  let result = '';

  while (index < text.length) {
    fnPattern.lastIndex = index;
    const match = fnPattern.exec(text);
    if (!match) {
      result += text.slice(index);
      break;
    }

    const prefix = match[1];
    const fnName = match[2].toLowerCase();
    const fnStart = match.index + prefix.length;
    const openParenIndex = text.indexOf('(', fnStart);

    result += text.slice(index, fnStart);

    let parenCount = 1;
    let scanIndex = openParenIndex + 1;
    while (scanIndex < text.length && parenCount > 0) {
      const ch = text[scanIndex];
      if (ch === '(') parenCount++;
      else if (ch === ')') parenCount--;
      scanIndex++;
    }

    const inner = text.slice(openParenIndex + 1, scanIndex - 1);

    if (fnName === 'oklch') {
      result += resolveOklchContent(inner);
    } else if (fnName === 'oklab') {
      result += resolveOklabContent(inner);
    } else if (fnName === 'color-mix') {
      const normalizedInner = replaceUnsupportedColorsWithRgb(substituteRootVars(inner, rootStyle), rootStyle);
      if (!normalizedInner.includes('var(')) {
        const resolved = resolveColorViaCanvas(`color-mix(${normalizedInner})`);
        result += resolved ?? `color-mix(${normalizedInner})`;
      } else {
        result += `color-mix(${normalizedInner})`;
      }
    } else {
      const normalizedInner = replaceUnsupportedColorsWithRgb(substituteRootVars(inner, rootStyle), rootStyle);
      if (!normalizedInner.includes('var(')) {
        const resolved = resolveColorViaCanvas(`${fnName}(${normalizedInner})`);
        result += resolved ?? 'rgb(59, 130, 246)';
      } else {
        result += `${fnName}(${normalizedInner})`;
      }
    }

    index = scanIndex;
  }

  // Strip CSS Color 4 gradient interpolation keywords (e.g., "linear-gradient(to right in oklab, ...)" or "--tw-gradient-position: to right in oklab;")
  result = result.replace(
    /\s+in\s+(?:oklab|oklch|lab|lch|srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65|hsl|hwb)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?(?=\s*(?:,|\)|;|}|$))/gi,
    ''
  );
  result = result.replace(
    /(\(\s*|:\s*)in\s+(?:oklab|oklch|lab|lch|srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65|hsl|hwb)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?\s*,\s*/gi,
    '$1'
  );

  return result;
}

export function replaceOklchWithRgb(text: string): string {
  return replaceUnsupportedColorsWithRgb(text);
}

/**
 * Downloads an HTML element as a high-quality A4 PDF file.
 */
export async function downloadElementAsPDF({
  elementId,
  filename,
  orientation = 'portrait',
  format = 'a4',
  margin = [8, 8, 8, 8],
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
          const win = clonedDoc.defaultView || window;
          const rootStyle = win.getComputedStyle(clonedDoc.documentElement);

          // 1. Sanitize all <style> blocks in cloned document
          const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
          styleTags.forEach((styleTag) => {
            if (styleTag.textContent && UNSUPPORTED_COLOR_PATTERN.test(styleTag.textContent)) {
              styleTag.textContent = replaceUnsupportedColorsWithRgb(styleTag.textContent, rootStyle);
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
                if (rules && UNSUPPORTED_COLOR_PATTERN.test(rules)) {
                  const newStyle = clonedDoc.createElement('style');
                  newStyle.textContent = replaceUnsupportedColorsWithRgb(rules, rootStyle);
                  link.parentNode?.replaceChild(newStyle, link);
                }
              }
            } catch (e) {
              // ignore cross-origin sheet errors
            }
          });

          // 3. Convert all inline styles containing unsupported colors
          const elementsWithStyle = Array.from(clonedDoc.querySelectorAll('[style]'));
          elementsWithStyle.forEach((el) => {
            const styleAttr = el.getAttribute('style');
            if (styleAttr && UNSUPPORTED_COLOR_PATTERN.test(styleAttr)) {
              el.setAttribute('style', replaceUnsupportedColorsWithRgb(styleAttr, rootStyle));
            }
          });

          // 4. Inspect computed styles on all elements and convert any color property html2canvas parses
          const allElements = Array.from(clonedDoc.querySelectorAll('*')) as HTMLElement[];
          const colorProps = [
            'color',
            'background-color',
            'background-image',
            'border-top-color',
            'border-right-color',
            'border-bottom-color',
            'border-left-color',
            'outline-color',
            'text-decoration-color',
            'text-shadow',
            'box-shadow',
            'list-style-image',
            '-webkit-text-stroke-color',
            'column-rule-color',
            'caret-color',
            'accent-color',
            'fill',
            'stroke',
            'stop-color',
            'flood-color',
            'lighting-color',
          ] as const;

          allElements.forEach((el) => {
            try {
              const computed = win.getComputedStyle(el);
              colorProps.forEach((prop) => {
                const val = computed.getPropertyValue(prop);
                if (val && UNSUPPORTED_COLOR_PATTERN.test(val)) {
                  el.style.setProperty(prop, replaceUnsupportedColorsWithRgb(val, rootStyle), 'important');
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
        format,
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

let activeDirectPrintCleanup: (() => void) | null = null;

/**
 * Synchronously triggers window.print() within the active user gesture while hiding
 * all application chrome via @media print rules on #lensmaster-print-root.
 */
function printDirectRootHtml(sheetHtml: string, pageStyleCss: string, documentTitle: string): void {
  if (activeDirectPrintCleanup) {
    activeDirectPrintCleanup();
  }

  const prevTitle = document.title;
  const styleEl = document.createElement('style');
  styleEl.id = 'lensmaster-print-page-style';
  styleEl.textContent = pageStyleCss;

  const rootEl = document.createElement('div');
  rootEl.id = 'lensmaster-print-root';
  rootEl.innerHTML = sheetHtml;

  document.head.appendChild(styleEl);
  document.body.appendChild(rootEl);
  document.body.classList.add('lensmaster-print-active');
  if (documentTitle) {
    document.title = documentTitle;
  }

  let cleaned = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    window.removeEventListener('afterprint', cleanup);
    document.body.classList.remove('lensmaster-print-active');
    if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    document.title = prevTitle;
    if (activeDirectPrintCleanup === cleanup) {
      activeDirectPrintCleanup = null;
    }
  };

  activeDirectPrintCleanup = cleanup;
  window.addEventListener('afterprint', cleanup, { once: true });
  fallbackTimer = setTimeout(cleanup, 60000);

  try {
    window.focus();
    window.print();
  } catch (err) {
    console.error('Direct window.print failed:', err);
    cleanup();
  }
}

export interface NormalizedInvoiceItem {
  sno: number;
  description: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface NormalizedInvoiceData {
  studioId: string;
  studioName: string;
  ownerName: string;
  studioLogo: string;
  showLogo: boolean;
  showSignature: boolean;
  studioAddress: string;
  studioMobile: string;
  studioEmail: string;
  gstin: string;
  pan: string;
  invoiceTitle: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  paymentMethodLabel: string;
  paymentChannelLabel: string;
  paymentTerms: string;
  paymentStatus: 'paid' | 'partially_paid' | 'unpaid' | 'overdue' | 'draft' | 'cancelled';
  paymentStatusLabel: string;
  items: NormalizedInvoiceItem[];
  subtotal: number;
  discount: number;
  gstRate: number;
  gstAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  isSettled: boolean;
  thankYouMessage: string;
  paymentInstructions: string;
  termsArray: string[];
  upiId: string;
  qrCodeUrl: string;
  bankDetails: string;
  ifscCode: string;
  authorizedSignatory: string;
  signatureImage: string;
}

export function buildNormalizedInvoiceData({
  invoice,
  studioProfile,
  studioSettings,
  customer,
  booking,
}: {
  invoice: any;
  studioProfile?: any;
  studioSettings?: any;
  customer?: any;
  booking?: any;
}): NormalizedInvoiceData {
  const studioId =
    invoice?.studioId ||
    studioProfile?.id ||
    studioSettings?.studioId ||
    studioSettings?.id ||
    '';

  const studioName =
    studioSettings?.businessName ||
    studioProfile?.businessName ||
    studioSettings?.studioName ||
    studioProfile?.studioName ||
    'Studio';

  const ownerName = studioSettings?.ownerName || studioProfile?.ownerName || '';
  const studioLogo =
    studioSettings?.studioLogo ||
    studioProfile?.studioLogo ||
    studioSettings?.logoUrl ||
    studioProfile?.logoUrl ||
    '';

  const showLogo = studioSettings?.printPreferences?.showLogo !== false;
  const showSignature = studioSettings?.printPreferences?.showSignature !== false;

  const studioAddress = studioSettings?.address || studioProfile?.address || '';
  const studioMobile =
    studioSettings?.mobileNumber ||
    studioProfile?.mobileNumber ||
    studioSettings?.phone ||
    studioProfile?.phone ||
    '';
  const studioEmail =
    studioSettings?.email ||
    studioProfile?.email ||
    studioProfile?.emailAddress ||
    '';

  const gstin = studioSettings?.gstNumber || studioProfile?.gstNumber || '';
  const pan = studioSettings?.pan || studioSettings?.panNumber || studioProfile?.panNumber || '';

  const upiId = (studioSettings?.upiId || studioProfile?.upiId || '').trim();
  const qrCodeUrl =
    studioSettings?.qrCode ||
    studioSettings?.qrCodeUrl ||
    studioProfile?.qrCodeUrl ||
    '';
  const bankDetails = (studioSettings?.bankDetails || studioProfile?.bankDetails || '').trim();

  let ifscCode = (studioSettings?.ifscCode || studioProfile?.ifscCode || '').trim().toUpperCase();
  if (!ifscCode && bankDetails) {
    const ifscMatch =
      bankDetails.match(/IFSC(?:\s*Code)?\s*[:\-]?\s*([A-Z]{4}0[A-Z0-9]{6})/i) ||
      bankDetails.match(/\b([A-Z]{4}0[A-Z0-9]{6})\b/i);
    if (ifscMatch) {
      ifscCode = ifscMatch[1].toUpperCase();
    }
  }

  const rawItems = Array.isArray(invoice?.items) ? invoice.items : [];
  const items: NormalizedInvoiceItem[] = rawItems.map((item: any, idx: number) => {
    const qty = Number(item?.qty ?? item?.quantity ?? 1) || 1;
    const rate = Number(item?.rate ?? item?.unitPrice ?? 0) || 0;
    const amount = Number(item?.total ?? rate * qty) || 0;
    return {
      sno: idx + 1,
      description: item?.description || item?.serviceName || 'Studio Service',
      qty,
      rate,
      amount,
    };
  });

  const computedSubtotal = items.reduce((sum, item) => sum + item.amount, 0);
  const subtotal = Number(invoice?.subtotal ?? computedSubtotal) || 0;
  const discount = Math.max(0, Number(invoice?.discount ?? 0) || 0);
  const netSubtotal = Math.max(0, subtotal - discount);
  const gstAmount = Math.max(0, Number(invoice?.tax ?? 0) || 0);
  const gstRate =
    typeof invoice?.gstRate === 'number' && Number.isFinite(invoice.gstRate)
      ? invoice.gstRate
      : netSubtotal > 0 && gstAmount > 0
      ? Math.round((gstAmount / netSubtotal) * 1000) / 10
      : 0;

  const grandTotal = Number(invoice?.grandTotal ?? netSubtotal + gstAmount) || 0;
  const paidAmount = Math.max(0, Number(invoice?.paidAmount ?? 0) || 0);
  const balanceDue = Math.max(0, grandTotal - paidAmount);
  const isSettled = invoice?.paymentStatus === 'paid' || balanceDue === 0;

  const paymentStatus = (
    isSettled && grandTotal > 0
      ? 'paid'
      : invoice?.paymentStatus || (paidAmount > 0 ? 'partially_paid' : 'unpaid')
  ) as NormalizedInvoiceData['paymentStatus'];

  const paymentStatusLabel =
    paymentStatus === 'paid'
      ? 'PAID'
      : paymentStatus === 'partially_paid'
      ? 'PARTIALLY PAID'
      : paymentStatus === 'overdue'
      ? 'OVERDUE'
      : paymentStatus === 'draft'
      ? 'DRAFT'
      : paymentStatus === 'cancelled'
      ? 'CANCELLED'
      : 'UNPAID';

  const issueDate =
    invoice?.invoiceDate ||
    booking?.bookingDate ||
    new Date().toISOString().split('T')[0];

  const dueDate =
    invoice?.dueDate ||
    booking?.deliveryDate ||
    issueDate;

  const rawMethod = (invoice?.paymentMethod || '').toLowerCase();
  const paymentMethodLabel =
    rawMethod === 'upi'
      ? 'UPI'
      : rawMethod === 'bank_transfer'
      ? 'Bank Transfer'
      : rawMethod === 'card'
      ? 'Card'
      : rawMethod === 'cash'
      ? 'Cash'
      : upiId && bankDetails
      ? 'UPI / Bank Transfer'
      : upiId
      ? 'UPI'
      : bankDetails
      ? 'Bank Transfer'
      : 'Cash / UPI';

  const paymentChannelLabel =
    upiId && bankDetails
      ? 'UPI & Bank Transfer'
      : upiId
      ? 'UPI Instant Pay'
      : bankDetails
      ? 'Direct Bank Transfer'
      : rawMethod === 'bank_transfer'
      ? 'Bank Transfer'
      : rawMethod === 'upi'
      ? 'UPI'
      : 'Cash / Digital';

  const paymentTerms =
    invoice?.paymentTerms ||
    (isSettled ? 'Paid in Full' : dueDate !== issueDate ? `Balance due by ${dueDate}` : 'Due on Receipt');

  const customerAddress = [
    customer?.address,
    customer?.city,
    customer?.state,
    customer?.pincode,
  ]
    .filter(Boolean)
    .join(', ');

  const customerName =
    invoice?.customerName || customer?.name || booking?.customerName || 'Customer';
  const customerPhone =
    customer?.phone || customer?.whatsappNumber || booking?.customerPhone || '';
  const customerEmail = customer?.email || '';

  const invoiceNumber = invoice?.invoiceNumber || 'INV-0001';
  const invoiceTitle = gstin || gstAmount > 0 ? 'TAX INVOICE' : 'INVOICE';

  const thankYouMessage =
    invoice?.notes ||
    studioSettings?.invoiceFooter ||
    studioProfile?.invoiceFooter ||
    `Thank you for choosing ${studioName}!`;

  const paymentInstructions =
    invoice?.paymentInstructions ||
    studioSettings?.paymentInstructions ||
    (balanceDue > 0
      ? `Please quote Invoice #${invoiceNumber} as payment reference while paying via UPI or Bank Transfer.`
      : 'Full payment received and settled. Thank you!');

  const rawTerms =
    studioSettings?.terms ||
    studioProfile?.terms ||
    '1. All disputes are subject to local jurisdiction.\n2. Goods or deliverables once approved/printed cannot be returned.\n3. Please clear remaining balance prior to final delivery.';
  const termsArray = rawTerms
    .split('\n')
    .map((t: string) => t.trim())
    .filter(Boolean);

  const authorizedSignatory =
    studioSettings?.authorizedSignatory || ownerName || 'Authorized Signatory';
  const signatureImage =
    studioSettings?.signatureImage ||
    studioSettings?.signatureUrl ||
    studioProfile?.signatureUrl ||
    '';

  return {
    studioId,
    studioName,
    ownerName,
    studioLogo,
    showLogo,
    showSignature,
    studioAddress,
    studioMobile,
    studioEmail,
    gstin,
    pan,
    invoiceTitle,
    invoiceNumber,
    issueDate,
    dueDate,
    customerName,
    customerPhone,
    customerEmail,
    customerAddress,
    paymentMethodLabel,
    paymentChannelLabel,
    paymentTerms,
    paymentStatus,
    paymentStatusLabel,
    items,
    subtotal,
    discount,
    gstRate,
    gstAmount,
    grandTotal,
    paidAmount,
    balanceDue,
    isSettled,
    thankYouMessage,
    paymentInstructions,
    termsArray,
    upiId,
    qrCodeUrl,
    bankDetails,
    ifscCode,
    authorizedSignatory,
    signatureImage,
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(value: number): string {
  return `₹${(Number(value) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface PrintInvoiceParams {
  invoice: any;
  studioProfile?: any;
  studioSettings?: any;
  customer?: any;
  booking?: any;
  paperSize?: InvoicePaperSize;
}

export function printInvoiceDocument({
  invoice,
  studioProfile,
  studioSettings,
  customer,
  booking,
  paperSize = 'A4',
}: PrintInvoiceParams): void {
  const data = buildNormalizedInvoiceData({
    invoice,
    studioProfile,
    studioSettings,
    customer,
    booking,
  });

  let qrDataUrl = data.qrCodeUrl;
  if (!qrDataUrl && !data.isSettled && data.upiId && validateUpiId(data.upiId).valid) {
    try {
      const qr = generateUpiQrSvgDataUrl({
        upiId: data.upiId,
        accountName: data.studioName,
        amount: data.balanceDue,
        transactionRef: data.invoiceNumber,
        transactionNote: `Invoice ${data.invoiceNumber}`,
        width: 144,
      });
      qrDataUrl = qr.dataUrl;
    } catch {
      qrDataUrl = '';
    }
  }

  const isA5 = paperSize === 'A5';
  const baseFont = isA5 ? '10px' : '11.5px';
  const cellPad = isA5 ? '6px 8px' : '9px 11px';
  const logoSize = isA5 ? '44px' : '56px';
  const pageMargin = isA5 ? '7mm 8mm' : '10mm 12mm';

  const statusColors =
    data.paymentStatus === 'paid'
      ? { bg: '#dcfce7', color: '#166534', border: '#bbf7d0' }
      : data.paymentStatus === 'partially_paid'
      ? { bg: '#fef3c7', color: '#92400e', border: '#fde68a' }
      : { bg: '#ffe4e6', color: '#9f1239', border: '#fecdd3' };

  const rowsHtml = data.items
    .map(
      (item, idx) => `
    <tr style="border-bottom: 1px solid #e2e8f0; background: ${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
      <td style="padding: ${cellPad}; color: #64748b; text-align: center; font-variant-numeric: tabular-nums;">${item.sno}</td>
      <td style="padding: ${cellPad}; font-weight: 600; color: #0f172a;">${escapeHtml(item.description)}</td>
      <td style="padding: ${cellPad}; text-align: center; color: #334155; font-variant-numeric: tabular-nums;">${item.qty}</td>
      <td style="padding: ${cellPad}; text-align: right; color: #334155; font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums;">${formatInr(item.rate)}</td>
      <td style="padding: ${cellPad}; text-align: right; font-weight: 700; color: #0f172a; font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums;">${formatInr(item.amount)}</td>
    </tr>
  `
    )
    .join('');

  const termsHtml = data.termsArray
    .map((t) => `<li style="margin-bottom: 2px;">${escapeHtml(t)}</li>`)
    .join('');

  const sheetHtml = `
        <div class="invoice-sheet" style="width: 100%; background: #ffffff; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; font-size: ${baseFont}; line-height: 1.45;">
          <!-- 1. HEADER SECTION -->
          <table style="width: 100%; border-collapse: collapse; border-bottom: 2px solid #0f172a; padding-bottom: ${isA5 ? '10px' : '14px'};">
            <tr>
              <td style="vertical-align: top; width: 60%; padding-bottom: ${isA5 ? '10px' : '14px'};">
                <table style="width: auto; border-collapse: collapse;">
                  <tr>
                    ${
                      data.showLogo
                        ? `<td style="vertical-align: top; padding-right: ${isA5 ? '10px' : '14px'};">
                            ${
                              data.studioLogo
                                ? `<img src="${escapeHtml(data.studioLogo)}" alt="Studio Logo" style="height: ${logoSize}; width: ${logoSize}; object-fit: cover; border-radius: 8px; border: 1px solid #cbd5e1;" />`
                                : `<div style="height: ${logoSize}; width: ${logoSize}; border-radius: 8px; background: #0f172a; color: #ffffff; font-weight: 800; font-size: ${isA5 ? '18px' : '22px'}; text-align: center; line-height: ${logoSize};">${escapeHtml(data.studioName.charAt(0).toUpperCase())}</div>`
                            }
                          </td>`
                        : ''
                    }
                    <td style="vertical-align: top;">
                      <h1 style="margin: 0; font-size: ${isA5 ? '15px' : '19px'}; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: -0.3px;">${escapeHtml(data.studioName)}</h1>
                      ${data.studioAddress ? `<div style="font-size: ${isA5 ? '9.5px' : '11px'}; color: #475569; margin-top: 3px; max-width: 320px;">${escapeHtml(data.studioAddress)}</div>` : ''}
                      ${
                        data.studioMobile || data.studioEmail
                          ? `<div style="font-size: ${isA5 ? '9.5px' : '11px'}; color: #475569; margin-top: 2px;">
                              ${data.studioMobile ? `<span>Ph: <strong style="color: #0f172a;">${escapeHtml(data.studioMobile)}</strong></span>` : ''}
                              ${data.studioMobile && data.studioEmail ? '<span style="margin: 0 6px; color: #cbd5e1;">|</span>' : ''}
                              ${data.studioEmail ? `<span>Email: ${escapeHtml(data.studioEmail)}</span>` : ''}
                            </div>`
                          : ''
                      }
                      ${
                        data.gstin || data.pan
                          ? `<div style="margin-top: 5px; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; color: #1e293b; text-transform: uppercase;">
                              ${data.gstin ? `<span style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 2px 6px; border-radius: 4px; margin-right: 6px;">GSTIN: ${escapeHtml(data.gstin)}</span>` : ''}
                              ${data.pan ? `<span style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 2px 6px; border-radius: 4px;">PAN: ${escapeHtml(data.pan)}</span>` : ''}
                            </div>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
              </td>
              <td style="vertical-align: top; text-align: right; width: 40%; padding-bottom: ${isA5 ? '10px' : '14px'};">
                <div style="font-size: ${isA5 ? '16px' : '21px'}; font-weight: 900; color: #0f172a; letter-spacing: 0.8px;">${escapeHtml(data.invoiceTitle)}</div>
                <div style="margin: 5px 0 7px 0;">
                  <span style="display: inline-block; background: ${statusColors.bg}; color: ${statusColors.color}; border: 1px solid ${statusColors.border}; padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: ${isA5 ? '8.5px' : '9.5px'}; letter-spacing: 0.6px; text-transform: uppercase;">
                    ${escapeHtml(data.paymentStatusLabel)}
                  </span>
                </div>
                <table style="width: auto; margin-left: auto; border-collapse: collapse; font-size: ${isA5 ? '9.5px' : '11px'}; color: #475569; text-align: right;">
                  <tr>
                    <td style="padding: 1px 8px 1px 0; color: #64748b;">Invoice No:</td>
                    <td style="padding: 1px 0; font-weight: 800; color: #0f172a; font-family: ui-monospace, SFMono-Regular, monospace;">${escapeHtml(data.invoiceNumber)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 1px 8px 1px 0; color: #64748b;">Issue Date:</td>
                    <td style="padding: 1px 0; font-weight: 600; color: #0f172a;">${escapeHtml(data.issueDate)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 1px 8px 1px 0; color: #64748b;">Due Date:</td>
                    <td style="padding: 1px 0; font-weight: 600; color: #0f172a;">${escapeHtml(data.dueDate)}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- 2. CUSTOMER DETAILS & PAYMENT INFORMATION -->
          <table class="no-break" style="width: 100%; border-collapse: collapse; margin-top: ${isA5 ? '10px' : '14px'}; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <tr>
              <td style="vertical-align: top; width: 52%; padding: ${isA5 ? '8px 10px' : '11px 14px'}; border-right: 1px solid #e2e8f0;">
                <div style="font-size: ${isA5 ? '8.5px' : '9.5px'}; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px;">Bill To (Customer Details)</div>
                <div style="font-size: ${isA5 ? '12px' : '14px'}; font-weight: 800; color: #0f172a; margin-top: 3px;">${escapeHtml(data.customerName)}</div>
                ${data.customerPhone ? `<div style="font-size: ${isA5 ? '9.5px' : '11px'}; color: #334155; margin-top: 2px;">Mobile: <strong>${escapeHtml(data.customerPhone)}</strong></div>` : ''}
                ${data.customerEmail ? `<div style="font-size: ${isA5 ? '9.5px' : '11px'}; color: #334155; margin-top: 1px;">Email: ${escapeHtml(data.customerEmail)}</div>` : ''}
                ${data.customerAddress ? `<div style="font-size: ${isA5 ? '9.5px' : '11px'}; color: #475569; margin-top: 2px;">Address: ${escapeHtml(data.customerAddress)}</div>` : ''}
              </td>
              <td style="vertical-align: top; width: 48%; padding: ${isA5 ? '8px 10px' : '11px 14px'};">
                <div style="font-size: ${isA5 ? '8.5px' : '9.5px'}; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px;">Payment Information</div>
                <table style="width: 100%; border-collapse: collapse; margin-top: 4px; font-size: ${isA5 ? '9.5px' : '11px'}; color: #334155;">
                  <tr>
                    <td style="padding: 1.5px 0; color: #64748b;">Payment Method:</td>
                    <td style="padding: 1.5px 0; text-align: right; font-weight: 700; color: #0f172a;">${escapeHtml(data.paymentMethodLabel)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 1.5px 0; color: #64748b;">UPI / Bank Transfer:</td>
                    <td style="padding: 1.5px 0; text-align: right; font-weight: 600; color: #0f172a;">${escapeHtml(data.paymentChannelLabel)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 1.5px 0; color: #64748b;">Payment Terms:</td>
                    <td style="padding: 1.5px 0; text-align: right; font-weight: 600; color: #0f172a;">${escapeHtml(data.paymentTerms)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 1.5px 0; color: #64748b;">Due Date:</td>
                    <td style="padding: 1.5px 0; text-align: right; font-weight: 700; color: #0f172a;">${escapeHtml(data.dueDate)}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- 3. SERVICE / PRODUCT TABLE -->
          <table style="width: 100%; border-collapse: collapse; margin-top: ${isA5 ? '10px' : '14px'}; border: 1px solid #cbd5e1;">
            <thead>
              <tr style="background: #0f172a; color: #ffffff;">
                <th style="padding: ${cellPad}; width: 42px; text-align: center; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">S.No</th>
                <th style="padding: ${cellPad}; text-align: left; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Service / Product Description</th>
                <th style="padding: ${cellPad}; width: 58px; text-align: center; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Qty</th>
                <th style="padding: ${cellPad}; width: 92px; text-align: right; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Rate</th>
                <th style="padding: ${cellPad}; width: 102px; text-align: right; font-size: ${isA5 ? '8.5px' : '10px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <!-- 4. TERMS & CONDITIONS + PRICING SUMMARY -->
          <table class="no-break" style="width: 100%; border-collapse: collapse; margin-top: ${isA5 ? '10px' : '14px'};">
            <tr>
              <td style="vertical-align: top; width: 52%; padding-right: ${isA5 ? '10px' : '16px'};">
                <div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: ${isA5 ? '8px 10px' : '10px 12px'}; background: #ffffff;">
                  <div style="font-size: ${isA5 ? '9px' : '10px'}; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.5px;">Terms &amp; Conditions</div>
                  <ul style="margin: 5px 0 0 0; padding-left: 0; list-style: none; font-size: ${isA5 ? '9px' : '10px'}; color: #475569; line-height: 1.45;">
                    ${termsHtml}
                  </ul>
                </div>
              </td>
              <td style="vertical-align: top; width: 48%;">
                <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: ${isA5 ? '8px 10px' : '10px 14px'}; background: #f8fafc;">
                  <table style="width: 100%; border-collapse: collapse; font-size: ${isA5 ? '10px' : '11.5px'}; line-height: 1.7;">
                    <tr>
                      <td style="color: #64748b;">Subtotal:</td>
                      <td style="text-align: right; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, monospace;">${formatInr(data.subtotal)}</td>
                    </tr>
                    <tr>
                      <td style="color: ${data.discount > 0 ? '#be123c' : '#64748b'};">Discount:</td>
                      <td style="text-align: right; font-weight: 600; color: ${data.discount > 0 ? '#be123c' : '#475569'}; font-family: ui-monospace, SFMono-Regular, monospace;">${data.discount > 0 ? '-' : ''}${formatInr(data.discount)}</td>
                    </tr>
                    <tr>
                      <td style="color: #64748b;">GST Rate:</td>
                      <td style="text-align: right; font-weight: 600; color: #334155; font-family: ui-monospace, SFMono-Regular, monospace;">${data.gstRate}%</td>
                    </tr>
                    <tr>
                      <td style="color: #64748b;">GST Amount:</td>
                      <td style="text-align: right; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, monospace;">${formatInr(data.gstAmount)}</td>
                    </tr>
                    <tr style="border-top: 1.5px solid #94a3b8; border-bottom: 1px solid #cbd5e1;">
                      <td style="padding: 5px 0; font-weight: 800; font-size: ${isA5 ? '11.5px' : '13.5px'}; color: #0f172a;">Grand Total:</td>
                      <td style="padding: 5px 0; text-align: right; font-weight: 900; font-size: ${isA5 ? '11.5px' : '13.5px'}; color: #0f172a; font-family: ui-monospace, SFMono-Regular, monospace;">${formatInr(data.grandTotal)}</td>
                    </tr>
                    <tr>
                      <td style="padding-top: 4px; color: #15803d; font-weight: 700;">Amount Paid:</td>
                      <td style="padding-top: 4px; text-align: right; font-weight: 800; color: #15803d; font-family: ui-monospace, SFMono-Regular, monospace;">${formatInr(data.paidAmount)}</td>
                    </tr>
                    <tr>
                      <td style="font-weight: 800; color: ${data.balanceDue > 0 ? '#be123c' : '#15803d'};">Balance Due:</td>
                      <td style="text-align: right; font-weight: 900; font-size: ${isA5 ? '11px' : '13px'}; color: ${data.balanceDue > 0 ? '#be123c' : '#15803d'}; font-family: ui-monospace, SFMono-Regular, monospace;">${formatInr(data.balanceDue)}</td>
                    </tr>
                  </table>
                </div>
              </td>
            </tr>
          </table>

          <!-- 5. PAYMENT DETAILS FOOTER -->
          <table class="no-break" style="width: 100%; border-collapse: collapse; margin-top: ${isA5 ? '10px' : '14px'}; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <tr>
              <td style="vertical-align: top; padding: ${isA5 ? '8px 10px' : '10px 14px'};">
                <div style="font-size: ${isA5 ? '8.5px' : '9.5px'}; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 4px;">Payment Details</div>
                <table style="width: 100%; border-collapse: collapse;">
                  <tr>
                    ${
                      qrDataUrl && !data.isSettled
                        ? `<td style="width: ${isA5 ? '58px' : '72px'}; vertical-align: top; padding-right: 10px;">
                            <img src="${qrDataUrl}" alt="UPI QR" style="height: ${isA5 ? '52px' : '64px'}; width: ${isA5 ? '52px' : '64px'}; object-fit: contain; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px;" />
                          </td>`
                        : ''
                    }
                    <td style="vertical-align: top; font-size: ${isA5 ? '9px' : '10.5px'}; color: #334155; line-height: 1.5;">
                      <div><strong>UPI ID:</strong> <span style="font-family: ui-monospace, SFMono-Regular, monospace; color: #0f172a;">${escapeHtml(data.upiId || 'Not configured')}</span></div>
                      <div style="margin-top: 2px;"><strong>Bank Account Details:</strong> ${data.bankDetails ? `<span style="white-space: pre-line;">${escapeHtml(data.bankDetails)}</span>` : '<span style="color: #64748b;">Not configured</span>'}</div>
                      ${data.ifscCode ? `<div style="margin-top: 2px;"><strong>IFSC Code:</strong> <span style="font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 700; color: #0f172a;">${escapeHtml(data.ifscCode)}</span></div>` : ''}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- 6. SIGNATURES FOOTER (Customer Signature & Authorized Signatory) -->
          <table class="no-break" style="width: 100%; border-collapse: collapse; margin-top: ${isA5 ? '10px' : '14px'}; border: 1px solid #cbd5e1; border-radius: 6px; background: #ffffff;">
            <tr>
              <td style="vertical-align: bottom; width: 50%; padding: ${isA5 ? '10px 14px' : '12px 20px'}; text-align: center;">
                <div style="height: ${isA5 ? '30px' : '42px'};"></div>
                <div style="border-top: 1px solid #94a3b8; padding-top: 4px;">
                  <div style="font-size: ${isA5 ? '8.5px' : '9.5px'}; font-weight: 800; color: #0f172a; text-transform: uppercase;">Customer Signature</div>
                  <div style="font-size: ${isA5 ? '8px' : '9px'}; color: #64748b;">${escapeHtml(data.customerName)}</div>
                </div>
              </td>
              <td style="vertical-align: bottom; width: 50%; padding: ${isA5 ? '10px 14px' : '12px 20px'}; text-align: center;">
                <div style="height: ${isA5 ? '30px' : '42px'}; display: flex; align-items: flex-end; justify-content: center;">
                  ${
                    data.showSignature && data.signatureImage
                      ? `<img src="${escapeHtml(data.signatureImage)}" alt="Signature" style="max-height: ${isA5 ? '30px' : '40px'}; max-width: 100%; object-fit: contain;" />`
                      : `<div style="font-style: italic; font-weight: 700; color: #334155; font-size: ${isA5 ? '10px' : '12px'};">${escapeHtml(data.authorizedSignatory)}</div>`
                  }
                </div>
                <div style="border-top: 1px solid #94a3b8; padding-top: 4px;">
                  <div style="font-size: ${isA5 ? '8.5px' : '9.5px'}; font-weight: 800; color: #0f172a; text-transform: uppercase;">Authorized Signatory</div>
                  <div style="font-size: ${isA5 ? '8px' : '9px'}; color: #64748b;">For ${escapeHtml(data.studioName)}</div>
                </div>
              </td>
            </tr>
          </table>
        </div>
  `;

  const pageStyleCss = `
    @media print {
      @page {
        size: ${paperSize} portrait;
        margin: ${pageMargin};
      }
      #lensmaster-print-root * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  `;

  printDirectRootHtml(sheetHtml, pageStyleCss, `${data.invoiceTitle}-${data.invoiceNumber}`);
}

export interface PrintPaymentReceiptParams {
  payment: {
    id: string;
    receiptNumber?: string;
    bookingId: string;
    bookingNumber?: string;
    serviceTitle?: string;
    customerName: string;
    customerPhone?: string;
    amount: number;
    previousBalance?: number;
    remainingBalance?: number;
    orderTotalAmount?: number;
    paymentMethod?: string;
    transactionRef?: string;
    paymentDate?: string;
    notes?: string;
    collectedBy?: string;
    paymentType?: string;
  };
  booking?: any;
  customer?: any;
  studioProfile?: any;
  studioSettings?: any;
}

export function printPaymentReceiptDocument({
  payment,
  booking,
  customer,
  studioProfile,
  studioSettings,
}: PrintPaymentReceiptParams): void {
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

  const receiptNo =
    payment.receiptNumber ||
    `RCP-${(payment.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
  const bookingNo =
    payment.bookingNumber ||
    booking?.bookingNumber ||
    `ORD-${(payment.bookingId || booking?.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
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

  const methodRaw = (payment.paymentMethod || 'cash').toLowerCase();
  const methodLabel =
    methodRaw === 'upi'
      ? 'UPI'
      : methodRaw === 'bank_transfer'
      ? 'Bank Transfer'
      : methodRaw === 'card'
      ? 'Card'
      : methodRaw === 'other'
      ? 'Other'
      : 'Cash';

  const sheetHtml = `
    <div style="width: 100%; max-width: 720px; margin: 0 auto; background: #ffffff; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; font-size: 12px; line-height: 1.5; border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden;">
      <div style="padding: 20px 24px; border-bottom: 2px solid #0f172a; background: #f8fafc;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="vertical-align: top; width: 62%;">
              <table style="width: auto; border-collapse: collapse;">
                <tr>
                  <td style="vertical-align: top; padding-right: 12px;">
                    ${
                      studioLogo
                        ? `<img src="${escapeHtml(studioLogo)}" alt="Logo" style="height: 52px; width: 52px; object-fit: cover; border-radius: 8px; border: 1px solid #cbd5e1;" />`
                        : `<div style="height: 52px; width: 52px; border-radius: 8px; background: #0f172a; color: #ffffff; font-weight: 800; font-size: 20px; text-align: center; line-height: 52px;">${escapeHtml(studioName.charAt(0).toUpperCase())}</div>`
                    }
                  </td>
                  <td style="vertical-align: top;">
                    <h1 style="margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; text-transform: uppercase;">${escapeHtml(studioName)}</h1>
                    ${studioAddress ? `<div style="font-size: 10.5px; color: #475569; margin-top: 2px;">${escapeHtml(studioAddress)}</div>` : ''}
                    ${
                      studioMobile || studioEmail
                        ? `<div style="font-size: 10.5px; color: #475569; margin-top: 2px;">${studioMobile ? `Ph: <strong>${escapeHtml(studioMobile)}</strong>` : ''}${studioMobile && studioEmail ? ' | ' : ''}${studioEmail ? `Email: ${escapeHtml(studioEmail)}` : ''}</div>`
                        : ''
                    }
                    ${gstin ? `<div style="font-size: 10px; font-weight: 700; color: #334155; margin-top: 2px;">GSTIN: ${escapeHtml(gstin)}</div>` : ''}
                  </td>
                </tr>
              </table>
            </td>
            <td style="vertical-align: top; text-align: right; width: 38%;">
              <div style="font-size: 17px; font-weight: 900; color: #059669; letter-spacing: 0.6px;">PAYMENT RECEIPT</div>
              <div style="margin-top: 4px; font-size: 11px; color: #475569;">
                <div>Receipt No: <strong style="color: #0f172a; font-family: ui-monospace, monospace;">${escapeHtml(receiptNo)}</strong></div>
                <div>Date: <strong style="color: #0f172a;">${escapeHtml(payment.paymentDate || '')}</strong></div>
              </div>
            </td>
          </tr>
        </table>
      </div>

      <div style="padding: 20px 24px;">
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc;">
          <tr>
            <td style="width: 52%; padding: 12px 14px; vertical-align: top; border-right: 1px solid #e2e8f0;">
              <div style="font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Received From (Customer)</div>
              <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 3px;">${escapeHtml(payment.customerName)}</div>
              ${customerPhone ? `<div style="font-size: 11px; color: #334155; margin-top: 2px;">Mobile: <strong>${escapeHtml(customerPhone)}</strong></div>` : ''}
              ${customerEmail ? `<div style="font-size: 11px; color: #334155;">Email: ${escapeHtml(customerEmail)}</div>` : ''}
              ${customerAddress ? `<div style="font-size: 10.5px; color: #475569; margin-top: 2px;">${escapeHtml(customerAddress)}</div>` : ''}
            </td>
            <td style="width: 48%; padding: 12px 14px; vertical-align: top;">
              <div style="font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Order &amp; Payment Info</div>
              <table style="width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 11px;">
                <tr>
                  <td style="padding: 2px 0; color: #64748b;">Booking / Order No:</td>
                  <td style="padding: 2px 0; text-align: right; font-weight: 800; font-family: ui-monospace, monospace; color: #0f172a;">${escapeHtml(bookingNo)}</td>
                </tr>
                <tr>
                  <td style="padding: 2px 0; color: #64748b;">Service:</td>
                  <td style="padding: 2px 0; text-align: right; font-weight: 600; color: #0f172a;">${escapeHtml(serviceTitle)}</td>
                </tr>
                <tr>
                  <td style="padding: 2px 0; color: #64748b;">Payment Method:</td>
                  <td style="padding: 2px 0; text-align: right; font-weight: 700; color: #0f172a;">${escapeHtml(methodLabel)}</td>
                </tr>
                ${
                  payment.transactionRef
                    ? `<tr>
                        <td style="padding: 2px 0; color: #64748b;">Transaction / UTR:</td>
                        <td style="padding: 2px 0; text-align: right; font-weight: 700; font-family: ui-monospace, monospace; color: #0f172a;">${escapeHtml(payment.transactionRef)}</td>
                      </tr>`
                    : ''
                }
                ${
                  payment.collectedBy
                    ? `<tr>
                        <td style="padding: 2px 0; color: #64748b;">Collected By:</td>
                        <td style="padding: 2px 0; text-align: right; font-weight: 600; color: #334155;">${escapeHtml(payment.collectedBy)}</td>
                      </tr>`
                    : ''
                }
              </table>
            </td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-top: 16px; border: 1px solid #cbd5e1;">
          <thead>
            <tr style="background: #0f172a; color: #ffffff;">
              <th style="padding: 9px 12px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px;">Payment Summary</th>
              <th style="padding: 9px 12px; text-align: right; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px;">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            ${
              orderTotal > 0
                ? `<tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 9px 12px; color: #475569;">Total Order Amount</td>
                    <td style="padding: 9px 12px; text-align: right; font-weight: 600; font-family: ui-monospace, monospace;">${formatInr(orderTotal)}</td>
                  </tr>`
                : ''
            }
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 9px 12px; color: #475569;">Previous Balance</td>
              <td style="padding: 9px 12px; text-align: right; font-weight: 700; font-family: ui-monospace, monospace;">${formatInr(previousBalance)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #bbf7d0; background: #ecfdf5;">
              <td style="padding: 11px 12px; font-weight: 800; font-size: 13px; color: #065f46;">Amount Received (${escapeHtml(methodLabel)})</td>
              <td style="padding: 11px 12px; text-align: right; font-weight: 900; font-size: 15px; color: #047857; font-family: ui-monospace, monospace;">${formatInr(amountReceived)}</td>
            </tr>
            <tr style="background: #f8fafc;">
              <td style="padding: 10px 12px; font-weight: 800; color: ${remainingBalance > 0 ? '#be123c' : '#047857'};">Remaining Balance</td>
              <td style="padding: 10px 12px; text-align: right; font-weight: 900; font-size: 13px; color: ${remainingBalance > 0 ? '#be123c' : '#047857'}; font-family: ui-monospace, monospace;">${formatInr(remainingBalance)}</td>
            </tr>
          </tbody>
        </table>

        ${
          payment.notes
            ? `<div style="margin-top: 12px; padding: 9px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 11px; color: #334155;">
                <strong>Notes:</strong> ${escapeHtml(payment.notes)}
              </div>`
            : ''
        }

        <table style="width: 100%; border-collapse: collapse; margin-top: 22px; padding-top: 12px;">
          <tr>
            <td style="width: 58%; vertical-align: bottom; padding-right: 16px;">
              <div style="font-size: 11px; font-weight: 600; color: #0f172a;">${escapeHtml(thankYouMessage)}</div>
              <div style="font-size: 9.5px; color: #64748b; margin-top: 3px;">This is a computer-generated payment receipt.</div>
            </td>
            <td style="width: 42%; text-align: center; vertical-align: bottom;">
              <div style="height: 36px; display: flex; align-items: flex-end; justify-content: center;">
                ${
                  signatureImage
                    ? `<img src="${escapeHtml(signatureImage)}" alt="Signature" style="max-height: 34px; max-width: 100%; object-fit: contain;" />`
                    : `<span style="font-style: italic; font-weight: 700; color: #334155; font-size: 11px;">${escapeHtml(authorizedSignatory)}</span>`
                }
              </div>
              <div style="border-top: 1px solid #94a3b8; padding-top: 4px;">
                <div style="font-size: 9.5px; font-weight: 800; color: #0f172a; text-transform: uppercase;">Authorized Signatory</div>
                <div style="font-size: 8.5px; color: #64748b;">For ${escapeHtml(studioName)}</div>
              </div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  `;

  const pageStyleCss = `
    @media print {
      @page {
        size: A4 portrait;
        margin: 12mm;
      }
      #lensmaster-print-root * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  `;

  printDirectRootHtml(sheetHtml, pageStyleCss, `Receipt-${receiptNo}`);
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


