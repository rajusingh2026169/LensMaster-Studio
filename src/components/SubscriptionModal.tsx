import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Check,
  X,
  ShieldCheck,
  QrCode,
  Landmark,
  Copy,
  Upload,
  Clock,
  AlertCircle,
  CheckCircle2,
  Ban,
  Receipt,
  Printer,
  Download,
  ArrowLeft,
  FileText,
  Loader2,
  CalendarDays,
  RefreshCw
} from 'lucide-react';
import { uploadPaymentProof } from '../firebase';
import {
  dbPlatformPayments,
  DEFAULT_PLATFORM_PAYMENT_SETTINGS
} from '../services/dbService';
import {
  PlatformPaymentSettings,
  SubscriptionBillingDuration,
  SubscriptionPaymentRecord
} from '../types';
import { printElement, downloadElementAsPDF } from '../utils/printPdfUtils';
import {
  validateUpiId,
  generateUpiQrDataUrl,
  downloadQrDataUrl
} from '../utils/upiQrUtils';
import { useToast } from './Toast';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  studioId: string;
  studioProfile: any;
  usage: {
    clients: number;
    bookings: number;
    invoices: number;
    employees: number;
  };
}

interface DurationTierPrice {
  duration: SubscriptionBillingDuration;
  label: string;
  validityDays: number;
  amount: number;
  planId: string;
}

interface PlanCatalogItem {
  key: 'trial' | 'basic' | 'premium' | 'enterprise';
  name: string;
  audience: string;
  isTrial?: boolean;
  isPremium: boolean;
  defaultDuration: SubscriptionBillingDuration;
  limits: {
    clients: string;
    bookings: string;
    team: string;
  };
  features: string[];
  durations: DurationTierPrice[];
}

const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    key: 'trial',
    name: 'Free Trial',
    audience: 'For trying out LensMaster',
    isTrial: true,
    isPremium: false,
    defaultDuration: '1_month',
    limits: { clients: '50 Clients', bookings: '25 Bookings / mo', team: '3 Staff' },
    features: ['Core CRM & Enquiries', 'Quotations & Basic Invoices', 'Event Calendar'],
    durations: [
      {
        duration: '1_month',
        label: '15 Days Trial',
        validityDays: 15,
        amount: 0,
        planId: 'Free Trial'
      }
    ]
  },
  {
    key: 'basic',
    name: 'Basic Plan',
    audience: 'For growing local studios',
    isPremium: false,
    defaultDuration: '1_month',
    limits: { clients: '500 Clients', bookings: '150 Bookings / mo', team: '10 Staff' },
    features: ['GST Tax Invoices & PDF', 'Inventory & Expense Logs', 'WhatsApp Client Sharing'],
    durations: [
      { duration: '1_month', label: '1 Month', validityDays: 30, amount: 299, planId: 'Basic Monthly' },
      { duration: '3_months', label: '3 Months', validityDays: 90, amount: 849, planId: 'Basic Quarterly' },
      { duration: '6_months', label: '6 Months', validityDays: 180, amount: 1599, planId: 'Basic Half-Yearly' },
      { duration: '1_year', label: '1 Year', validityDays: 365, amount: 2899, planId: 'Basic Annual' }
    ]
  },
  {
    key: 'premium',
    name: 'Premium Plan',
    audience: 'For full-scale studios & print labs',
    isPremium: true,
    defaultDuration: '1_year',
    limits: { clients: 'Unlimited Clients', bookings: 'Unlimited Bookings', team: '30 Staff' },
    features: ['Post Production Work Orders', 'Team Payroll & Attendance', 'Profit & Sales Reports'],
    durations: [
      { duration: '1_month', label: '1 Month', validityDays: 30, amount: 349, planId: 'Premium Monthly' },
      { duration: '3_months', label: '3 Months', validityDays: 90, amount: 949, planId: 'Premium Quarterly' },
      { duration: '6_months', label: '6 Months', validityDays: 180, amount: 1699, planId: 'Premium Half-Yearly' },
      { duration: '1_year', label: '1 Year', validityDays: 365, amount: 2499, planId: 'Premium Annual' }
    ]
  },
  {
    key: 'enterprise',
    name: 'Enterprise Tier',
    audience: 'For multi-crew production houses',
    isPremium: true,
    defaultDuration: '1_year',
    limits: { clients: 'Unlimited Clients', bookings: 'Unlimited Bookings', team: 'Unlimited Staff' },
    features: ['Dedicated Cloud Backup', 'Custom Branding & Signatures', 'Priority Onboarding'],
    durations: [
      { duration: '1_month', label: '1 Month', validityDays: 30, amount: 599, planId: 'Enterprise Monthly' },
      { duration: '3_months', label: '3 Months', validityDays: 90, amount: 1699, planId: 'Enterprise Quarterly' },
      { duration: '6_months', label: '6 Months', validityDays: 180, amount: 2999, planId: 'Enterprise Half-Yearly' },
      { duration: '1_year', label: '1 Year', validityDays: 365, amount: 4999, planId: 'Enterprise Tier' }
    ]
  }
];

export default function SubscriptionModal({
  isOpen,
  onClose,
  studioId,
  studioProfile,
  usage
}: SubscriptionModalProps) {
  const { showSuccess, showError } = useToast();

  const [viewMode, setViewMode] = useState<'plans' | 'checkout' | 'history'>('plans');
  const [selectedDurationByPlan, setSelectedDurationByPlan] = useState<
    Record<string, SubscriptionBillingDuration>
  >({
    basic: '1_month',
    premium: '1_year',
    enterprise: '1_year'
  });

  const [checkoutSelection, setCheckoutSelection] = useState<{
    plan: PlanCatalogItem;
    tier: DurationTierPrice;
  } | null>(null);

  const [platformSettings, setPlatformSettings] = useState<PlatformPaymentSettings>({
    ...DEFAULT_PLATFORM_PAYMENT_SETTINGS
  });
  const [loadingPaymentSettings, setLoadingPaymentSettings] = useState(true);
  const [studioPayments, setStudioPayments] = useState<SubscriptionPaymentRecord[]>([]);

  // Dynamic UPI QR generation state
  const [checkoutTxRef, setCheckoutTxRef] = useState('');
  const [generatedQrDataUrl, setGeneratedQrDataUrl] = useState('');
  const [generatedUpiUri, setGeneratedUpiUri] = useState('');
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  // Checkout form state
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'bank_transfer'>('upi');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [proofUrl, setProofUrl] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofFileType, setProofFileType] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [receiptRecord, setReceiptRecord] = useState<SubscriptionPaymentRecord | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingPaymentSettings(true);
    const unsubSettings = dbPlatformPayments.subscribePaymentSettings((cfg) => {
      setPlatformSettings(cfg);
      setLoadingPaymentSettings(false);
      if (!cfg.upiEnabled && cfg.bankTransferEnabled) {
        setPaymentMethod('bank_transfer');
      } else if (cfg.upiEnabled) {
        setPaymentMethod('upi');
      }
    });
    const unsubPayments = dbPlatformPayments.subscribeStudioPayments(studioId, (list) => {
      setStudioPayments(list);
    });
    return () => {
      unsubSettings();
      unsubPayments();
    };
  }, [isOpen, studioId]);

  const currentPlan = studioProfile?.plan || 'Free Trial';
  const studioName = studioProfile?.businessName || studioProfile?.studioName || 'Your Studio';
  const subscriptionExpiry = studioProfile?.subscriptionExpiryDate || '';
  const subscriptionStatus = studioProfile?.subscriptionStatus || 'active';

  // Dynamically generate scannable UPI QR Code whenever plan, amount, or Super Admin UPI settings change
  useEffect(() => {
    let cancelled = false;

    const buildQr = async () => {
      if (!isOpen || viewMode !== 'checkout' || !checkoutSelection || loadingPaymentSettings) {
        return;
      }

      if (!platformSettings.upiEnabled) {
        setGeneratedQrDataUrl('');
        setGeneratedUpiUri('');
        setQrError(null);
        setGeneratingQr(false);
        return;
      }

      const check = validateUpiId(platformSettings.upiId);
      if (!check.valid) {
        setGeneratedQrDataUrl('');
        setGeneratedUpiUri('');
        setQrError(
          check.error || 'Super Admin UPI ID is missing or invalid. Please contact support or use Bank Transfer.'
        );
        setGeneratingQr(false);
        return;
      }

      setGeneratingQr(true);
      setQrError(null);
      try {
        const refCode =
          checkoutTxRef ||
          `LM${(studioId || 'STD').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
        const note = `LensMaster ${checkoutSelection.tier.planId} ${studioName.slice(0, 20)}`;

        const result = await generateUpiQrDataUrl({
          upiId: check.normalized,
          accountName: platformSettings.accountHolderName || 'LensMaster Studio',
          amount: checkoutSelection.tier.amount,
          transactionNote: note,
          transactionRef: refCode,
          width: 320
        });

        if (!cancelled) {
          setGeneratedQrDataUrl(result.dataUrl);
          setGeneratedUpiUri(result.uri);
          setQrError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setGeneratedQrDataUrl('');
          setGeneratedUpiUri('');
          setQrError(err?.message || 'Unable to generate UPI payment QR code.');
        }
      } finally {
        if (!cancelled) {
          setGeneratingQr(false);
        }
      }
    };

    buildQr();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    viewMode,
    checkoutSelection,
    loadingPaymentSettings,
    platformSettings.upiEnabled,
    platformSettings.upiId,
    platformSettings.accountHolderName,
    checkoutTxRef,
    studioId,
    studioName
  ]);

  const pendingPayment = useMemo(
    () => studioPayments.find((p) => p.status === 'pending') || null,
    [studioPayments]
  );

  const latestRejectedPayment = useMemo(() => {
    if (pendingPayment) return null;
    const latest = studioPayments[0];
    return latest?.status === 'rejected' ? latest : null;
  }, [studioPayments, pendingPayment]);

  const approvedPayments = useMemo(
    () => studioPayments.filter((p) => p.status === 'approved'),
    [studioPayments]
  );

  if (!isOpen) return null;

  const getSelectedTier = (plan: PlanCatalogItem): DurationTierPrice => {
    const dur = selectedDurationByPlan[plan.key] || plan.defaultDuration;
    return plan.durations.find((d) => d.duration === dur) || plan.durations[0];
  };

  const createCheckoutRef = (planId: string) => {
    const prefix = (studioId || 'STD').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    const tag = planId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    return `LM${prefix}${tag}${Date.now().toString().slice(-4)}`;
  };

  const handleOpenCheckout = (plan: PlanCatalogItem, tier: DurationTierPrice) => {
    if (plan.isTrial || tier.amount <= 0) return;
    if (pendingPayment) {
      showError('You already have a pending payment verification request. Please wait for Super Admin review.');
      setViewMode('history');
      return;
    }
    setCheckoutSelection({ plan, tier });
    setCheckoutTxRef(createCheckoutRef(tier.planId));
    if (platformSettings.upiEnabled) {
      setPaymentMethod('upi');
    } else if (platformSettings.bankTransferEnabled) {
      setPaymentMethod('bank_transfer');
    }
    setTransactionId('');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setProofUrl('');
    setProofFileName('');
    setProofFileType('');
    setViewMode('checkout');
  };

  const handleResubmitRejected = (rejected: SubscriptionPaymentRecord) => {
    const matchedPlan =
      PLAN_CATALOG.find((p) =>
        rejected.planId.toLowerCase().includes(p.key) ||
        rejected.planName.toLowerCase().includes(p.key)
      ) || PLAN_CATALOG[2];
    const matchedTier =
      matchedPlan.durations.find((d) => d.duration === rejected.billingDuration) ||
      matchedPlan.durations[matchedPlan.durations.length - 1];
    setSelectedDurationByPlan((prev) => ({
      ...prev,
      [matchedPlan.key]: matchedTier.duration
    }));
    setCheckoutSelection({ plan: matchedPlan, tier: matchedTier });
    setCheckoutTxRef(createCheckoutRef(matchedTier.planId));
    if (platformSettings.upiEnabled) {
      setPaymentMethod('upi');
    } else if (platformSettings.bankTransferEnabled) {
      setPaymentMethod('bank_transfer');
    }
    setTransactionId('');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setProofUrl('');
    setProofFileName('');
    setProofFileType('');
    setViewMode('checkout');
  };

  const handleCopyText = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(`${label} copied to clipboard`);
    } catch {
      showError(`Unable to copy ${label}`);
    }
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const uploaded = await uploadPaymentProof(studioId, file);
      setProofUrl(uploaded.url);
      setProofFileName(uploaded.fileName);
      setProofFileType(uploaded.fileType);
      showSuccess('Payment proof attached successfully.');
    } catch (err: any) {
      showError(err?.message || 'Failed to upload payment proof.');
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutSelection || !studioId) return;

    if (!platformSettings.upiEnabled && !platformSettings.bankTransferEnabled) {
      showError('Payment collection is not configured by Super Admin yet.');
      return;
    }

    const hasBankDetails = Boolean(
      (platformSettings.accountNumber || '').trim() ||
      (platformSettings.bankName || '').trim() ||
      (platformSettings.ifscCode || '').trim()
    );

    if (paymentMethod === 'upi') {
      if (!platformSettings.upiEnabled) {
        showError('UPI payment is currently disabled.');
        return;
      }
      const upiCheck = validateUpiId(platformSettings.upiId);
      if (!upiCheck.valid) {
        showError(upiCheck.error || 'Super Admin UPI ID is invalid.');
        return;
      }
    } else if (paymentMethod === 'bank_transfer') {
      if (!platformSettings.bankTransferEnabled || !hasBankDetails) {
        showError('Bank transfer details are not configured by Super Admin.');
        return;
      }
    }

    const cleanUtr = transactionId.trim();
    if (cleanUtr.length < 4) {
      showError('Please enter a valid Transaction ID / UTR number.');
      return;
    }
    if (!proofUrl) {
      showError('Please upload your payment screenshot or receipt before submitting.');
      return;
    }

    setSubmittingPayment(true);
    try {
      await dbPlatformPayments.submitPaymentRequest({
        studioId,
        studioName,
        studioEmail: studioProfile?.email || '',
        studioMobile: studioProfile?.mobileNumber || '',
        planId: checkoutSelection.tier.planId,
        planName: `${checkoutSelection.plan.name} (${checkoutSelection.tier.label})`,
        billingDuration: checkoutSelection.tier.duration,
        billingDurationLabel: checkoutSelection.tier.label,
        validityDays: checkoutSelection.tier.validityDays,
        amount: checkoutSelection.tier.amount,
        paymentMethod,
        transactionId: cleanUtr,
        paymentProofUrl: proofUrl,
        paymentProofFileName: proofFileName,
        paymentProofType: proofFileType,
        paymentDate
      });
      showSuccess(
        'Payment proof submitted! Your subscription will activate once verified by Super Admin.'
      );
      setCheckoutSelection(null);
      setViewMode('plans');
    } catch (err: any) {
      showError(err?.message || 'Unable to submit payment verification request.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl overflow-hidden my-6 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display truncate">
                Subscription & Billing — {studioName}
              </h2>
              <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span>
                  Current Plan: <strong className="text-blue-600">{currentPlan}</strong>
                </span>
                {subscriptionExpiry && (
                  <span>
                    · Valid till{' '}
                    <strong className="text-slate-700">
                      {new Date(subscriptionExpiry).toLocaleDateString()}
                    </strong>
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('plans')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  viewMode === 'plans' || viewMode === 'checkout'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Plans & Upgrade
              </button>
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                  viewMode === 'history'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Payments & Receipts ({studioPayments.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              aria-label="Close Subscription Modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Usage & Verification Status Strip */}
          <div className="px-6 py-3.5 bg-blue-50/40 border-b border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Registered Clients</p>
              <p className="text-base font-bold text-slate-900 tabular-nums">{usage.clients}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Bookings & Orders</p>
              <p className="text-base font-bold text-slate-900 tabular-nums">{usage.bookings}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Invoices Issued</p>
              <p className="text-base font-bold text-slate-900 tabular-nums">{usage.invoices}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Subscription Status</p>
              <p className="text-sm font-bold text-emerald-700 capitalize flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {subscriptionStatus}
              </p>
            </div>
          </div>

          {/* Pending / Rejected Verification Banners */}
          {(pendingPayment || latestRejectedPayment) && (
            <div className="px-6 pt-4 space-y-3">
              {pendingPayment && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-amber-900">
                        Payment Verification Pending — {pendingPayment.planName}
                      </p>
                      <p className="text-amber-800">
                        UTR: <span className="font-mono font-bold">{pendingPayment.transactionId}</span> · Amount:{' '}
                        <strong>₹{pendingPayment.amount.toLocaleString('en-IN')}</strong> · Submitted on{' '}
                        {new Date(pendingPayment.createdAt).toLocaleDateString()}. Your plan will activate as soon as Super Admin approves it.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode('history')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition shrink-0"
                  >
                    View Request
                  </button>
                </div>
              )}

              {latestRejectedPayment && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Ban className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-rose-900">
                        Last Payment Rejected ({latestRejectedPayment.transactionId})
                      </p>
                      <p className="text-rose-800">
                        Reason: <strong>{latestRejectedPayment.rejectionReason || 'Verification failed'}</strong>. Please verify your UTR/screenshot and submit payment again.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResubmitRejected(latestRejectedPayment)}
                    className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shrink-0 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Submit Payment Again
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VIEW 1: PLANS GRID */}
          {viewMode === 'plans' && (
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PLAN_CATALOG.map((plan) => {
                const selectedTier = getSelectedTier(plan);
                const isCurrent =
                  currentPlan.toLowerCase() === selectedTier.planId.toLowerCase() ||
                  (plan.isTrial && currentPlan.toLowerCase().includes('trial'));

                return (
                  <div
                    key={plan.key}
                    className={`rounded-2xl border p-4 flex flex-col justify-between transition ${
                      isCurrent
                        ? 'border-blue-600 bg-blue-50/30 ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{plan.name}</h3>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-blue-700">Active</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{plan.audience}</p>
                      </div>

                      {/* Billing Duration Selector */}
                      {!plan.isTrial && (
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Billing Duration
                          </label>
                          <select
                            value={selectedTier.duration}
                            onChange={(e) =>
                              setSelectedDurationByPlan((prev) => ({
                                ...prev,
                                [plan.key]: e.target.value as SubscriptionBillingDuration
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                          >
                            {plan.durations.map((d) => (
                              <option key={d.duration} value={d.duration}>
                                {d.label} — ₹{d.amount.toLocaleString('en-IN')}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="pt-1">
                        <span className="text-2xl font-bold text-slate-900 tabular-nums">
                          ₹{selectedTier.amount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-slate-500 ml-1">
                          / {selectedTier.label.toLowerCase()}
                        </span>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Validity: {selectedTier.validityDays} Days
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600 font-medium">
                        <div>{plan.limits.clients}</div>
                        <div>{plan.limits.bookings}</div>
                        <div>{plan.limits.team}</div>
                      </div>

                      <ul className="pt-2 border-t border-slate-100 space-y-1.5">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                            <Check className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {plan.isTrial ? (
                      <div className="mt-5 w-full py-2 px-3 rounded-xl text-xs font-semibold text-center bg-slate-100 text-slate-600">
                        {isCurrent ? 'Active Free Trial' : 'Included Trial Tier'}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(pendingPayment)}
                        onClick={() => handleOpenCheckout(plan, selectedTier)}
                        className="mt-5 w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition bg-blue-600 hover:bg-blue-700 text-white shadow-xs disabled:opacity-50"
                      >
                        {pendingPayment
                          ? 'Verification Pending'
                          : isCurrent
                          ? 'Renew / Extend Plan'
                          : 'Purchase Subscription'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 2: CHECKOUT & PAYMENT PROOF SUBMISSION */}
          {viewMode === 'checkout' && checkoutSelection && (
            <div className="p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <button
                  type="button"
                  onClick={() => setViewMode('plans')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Plans
                </button>
                <div className="text-right">
                  <span className="text-xs text-slate-500">Selected Plan: </span>
                  <strong className="text-sm text-slate-900">
                    {checkoutSelection.plan.name} ({checkoutSelection.tier.label})
                  </strong>
                  <span className="mx-2 text-slate-300">|</span>
                  <span className="text-xs text-slate-500">Payable: </span>
                  <strong className="text-base text-blue-600 tabular-nums">
                    ₹{checkoutSelection.tier.amount.toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left Column: Super Admin UPI QR & Bank Transfer Details */}
                <div className="space-y-4">
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Plan & Billing Cycle</span>
                      <span className="font-bold text-slate-900">
                        {checkoutSelection.plan.name} · {checkoutSelection.tier.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Validity Period</span>
                      <span className="font-bold text-slate-900 flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                        {checkoutSelection.tier.validityDays} Days
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-blue-200/70 pt-2">
                      <span className="text-slate-800 font-bold">Total Payable Amount</span>
                      <span className="text-lg font-extrabold text-blue-700 tabular-nums">
                        ₹{checkoutSelection.tier.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {loadingPaymentSettings ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
                      <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                      <span>Loading payment details...</span>
                    </div>
                  ) : !platformSettings.upiEnabled && !platformSettings.bankTransferEnabled ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-800 flex items-start gap-2.5">
                      <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                      <div>
                        <p className="font-bold">Payment methods not configured yet</p>
                        <p className="mt-1">
                          Super Admin has not enabled UPI or Bank Transfer details yet. Please contact platform support.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {platformSettings.upiEnabled && (
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                              <QrCode className="h-4 w-4 text-blue-600" />
                              Scan & Pay via UPI (GPay / PhonePe / Paytm)
                            </h4>
                            <div className="flex items-center gap-2">
                              {generatedQrDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadQrDataUrl(
                                      generatedQrDataUrl,
                                      `LensMaster-${checkoutSelection.tier.planId.replace(/\s+/g, '-')}-QR.png`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-slate-900"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Save QR
                                </button>
                              )}
                              {platformSettings.upiId && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(platformSettings.upiId, 'UPI ID')}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy UPI ID
                                </button>
                              )}
                            </div>
                          </div>

                          {qrError ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
                              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-bold">Unable to generate UPI QR Code</p>
                                <p className="mt-0.5 text-[11px]">{qrError}</p>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row items-center gap-4">
                              <div className="w-44 rounded-xl border border-slate-200 bg-white p-2.5 shrink-0 flex flex-col items-center justify-center shadow-2xs">
                                {generatingQr ? (
                                  <div className="h-36 flex flex-col items-center justify-center gap-2">
                                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                                    <span className="text-[10px] text-slate-500">Generating QR...</span>
                                  </div>
                                ) : generatedQrDataUrl ? (
                                  <>
                                    <img
                                      src={generatedQrDataUrl}
                                      alt={`UPI QR Code for ₹${checkoutSelection.tier.amount}`}
                                      className="w-36 h-36 object-contain"
                                    />
                                    <span className="text-[11px] font-extrabold text-blue-700 mt-1 tabular-nums">
                                      Pay ₹{checkoutSelection.tier.amount.toLocaleString('en-IN')}
                                    </span>
                                  </>
                                ) : null}
                              </div>

                              <div className="space-y-2 text-xs flex-1 min-w-0 w-full">
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                                    Official UPI ID
                                  </p>
                                  <p className="font-mono font-bold text-slate-900 text-sm break-all bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5">
                                    {platformSettings.upiId}
                                  </p>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-[11px]">
                                  <div>
                                    <span className="text-slate-500 block text-[10px]">Payee Name</span>
                                    <strong className="text-slate-800">
                                      {platformSettings.accountHolderName || 'LensMaster Studio'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block text-[10px]">Reference</span>
                                    <strong className="font-mono text-slate-800">{checkoutTxRef}</strong>
                                  </div>
                                </div>

                                <p className="text-[10px] text-slate-500">
                                  Amount ₹{checkoutSelection.tier.amount.toLocaleString('en-IN')} is pre-filled when scanned in Google Pay, PhonePe, Paytm, or BHIM.
                                </p>

                                {generatedUpiUri && (
                                  <a
                                    href={generatedUpiUri}
                                    className="inline-flex sm:hidden items-center justify-center w-full gap-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 text-xs font-bold"
                                  >
                                    Open in UPI App
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {(() => {
                        const hasBankDetails = Boolean(
                          (platformSettings.accountNumber || '').trim() ||
                          (platformSettings.bankName || '').trim() ||
                          (platformSettings.ifscCode || '').trim()
                        );
                        const shouldShowBank =
                          platformSettings.bankTransferEnabled &&
                          (!platformSettings.upiEnabled || hasBankDetails);
                        if (!shouldShowBank) return null;

                        return (
                          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                                <Landmark className="h-4 w-4 text-emerald-600" />
                                Bank Transfer (NEFT / IMPS / RTGS)
                              </h4>
                              {platformSettings.accountNumber && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(platformSettings.accountNumber, 'Account Number')
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy A/C
                                </button>
                              )}
                            </div>

                            {!hasBankDetails ? (
                              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                                Bank transfer details have not been configured by Super Admin yet.
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 rounded-xl p-3 border border-slate-100">
                                <div>
                                  <span className="text-[10px] text-slate-500 block">Account Holder</span>
                                  <span className="font-semibold text-slate-900">
                                    {platformSettings.accountHolderName || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-500 block">Bank Name</span>
                                  <span className="font-semibold text-slate-900">
                                    {platformSettings.bankName || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-500 block">Account Number</span>
                                  <span className="font-mono font-bold text-slate-900">
                                    {platformSettings.accountNumber || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-500 block">IFSC Code</span>
                                  <span className="font-mono font-bold text-slate-900">
                                    {platformSettings.ifscCode || '-'}
                                  </span>
                                </div>
                                {platformSettings.branchName && (
                                  <div className="col-span-2">
                                    <span className="text-[10px] text-slate-500 block">Branch</span>
                                    <span className="font-semibold text-slate-900">
                                      {platformSettings.branchName}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {platformSettings.paymentInstructions && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] text-slate-600 whitespace-pre-line">
                          <p className="font-bold text-slate-800 mb-1">Payment Instructions</p>
                          {platformSettings.paymentInstructions}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Right Column: UTR & Payment Proof Submission Form */}
                <form
                  onSubmit={handleSubmitPayment}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Submit Payment Verification Proof
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Enter your transaction reference and upload a screenshot. Super Admin will verify and activate your subscription.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Mode
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as 'upi' | 'bank_transfer')
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                        >
                          {platformSettings.upiEnabled && (
                            <option value="upi">UPI / QR Code</option>
                          )}
                          {platformSettings.bankTransferEnabled &&
                            (Boolean(
                              (platformSettings.accountNumber || '').trim() ||
                              (platformSettings.bankName || '').trim() ||
                              (platformSettings.ifscCode || '').trim()
                            ) || !platformSettings.upiEnabled) && (
                            <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          required
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Transaction ID / UTR Number <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        placeholder="e.g. 412345678901 or UTR/Ref No."
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-mono text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Upload Payment Proof (Screenshot / PDF) <span className="text-rose-500">*</span>
                      </label>

                      <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white hover:border-blue-400 p-4 cursor-pointer transition text-center">
                        {uploadingProof ? (
                          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 py-3">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Uploading payment proof...
                          </div>
                        ) : proofUrl ? (
                          <div className="space-y-2 w-full">
                            {proofFileType === 'application/pdf' ||
                            proofUrl.startsWith('data:application/pdf') ? (
                              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-700 py-2">
                                <FileText className="h-5 w-5" />
                                <span>{proofFileName || 'Payment Receipt PDF'}</span>
                              </div>
                            ) : (
                              <img
                                src={proofUrl}
                                alt="Uploaded payment proof"
                                className="max-h-36 mx-auto rounded-lg border border-slate-200 object-contain"
                              />
                            )}
                            <p className="text-[11px] font-semibold text-blue-600">
                              Click to replace proof ({proofFileName})
                            </p>
                          </div>
                        ) : (
                          <div className="py-3 space-y-1">
                            <Upload className="h-6 w-6 text-slate-400 mx-auto" />
                            <p className="text-xs font-semibold text-slate-700">
                              Click to upload screenshot or PDF
                            </p>
                            <p className="text-[10px] text-slate-400">
                              PNG, JPG, WEBP or PDF (Max 5 MB)
                            </p>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={handleProofFileChange}
                          disabled={uploadingProof}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="pt-2 space-y-2">
                    <button
                      type="submit"
                      disabled={
                        submittingPayment ||
                        uploadingProof ||
                        (!platformSettings.upiEnabled && !platformSettings.bankTransferEnabled)
                      }
                      className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition"
                    >
                      {submittingPayment ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      {submittingPayment
                        ? 'Submitting Verification Request...'
                        : 'Submit Payment for Verification'}
                    </button>
                    <p className="text-[10px] text-slate-500 text-center">
                      Plan activates only after Super Admin verifies your transaction.
                    </p>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* VIEW 3: STUDIO PAYMENT HISTORY & RECEIPTS */}
          {viewMode === 'history' && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Subscription Payment Requests & Receipts
                  </h3>
                  <p className="text-xs text-slate-500">
                    Track verification progress and download receipts for approved renewals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewMode('plans')}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                >
                  Browse Plans
                </button>
              </div>

              {studioPayments.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 py-12 text-center space-y-2">
                  <Receipt className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">No subscription payments yet</p>
                  <p className="text-xs text-slate-500">
                    Select any paid plan to view UPI / Bank details and submit your payment proof.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Plan & Validity</th>
                        <th className="py-3 px-4">UTR / Mode</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studioPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 text-slate-700">
                            <div>{pay.paymentDate}</div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(pay.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{pay.planName}</div>
                            <div className="text-[11px] text-slate-500">{pay.validityDays} Days</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono font-semibold text-slate-800">{pay.transactionId}</div>
                            <div className="text-[10px] text-slate-500 uppercase">
                              {pay.paymentMethod.replace('_', ' ')}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                            ₹{pay.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4">
                            {pay.status === 'pending' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
                                <Clock className="h-3 w-3" /> Pending Review
                              </span>
                            )}
                            {pay.status === 'approved' && (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold">
                                  <CheckCircle2 className="h-3 w-3" /> Approved
                                </span>
                                {pay.receiptNumber && (
                                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                    {pay.receiptNumber}
                                  </div>
                                )}
                              </div>
                            )}
                            {pay.status === 'rejected' && (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[11px] font-semibold">
                                  <Ban className="h-3 w-3" /> Rejected
                                </span>
                                {pay.rejectionReason && (
                                  <div className="text-[10px] text-rose-600 mt-0.5 max-w-[200px]">
                                    {pay.rejectionReason}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {pay.status === 'approved' ? (
                              <button
                                type="button"
                                onClick={() => setReceiptRecord(pay)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-semibold transition"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                View Receipt
                              </button>
                            ) : pay.status === 'rejected' && !pendingPayment ? (
                              <button
                                type="button"
                                onClick={() => handleResubmitRejected(pay)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-[11px] font-semibold transition"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Retry Payment
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Under review</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            All studio records remain intact across plan changes
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'history' ? 'plans' : 'history')}
              className="sm:hidden px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium"
            >
              {viewMode === 'history' ? 'Plans' : `History (${studioPayments.length})`}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Studio Payment Receipt Lightbox */}
      {receiptRecord && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div id="studio-sub-receipt-area" className="space-y-4 p-2">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">LensMaster Studio ERP</h3>
                  <p className="text-xs text-slate-500">Subscription Payment Receipt</p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                    Paid & Verified
                  </span>
                  <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                    {receiptRecord.receiptNumber || receiptRecord.id}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Billed To Studio</p>
                  <p className="font-bold text-slate-900">{receiptRecord.studioName}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{receiptRecord.studioId}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Verified Date</p>
                  <p className="font-bold text-slate-900">
                    {receiptRecord.verifiedAt
                      ? new Date(receiptRecord.verifiedAt).toLocaleDateString()
                      : receiptRecord.paymentDate}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Ref: {receiptRecord.transactionId}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Plan Name</span>
                  <span className="font-bold text-slate-900">{receiptRecord.planName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Billing Duration</span>
                  <span className="font-semibold text-slate-800">
                    {receiptRecord.billingDurationLabel} ({receiptRecord.validityDays} Days)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Active Period</span>
                  <span className="font-semibold text-slate-800">
                    {receiptRecord.subscriptionStartDate
                      ? new Date(receiptRecord.subscriptionStartDate).toLocaleDateString()
                      : '-'}{' '}
                    to{' '}
                    {receiptRecord.subscriptionExpiryDate
                      ? new Date(receiptRecord.subscriptionExpiryDate).toLocaleDateString()
                      : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Payment Mode</span>
                  <span className="font-semibold text-slate-800 uppercase">
                    {receiptRecord.paymentMethod.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 mt-2 text-sm">
                  <span className="font-bold text-slate-900">Amount Paid</span>
                  <span className="font-extrabold text-emerald-700">
                    ₹{Number(receiptRecord.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() =>
                  downloadElementAsPDF({
                    elementId: 'studio-sub-receipt-area',
                    filename: `${receiptRecord.receiptNumber || 'Subscription_Receipt'}.pdf`
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-bold transition"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  printElement(
                    'studio-sub-receipt-area',
                    `Receipt_${receiptRecord.receiptNumber || receiptRecord.id}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition"
              >
                <Printer className="h-4 w-4" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptRecord(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
