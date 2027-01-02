import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  Share2,
  Sparkles,
  Link2,
  AlertTriangle,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import { dbPublicCatalog } from '../services/dbService';
import {
  buildPublicInquiryUrl,
  buildWhatsAppChatUrl,
  TRACKABLE_SOURCES,
  TrackableSource,
} from '../utils/inquiryUtils';
import {
  generatePrintableQrPosterPng,
  generateStyledQrSvg,
  InquiryQrStyle,
  QR_STYLE_PRESETS,
  renderStyledQrPngDataUrl,
  triggerFileDownload,
} from '../utils/inquiryQrUtils';

interface QrInquirySharePanelProps {
  studioId: string;
  studioName: string;
  studioPhone?: string;
  studioAddress?: string;
  studioTagline?: string;
  lastSyncedAt?: string | null;
  syncing?: boolean;
  onSyncCatalog: () => Promise<void>;
  onToast?: (msg: string) => void;
}

const QR_STYLE_KEYS: InquiryQrStyle[] = ['dots', 'classic', 'sea_blue', 'royal_gold'];

export default function QrInquirySharePanel({
  studioId,
  studioName,
  studioPhone,
  studioAddress,
  studioTagline,
  lastSyncedAt,
  syncing = false,
  onSyncCatalog,
  onToast,
}: QrInquirySharePanelProps) {
  const [selectedStyle, setSelectedStyle] = useState<InquiryQrStyle>('classic');
  const [selectedSource, setSelectedSource] = useState<TrackableSource>('qr');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  const detectedOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://lensmaster.studio';
  const isPrivateDevOrigin = /^https?:\/\/ais-dev-/i.test(detectedOrigin);
  const suggestedSharedOrigin = isPrivateDevOrigin
    ? detectedOrigin.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-')
    : detectedOrigin;

  const [customOrigin, setCustomOrigin] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem('lensmaster_public_qr_origin') || '';
    } catch {
      return '';
    }
  });
  const [originDraft, setOriginDraft] = useState<string>(customOrigin);

  const origin = (customOrigin.trim() || detectedOrigin).replace(/\/+$/, '');
  const activeUrl = useMemo(
    () => buildPublicInquiryUrl(origin, studioId, selectedSource),
    [origin, studioId, selectedSource]
  );
  const permanentBaseUrl = useMemo(() => buildPublicInquiryUrl(origin, studioId), [origin, studioId]);

  const [catalogStatus, setCatalogStatus] = useState<'checking' | 'published' | 'missing' | 'error'>('checking');
  const [publishedMeta, setPublishedMeta] = useState<{
    studioName: string;
    servicesCount: number;
    packagesCount: number;
    updatedAt?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!studioId || studioId === 'admin') {
      setCatalogStatus('missing');
      return;
    }
    let active = true;
    setCatalogStatus('checking');
    dbPublicCatalog
      .getPublic(studioId)
      .then((data) => {
        if (!active) return;
        if (data) {
          setCatalogStatus('published');
          setPublishedMeta({
            studioName: data.studioName,
            servicesCount: (data.services || []).length,
            packagesCount: (data.packages || []).length,
            updatedAt: data.updatedAt,
          });
        } else {
          setCatalogStatus('missing');
          setPublishedMeta(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setCatalogStatus('error');
      });
    return () => {
      active = false;
    };
  }, [studioId, lastSyncedAt]);

  const saveCustomOrigin = (raw: string) => {
    const cleaned = raw.trim().replace(/\/+$/, '');
    if (cleaned && !/^https?:\/\/.+/i.test(cleaned)) {
      notify('Enter a valid URL starting with https://');
      return;
    }
    setCustomOrigin(cleaned);
    setOriginDraft(cleaned);
    try {
      if (cleaned) {
        window.localStorage.setItem('lensmaster_public_qr_origin', cleaned);
      } else {
        window.localStorage.removeItem('lensmaster_public_qr_origin');
      }
    } catch {
      // ignore storage errors
    }
    notify(cleaned ? 'QR public link updated!' : 'Reset QR link to current URL');
  };

  const qrSvgDataUrl = useMemo(() => {
    try {
      const svg = generateStyledQrSvg(activeUrl, selectedStyle, 360);
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch {
      return '';
    }
  }, [activeUrl, selectedStyle]);

  const activeSourceMeta = TRACKABLE_SOURCES.find((s) => s.id === selectedSource) || TRACKABLE_SOURCES[0];

  const notify = (msg: string) => {
    if (onToast) onToast(msg);
  };

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      notify('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleDownloadQr = async () => {
    setDownloadingQr(true);
    try {
      const png = await renderStyledQrPngDataUrl(activeUrl, selectedStyle, 1024);
      const slug = studioName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'studio';
      triggerFileDownload(png, `${slug}-inquiry-qr-${selectedSource}-${selectedStyle}.png`);
      notify('QR code PNG downloaded');
    } catch (err: any) {
      notify(`Failed to export QR code: ${err?.message || err}`);
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      const poster = await generatePrintableQrPosterPng({
        url: activeUrl,
        style: selectedStyle,
        studioName: studioName || 'Lens Master Studio',
        tagline: studioTagline || 'Photography • Cinematography • Printing & Gifts',
        phone: studioPhone,
        address: studioAddress,
        sourceLabel: activeSourceMeta.label,
      });
      const slug = studioName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'studio';
      triggerFileDownload(poster, `${slug}-inquiry-poster-${selectedSource}.png`);
      notify('Printable QR poster downloaded');
    } catch (err: any) {
      notify(`Failed to generate poster: ${err?.message || err}`);
    } finally {
      setDownloadingPoster(false);
    }
  };

  const handleShareWhatsApp = (urlToShare: string, sourceLabel?: string) => {
    const message = `📸 *${studioName || 'Lens Master Studio'}*\n\nPlan your wedding, event shoot, or printing order with us!\nExplore our latest packages and send your requirements here:\n${urlToShare}\n\n${sourceLabel ? `_(Link: ${sourceLabel})_` : ''}`;
    const waLink = buildWhatsAppChatUrl('', message);
    window.open(waLink, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Live Public Page Sync Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <QrCode className="h-4 w-4 text-blue-600 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">Permanent Studio Inquiry Link</h3>
              {catalogStatus === 'published' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3 w-3" /> Live &amp; Ready
                </span>
              )}
              {catalogStatus === 'missing' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  <AlertTriangle className="h-3 w-3" /> Not Synced Yet
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-slate-600 break-all">{permanentBaseUrl}</p>
            <p className="text-[11px] text-slate-500">
              {catalogStatus === 'published' && publishedMeta
                ? `Live: ${publishedMeta.studioName} · ${publishedMeta.servicesCount} services, ${publishedMeta.packagesCount} packages${
                    publishedMeta.updatedAt
                      ? ` · Updated ${new Date(publishedMeta.updatedAt).toLocaleString('en-IN')}`
                      : ''
                  }`
                : catalogStatus === 'missing'
                ? 'Click "Sync Catalog" once so customers can open the inquiry form without login.'
                : catalogStatus === 'error'
                ? 'Could not verify public catalog status. Click "Sync Catalog" to republish.'
                : 'Checking public catalog status...'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onSyncCatalog}
              disabled={syncing}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-60 transition cursor-pointer ${
                catalogStatus === 'missing' || catalogStatus === 'error'
                  ? 'bg-[#087BFF] hover:bg-[#0663D1] text-white'
                  : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Catalog'}
            </button>
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white transition"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Public Page
            </a>
          </div>
        </div>

        {/* Public Base URL Warning / Override (critical when QR is generated inside private ais-dev- preview!) */}
        {(isPrivateDevOrigin || customOrigin) && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-900">
              <Globe className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold">
                  {isPrivateDevOrigin && !customOrigin
                    ? 'Private Preview URL detected — customers need your Public URL'
                    : 'Custom Public QR URL active'}
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                  {isPrivateDevOrigin && !customOrigin
                    ? 'Opening this QR on another phone while pointing to an ais-dev- URL will ask for login. Use your published app link (or ais-pre- shared URL) below so any customer can scan & submit.'
                    : 'Your QR codes and share links currently point to the custom public domain below.'}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={originDraft}
                onChange={(e) => setOriginDraft(e.target.value)}
                placeholder="https://your-published-app-url.com"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-amber-300 text-xs text-slate-900 focus:outline-none focus:border-[#087BFF]"
              />
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {isPrivateDevOrigin && suggestedSharedOrigin !== origin && (
                  <button
                    type="button"
                    onClick={() => saveCustomOrigin(suggestedSharedOrigin)}
                    className="px-3 py-2 rounded-lg bg-[#087BFF] hover:bg-[#0663D1] text-white text-[11px] font-semibold cursor-pointer transition"
                  >
                    Use Shared URL
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => saveCustomOrigin(originDraft)}
                  className="px-3 py-2 rounded-lg bg-[#071B3A] hover:bg-[#0B2450] text-white text-[11px] font-semibold cursor-pointer transition"
                >
                  Apply
                </button>
                {customOrigin && (
                  <button
                    type="button"
                    onClick={() => saveCustomOrigin('')}
                    className="px-2.5 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-semibold cursor-pointer hover:bg-amber-100 transition"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Two-Column QR Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live QR Preview & Actions */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col items-center text-center">
          <div className="w-full flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Live QR Preview</span>
            <span
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 bg-slate-50"
            >
              Source: {activeSourceMeta.label}
            </span>
          </div>

          <div
            className="p-4 rounded-2xl border-2 border-slate-200 bg-white shadow-xs w-full max-w-[280px] aspect-square flex items-center justify-center"
            style={{ backgroundColor: QR_STYLE_PRESETS[selectedStyle].bg }}
          >
            {qrSvgDataUrl ? (
              <img
                src={qrSvgDataUrl}
                alt={`Inquiry QR code (${selectedStyle})`}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-xs text-slate-400">QR unavailable</div>
            )}
          </div>

          <p className="mt-4 text-sm font-bold text-slate-900">{studioName || 'Lens Master Studio'}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Scan with Phone Camera, Google Lens, or Paytm
          </p>

          <div className="grid grid-cols-2 gap-2.5 w-full mt-5">
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={downloadingQr}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingQr ? 'Saving...' : 'Download QR'}
            </button>

            <button
              type="button"
              onClick={handleDownloadPoster}
              disabled={downloadingPoster}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-60 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {downloadingPoster ? 'Building...' : 'QR Poster'}
            </button>

            <button
              type="button"
              onClick={() => handleCopy(activeUrl, 'active', `${activeSourceMeta.label} link`)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              {copiedKey === 'active' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'active' ? 'Copied' : 'Copy Link'}
            </button>

            <button
              type="button"
              onClick={() => handleShareWhatsApp(activeUrl, activeSourceMeta.label)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              WhatsApp
            </button>
          </div>
        </div>

        {/* Right: Style Selector & Trackable Source Links */}
        <div className="lg:col-span-7 space-y-6">
          {/* QR Style Selector */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <h4 className="text-sm font-bold text-slate-900">QR Code Style</h4>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {QR_STYLE_KEYS.map((key) => {
                const preset = QR_STYLE_PRESETS[key];
                const isActive = selectedStyle === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedStyle(key)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      isActive
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span
                        className="h-5 w-5 rounded-md border border-slate-200 shrink-0"
                        style={{ backgroundColor: preset.fg }}
                      />
                      <span
                        className="h-5 w-5 rounded-md border border-slate-200 shrink-0"
                        style={{ backgroundColor: preset.finderInner }}
                      />
                    </div>
                    <p className="text-xs font-bold text-slate-900">{preset.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trackable Source Links Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-blue-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Trackable Inquiry Links</h4>
                  <p className="text-[11px] text-slate-500">
                    Each link automatically tags incoming leads with its source for analytics.
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {TRACKABLE_SOURCES.map((src) => {
                const srcUrl = buildPublicInquiryUrl(origin, studioId, src.id);
                const isSelected = selectedSource === src.id;
                const isCopied = copiedKey === src.id;
                return (
                  <div
                    key={src.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                      isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: src.color }}
                        />
                        <span className="text-xs font-bold text-slate-900">{src.label}</span>
                        {isSelected && (
                          <span className="text-[10px] font-semibold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                            Active QR
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{src.description}</p>
                      <p className="text-[11px] font-mono text-slate-600 truncate">{srcUrl}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedSource(src.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Use QR
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(srcUrl, src.id, `${src.label} link`)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                        title={`Copy ${src.label} link`}
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareWhatsApp(srcUrl, src.label)}
                        className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition cursor-pointer"
                        title={`Share ${src.label} link on WhatsApp`}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
