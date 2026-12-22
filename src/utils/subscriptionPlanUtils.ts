import { SubscriptionPlanConfig, SubscriptionDiscountType } from '../types';

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'free_trial',
    planId: 'Free Trial',
    name: 'Free Trial',
    audience: 'For trying out LensMaster',
    billingDuration: '15_days',
    durationLabel: '15 Days Trial',
    validityDays: 15,
    basePrice: 0,
    discountType: 'none',
    discountValue: 0,
    discountLabel: '',
    badgeText: '',
    isTrial: true,
    isActive: true,
    sortOrder: 1,
    limits: {
      clients: '50 Clients',
      bookings: '25 Bookings / mo',
      team: '3 Staff'
    },
    features: [
      'Core CRM & Enquiries',
      'Quotations & Basic Invoices',
      'Event Calendar'
    ]
  },
  {
    id: 'plan_1_month',
    planId: '1 Month Plan',
    name: '1 Month Plan',
    audience: 'Flexible monthly access for studios',
    billingDuration: '1_month',
    durationLabel: '1 Month',
    validityDays: 30,
    basePrice: 249,
    discountType: 'none',
    discountValue: 0,
    discountLabel: '',
    badgeText: '',
    isTrial: false,
    isActive: true,
    sortOrder: 2,
    limits: {
      clients: 'Unlimited Clients',
      bookings: 'Unlimited Bookings',
      team: '15 Staff'
    },
    features: [
      'GST Tax Invoices & PDF',
      'Quotations, Orders & Payments',
      'QR Client Inquiry & WhatsApp'
    ]
  },
  {
    id: 'plan_6_months',
    planId: '6 Months Plan',
    name: '6 Months Plan',
    audience: 'Ideal for growing photography studios',
    billingDuration: '6_months',
    durationLabel: '6 Months',
    validityDays: 180,
    basePrice: 599,
    discountType: 'none',
    discountValue: 0,
    discountLabel: '',
    badgeText: 'Popular',
    isTrial: false,
    isActive: true,
    sortOrder: 3,
    limits: {
      clients: 'Unlimited Clients',
      bookings: 'Unlimited Bookings',
      team: '30 Staff'
    },
    features: [
      'All 1 Month Features Included',
      'Post Production Work Orders',
      'Inventory, Payroll & Reports'
    ]
  },
  {
    id: 'plan_1_year',
    planId: '1 Year Plan',
    name: '1 Year Plan',
    audience: 'Best value for full-scale studios',
    billingDuration: '1_year',
    durationLabel: '1 Year',
    validityDays: 365,
    basePrice: 999,
    discountType: 'none',
    discountValue: 0,
    discountLabel: '',
    badgeText: 'Best Value',
    isTrial: false,
    isActive: true,
    sortOrder: 4,
    limits: {
      clients: 'Unlimited Clients',
      bookings: 'Unlimited Bookings',
      team: 'Unlimited Staff'
    },
    features: [
      'All Studio & Print Lab Modules',
      'Custom Branding & Signatures',
      'Priority Support & Backup'
    ]
  }
];

export interface ComputedPlanPricing {
  basePrice: number;
  discountAmount: number;
  finalPrice: number;
  savingsPercent: number;
  hasDiscount: boolean;
}

/**
 * Computes final payable price, discount amount, and savings percentage safely.
 */
export function calculateEffectivePlanPrice(
  plan: Pick<SubscriptionPlanConfig, 'basePrice' | 'discountType' | 'discountValue' | 'isTrial'>
): ComputedPlanPricing {
  const basePrice = Math.max(0, Math.round(Number(plan.basePrice) || 0));
  if (plan.isTrial || basePrice === 0) {
    return {
      basePrice: 0,
      discountAmount: 0,
      finalPrice: 0,
      savingsPercent: 0,
      hasDiscount: false
    };
  }

  const discountType: SubscriptionDiscountType = plan.discountType || 'none';
  const rawVal = Math.max(0, Number(plan.discountValue) || 0);
  let discountAmount = 0;

  if (discountType === 'percent') {
    const pct = Math.min(100, rawVal);
    discountAmount = Math.round((basePrice * pct) / 100);
  } else if (discountType === 'flat') {
    discountAmount = Math.round(Math.min(basePrice, rawVal));
  }

  // Keep payable price >= 0
  const finalPrice = Math.max(0, basePrice - discountAmount);
  const actualDiscount = basePrice - finalPrice;
  const savingsPercent = basePrice > 0 ? Math.round((actualDiscount / basePrice) * 100) : 0;

  return {
    basePrice,
    discountAmount: actualDiscount,
    finalPrice,
    savingsPercent,
    hasDiscount: actualDiscount > 0
  };
}

/**
 * Normalizes and sorts subscription plans loaded from Firestore or defaults.
 */
export function normalizeSubscriptionPlans(raw?: Partial<SubscriptionPlanConfig>[] | null): SubscriptionPlanConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_SUBSCRIPTION_PLANS.map((p) => ({
      ...p,
      limits: { ...p.limits },
      features: [...p.features]
    }));
  }

  return raw
    .filter((item): item is Partial<SubscriptionPlanConfig> => Boolean(item && (item.id || item.name)))
    .map((item, idx) => {
      const id = String(item.id || `plan_${idx + 1}`).trim();
      const basePrice = Math.max(0, Math.round(Number(item.basePrice) || 0));
      const validityDays = Math.max(1, Math.round(Number(item.validityDays) || 30));
      const discountType: SubscriptionDiscountType =
        item.discountType === 'percent' || item.discountType === 'flat' ? item.discountType : 'none';
      const discountValue = Math.max(0, Number(item.discountValue) || 0);

      return {
        id,
        planId: String(item.planId || item.name || id).trim(),
        name: String(item.name || item.planId || 'Subscription Plan').trim(),
        audience: String(item.audience || '').trim(),
        billingDuration: item.billingDuration || '1_month',
        durationLabel: String(item.durationLabel || `${validityDays} Days`).trim(),
        validityDays,
        basePrice,
        discountType,
        discountValue,
        discountLabel: String(item.discountLabel || '').trim(),
        badgeText: String(item.badgeText || '').trim(),
        isTrial: Boolean(item.isTrial),
        isActive: item.isActive !== false,
        sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : idx + 1,
        limits: {
          clients: String(item.limits?.clients || 'Unlimited Clients').trim(),
          bookings: String(item.limits?.bookings || 'Unlimited Bookings').trim(),
          team: String(item.limits?.team || 'Unlimited Staff').trim()
        },
        features: Array.isArray(item.features)
          ? item.features.map((f) => String(f || '').trim()).filter(Boolean)
          : []
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Resolves a studio's current plan price for Admin Dashboard revenue estimates.
 */
export function resolvePlanEstimatedPrice(
  planName: string,
  plans: SubscriptionPlanConfig[] = DEFAULT_SUBSCRIPTION_PLANS
): number {
  const target = (planName || '').trim().toLowerCase();
  if (!target || target.includes('trial') || target.includes('free')) return 0;

  const exact = plans.find(
    (p) => p.planId.toLowerCase() === target || p.name.toLowerCase() === target
  );
  if (exact) return calculateEffectivePlanPrice(exact).finalPrice;

  if (target.includes('year') || target.includes('annual')) {
    const yr = plans.find((p) => p.billingDuration === '1_year' && !p.isTrial);
    return yr ? calculateEffectivePlanPrice(yr).finalPrice : 999;
  }
  if (target.includes('6') || target.includes('half')) {
    const six = plans.find((p) => p.billingDuration === '6_months' && !p.isTrial);
    return six ? calculateEffectivePlanPrice(six).finalPrice : 599;
  }
  if (target.includes('month') || target.includes('basic')) {
    const mo = plans.find((p) => p.billingDuration === '1_month' && !p.isTrial);
    return mo ? calculateEffectivePlanPrice(mo).finalPrice : 249;
  }
  return 0;
}
