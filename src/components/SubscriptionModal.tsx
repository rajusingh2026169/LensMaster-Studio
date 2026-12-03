import React, { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Crown, Check, X, Sparkles, ShieldCheck } from 'lucide-react';
import { db } from '../firebase';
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

interface PlanOption {
  id: string;
  name: string;
  audience: string;
  price: string;
  cadence: string;
  limits: {
    clients: string;
    bookings: string;
    team: string;
  };
  features: string[];
  isPremium: boolean;
}

const PLAN_OPTIONS: PlanOption[] = [
  {
    id: 'Free Trial',
    name: 'Free Trial',
    audience: 'For trying out LensMaster',
    price: '₹0',
    cadence: '30 days trial',
    limits: { clients: '50 Clients', bookings: '25 Bookings / mo', team: '3 Staff' },
    features: ['Core CRM & Enquiries', 'Quotations & Basic Invoices', 'Event Calendar'],
    isPremium: false
  },
  {
    id: 'Basic Monthly',
    name: 'Basic Monthly',
    audience: 'For growing local studios',
    price: '₹999',
    cadence: 'per month',
    limits: { clients: '500 Clients', bookings: '150 Bookings / mo', team: '10 Staff' },
    features: ['GST Tax Invoices & PDF', 'Inventory & Expense Logs', 'WhatsApp Client Sharing'],
    isPremium: false
  },
  {
    id: 'Premium Annual',
    name: 'Premium Annual',
    audience: 'For full-scale studios & print labs',
    price: '₹8,999',
    cadence: 'per year',
    limits: { clients: 'Unlimited Clients', bookings: 'Unlimited Bookings', team: '30 Staff' },
    features: ['Post Production Work Orders', 'Team Payroll & Attendance', 'Profit & Sales Reports'],
    isPremium: true
  },
  {
    id: 'Enterprise Tier',
    name: 'Enterprise Tier',
    audience: 'For multi-crew production houses',
    price: '₹19,999',
    cadence: 'per year',
    limits: { clients: 'Unlimited Clients', bookings: 'Unlimited Bookings', team: 'Unlimited Staff' },
    features: ['Dedicated Cloud Backup', 'Custom Branding & Signatures', 'Priority Onboarding'],
    isPremium: true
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
  const [updatingPlan, setUpdatingPlan] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentPlan = studioProfile?.plan || 'Free Trial';
  const studioName = studioProfile?.businessName || studioProfile?.studioName || 'Your Studio';

  const handleSelectPlan = async (plan: PlanOption) => {
    if (!studioId || updatingPlan || plan.id === currentPlan) return;
    setUpdatingPlan(plan.id);
    try {
      await updateDoc(doc(db, 'studios', studioId), {
        plan: plan.id,
        isPremium: plan.isPremium,
        updatedAt: new Date().toISOString()
      });
      showSuccess(`Subscription updated to ${plan.name}!`);
      onClose();
    } catch (err: any) {
      console.error('Error updating subscription plan:', err);
      showError(err?.message || 'Unable to update subscription plan.');
    } finally {
      setUpdatingPlan(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Manage Subscription — {studioName}
              </h2>
              <p className="text-xs text-slate-500">
                Active Plan: <strong className="text-blue-600">{currentPlan}</strong> · Multi-studio isolated workspace
              </p>
            </div>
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

        {/* Current Usage Summary */}
        <div className="px-6 py-4 bg-blue-50/40 border-b border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Registered Clients</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{usage.clients}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Bookings & Orders</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{usage.bookings}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Invoices Issued</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{usage.invoices}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Team Members</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{usage.employees}</p>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLAN_OPTIONS.map((plan) => {
            const isCurrent = currentPlan.toLowerCase() === plan.id.toLowerCase();
            return (
              <div
                key={plan.id}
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

                  <div className="pt-1">
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{plan.price}</span>
                    <span className="text-xs text-slate-500 ml-1">/ {plan.cadence}</span>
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

                <button
                  type="button"
                  disabled={isCurrent || updatingPlan !== null}
                  onClick={() => handleSelectPlan(plan)}
                  className={`mt-5 w-full py-2 px-3 rounded-xl text-xs font-semibold transition ${
                    isCurrent
                      ? 'bg-blue-100 text-blue-700 cursor-default'
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs disabled:opacity-50'
                  }`}
                >
                  {isCurrent
                    ? 'Current Plan'
                    : updatingPlan === plan.id
                    ? 'Updating...'
                    : plan.isPremium
                    ? 'Upgrade Plan'
                    : 'Switch Plan'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            All studio records remain intact across plan changes
          </span>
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
  );
}
