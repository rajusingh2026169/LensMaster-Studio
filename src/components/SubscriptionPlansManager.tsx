import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Tag,
  Trash2,
  AlertCircle
} from 'lucide-react';
import {
  SubscriptionBillingDuration,
  SubscriptionDiscountType,
  SubscriptionPlanConfig
} from '../types';
import {
  calculateEffectivePlanPrice,
  DEFAULT_SUBSCRIPTION_PLANS
} from '../utils/subscriptionPlanUtils';

interface SubscriptionPlansManagerProps {
  plans: SubscriptionPlanConfig[];
  onSave: (plans: SubscriptionPlanConfig[]) => Promise<void>;
  onReset: () => Promise<SubscriptionPlanConfig[]>;
  isSuper: boolean;
  lastUpdatedAt?: string;
  lastUpdatedBy?: string;
}

const DURATION_OPTIONS: { value: SubscriptionBillingDuration; label: string; defaultDays: number }[] = [
  { value: '15_days', label: '15 Days Trial', defaultDays: 15 },
  { value: '1_month', label: '1 Month', defaultDays: 30 },
  { value: '3_months', label: '3 Months', defaultDays: 90 },
  { value: '6_months', label: '6 Months', defaultDays: 180 },
  { value: '1_year', label: '1 Year', defaultDays: 365 }
];

export default function SubscriptionPlansManager({
  plans,
  onSave,
  onReset,
  isSuper,
  lastUpdatedAt,
  lastUpdatedBy
}: SubscriptionPlansManagerProps) {
  const [draftPlans, setDraftPlans] = useState<SubscriptionPlanConfig[]>(plans);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [bulkPercent, setBulkPercent] = useState('');
  const [bulkLabel, setBulkLabel] = useState('Special Offer');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraftPlans(plans);
  }, [plans]);

  const updatePlan = (index: number, patch: Partial<SubscriptionPlanConfig>) => {
    setDraftPlans((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const updatePlanLimits = (
    index: number,
    key: 'clients' | 'bookings' | 'team',
    value: string
  ) => {
    setDraftPlans((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, limits: { ...item.limits, [key]: value } } : item
      )
    );
  };

  const movePlan = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftPlans.length) return;
    setDraftPlans((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((p, i) => ({ ...p, sortOrder: i + 1 }));
    });
  };

  const handleAddPlan = () => {
    const uniqueNum = Date.now().toString().slice(-4);
    const newPlan: SubscriptionPlanConfig = {
      id: `custom_plan_${uniqueNum}`,
      planId: `Custom Plan ${uniqueNum}`,
      name: `New Plan`,
      audience: 'Custom studio subscription tier',
      billingDuration: '3_months',
      durationLabel: '3 Months',
      validityDays: 90,
      basePrice: 399,
      discountType: 'none',
      discountValue: 0,
      discountLabel: '',
      badgeText: '',
      isTrial: false,
      isActive: true,
      sortOrder: draftPlans.length + 1,
      limits: {
        clients: 'Unlimited Clients',
        bookings: 'Unlimited Bookings',
        team: '10 Staff'
      },
      features: ['Core CRM & Enquiries', 'GST Invoices & PDF']
    };
    setDraftPlans((prev) => [...prev, newPlan]);
  };

  const handleDeletePlan = (index: number) => {
    const target = draftPlans[index];
    if (!target) return;
    if (draftPlans.length <= 1) {
      setErrorMsg('At least one subscription plan must remain.');
      return;
    }
    if (!window.confirm(`Remove plan "${target.name}"? Remember to click Save Plans to apply.`)) {
      return;
    }
    setDraftPlans((prev) =>
      prev.filter((_, i) => i !== index).map((p, i) => ({ ...p, sortOrder: i + 1 }))
    );
  };

  const handleApplyBulkDiscount = () => {
    const pct = Number(bulkPercent);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      setErrorMsg('Enter a valid discount percentage between 1 and 100.');
      return;
    }
    setErrorMsg(null);
    setDraftPlans((prev) =>
      prev.map((p) =>
        p.isTrial
          ? p
          : {
              ...p,
              discountType: 'percent',
              discountValue: pct,
              discountLabel: bulkLabel.trim() || `${pct}% OFF`
            }
      )
    );
    setSuccessMsg(`Applied ${pct}% discount to all paid plans. Click "Save All Plans" to publish.`);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleClearAllDiscounts = () => {
    setDraftPlans((prev) =>
      prev.map((p) => ({
        ...p,
        discountType: 'none',
        discountValue: 0,
        discountLabel: ''
      }))
    );
    setSuccessMsg('Cleared all discounts from draft. Click "Save All Plans" to publish.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSaveAll = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (draftPlans.length === 0) {
      setErrorMsg('Add at least one subscription plan before saving.');
      return;
    }
    for (const p of draftPlans) {
      if (!p.name.trim()) {
        setErrorMsg('Every plan must have a display name.');
        return;
      }
      if (!p.planId.trim()) {
        setErrorMsg(`Plan "${p.name}" must have a Plan ID.`);
        return;
      }
      if (p.validityDays < 1) {
        setErrorMsg(`Plan "${p.name}" validity days must be at least 1.`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(draftPlans.map((p, idx) => ({ ...p, sortOrder: idx + 1 })));
      setSuccessMsg('Subscription plans, prices, and discounts saved live for all studios!');
      setTimeout(() => setSuccessMsg(null), 4500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save subscription plans.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (
      !window.confirm(
        `Reset all plans back to default (${DEFAULT_SUBSCRIPTION_PLANS.map(
          (p) => `${p.name}: ₹${p.basePrice}`
        ).join(', ')})?`
      )
    ) {
      return;
    }
    setResetting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const defaults = await onReset();
      setDraftPlans(defaults);
      setSuccessMsg('Plans reset to default (15 Days Free, 1 Month ₹249, 6 Months ₹599, 1 Year ₹999).');
      setTimeout(() => setSuccessMsg(null), 4500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reset plans.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Crown className="h-5 w-5 text-orange-400" />
            Subscription Plans, Pricing &amp; Discounts
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Change plan amounts, apply flat/percentage discounts, edit validity days, limits, features, or toggle plans on/off. All changes sync live to studios &amp; UPI QR checkout.
          </p>
          {lastUpdatedAt && (
            <p className="text-[11px] text-slate-500 mt-1 font-mono">
              Last updated: {new Date(lastUpdatedAt).toLocaleString('en-IN')}
              {lastUpdatedBy ? ` by ${lastUpdatedBy}` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={!isSuper || resetting}
            onClick={handleResetDefaults}
            className="px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            Reset Defaults
          </button>
          <button
            type="button"
            disabled={!isSuper}
            onClick={handleAddPlan}
            className="px-3.5 py-2.5 rounded-xl border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Plan
          </button>
          <button
            type="button"
            disabled={!isSuper || saving}
            onClick={handleSaveAll}
            className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-orange-500/20 transition disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? 'Saving...' : 'Save All Plans'}
          </button>
        </div>
      </div>

      {!isSuper && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Only Super Admin accounts can modify subscription pricing and discounts.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {/* Bulk Global Discount Helper */}
      <div className="rounded-2xl border border-slate-800 bg-[#070b13] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Percent className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Quick Offer / Bulk Discount</p>
            <p className="text-[11px] text-slate-400">Apply a festival or promo % discount to all paid plans at once.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="number"
            min={1}
            max={100}
            placeholder="% Off (e.g. 20)"
            value={bulkPercent}
            onChange={(e) => setBulkPercent(e.target.value)}
            disabled={!isSuper}
            className="w-28 rounded-xl border border-slate-700 bg-[#0c1222] px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Offer Label"
            value={bulkLabel}
            onChange={(e) => setBulkLabel(e.target.value)}
            disabled={!isSuper}
            className="w-36 rounded-xl border border-slate-700 bg-[#0c1222] px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!isSuper}
            onClick={handleApplyBulkDiscount}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            Apply to Paid Plans
          </button>
          <button
            type="button"
            disabled={!isSuper}
            onClick={handleClearAllDiscounts}
            className="px-3 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold transition disabled:opacity-50"
          >
            Clear Discounts
          </button>
        </div>
      </div>

      {/* Plans Editor Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {draftPlans.map((plan, index) => {
          const pricing = calculateEffectivePlanPrice(plan);

          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-5 space-y-4 transition ${
                plan.isActive
                  ? 'border-slate-800 bg-[#070b13]'
                  : 'border-slate-800/60 bg-[#070b13]/50 opacity-75'
              }`}
            >
              {/* Card Header & Quick Controls */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-white">{plan.name}</span>
                    {plan.isTrial && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                        FREE TRIAL
                      </span>
                    )}
                    {!plan.isActive && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                        HIDDEN
                      </span>
                    )}
                    {plan.badgeText && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30">
                        {plan.badgeText}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-black text-emerald-400 tabular-nums">
                      ₹{pricing.finalPrice.toLocaleString('en-IN')}
                    </span>
                    {pricing.hasDiscount && (
                      <>
                        <span className="text-xs text-slate-500 line-through tabular-nums">
                          ₹{pricing.basePrice.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-300">
                          (-₹{pricing.discountAmount.toLocaleString('en-IN')} / {pricing.savingsPercent}% off)
                        </span>
                      </>
                    )}
                    <span className="text-[11px] text-slate-400">
                      · {plan.durationLabel} ({plan.validityDays}d)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={!isSuper || index === 0}
                    onClick={() => movePlan(index, -1)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                    title="Move Up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!isSuper || index === draftPlans.length - 1}
                    onClick={() => movePlan(index, 1)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                    title="Move Down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!isSuper}
                    onClick={() => updatePlan(index, { isActive: !plan.isActive })}
                    className={`p-1.5 rounded-lg transition ${
                      plan.isActive
                        ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                        : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                    title={plan.isActive ? 'Visible to Studios (Click to Hide)' : 'Hidden (Click to Show)'}
                  >
                    {plan.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    disabled={!isSuper}
                    onClick={() => handleDeletePlan(index)}
                    className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30"
                    title="Delete Plan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Name, ID, Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Display Name</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.name}
                    onChange={(e) => updatePlan(index, { name: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Plan ID (assigned to studio)</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.planId}
                    onChange={(e) => updatePlan(index, { planId: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white font-mono focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Subtitle / Description</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.audience}
                    onChange={(e) => updatePlan(index, { audience: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Pricing, Duration & Validity */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Duration Type</label>
                  <select
                    disabled={!isSuper}
                    value={plan.billingDuration}
                    onChange={(e) => {
                      const val = e.target.value as SubscriptionBillingDuration;
                      const meta = DURATION_OPTIONS.find((d) => d.value === val);
                      updatePlan(index, {
                        billingDuration: val,
                        durationLabel: meta?.label || plan.durationLabel,
                        validityDays: meta?.defaultDays || plan.validityDays
                      });
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-2.5 py-2 text-white focus:border-orange-500 focus:outline-none"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Duration Label</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.durationLabel}
                    onChange={(e) => updatePlan(index, { durationLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Validity Days</label>
                  <input
                    type="number"
                    min={1}
                    max={1825}
                    disabled={!isSuper}
                    value={plan.validityDays}
                    onChange={(e) =>
                      updatePlan(index, { validityDays: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white font-mono focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Base Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!isSuper || plan.isTrial}
                    value={plan.basePrice}
                    onChange={(e) =>
                      updatePlan(index, { basePrice: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white font-mono font-bold focus:border-orange-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Discount Controls */}
              <div className="rounded-xl border border-slate-800 bg-[#0c1222] p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 mb-1">
                    <Tag className="h-3 w-3" /> Discount Type
                  </label>
                  <select
                    disabled={!isSuper || plan.isTrial}
                    value={plan.discountType}
                    onChange={(e) =>
                      updatePlan(index, {
                        discountType: e.target.value as SubscriptionDiscountType,
                        discountValue: e.target.value === 'none' ? 0 : plan.discountValue
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#070b13] px-2.5 py-2 text-white disabled:opacity-50"
                  >
                    <option value="none">No Discount</option>
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Off (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">
                    {plan.discountType === 'percent' ? 'Discount (%)' : 'Discount Amount (₹)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={plan.discountType === 'percent' ? 100 : plan.basePrice}
                    disabled={!isSuper || plan.isTrial || plan.discountType === 'none'}
                    value={plan.discountValue}
                    onChange={(e) =>
                      updatePlan(index, { discountValue: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#070b13] px-3 py-2 text-white font-mono disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Offer / Discount Label</label>
                  <input
                    type="text"
                    disabled={!isSuper || plan.isTrial || plan.discountType === 'none'}
                    placeholder="e.g. Festival Offer"
                    value={plan.discountLabel || ''}
                    onChange={(e) => updatePlan(index, { discountLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-[#070b13] px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Badge, Trial Toggle & Limits */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Badge Text</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    placeholder="Best Value"
                    value={plan.badgeText || ''}
                    onChange={(e) => updatePlan(index, { badgeText: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Clients Limit</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.limits.clients}
                    onChange={(e) => updatePlanLimits(index, 'clients', e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Bookings Limit</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.limits.bookings}
                    onChange={(e) => updatePlanLimits(index, 'bookings', e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Staff Limit</label>
                  <input
                    type="text"
                    disabled={!isSuper}
                    value={plan.limits.team}
                    onChange={(e) => updatePlanLimits(index, 'team', e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white"
                  />
                </div>
              </div>

              {/* Features List */}
              <div className="text-xs">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  Features (one per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!isSuper}
                  value={(plan.features || []).join('\n')}
                  onChange={(e) =>
                    updatePlan(index, {
                      features: e.target.value.split('\n').map((line) => line.replace(/\r/g, ''))
                    })
                  }
                  onBlur={(e) =>
                    updatePlan(index, {
                      features: e.target.value
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean)
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-white resize-y focus:border-orange-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isSuper}
                  checked={Boolean(plan.isTrial)}
                  onChange={(e) =>
                    updatePlan(index, {
                      isTrial: e.target.checked,
                      basePrice: e.target.checked ? 0 : plan.basePrice || 249,
                      discountType: e.target.checked ? 'none' : plan.discountType,
                      discountValue: e.target.checked ? 0 : plan.discountValue
                    })
                  }
                  className="rounded border-slate-700 bg-slate-900 text-orange-500"
                />
                Mark as Free Trial Plan (₹0, no checkout required)
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );
}
