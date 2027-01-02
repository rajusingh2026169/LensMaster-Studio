import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  Heart,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  Scale,
  Send,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { InquiryAttachment, PublicCatalogPackage, PublicStudioCatalog } from '../types';
import { dbPublicCatalog, dbPublicInquiries } from '../services/dbService';
import {
  buildSubmissionFingerprint,
  buildWhatsAppChatUrl,
  cleanPhoneDigits,
  DYNAMIC_SERVICE_CATEGORIES,
  getSourceLabel,
  matchPackagesToCategory,
  matchServicesToCategory,
  validateMobileNumber,
} from '../utils/inquiryUtils';

interface PublicInquiryPageProps {
  studioId: string;
  source?: string;
}

const CONTACT_TIME_OPTIONS = [
  'Anytime',
  'Morning (9 AM – 12 PM)',
  'Afternoon (12 PM – 4 PM)',
  'Evening (4 PM – 8 PM)',
  'Late Evening (8 PM – 10 PM)',
];

async function compressReferenceImage(file: File): Promise<InquiryAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (JPG, PNG, WEBP) are allowed as references.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Each image must be smaller than 8 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image on this device.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 200000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 215000) {
          reject(new Error('Image is too complex to attach. Try a smaller photo.'));
          return;
        }
        const approxKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
        resolve({
          id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: file.name.slice(0, 100),
          url: dataUrl,
          type: 'image/jpeg',
          size: `${approxKb} KB`,
          uploadedAt: new Date().toISOString(),
        });
      };
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

export default function PublicInquiryPage({ studioId, source = 'direct' }: PublicInquiryPageProps) {
  const [catalog, setCatalog] = useState<PublicStudioCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Category & Package Selection State
  const [selectedCategory, setSelectedCategory] = useState<string>(DYNAMIC_SERVICE_CATEGORIES[0].label);
  const [selectedPackage, setSelectedPackage] = useState<PublicCatalogPackage | null>(null);
  const [isCustomRequirement, setIsCustomRequirement] = useState(false);
  const [detailPackage, setDetailPackage] = useState<PublicCatalogPackage | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [venue, setVenue] = useState('');
  const [budget, setBudget] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState<'call' | 'whatsapp' | 'email' | 'any'>('whatsapp');
  const [preferredContactTime, setPreferredContactTime] = useState(CONTACT_TIME_OPTIONS[0]);
  const [attachments, setAttachments] = useState<InquiryAttachment[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Submission State
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    inquiryNumber: string;
    submittedAt: string;
    summaryName: string;
    summaryCategory: string;
    summaryPackage?: string;
    summaryDate?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await dbPublicCatalog.getPublic(studioId);
        if (!active) return;
        setCatalog(data);
        if (!data) {
          setLoadError(
            'This studio inquiry page is not published yet. Please ask the studio owner to open Enquiry → QR Code & Links and click Sync Catalog.'
          );
        }
      } catch (err: any) {
        if (!active) return;
        console.error('Public inquiry catalog load error:', err);
        setLoadError(
          err?.message || 'Unable to load studio details right now. Please check your internet connection and tap Retry.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, [studioId, retryTick]);

  const matchingPackages = useMemo(() => {
    if (!catalog) return [];
    return matchPackagesToCategory(selectedCategory, catalog.packages || []);
  }, [catalog, selectedCategory]);

  const matchingServices = useMemo(() => {
    if (!catalog) return [];
    return matchServicesToCategory(selectedCategory, catalog.services || []);
  }, [catalog, selectedCategory]);

  const comparePackages = useMemo(() => {
    if (!catalog) return [];
    return (catalog.packages || []).filter((p) => compareIds.includes(p.id));
  }, [catalog, compareIds]);

  const handleSelectCategory = (label: string) => {
    setSelectedCategory(label);
    if (label === 'Custom Requirements') {
      setIsCustomRequirement(true);
      setSelectedPackage(null);
    } else {
      setIsCustomRequirement(false);
    }
  };

  const handleSelectPackage = (pkg: PublicCatalogPackage) => {
    setSelectedPackage(pkg);
    setIsCustomRequirement(false);
    const netPrice = Math.max(0, Number(pkg.packagePrice || 0) - Number(pkg.discount || 0));
    if (!budget && netPrice > 0) {
      setBudget(String(netPrice));
    }
    const pkgServices = (pkg.includedServices || []).map((s) => s.serviceName).filter(Boolean);
    setSelectedServices((prev) => Array.from(new Set([...prev, ...pkgServices])));
    const formEl = document.getElementById('public-inquiry-form-section');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleCompare = (pkgId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(pkgId)) return prev.filter((id) => id !== pkgId);
      if (prev.length >= 3) return prev;
      return [...prev, pkgId];
    });
  };

  const toggleServiceChoice = (srvName: string) => {
    setSelectedServices((prev) =>
      prev.includes(srvName) ? prev.filter((item) => item !== srvName) : [...prev, srvName]
    );
  };

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFormError(null);

    const remainingSlots = 3 - attachments.length;
    if (remainingSlots <= 0) {
      setFormError('You can attach up to 3 reference images.');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    try {
      const selected: File[] = Array.from(files as FileList).slice(0, remainingSlots);
      const processed: InquiryAttachment[] = [];
      for (const file of selected) {
        const att = await compressReferenceImage(file);
        processed.push(att);
      }
      setAttachments((prev) => [...prev, ...processed].slice(0, 3));
    } catch (err: any) {
      setFormError(err?.message || 'Could not attach image.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const cleanName = customerName.trim();
    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    const mobileCheck = validateMobileNumber(mobileNumber);
    if (!mobileCheck.valid) {
      setFormError(mobileCheck.error || 'Please enter a valid mobile number.');
      return;
    }
    const effectiveWa = sameAsMobile ? mobileNumber.trim() : whatsappNumber.trim();
    if (!sameAsMobile && effectiveWa) {
      const waCheck = validateMobileNumber(effectiveWa);
      if (!waCheck.valid) {
        setFormError('Please enter a valid WhatsApp number or toggle "Same as mobile".');
        return;
      }
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address or leave it empty.');
      return;
    }

    // Duplicate click / repeat submit protection (5-minute window per browser)
    const fingerprint = buildSubmissionFingerprint(studioId, mobileNumber, selectedCategory, eventDate);
    try {
      const lastRaw = localStorage.getItem('lensmaster_last_inquiry_guard');
      if (lastRaw) {
        const last = JSON.parse(lastRaw);
        if (last.fingerprint === fingerprint && Date.now() - Number(last.timestamp || 0) < 5 * 60 * 1000) {
          setFormError(`You just submitted this inquiry (${last.inquiryNumber || 'recent'}). Please wait a few minutes before submitting again.`);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    const clientToken = `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const parsedBudget = budget.trim() ? Number(budget) : undefined;
    const pkgNetPrice = selectedPackage
      ? Math.max(0, Number(selectedPackage.packagePrice || 0) - Number(selectedPackage.discount || 0))
      : undefined;

    setSubmitting(true);
    try {
      const result = await dbPublicInquiries.submit(studioId, {
        customerName: cleanName,
        mobileNumber: mobileNumber.trim(),
        whatsappNumber: effectiveWa || undefined,
        email: email.trim() || undefined,
        eventCategory: selectedCategory,
        eventType: selectedCategory,
        eventDate: eventDate.trim(),
        eventTime: eventTime.trim() || undefined,
        venue: venue.trim() || undefined,
        source: source || 'direct',
        sourceDetail: getSourceLabel(source),
        budget: parsedBudget !== undefined && Number.isFinite(parsedBudget) ? parsedBudget : undefined,
        notes: notes.trim() || undefined,
        interestedServices: selectedServices,
        selectedPackageId: selectedPackage?.id,
        selectedPackageName: selectedPackage?.packageName,
        selectedPackagePrice: pkgNetPrice,
        selectedPackageDeliverables: selectedPackage?.includedServices?.map((s) =>
          s.quantity > 1 ? `${s.quantity}x ${s.serviceName}` : s.serviceName
        ),
        customRequirement: isCustomRequirement || (!selectedPackage && selectedCategory === 'Custom Requirements'),
        preferredContactMethod,
        preferredContactTime,
        attachments,
        clientSubmissionToken: clientToken,
      });

      try {
        localStorage.setItem(
          'lensmaster_last_inquiry_guard',
          JSON.stringify({ fingerprint, timestamp: Date.now(), inquiryNumber: result.inquiryNumber })
        );
      } catch {
        // ignore storage errors
      }

      setConfirmation({
        ...result,
        summaryName: cleanName,
        summaryCategory: selectedCategory,
        summaryPackage: selectedPackage?.packageName,
        summaryDate: eventDate || undefined,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setFormError(err?.message || 'Could not submit your inquiry. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetFormForAnother = () => {
    setConfirmation(null);
    setCustomerName('');
    setMobileNumber('');
    setWhatsappNumber('');
    setEmail('');
    setEventDate('');
    setEventTime('');
    setVenue('');
    setBudget('');
    setSelectedServices([]);
    setNotes('');
    setAttachments([]);
    setSelectedPackage(null);
    setFormError(null);
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-9 w-9 animate-spin text-slate-900 mb-3" />
        <p className="text-sm font-medium text-slate-600">Loading studio packages &amp; inquiry form...</p>
      </div>
    );
  }

  // Missing / unpublished catalog
  if (!catalog || loadError) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-xs">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Inquiry Page Unavailable</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {loadError || 'We could not find this studio inquiry page.'}
          </p>
          <p className="text-xs text-slate-400">
            Studio owners can publish this page from <strong>Enquiry → QR Code &amp; Links → Sync Catalog</strong>.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#071B3A] hover:bg-[#0B2450] text-white text-xs font-semibold transition cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  const studioPhoneClean = cleanPhoneDigits(catalog.whatsapp || catalog.phone || '');

  // Confirmation Screen
  if (confirmation) {
    const waText = `Hello ${catalog.studioName}, I just submitted an inquiry.\nInquiry ID: ${confirmation.inquiryNumber}\nName: ${confirmation.summaryName}\nCategory: ${confirmation.summaryCategory}${confirmation.summaryPackage ? `\nPackage: ${confirmation.summaryPackage}` : ''}${confirmation.summaryDate ? `\nEvent Date: ${confirmation.summaryDate}` : ''}`;

    return (
      <div className="min-h-screen bg-[#F5F8FC] py-10 px-4 sm:px-6 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-slate-900 px-6 py-8 text-center text-white">
            <div className="h-14 w-14 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-400" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Inquiry Submitted!</h1>
            <p className="text-sm text-slate-300 mt-1.5">
              Thank you, {confirmation.summaryName}. {catalog.studioName} has received your request.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Inquiry Reference</span>
                <span className="font-mono font-bold text-slate-900">{confirmation.inquiryNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Service Category</span>
                <span className="font-semibold text-slate-800">{confirmation.summaryCategory}</span>
              </div>
              {confirmation.summaryPackage && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Selected Package</span>
                  <span className="font-semibold text-slate-800">{confirmation.summaryPackage}</span>
                </div>
              )}
              {confirmation.summaryDate && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Preferred Event Date</span>
                  <span className="font-semibold text-slate-800">{confirmation.summaryDate}</span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-500 text-center leading-relaxed">
              Our team will review your requirements and contact you shortly with availability and a customized quote. No booking is confirmed until you approve.
            </p>

            <div className="space-y-2.5 pt-1">
              {studioPhoneClean.length >= 10 && (
                <a
                  href={buildWhatsAppChatUrl(studioPhoneClean, waText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
                >
                  <MessageSquare className="h-4 w-4" /> Message Studio on WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={resetFormForAnother}
                className="w-full py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Submit Another Inquiry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-slate-900 pb-20">
      {/* Editorial Studio Header */}
      <header className="bg-slate-900 text-white relative overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white/10 border border-white/20 overflow-hidden shrink-0 flex items-center justify-center">
                {catalog.logoUrl ? (
                  <img
                    src={catalog.logoUrl}
                    alt={catalog.studioName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-8 w-8 text-amber-300" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {catalog.studioName}
                </h1>
                <p className="text-sm text-slate-300 mt-1">
                  {catalog.tagline || 'Photography, Cinematography & Custom Printing Studio'}
                </p>
                {catalog.address && (
                  <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{catalog.address}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {catalog.phone && (
                <a
                  href={`tel:${cleanPhoneDigits(catalog.phone)}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold transition"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Studio
                </a>
              )}
              {studioPhoneClean.length >= 10 && (
                <a
                  href={buildWhatsAppChatUrl(studioPhoneClean, `Hi ${catalog.studioName}, I would like to enquire about your services.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold transition"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-amber-300" /> Wedding &amp; Event Photography
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Printer className="h-3.5 w-3.5 text-sky-300" /> Albums, Printing &amp; Gifts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" /> Instant Quote Request
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 -mt-4 space-y-8 relative z-10">
        {/* 1. Service Category Picker */}
        <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Step 1</p>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                What are you looking for?
              </h2>
            </div>
            <p className="text-xs text-slate-500">Choose a category to view matching packages</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {DYNAMIC_SERVICE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.label;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.label)}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <span className="text-xs sm:text-[13px] font-semibold leading-snug">{cat.label}</span>
                  {active && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Dynamic Studio Packages */}
        <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Step 2</p>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                {selectedCategory === 'Custom Requirements'
                  ? 'Custom Requirement Selected'
                  : 'Select a Studio Package (Optional)'}
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {compareIds.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setShowCompareModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Scale className="h-3.5 w-3.5" /> Compare ({compareIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedPackage(null);
                  setIsCustomRequirement(false);
                  document.getElementById('public-inquiry-form-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
              >
                Skip Package <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {selectedCategory === 'Custom Requirements' ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
              <Sparkles className="h-7 w-7 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-slate-900">Tell us your exact vision</p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Describe your shoot, album, printing, or gift requirements in the form below and we will create a custom quote just for you.
              </p>
            </div>
          ) : matchingPackages.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No packages are listed yet. You can still submit your requirements using the form below!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {matchingPackages.map((pkg) => {
                const isSelected = selectedPackage?.id === pkg.id;
                const isComparing = compareIds.includes(pkg.id);
                const finalPrice = Math.max(0, Number(pkg.packagePrice || 0) - Number(pkg.discount || 0));

                return (
                  <div
                    key={pkg.id}
                    className={`rounded-2xl border flex flex-col overflow-hidden transition ${
                      isSelected
                        ? 'border-slate-900 ring-2 ring-slate-900/10 bg-slate-50/60'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    {pkg.coverPhoto && (
                      <div className="h-36 w-full overflow-hidden bg-slate-100">
                        <img
                          src={pkg.coverPhoto}
                          alt={pkg.packageName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-4 sm:p-5 flex flex-col flex-1 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-bold text-slate-900 leading-snug">
                            {pkg.packageName}
                          </h3>
                          {isSelected && (
                            <span className="shrink-0 h-6 w-6 rounded-full bg-slate-900 text-white flex items-center justify-center">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                            ₹{finalPrice.toLocaleString('en-IN')}
                          </span>
                          {pkg.discount > 0 && (
                            <span className="text-xs text-slate-400 line-through tabular-nums">
                              ₹{Number(pkg.packagePrice).toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      </div>

                      {pkg.description && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {pkg.description}
                        </p>
                      )}

                      {pkg.includedServices && pkg.includedServices.length > 0 && (
                        <ul className="space-y-1 text-xs text-slate-700 pt-1">
                          {pkg.includedServices.slice(0, 4).map((srv, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>
                                {srv.quantity > 1 ? `${srv.quantity}× ` : ''}
                                {srv.serviceName}
                              </span>
                            </li>
                          ))}
                          {pkg.includedServices.length > 4 && (
                            <li className="text-[11px] font-medium text-slate-400 pl-5">
                              +{pkg.includedServices.length - 4} more included
                            </li>
                          )}
                        </ul>
                      )}

                      <div className="mt-auto pt-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectPackage(pkg)}
                            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'Select Package'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailPackage(pkg)}
                            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                            title="View full package details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isComparing}
                            onChange={() => handleToggleCompare(pkg.id)}
                            disabled={!isComparing && compareIds.length >= 3}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          Compare this package
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Customer Inquiry Form */}
        <section
          id="public-inquiry-form-section"
          className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-8"
        >
          <div className="mb-6">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Step 3</p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">Send Your Inquiry</h2>
            <p className="text-xs text-slate-500 mt-1">
              Share your event details and we will respond quickly with pricing and date availability.
            </p>
          </div>

          {selectedPackage && (
            <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Selected Package</p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {selectedPackage.packageName} — ₹
                  {Math.max(0, Number(selectedPackage.packagePrice || 0) - Number(selectedPackage.discount || 0)).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPackage(null)}
                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                aria-label="Remove selected package"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {formError && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">WhatsApp Number</label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sameAsMobile}
                      onChange={(e) => setSameAsMobile(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                    Same as mobile
                  </label>
                </div>
                <input
                  type="tel"
                  disabled={sameAsMobile}
                  value={sameAsMobile ? mobileNumber : whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="WhatsApp number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Event / Shoot Category *</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => handleSelectCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                >
                  {DYNAMIC_SERVICE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.label}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Event Date</label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Event Location / Venue</label>
                <input
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="City, hall, or address"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Estimated Budget (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Preferred Contact Method</label>
                <select
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                >
                  <option value="whatsapp">WhatsApp Message</option>
                  <option value="call">Phone Call</option>
                  <option value="email">Email</option>
                  <option value="any">Any Method</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Preferred Contact Time</label>
                <select
                  value={preferredContactTime}
                  onChange={(e) => setPreferredContactTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
                >
                  {CONTACT_TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Services Checkboxes */}
            {matchingServices.length > 0 && (
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Required Services (Optional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {matchingServices.map((srv) => {
                    const checked = selectedServices.includes(srv.name);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleServiceChoice(srv.name)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer inline-flex items-center gap-1.5 ${
                          checked
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5 text-amber-300" />}
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Additional Requirements */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Additional Requirements / Notes
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share number of days, special shots, album preferences, printing quantities, or questions..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-900 focus:outline-none text-sm"
              />
            </div>

            {/* Optional Reference Attachments */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Reference Photos (Optional, max 3)
                </label>
                <span className="text-[11px] text-slate-400">{attachments.length}/3 added</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="relative h-20 w-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group"
                  >
                    <img src={att.url} alt={att.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      className="absolute top-1 right-1 h-5 w-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Remove image"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {attachments.length < 3 && (
                  <label className="h-20 w-28 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 bg-slate-50 flex flex-col items-center justify-center gap-1 text-slate-500 text-[11px] font-medium cursor-pointer transition">
                    {uploadingImage ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <ImagePlus className="h-5 w-5" />
                        <span>Add Image</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploadingImage}
                      onChange={handleAttachmentChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Submitting Inquiry...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> Submit Inquiry
                </>
              )}
            </button>
            <p className="text-[11px] text-center text-slate-400">
              Your contact details are shared strictly with {catalog.studioName} to respond to your inquiry.
            </p>
          </form>
        </section>

        {/* Studio Contact Footer */}
        <footer className="text-center text-xs text-slate-500 space-y-1.5 pt-2">
          <p className="font-semibold text-slate-700">{catalog.studioName}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            {catalog.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3" /> {catalog.phone}
              </span>
            )}
            {catalog.email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" /> {catalog.email}
              </span>
            )}
            {catalog.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {catalog.address}
              </span>
            )}
          </div>
        </footer>
      </main>

      {/* Package Detail Modal */}
      {detailPackage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-lg font-bold text-slate-900">{detailPackage.packageName}</h3>
              <button
                type="button"
                onClick={() => setDetailPackage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {detailPackage.coverPhoto && (
                <img
                  src={detailPackage.coverPhoto}
                  alt={detailPackage.packageName}
                  className="w-full h-48 object-cover rounded-2xl border border-slate-100"
                />
              )}
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  ₹{Math.max(0, Number(detailPackage.packagePrice || 0) - Number(detailPackage.discount || 0)).toLocaleString('en-IN')}
                </span>
                {detailPackage.discount > 0 && (
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    ₹{Number(detailPackage.packagePrice).toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              {detailPackage.description && (
                <p className="text-sm text-slate-600 leading-relaxed">{detailPackage.description}</p>
              )}
              {detailPackage.includedServices && detailPackage.includedServices.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Included Deliverables
                  </h4>
                  <ul className="space-y-2 text-sm text-slate-800">
                    {detailPackage.includedServices.map((srv, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          {srv.quantity > 1 ? `${srv.quantity}× ` : ''}
                          {srv.serviceName}
                          {srv.variantName ? ` (${srv.variantName})` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  handleSelectPackage(detailPackage);
                  setDetailPackage(null);
                }}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition cursor-pointer"
              >
                Select This Package
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Package Comparison Modal */}
      {showCompareModal && comparePackages.length >= 2 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-blue-600" />
                <h3 className="text-lg font-bold text-slate-900">Compare Packages</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[520px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-3 pr-4 text-slate-500 font-semibold w-36">Feature</th>
                    {comparePackages.map((pkg) => (
                      <th key={pkg.id} className="py-3 px-3 text-slate-900 font-bold text-sm">
                        {pkg.packageName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Price</td>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className="py-3 px-3 font-extrabold text-base text-slate-900 tabular-nums">
                        ₹{Math.max(0, Number(pkg.packagePrice || 0) - Number(pkg.discount || 0)).toLocaleString('en-IN')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Overview</td>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className="py-3 px-3 text-slate-600 leading-relaxed">
                        {pkg.description || '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600 align-top">Included Items</td>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className="py-3 px-3 align-top">
                        <ul className="space-y-1">
                          {(pkg.includedServices || []).map((srv, idx) => (
                            <li key={idx} className="flex items-start gap-1.5 text-slate-700">
                              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>
                                {srv.quantity > 1 ? `${srv.quantity}× ` : ''}
                                {srv.serviceName}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-4 pr-4" />
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className="py-4 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectPackage(pkg);
                            setShowCompareModal(false);
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                          Select
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
