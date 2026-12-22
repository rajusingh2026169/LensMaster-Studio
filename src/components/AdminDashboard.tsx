import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Users2, 
  ShieldCheck, 
  TrendingUp, 
  Search, 
  RefreshCw, 
  UserX, 
  Trash2, 
  Sparkles, 
  KeyRound, 
  Activity,
  PlusCircle,
  AlertCircle,
  CheckCircle2,
  Edit3,
  Mail,
  Phone,
  MapPin,
  RotateCcw,
  FileText,
  Layers,
  Settings,
  ShieldAlert,
  Save,
  X,
  UserPlus,
  Loader2,
  CalendarDays,
  CreditCard,
  QrCode,
  Landmark,
  Eye,
  Check,
  Ban,
  Receipt,
  Printer,
  Clock,
  Download,
  Crown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { dbAdmin, dbSystemSettings, dbPlatformPayments, dbSubscriptionPlans, DEFAULT_PLATFORM_PAYMENT_SETTINGS, resolveStudioDisplayName } from '../services/dbService';
import defaultAppLogo from '../assets/logo.jpg';
import { sendPasswordResetEmail, getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, firebaseConfig } from '../firebase';
import { initializeApp, getApps } from 'firebase/app';
import { PlatformPaymentSettings, SubscriptionPaymentRecord, SubscriptionPlanConfig } from '../types';
import { printElement } from '../utils/printPdfUtils';
import { validateUpiId, generateUpiQrDataUrl, downloadQrDataUrl } from '../utils/upiQrUtils';
import { DEFAULT_SUBSCRIPTION_PLANS, resolvePlanEstimatedPrice } from '../utils/subscriptionPlanUtils';
import SubscriptionPlansManager from './SubscriptionPlansManager';

interface AdminDashboardProps {
  currentAdminRole: 'admin' | 'super_admin';
  onSignOut: () => void;
}

export default function AdminDashboard({ currentAdminRole, onSignOut }: AdminDashboardProps) {
  const [studios, setStudios] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'studios' | 'payment_requests' | 'subscription_plans' | 'payment_settings' | 'users' | 'tools' | 'logs'
  >('studios');
  
  // Application logo branding state
  const [appLogoInput, setAppLogoInput] = useState<string>('');
  const [savingBranding, setSavingBranding] = useState<boolean>(false);

  // Super Admin Payment Settings & Subscription Payment Verification states
  const [paymentSettings, setPaymentSettings] = useState<PlatformPaymentSettings>({
    ...DEFAULT_PLATFORM_PAYMENT_SETTINGS
  });
  const [paymentSettingsLoaded, setPaymentSettingsLoaded] = useState(false);
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);
  const [generatedQrPreview, setGeneratedQrPreview] = useState<string>('');
  const [generatedUpiUri, setGeneratedUpiUri] = useState<string>('');
  const [qrGenError, setQrGenError] = useState<string | null>(null);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [paymentRequests, setPaymentRequests] = useState<SubscriptionPaymentRecord[]>([]);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [proofPreviewPayment, setProofPreviewPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [approvingPayment, setApprovingPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [approvalNotesInput, setApprovalNotesInput] = useState('');
  const [rejectingPayment, setRejectingPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [receiptPayment, setReceiptPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanConfig[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [plansMeta, setPlansMeta] = useState<{ updatedAt?: string; updatedBy?: string }>({});

  useEffect(() => {
    const unsub = dbSystemSettings.subscribeBranding((b) => {
      if (b?.applicationLogo) {
        setAppLogoInput(b.applicationLogo);
      } else {
        setAppLogoInput('');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubSettings = dbPlatformPayments.subscribePaymentSettings((cfg) => {
      setPaymentSettings(cfg);
      setPaymentSettingsLoaded(true);
    });
    const unsubPayments = dbPlatformPayments.subscribeAllPaymentRequests((reqs) => {
      setPaymentRequests(reqs);
    });
    const unsubPlans = dbSubscriptionPlans.subscribe((plans, meta) => {
      setSubscriptionPlans(plans);
      setPlansMeta(meta);
    });
    return () => {
      unsubSettings();
      unsubPayments();
      unsubPlans();
    };
  }, []);

  const handleSaveSubscriptionPlans = async (updatedPlans: SubscriptionPlanConfig[]) => {
    const adminEmail = auth?.currentUser?.email || 'admin@lensmaster.com';
    const saved = await dbSubscriptionPlans.save(updatedPlans, adminEmail);
    setSubscriptionPlans(saved);
    setFormSuccess('Subscription plans, prices, and discounts updated live across the platform!');
  };

  const handleResetSubscriptionPlans = async (): Promise<SubscriptionPlanConfig[]> => {
    const adminEmail = auth?.currentUser?.email || 'admin@lensmaster.com';
    const reset = await dbSubscriptionPlans.resetDefaults(adminEmail);
    setSubscriptionPlans(reset);
    setFormSuccess('Subscription plans reset to defaults (Free 15d, ₹249, ₹599, ₹999).');
    return reset;
  };

  // Automatically regenerate UPI QR code whenever UPI ID, Account Holder Name, or UPI toggle changes
  useEffect(() => {
    let cancelled = false;

    const regenerateQr = async () => {
      if (!paymentSettings.upiEnabled) {
        setGeneratedQrPreview('');
        setGeneratedUpiUri('');
        setQrGenError(null);
        setGeneratingQr(false);
        return;
      }

      const rawUpi = (paymentSettings.upiId || '').trim();
      if (!rawUpi) {
        setGeneratedQrPreview('');
        setGeneratedUpiUri('');
        setQrGenError(paymentSettingsLoaded ? 'Enter a valid UPI ID (e.g. lensmaster@okaxis) to generate the QR code.' : null);
        setGeneratingQr(false);
        return;
      }

      const validation = validateUpiId(rawUpi);
      if (!validation.valid) {
        setGeneratedQrPreview('');
        setGeneratedUpiUri('');
        setQrGenError(validation.error || 'Invalid UPI ID format.');
        setGeneratingQr(false);
        return;
      }

      setGeneratingQr(true);
      setQrGenError(null);
      try {
        const { uri, dataUrl } = await generateUpiQrDataUrl({
          upiId: validation.normalized,
          accountName: paymentSettings.accountHolderName || 'LensMaster Studio',
          width: 320
        });
        if (!cancelled) {
          setGeneratedUpiUri(uri);
          setGeneratedQrPreview(dataUrl);
          setQrGenError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setGeneratedQrPreview('');
          setGeneratedUpiUri('');
          setQrGenError(err?.message || 'Unable to generate UPI QR code.');
        }
      } finally {
        if (!cancelled) {
          setGeneratingQr(false);
        }
      }
    };

    regenerateQr();
    return () => {
      cancelled = true;
    };
  }, [
    paymentSettings.upiEnabled,
    paymentSettings.upiId,
    paymentSettings.accountHolderName,
    paymentSettingsLoaded
  ]);
  
  // Search and filter states
  const [studioSearch, setStudioSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [logFilter, setLogFilter] = useState<string>('all');

  // Status alerts
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Modals / Form states
  const [showAddStudio, setShowAddStudio] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [editingStudio, setEditingStudio] = useState<any | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  
  // Delete Options Dialog State
  const [deleteDialog, setDeleteDialog] = useState<{
    show: boolean;
    type: 'studio' | 'user';
    id: string;
    name: string;
    deleteMode: 'firestore' | 'auth' | 'both';
  } | null>(null);

  // New Studio form state
  const [newStudio, setNewStudio] = useState({
    id: '',
    businessName: '',
    ownerName: '',
    email: '',
    mobileNumber: '',
    address: '',
    plan: 'Free Trial',
    status: 'active' as 'active' | 'suspended'
  });

  // New User form state
  const [newUser, setNewUser] = useState({
    uid: '',
    email: '',
    password: '',
    ownerName: '',
    role: 'owner',
    studioId: '',
    createAuth: true
  });

  // Emergency Repair States
  const [relinkForm, setRelinkForm] = useState({
    uid: '',
    email: '',
    studioId: '',
    role: 'owner',
    ownerName: ''
  });

  const [submitting, setSubmitting] = useState(false);
  const isSuper = currentAdminRole === 'super_admin';

  const loadAllData = async () => {
    setLoading(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      console.log("Loading Admin Panel Data...");
      const [sList, uList, lList, pList] = await Promise.all([
        dbAdmin.getAllStudios(),
        dbAdmin.getAllUsers(),
        dbAdmin.getAdminLogs(),
        dbPlatformPayments.getAllPaymentRequests()
      ]);
      
      setStudios(sList);
      setUsers(uList);
      setLogs(lList);
      setPaymentRequests(pList);
      console.log("Admin Panel Loaded Successfully!");
    } catch (err: any) {
      console.error("Admin Panel Data Load Failed:", err);
      setFormError(`Failed to load admin documents: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
    // Real-time listener so newly registered studios appear automatically without manual refresh
    const unsubscribeStudios = dbAdmin.subscribeToStudios(
      (liveStudios) => {
        setStudios(liveStudios);
      },
      (err) => {
        console.warn('Live studio listener error:', err);
      }
    );
    return () => {
      unsubscribeStudios();
    };
  }, []);

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) {
      setFormError('Only Super Admin can update platform payment settings.');
      return;
    }
    if (!paymentSettings.upiEnabled && !paymentSettings.bankTransferEnabled) {
      setFormError('Please enable at least one payment method (UPI Payment or Bank Transfer).');
      return;
    }

    setFormError(null);
    setFormSuccess(null);

    let nextQrCodeUrl = paymentSettings.qrCodeUrl || '';
    let normalizedUpiId = (paymentSettings.upiId || '').trim();

    if (paymentSettings.upiEnabled) {
      const check = validateUpiId(normalizedUpiId);
      if (!check.valid) {
        setFormError(check.error || 'Please enter a valid UPI ID before saving.');
        return;
      }
      normalizedUpiId = check.normalized;
      try {
        const qrResult = await generateUpiQrDataUrl({
          upiId: normalizedUpiId,
          accountName: paymentSettings.accountHolderName || 'LensMaster Studio',
          width: 320
        });
        nextQrCodeUrl = qrResult.dataUrl;
        setGeneratedQrPreview(qrResult.dataUrl);
        setGeneratedUpiUri(qrResult.uri);
      } catch (qrErr: any) {
        setFormError(qrErr?.message || 'Failed to generate UPI QR code.');
        return;
      }
    }

    // Only require bank details when Bank Transfer is the sole enabled payment method
    if (!paymentSettings.upiEnabled && paymentSettings.bankTransferEnabled) {
      if (
        !(paymentSettings.accountHolderName || '').trim() ||
        !(paymentSettings.bankName || '').trim() ||
        !(paymentSettings.accountNumber || '').trim() ||
        !(paymentSettings.ifscCode || '').trim()
      ) {
        setFormError(
          'Please enter Account Holder Name, Bank Name, Account Number, and IFSC Code for Bank Transfer.'
        );
        return;
      }
    }

    setSavingPaymentSettings(true);
    try {
      const updatedPayload: PlatformPaymentSettings = {
        ...paymentSettings,
        upiId: normalizedUpiId,
        qrCodeUrl: nextQrCodeUrl
      };
      await dbPlatformPayments.savePaymentSettings(
        updatedPayload,
        auth?.currentUser?.email || 'admin@lensmaster.com'
      );
      setPaymentSettings(updatedPayload);
      setFormSuccess(
        paymentSettings.upiEnabled
          ? `Payment settings saved & UPI QR generated for ${normalizedUpiId}!`
          : 'Bank Transfer payment settings saved successfully!'
      );
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save payment settings.');
    } finally {
      setSavingPaymentSettings(false);
    }
  };

  const handleDownloadAdminQr = () => {
    const src = generatedQrPreview || paymentSettings.qrCodeUrl;
    if (!src) {
      setFormError('No valid UPI QR code is available to download.');
      return;
    }
    const safeUpi = (paymentSettings.upiId || 'upi').replace(/[^a-zA-Z0-9._-]/g, '_');
    downloadQrDataUrl(src, `LensMaster-UPI-QR-${safeUpi}.png`);
  };

  const handleConfirmApprovePayment = async () => {
    if (!approvingPayment || !isSuper) return;
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);
    try {
      const res = await dbPlatformPayments.approvePaymentRequest(
        approvingPayment.id,
        auth?.currentUser?.email || 'admin@lensmaster.com',
        approvalNotesInput
      );
      setFormSuccess(
        `Payment approved for ${approvingPayment.studioName}! Receipt ${res.receiptNumber} issued and ${approvingPayment.planName} activated until ${new Date(res.subscriptionExpiryDate).toLocaleDateString()}.`
      );
      setApprovingPayment(null);
      setApprovalNotesInput('');
      await loadAllData();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to approve subscription payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRejectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingPayment || !isSuper) return;
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);
    try {
      await dbPlatformPayments.rejectPaymentRequest(
        rejectingPayment.id,
        auth?.currentUser?.email || 'admin@lensmaster.com',
        rejectionReasonInput
      );
      setFormSuccess(
        `Payment request (${rejectingPayment.transactionId}) for ${rejectingPayment.studioName} rejected.`
      );
      setRejectingPayment(null);
      setRejectionReasonInput('');
      await loadAllData();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to reject payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (studioId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      setSubmitting(true);
      await dbAdmin.updateStudioStatus(studioId, newStatus);
      setFormSuccess(`Studio ${studioId} set to ${newStatus}`);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to change status: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    const targetStudioId = newStudio.id.trim() || 'std_' + Math.random().toString(36).substring(2, 11);

    try {
      await dbAdmin.createStudioManually(
        targetStudioId,
        newStudio.businessName,
        newStudio.ownerName,
        newStudio.email.trim().toLowerCase(),
        newStudio.mobileNumber,
        newStudio.address,
        newStudio.plan,
        newStudio.status
      );

      setFormSuccess(`Studio '${newStudio.businessName}' successfully created with ID: ${targetStudioId}`);
      setShowAddStudio(false);
      setNewStudio({
        id: '',
        businessName: '',
        ownerName: '',
        email: '',
        mobileNumber: '',
        address: '',
        plan: 'Free Trial',
        status: 'active'
      });
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to manually create studio: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const updatedStudioName = (editingStudio.studioName || editingStudio.businessName || '').trim();
    if (!updatedStudioName) {
      setFormError('Studio Name cannot be empty.');
      return;
    }

    const safePlan = (editingStudio.plan || 'Free Trial').trim() || 'Free Trial';
    const safeStatus: 'active' | 'suspended' = editingStudio.status === 'suspended' ? 'suspended' : 'active';
    const safeOwner = (editingStudio.ownerName || '').trim();
    const safeEmail = (editingStudio.email || '').trim().toLowerCase();
    const safeMobile = (editingStudio.mobileNumber || '').trim();
    const safeAddress = (editingStudio.address || '').trim();
    const isPremPlan =
      safePlan.toLowerCase().includes('premium') ||
      safePlan.toLowerCase().includes('enterprise') ||
      safePlan.toLowerCase().includes('pro') ||
      safePlan.toLowerCase().includes('basic');

    setSubmitting(true);

    try {
      await dbAdmin.updateStudioDetails(editingStudio.id, {
        studioName: updatedStudioName,
        businessName: updatedStudioName,
        ownerName: safeOwner,
        email: safeEmail,
        mobileNumber: safeMobile,
        phone: safeMobile,
        address: safeAddress,
        plan: safePlan,
        status: safeStatus,
        isPremium: isPremPlan
      });

      // Optimistically reflect in UI immediately (live onSnapshot will also confirm)
      setStudios((prev) =>
        prev.map((item) =>
          item.id === editingStudio.id
            ? {
                ...item,
                studioName: updatedStudioName,
                businessName: updatedStudioName,
                ownerName: safeOwner,
                email: safeEmail,
                mobileNumber: safeMobile,
                phone: safeMobile,
                address: safeAddress,
                plan: safePlan,
                status: safeStatus,
                isPremium: isPremPlan,
              }
            : item
        )
      );

      setEditingStudio(null);
      setFormSuccess(`Studio '${updatedStudioName}' details updated successfully.`);
    } catch (err: any) {
      console.error('handleUpdateStudio error:', err);
      setFormError(`Failed to update studio: ${err?.message || 'Unknown error'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    try {
      let finalUid = newUser.uid.trim();

      if (newUser.createAuth) {
        if (!newUser.password || newUser.password.length < 6) {
          throw new Error("A strong password (at least 6 characters) is required to register an Auth user.");
        }
        // Initialize secondary app safely to prevent active admin logout
        const secApp = getApps().find(app => app.name === 'secondary') || initializeApp(firebaseConfig, 'secondary');
        const secondaryAuth = getAuth(secApp);
        
        const userCred = await createUserWithEmailAndPassword(secondaryAuth, newUser.email.trim().toLowerCase(), newUser.password);
        finalUid = userCred.user.uid;
      }

      if (!finalUid) {
        throw new Error("Either provide an existing Authentication UID or choose 'Create Firebase Auth Account' to generate one.");
      }

      await dbAdmin.createUserManually(
        finalUid,
        newUser.email.trim().toLowerCase(),
        newUser.ownerName,
        newUser.role,
        newUser.studioId
      );

      setFormSuccess(`User account for '${newUser.ownerName}' created successfully. UID: ${finalUid}`);
      setShowAddUser(false);
      setNewUser({
        uid: '',
        email: '',
        password: '',
        ownerName: '',
        role: 'owner',
        studioId: '',
        createAuth: true
      });
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to create user: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    try {
      await dbAdmin.updateUserDetails(editingUser.id, {
        ownerName: editingUser.ownerName,
        email: editingUser.email.trim().toLowerCase(),
        role: editingUser.role,
        studioId: editingUser.studioId
      });

      setFormSuccess(`User details for '${editingUser.ownerName}' updated successfully.`);
      setEditingUser(null);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to update user: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelinkUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    try {
      if (!relinkForm.uid || !relinkForm.email) {
        throw new Error("UID and Email address are required to repair link.");
      }
      await dbAdmin.createUserManually(
        relinkForm.uid.trim(),
        relinkForm.email.trim().toLowerCase(),
        relinkForm.ownerName || 'Studio Owner',
        relinkForm.role,
        relinkForm.studioId
      );
      setFormSuccess(`Successfully repair-linked user profile with Firestore for UID: ${relinkForm.uid}`);
      setRelinkForm({
        uid: '',
        email: '',
        studioId: '',
        role: 'owner',
        ownerName: ''
      });
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to repair link: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTrigger = (type: 'studio' | 'user', id: string, name: string) => {
    if (!isSuper) {
      setFormError("Only Super Admin has permissions to delete system records.");
      return;
    }
    setDeleteDialog({
      show: true,
      type,
      id,
      name,
      deleteMode: 'firestore'
    });
  };

  const handleExecuteDelete = async () => {
    if (!deleteDialog) return;
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    try {
      if (deleteDialog.type === 'studio') {
        if (deleteDialog.deleteMode === 'firestore' || deleteDialog.deleteMode === 'both') {
          await dbAdmin.deleteStudio(deleteDialog.id);
          setFormSuccess(`Studio records deleted from Firestore for ID: ${deleteDialog.id}`);
        }
        if (deleteDialog.deleteMode === 'auth' || deleteDialog.deleteMode === 'both') {
          // Instruct how to delete or note that client SDK requires admin credentials/Console for arbitrary user deletion
          await dbAdmin.logAction('STUDIO_AUTH_CLEANUP_REQUESTED', `Authentication cleanup flagged for studio ${deleteDialog.id}`);
          setFormSuccess(prev => (prev ? prev + " | " : "") + `Auth record deletion requested. Please use Firebase console deep-link for full completion.`);
        }
      } else {
        if (deleteDialog.deleteMode === 'firestore' || deleteDialog.deleteMode === 'both') {
          await dbAdmin.deleteUser(deleteDialog.id);
          setFormSuccess(`User document deleted from Firestore for UID: ${deleteDialog.id}`);
        }
        if (deleteDialog.deleteMode === 'auth' || deleteDialog.deleteMode === 'both') {
          await dbAdmin.logAction('USER_AUTH_CLEANUP_REQUESTED', `Authentication deletion flagged for user UID: ${deleteDialog.id}`);
          setFormSuccess(prev => (prev ? prev + " | " : "") + `Auth cleanup flagged. Please use the Authentication panel deep link if necessary.`);
        }
      }

      setDeleteDialog(null);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to execute delete: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    setFormError(null);
    setFormSuccess(null);
    if (!email) return;
    try {
      setSubmitting(true);
      await sendPasswordResetEmail(auth, email);
      setFormSuccess(`Official password reset link successfully dispatched to ${email}!`);
      await dbAdmin.logAction('PASSWORD_RESET_DISPATCHED', `Reset email triggered for user ${email}`);
    } catch (err: any) {
      setFormError(`Failed to trigger reset: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRepairSubcollections = async (studioId: string) => {
    try {
      setSubmitting(true);
      await dbAdmin.repairMissingSubcollections(studioId);
      setFormSuccess(`Subcollections (customers, bookings, expenses, inventory) initialized successfully for Studio: ${studioId}`);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to repair subcollections: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncRecords = async () => {
    try {
      setSubmitting(true);
      const res = await dbAdmin.syncUserAndStudioRecords();
      setFormSuccess(`Sync Completed successfully! Verified and synchronized ${res.syncedCount} subcollection members.`);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to run record sync: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCleanOrphans = async () => {
    if (!confirm("Are you sure you want to clean up orphaned user records?")) return;
    try {
      setSubmitting(true);
      const res = await dbAdmin.deleteOrphanDocuments();
      setFormSuccess(`Orphans cleaned! Removed ${res.deletedUsers} orphaned user documents.`);
      await loadAllData();
    } catch (err: any) {
      setFormError(`Failed to clean orphans: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Filters
  const filteredStudios = studios.filter(s => {
    const term = studioSearch.trim().toLowerCase();
    if (!term) return true;
    const displayName = resolveStudioDisplayName(s).toLowerCase();
    return (
      displayName.includes(term) ||
      (s.studioName || '').toLowerCase().includes(term) ||
      (s.businessName || '').toLowerCase().includes(term) ||
      (s.name || '').toLowerCase().includes(term) ||
      (s.ownerName || '').toLowerCase().includes(term) ||
      (s.email || '').toLowerCase().includes(term) ||
      (s.mobileNumber || s.phone || '').toLowerCase().includes(term) ||
      (s.studioId || '').toLowerCase().includes(term) ||
      s.id.toLowerCase().includes(term)
    );
  });

  const filteredUsers = users.filter(u => {
    const term = userSearch.toLowerCase();
    return (
      (u.email || '').toLowerCase().includes(term) ||
      (u.ownerName || '').toLowerCase().includes(term) ||
      u.uid.toLowerCase().includes(term) ||
      (u.studioId || '').toLowerCase().includes(term)
    );
  });

  const filteredLogs = logs.filter(log => {
    if (logFilter === 'all') return true;
    if (logFilter === 'errors') return log.actionType?.toLowerCase().includes('error') || log.message?.toLowerCase().includes('fail');
    if (logFilter === 'auth') return log.actionType?.toLowerCase().includes('auth') || log.actionType?.toLowerCase().includes('user');
    if (logFilter === 'studio') return log.actionType?.toLowerCase().includes('studio');
    return true;
  });

  const pendingPaymentsCount = paymentRequests.filter((p) => p.status === 'pending').length;

  const filteredPayments = paymentRequests.filter((p) => {
    if (paymentStatusFilter !== 'all' && p.status !== paymentStatusFilter) return false;
    const term = paymentSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      (p.studioName || '').toLowerCase().includes(term) ||
      (p.studioId || '').toLowerCase().includes(term) ||
      (p.transactionId || '').toLowerCase().includes(term) ||
      (p.planName || '').toLowerCase().includes(term) ||
      (p.receiptNumber || '').toLowerCase().includes(term)
    );
  });

  const activeStudiosCount = studios.filter(s => s.status !== 'suspended').length;
  const suspendedStudiosCount = studios.filter(s => s.status === 'suspended').length;
  
  const verifiedPaymentRevenue = paymentRequests
    .filter((p) => p.status === 'approved')
    .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

  const totalSubRevenue = verifiedPaymentRevenue > 0
    ? verifiedPaymentRevenue
    : studios.reduce((acc, curr) => {
        return acc + resolvePlanEstimatedPrice(curr.plan, subscriptionPlans);
      }, 0);

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 font-sans selection:bg-orange-500/30 pb-16">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-[#0c1222] px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 sticky top-0 z-40 shadow-md">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-tr from-amber-500 to-orange-600 p-2.5 rounded-2xl shadow-lg shadow-orange-500/20 text-white">
            <ShieldCheck className="h-6 w-6 stroke-[2.25]" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              LensMaster Studio
            </h1>
            <p className="text-xs font-semibold text-orange-500 uppercase tracking-widest mt-0.5 flex items-center gap-1.5">
              <Activity className="h-3 w-3 animate-pulse" />
              {isSuper ? 'Super Admin Control Center' : 'Admin Operations Control'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 w-full sm:w-auto justify-end">
          <button
            onClick={loadAllData}
            disabled={loading}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 transition border border-slate-700/50 disabled:opacity-50"
            title="Refresh DB Snapshot"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          
          <div className="h-8 w-px bg-slate-800" />

          <button
            onClick={onSignOut}
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500 hover:text-white px-4 py-2 text-xs font-bold text-rose-400 transition"
          >
            Exit Workspace
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        
        {/* Loading Indicator or Alerts */}
        {formError && (
          <div className="flex items-start gap-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 text-sm text-rose-400 shadow-sm" id="admin-error-alert">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-500" />
            <div>
              <span className="font-bold">Error Occurred:</span> {formError}
            </div>
          </div>
        )}
        
        {formSuccess && (
          <div className="flex items-start gap-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 text-sm text-emerald-400 shadow-sm" id="admin-success-alert">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-500" />
            <div>
              <span className="font-bold">Operation Completed:</span> {formSuccess}
            </div>
          </div>
        )}

        {/* Global Statistics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0c1222] border border-slate-800/80 p-5 rounded-2xl flex items-center gap-4 shadow-xl">
            <div className="bg-blue-500/10 text-blue-400 p-3.5 rounded-xl border border-blue-500/20">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Studios</p>
              <p className="text-2xl font-black text-white mt-1">{studios.length}</p>
            </div>
          </div>

          <div className="bg-[#0c1222] border border-slate-800/80 p-5 rounded-2xl flex items-center gap-4 shadow-xl">
            <div className="bg-emerald-500/10 text-emerald-400 p-3.5 rounded-xl border border-emerald-500/20">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Active Studios</p>
              <p className="text-2xl font-black text-white mt-1">{activeStudiosCount}</p>
            </div>
          </div>

          <div className="bg-[#0c1222] border border-slate-800/80 p-5 rounded-2xl flex items-center gap-4 shadow-xl">
            <div className="bg-rose-500/10 text-rose-400 p-3.5 rounded-xl border border-rose-500/20">
              <UserX className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Suspended Studios</p>
              <p className="text-2xl font-black text-white mt-1">{suspendedStudiosCount}</p>
            </div>
          </div>

          <div className="bg-[#0c1222] border border-slate-800/80 p-5 rounded-2xl flex items-center gap-4 shadow-xl">
            <div className="bg-orange-500/10 text-orange-400 p-3.5 rounded-xl border border-orange-500/20">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Estimated Revenue</p>
              <p className="text-2xl font-black text-white mt-1">₹{totalSubRevenue.toLocaleString()}</p>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-slate-800 gap-1 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('studios')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 ${
              activeTab === 'studios' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Studio Management ({filteredStudios.length})
          </button>
          <button
            onClick={() => setActiveTab('payment_requests')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 flex items-center gap-2 ${
              activeTab === 'payment_requests' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            Payment Requests ({paymentRequests.length})
            {pendingPaymentsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-slate-950">
                {pendingPaymentsCount} Pending
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('subscription_plans')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 flex items-center gap-2 ${
              activeTab === 'subscription_plans' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crown className="h-4 w-4" />
            Subscription Plans ({subscriptionPlans.length})
          </button>
          <button
            onClick={() => setActiveTab('payment_settings')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 flex items-center gap-2 ${
              activeTab === 'payment_settings' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <QrCode className="h-4 w-4" />
            Payment Settings
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 ${
              activeTab === 'users' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            User Accounts ({filteredUsers.length})
          </button>
          <button
            onClick={() => setActiveTab('tools')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 ${
              activeTab === 'tools' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Emergency & Recovery
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition shrink-0 ${
              activeTab === 'logs' ? 'border-orange-500 text-orange-500 bg-orange-500/5' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Action Audit Logs ({filteredLogs.length})
          </button>
        </div>

        {/* Workspace Display Area */}
        <div className="bg-[#0c1222] border border-slate-800/80 rounded-[24px] shadow-2xl p-4 sm:p-6 min-h-[450px]">
          {loading ? (
            <div className="flex h-[350px] items-center justify-center">
              <div className="text-center space-y-2">
                <Loader2 className="h-8 w-8 text-orange-500 animate-spin mx-auto" />
                <p className="text-xs text-slate-400 font-mono">Synchronizing live records from cloud database...</p>
              </div>
            </div>
          ) : (
            <>
              {/* STUDIO MANAGEMENT TAB */}
              {activeTab === 'studios' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="relative w-full sm:max-w-md">
                      <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Filter studios by name, email or ID..."
                        value={studioSearch}
                        onChange={(e) => setStudioSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-[#070b13] px-4 py-3 pl-11 text-sm text-slate-100 placeholder-slate-500 focus:border-slate-700 focus:outline-none"
                      />
                    </div>
                    <button
                      onClick={() => setShowAddStudio(true)}
                      className="w-full sm:w-auto bg-orange-500 hover:bg-orange-600 active:scale-95 transition text-white text-xs font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/15"
                    >
                      <PlusCircle className="h-4 w-4" />
                      Add Studio Manually
                    </button>
                  </div>

                  {/* Studio Records Table */}
                  <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#070b13]">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                      <thead>
                        <tr className="bg-[#0c1222] border-b border-slate-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                          <th className="p-4 px-6">Studio Info</th>
                          <th className="p-4">Owner Contact</th>
                          <th className="p-4">Registered</th>
                          <th className="p-4">Subscription Plan</th>
                          <th className="p-4">Subscription Status</th>
                          <th className="p-4 text-right px-6">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-sm">
                        {filteredStudios.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-12 text-center text-slate-500">
                              No studio directories found matching filters.
                            </td>
                          </tr>
                        ) : (
                          filteredStudios.map((s) => {
                            const displayName = resolveStudioDisplayName(s);
                            const displayStudioId = s.studioId || s.id;
                            const displayMobile = s.mobileNumber || s.phone || '';
                            const regDateLabel = (() => {
                              if (!s.createdAt) return '—';
                              const d = new Date(s.createdAt);
                              return isNaN(d.getTime())
                                ? String(s.createdAt).slice(0, 10)
                                : d.toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  });
                            })();
                            const isSuspended = s.status === 'suspended';
                            const isPrem = s.isPremium || s.plan?.toLowerCase().includes('premium') || s.plan?.toLowerCase().includes('enterprise') || s.plan?.toLowerCase().includes('pro') || s.plan?.toLowerCase().includes('basic');
                            const isExpired =
                              s.subscriptionStatus === 'expired' ||
                              (s.subscriptionExpiryDate && new Date(s.subscriptionExpiryDate).getTime() < Date.now());
                            const subStatusLabel = isSuspended
                              ? 'Suspended'
                              : isExpired
                              ? 'Expired'
                              : s.subscriptionStatus === 'active'
                              ? 'Active'
                              : s.subscriptionStatus === 'pending'
                              ? 'Pending'
                              : isPrem
                              ? 'Active'
                              : 'Trial';
                            const subStatusBadgeClass = isSuspended
                              ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              : isExpired
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : subStatusLabel === 'Pending'
                              ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';

                            return (
                              <tr key={s.id} className="hover:bg-slate-800/20 group">
                                <td className="p-4 px-6">
                                  <p className="font-extrabold text-white group-hover:text-orange-400 transition">
                                    {displayName || 'Unnamed Studio'}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">ID: {displayStudioId}</p>
                                </td>
                                <td className="p-4">
                                  <p className="font-semibold text-slate-300">{s.ownerName || 'N/A'}</p>
                                  <p className="text-xs text-slate-500">{s.email || '—'}</p>
                                  <p className="text-xs text-slate-500 font-mono">{displayMobile || '—'}</p>
                                </td>
                                <td className="p-4 whitespace-nowrap">
                                  <p className="text-xs font-semibold text-slate-300">{regDateLabel}</p>
                                </td>
                                <td className="p-4">
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    isPrem ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-slate-800 text-slate-400 border border-slate-700/20'
                                  }`}>
                                    {isPrem ? `⭐ ${s.plan || 'Premium'}` : 'Free Trial'}
                                  </span>
                                  <p className="text-[11px] text-slate-500 mt-1 font-mono">{s.plan || 'Free Trial'}</p>
                                </td>
                                <td className="p-4">
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${subStatusBadgeClass}`}>
                                    {subStatusLabel}
                                  </span>
                                </td>
                                <td className="p-4 text-right px-6 space-x-2 whitespace-nowrap">
                                  {/* Quick Repair */}
                                  <button
                                    onClick={() => handleRepairSubcollections(s.id)}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 text-blue-400 hover:bg-blue-500 hover:text-white transition"
                                    title="Repair missing subcollections"
                                  >
                                    Repair Workspace
                                  </button>

                                  {/* Toggle Status */}
                                  <button
                                    onClick={() => handleToggleStatus(s.id, s.status)}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                                      isSuspended ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white' : 'bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500 hover:text-white'
                                    }`}
                                  >
                                    {isSuspended ? 'Activate' : 'Suspend'}
                                  </button>

                                  {/* Edit Details */}
                                  <button
                                    onClick={() =>
                                      setEditingStudio({
                                        ...s,
                                        studioName: displayName,
                                        businessName: displayName,
                                        mobileNumber: displayMobile,
                                        plan: s.plan || 'Free Trial',
                                        status: s.status || 'active',
                                      })
                                    }
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                                    title="Edit Studio Profile"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>

                                  {/* Delete Dialog trigger */}
                                  <button
                                    onClick={() => handleDeleteTrigger('studio', s.id, displayName || s.id)}
                                    disabled={!isSuper}
                                    className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition disabled:opacity-30 disabled:hover:bg-rose-500/10 disabled:hover:text-rose-400"
                                    title="Delete Studio Record"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* USER MANAGEMENT TAB */}
              {activeTab === 'users' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="relative w-full sm:max-w-md">
                      <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search users by email, name or UID..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-[#070b13] px-4 py-3 pl-11 text-sm text-slate-100 placeholder-slate-500 focus:border-slate-700 focus:outline-none"
                      />
                    </div>
                    <button
                      onClick={() => setShowAddUser(true)}
                      className="w-full sm:w-auto bg-orange-500 hover:bg-orange-600 active:scale-95 transition text-white text-xs font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/15"
                    >
                      <UserPlus className="h-4 w-4" />
                      Add User Manually
                    </button>
                  </div>

                  {/* Users Records Table */}
                  <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#070b13]">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                      <thead>
                        <tr className="bg-[#0c1222] border-b border-slate-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                          <th className="p-4 px-6">User / Profile</th>
                          <th className="p-4">Authentication UID</th>
                          <th className="p-4">Studio Association</th>
                          <th className="p-4">Access Role</th>
                          <th className="p-4 text-right px-6">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-sm">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-12 text-center text-slate-500">
                              No user profiles registered.
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => {
                            const isSystemAdmin = u.role === 'admin' || u.role === 'super_admin';
                            return (
                              <tr key={u.uid || u.id} className="hover:bg-slate-800/20 group">
                                <td className="p-4 px-6">
                                  <p className="font-extrabold text-white group-hover:text-orange-400 transition">{u.ownerName || 'User Account'}</p>
                                  <p className="text-xs text-slate-400 mt-0.5">{u.email}</p>
                                </td>
                                <td className="p-4 font-mono text-xs text-slate-400">
                                  {u.uid || u.id}
                                </td>
                                <td className="p-4 font-mono text-xs text-slate-400">
                                  {u.studioId ? (
                                    <span className="text-slate-300 hover:underline">{u.studioId}</span>
                                  ) : (
                                    <span className="text-amber-500 font-bold">⚠️ Unlinked</span>
                                  )}
                                </td>
                                <td className="p-4">
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    isSystemAdmin ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-slate-800 text-slate-400 border border-slate-800'
                                  }`}>
                                    {u.role || 'owner'}
                                  </span>
                                </td>
                                <td className="p-4 text-right px-6 space-x-2">
                                  {/* Reset Password */}
                                  <button
                                    onClick={() => handleResetPassword(u.email)}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                                    title="Dispatches official password reset email"
                                  >
                                    Reset Password
                                  </button>

                                  {/* Edit Details */}
                                  <button
                                    onClick={() => setEditingUser({ id: u.id || u.uid, ...u })}
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                                    title="Edit User Profile details"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>

                                  {/* Delete trigger */}
                                  <button
                                    onClick={() => handleDeleteTrigger('user', u.id || u.uid, u.ownerName || u.email)}
                                    disabled={!isSuper}
                                    className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition disabled:opacity-30 disabled:hover:bg-rose-500/10 disabled:hover:text-rose-400"
                                    title="Delete User Records"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* EMERGENCY & RECOVERY ACTIONS TAB */}
              {activeTab === 'tools' && (
                <div className="space-y-6">
                  {/* APPLICATION BRANDING & LOGO MANAGEMENT */}
                  <div className="border border-blue-500/20 bg-blue-500/5 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="font-extrabold text-white text-base flex items-center gap-2">
                          <Sparkles className="h-5 w-5 text-blue-400" />
                          Global Application Branding & Login Logo
                        </p>
                        <p className="text-xs text-slate-400">
                          Upload or update the official application logo displayed on Login, Registration, OTP, Forgot Password, and App Loading screens.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center bg-[#070b13] p-4 rounded-xl border border-slate-800">
                      {/* Logo Preview */}
                      <div className="flex flex-col items-center justify-center p-3 bg-[#0c1222] border border-slate-800 rounded-xl">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Live Logo Preview</p>
                        <div className="flex items-center justify-center max-w-[120px] max-h-[120px] p-2 bg-white rounded-xl shadow-md border border-slate-200">
                          <img 
                            src={appLogoInput || defaultAppLogo} 
                            alt="Application Logo Preview" 
                            className="max-w-[100px] max-h-[100px] w-auto h-auto object-contain rounded-lg"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = defaultAppLogo;
                            }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-500 font-semibold mt-2">
                          {appLogoInput ? 'Custom System Logo' : 'Default Asset Logo'}
                        </p>
                      </div>

                      {/* Input & Upload Controls */}
                      <div className="md:col-span-3 space-y-3">
                        <div>
                          <label className="block text-slate-300 text-xs font-bold mb-1.5">
                            Upload Logo Image (PNG, WebP, SVG, Max 120x120px recommended)
                          </label>
                          <div className="flex flex-wrap gap-2 items-center">
                            <input 
                              type="file" 
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  if (file.size > 2 * 1024 * 1024) {
                                    setFormError("Logo file must be smaller than 2MB.");
                                    return;
                                  }
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    setAppLogoInput(reader.result as string);
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                              className="text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                            />
                            {appLogoInput && (
                              <button
                                type="button"
                                onClick={() => setAppLogoInput('')}
                                className="text-xs font-bold text-rose-400 hover:text-rose-300 px-3 py-1.5 rounded-lg border border-rose-500/20 hover:bg-rose-500/10 transition"
                              >
                                Reset to Default Logo
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-slate-400 text-[11px] font-semibold mb-1">
                            Or enter direct image URL:
                          </label>
                          <input 
                            type="text" 
                            placeholder="https://example.com/logo.png"
                            value={appLogoInput}
                            onChange={(e) => setAppLogoInput(e.target.value)}
                            className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                          />
                        </div>

                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            disabled={savingBranding}
                            onClick={async () => {
                              try {
                                setSavingBranding(true);
                                await dbSystemSettings.saveApplicationLogo(appLogoInput);
                                setFormSuccess("Application branding logo saved successfully across all auth and loading screens!");
                              } catch (err: any) {
                                setFormError(`Failed to save logo: ${err.message}`);
                              } finally {
                                setSavingBranding(false);
                              }
                            }}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-5 text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
                          >
                            {savingBranding ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Saving Logo...
                              </>
                            ) : (
                              <>
                                <Save className="h-4 w-4" />
                                Save Application Logo
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border border-amber-500/20 bg-amber-500/5 rounded-2xl p-4 flex gap-3.5 items-start">
                    <ShieldAlert className="h-6 w-6 text-amber-500 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <p className="font-extrabold text-amber-400 text-sm">Emergency System Recovery & Diagnostics</p>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        These tools bypass normal client operations to directly examine, audit, rebuild, and link backend documents. Use these actions to repair customer registration failures, fix broken user profile mappings, or align structural schemas. Only execute during active troubleshooting.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Action Cards Panel */}
                    <div className="lg:col-span-2 space-y-4">
                      <p className="font-extrabold text-white text-base">Quick Maintenance Audits</p>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Sync records */}
                        <div className="border border-slate-800 bg-[#070b13] p-5 rounded-xl space-y-3 flex flex-col justify-between hover:border-slate-700 transition">
                          <div className="space-y-1.5">
                            <p className="font-bold text-white text-sm">Sync User & Studio Records</p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Crawls through all existing users and ensures that their respective tenant-subcollection documents inside studios/{'{id}'}/users have valid relational sync.
                            </p>
                          </div>
                          <button
                            onClick={handleSyncRecords}
                            disabled={submitting}
                            className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-2 px-3 text-xs rounded-lg border border-slate-700"
                          >
                            Synchronize Relational Records
                          </button>
                        </div>

                        {/* Clean Orphans */}
                        <div className="border border-slate-800 bg-[#070b13] p-5 rounded-xl space-y-3 flex flex-col justify-between hover:border-slate-700 transition">
                          <div className="space-y-1.5">
                            <p className="font-bold text-white text-sm">Prune Orphan Documents</p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Scans the Firestore database for user profile records that reference deleted or missing studio profiles and cleans them up to restore indices.
                            </p>
                          </div>
                          <button
                            onClick={handleCleanOrphans}
                            disabled={submitting}
                            className="w-full bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white font-bold py-2 px-3 text-xs rounded-lg transition"
                          >
                            Delete Orphan Profiles
                          </button>
                        </div>

                        {/* Create Demo Studio */}
                        <div className="border border-slate-800 bg-[#070b13] p-5 rounded-xl space-y-3 flex flex-col justify-between hover:border-slate-700 transition sm:col-span-2">
                          <div className="space-y-1.5">
                            <p className="font-bold text-white text-sm">Provision Workspace Diagnostics Link</p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Need to verify Firebase integration directly? Generating a diagnostics demo studio automatically sets up correct subcollection constraints so you can test if security rules and reads function perfectly under real workloads.
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={async () => {
                                try {
                                  setSubmitting(true);
                                  const dId = await dbAdmin.createDemoStudio("Diagnostics Lens Studio", "Diagnostics Operator", "diagnostics@lensmaster.com");
                                  setFormSuccess(`Diagnostics Demo workspace populated successfully under ID: ${dId}`);
                                  await loadAllData();
                                } catch (e: any) {
                                  setFormError(`Failed: ${e.message}`);
                                } finally {
                                  setSubmitting(false);
                                }
                              }}
                              disabled={submitting}
                              className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2 px-4 text-xs rounded-lg shadow-md transition"
                            >
                              Seed Diagnostics Demo Workspace
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Re-link UID manual mapper */}
                    <div className="border border-slate-800 bg-[#070b13] p-5 rounded-2xl space-y-4">
                      <div className="space-y-1">
                        <p className="font-extrabold text-white text-sm flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-orange-500" />
                          Repair Auth UID Mapping
                        </p>
                        <p className="text-3xs text-slate-400">
                          If a customer registration process fails midway, use this form to link an existing Authentication UID to a newly created or reconstructed Studio Firestore document.
                        </p>
                      </div>

                      <form onSubmit={handleRelinkUser} className="space-y-3 pt-2">
                        <div>
                          <label className="block text-slate-400 text-3xs font-bold mb-1">Firebase Authentication UID</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. AIzaSy..."
                            value={relinkForm.uid}
                            onChange={(e) => setRelinkForm({...relinkForm, uid: e.target.value})}
                            className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3.5 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 text-3xs font-bold mb-1">User Email</label>
                          <input
                            type="email"
                            required
                            placeholder="owner@email.com"
                            value={relinkForm.email}
                            onChange={(e) => setRelinkForm({...relinkForm, email: e.target.value})}
                            className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3.5 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 text-3xs font-bold mb-1">Full Name</label>
                          <input
                            type="text"
                            placeholder="John Doe"
                            value={relinkForm.ownerName}
                            onChange={(e) => setRelinkForm({...relinkForm, ownerName: e.target.value})}
                            className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3.5 py-2 text-xs text-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-400 text-3xs font-bold mb-1">Role</label>
                            <select
                              value={relinkForm.role}
                              onChange={(e) => setRelinkForm({...relinkForm, role: e.target.value})}
                              className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3 py-2 text-xs text-white"
                            >
                              <option value="owner">owner</option>
                              <option value="staff">staff</option>
                              <option value="admin">admin</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-slate-400 text-3xs font-bold mb-1">Studio ID</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. std_..."
                              value={relinkForm.studioId}
                              onChange={(e) => setRelinkForm({...relinkForm, studioId: e.target.value})}
                              className="w-full rounded-lg border border-slate-800 bg-[#0c1222] px-3.5 py-2 text-xs text-white"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full bg-[#f97316] hover:bg-orange-600 transition font-bold py-2 text-xs rounded-xl flex items-center justify-center gap-1 mt-4"
                        >
                          Repair Connection Mapping
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* PAYMENT VERIFICATION REQUESTS TAB */}
              {activeTab === 'payment_requests' && (
                <div className="space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                        <CreditCard className="h-5 w-5 text-orange-500" />
                        Subscription Payment Verification Queue
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Verify UTR / payment proof screenshots before activating paid studio subscriptions.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto">
                      <div className="relative flex-1 sm:w-64">
                        <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Search studio, ID, UTR, receipt..."
                          value={paymentSearch}
                          onChange={(e) => setPaymentSearch(e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-[#070b13] px-3.5 py-2 pl-10 text-xs text-slate-100 placeholder-slate-500 focus:border-slate-700 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#070b13] p-1">
                        {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setPaymentStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition ${
                              paymentStatusFilter === st
                                ? 'bg-orange-500 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Requests Table */}
                  <div className="overflow-x-auto border border-slate-800 rounded-2xl bg-[#070b13]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-900/40">
                          <th className="py-3.5 px-4">Studio</th>
                          <th className="py-3.5 px-4">Plan & Validity</th>
                          <th className="py-3.5 px-4">Amount</th>
                          <th className="py-3.5 px-4">Transaction ID / UTR</th>
                          <th className="py-3.5 px-4">Payment Proof</th>
                          <th className="py-3.5 px-4">Payment Date</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-xs">
                        {filteredPayments.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-14 text-center text-slate-500">
                              No subscription payment requests match the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredPayments.map((req) => (
                            <tr key={req.id} className="hover:bg-slate-800/20 transition">
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-white">{req.studioName}</div>
                                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                  ID: {req.studioId}
                                </div>
                                {req.studioEmail && (
                                  <div className="text-[10px] text-slate-500">{req.studioEmail}</div>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-slate-200">{req.planName}</div>
                                <div className="text-[11px] text-slate-400">
                                  {req.billingDurationLabel} ({req.validityDays} days)
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-extrabold text-white tabular-nums">
                                ₹{Number(req.amount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-mono font-bold text-amber-300">
                                  {req.transactionId}
                                </div>
                                <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                                  {req.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'UPI'}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => setProofPreviewPayment(req)}
                                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-blue-400 hover:text-blue-300 hover:border-blue-500/40 transition"
                                >
                                  {req.paymentProofType !== 'application/pdf' && req.paymentProofUrl ? (
                                    <img
                                      src={req.paymentProofUrl}
                                      alt="Proof thumbnail"
                                      className="h-6 w-6 rounded object-cover border border-slate-700"
                                    />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                  View Payment Proof
                                </button>
                              </td>
                              <td className="py-3.5 px-4 text-slate-300">
                                <div>{req.paymentDate || new Date(req.createdAt).toLocaleDateString()}</div>
                                <div className="text-[10px] text-slate-500">
                                  {new Date(req.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                {req.status === 'pending' && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-[10px] font-bold text-amber-400">
                                    <Clock className="h-3 w-3" /> Pending Review
                                  </span>
                                )}
                                {req.status === 'approved' && (
                                  <div>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-bold text-emerald-400">
                                      <CheckCircle2 className="h-3 w-3" /> Approved
                                    </span>
                                    {req.receiptNumber && (
                                      <div className="text-[10px] text-slate-400 font-mono mt-1">
                                        {req.receiptNumber}
                                      </div>
                                    )}
                                  </div>
                                )}
                                {req.status === 'rejected' && (
                                  <div>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/30 px-2.5 py-1 text-[10px] font-bold text-rose-400">
                                      <Ban className="h-3 w-3" /> Rejected
                                    </span>
                                    {req.rejectionReason && (
                                      <div className="text-[10px] text-rose-300/80 mt-1 max-w-[160px] truncate" title={req.rejectionReason}>
                                        {req.rejectionReason}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {req.status === 'pending' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!isSuper || submitting}
                                      onClick={() => {
                                        setApprovingPayment(req);
                                        setApprovalNotesInput('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-3 py-1.5 text-[11px] font-bold transition"
                                      title="Approve Payment & Activate Subscription"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!isSuper || submitting}
                                      onClick={() => {
                                        setRejectingPayment(req);
                                        setRejectionReasonInput('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-300 hover:text-white disabled:opacity-40 px-3 py-1.5 text-[11px] font-bold transition"
                                      title="Reject Payment"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                      Reject
                                    </button>
                                  </div>
                                ) : req.status === 'approved' ? (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptPayment(req)}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 px-3 py-1.5 text-[11px] font-bold transition"
                                  >
                                    <Receipt className="h-3.5 w-3.5" />
                                    Receipt
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-500 italic">Closed</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUPER ADMIN PAYMENT SETTINGS TAB */}
              {activeTab === 'payment_settings' && (
                <form onSubmit={handleSavePaymentSettings} className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                        <QrCode className="h-5 w-5 text-orange-500" />
                        Super Admin Payment Settings
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Configure UPI QR Code, UPI ID, and Bank Transfer account details displayed to studios during subscription checkout.
                      </p>
                    </div>
                    {paymentSettings.updatedAt && (
                      <div className="text-[11px] text-slate-400 font-mono">
                        Last updated: {new Date(paymentSettings.updatedAt).toLocaleString()}
                      </div>
                    )}
                  </div>

                  {!isSuper && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                      Only Super Admin accounts can modify platform payment collection settings.
                    </div>
                  )}

                  {/* Payment Method Toggles */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#070b13] p-4 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center border border-blue-500/20">
                          <QrCode className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white">Enable UPI Payment</p>
                          <p className="text-[11px] text-slate-400">Show UPI ID and QR code in studio checkout</p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!isSuper}
                        checked={paymentSettings.upiEnabled}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({ ...prev, upiEnabled: e.target.checked }))
                        }
                        className="h-5 w-5 rounded border-slate-700 bg-slate-900 accent-orange-500"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#070b13] p-4 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                          <Landmark className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white">Enable Bank Transfer (NEFT / IMPS / RTGS)</p>
                          <p className="text-[11px] text-slate-400">Show bank account details in studio checkout</p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!isSuper}
                        checked={paymentSettings.bankTransferEnabled}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({
                            ...prev,
                            bankTransferEnabled: e.target.checked
                          }))
                        }
                        className="h-5 w-5 rounded border-slate-700 bg-slate-900 accent-orange-500"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* UPI & Bank Fields */}
                    <div className="lg:col-span-2 bg-[#070b13] border border-slate-800 rounded-2xl p-5 space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        UPI & Bank Account Details
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            UPI ID
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. lensmaster@okaxis"
                            value={paymentSettings.upiId}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({ ...prev, upiId: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Account Holder Name
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. LensMaster Solutions Pvt Ltd"
                            value={paymentSettings.accountHolderName}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({
                                ...prev,
                                accountHolderName: e.target.value
                              }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Bank Name
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. HDFC Bank"
                            value={paymentSettings.bankName}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({ ...prev, bankName: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Account Number
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. 50200012345678"
                            value={paymentSettings.accountNumber}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({
                                ...prev,
                                accountNumber: e.target.value
                              }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white font-mono placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            IFSC Code
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. HDFC0001234"
                            value={paymentSettings.ifscCode}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({
                                ...prev,
                                ifscCode: e.target.value.toUpperCase()
                              }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white font-mono uppercase placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Branch Name
                          </label>
                          <input
                            type="text"
                            disabled={!isSuper}
                            placeholder="e.g. MG Road Branch, Bengaluru"
                            value={paymentSettings.branchName}
                            onChange={(e) =>
                              setPaymentSettings((prev) => ({
                                ...prev,
                                branchName: e.target.value
                              }))
                            }
                            className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Payment Instructions for Studios
                        </label>
                        <textarea
                          rows={4}
                          disabled={!isSuper}
                          placeholder="Step-by-step instructions shown below QR/Bank details during subscription purchase..."
                          value={paymentSettings.paymentInstructions}
                          onChange={(e) =>
                            setPaymentSettings((prev) => ({
                              ...prev,
                              paymentInstructions: e.target.value
                            }))
                          }
                          className="w-full rounded-xl border border-slate-800 bg-[#0c1222] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Auto-Generated UPI QR Code Preview & Download Card */}
                    <div className="bg-[#070b13] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                            Generated UPI QR Code
                          </h3>
                          {paymentSettings.upiEnabled && generatedQrPreview && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Live
                            </span>
                          )}
                        </div>

                        <div className="aspect-square max-h-64 mx-auto w-full rounded-2xl border-2 border-dashed border-slate-700 bg-[#0c1222] flex items-center justify-center overflow-hidden p-3">
                          {!paymentSettings.upiEnabled ? (
                            <div className="text-center space-y-2 p-4">
                              <Landmark className="h-10 w-10 text-slate-600 mx-auto" />
                              <p className="text-[11px] text-slate-400">
                                UPI Payment is disabled. Enable UPI Payment above to generate a scannable QR code.
                              </p>
                            </div>
                          ) : generatingQr ? (
                            <div className="text-center space-y-2 p-4">
                              <Loader2 className="h-8 w-8 text-orange-500 animate-spin mx-auto" />
                              <p className="text-[11px] text-slate-400">Generating UPI QR...</p>
                            </div>
                          ) : generatedQrPreview ? (
                            <div className="bg-white rounded-xl p-2.5 shadow-md flex flex-col items-center">
                              <img
                                src={generatedQrPreview}
                                alt={`UPI QR for ${paymentSettings.upiId}`}
                                className="max-h-44 max-w-full object-contain"
                              />
                              <p className="text-[10px] font-mono font-bold text-slate-800 mt-1 truncate max-w-[180px]">
                                {paymentSettings.upiId}
                              </p>
                            </div>
                          ) : (
                            <div className="text-center space-y-2 p-4">
                              <QrCode className="h-10 w-10 text-slate-600 mx-auto" />
                              <p className="text-[11px] text-rose-400 leading-relaxed">
                                {qrGenError || 'Enter a valid UPI ID (e.g. studio@okaxis) to preview QR.'}
                              </p>
                            </div>
                          )}
                        </div>

                        {paymentSettings.upiEnabled && generatedUpiUri && (
                          <div className="rounded-xl border border-slate-800 bg-[#0c1222] p-2.5 text-[10px] text-slate-400 font-mono break-all">
                            {generatedUpiUri}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={!paymentSettings.upiEnabled || !generatedQrPreview}
                          onClick={handleDownloadAdminQr}
                          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-4 py-2.5 text-xs font-bold text-white transition"
                        >
                          <Download className="h-4 w-4 text-orange-500" />
                          Download Generated QR Code
                        </button>
                        <p className="text-[10px] text-slate-500 text-center">
                          QR updates automatically whenever UPI ID or Account Holder Name changes. Bank details are optional when UPI is active.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={!isSuper || savingPaymentSettings}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-6 py-3 text-xs font-bold shadow-lg shadow-orange-500/20 transition"
                    >
                      {savingPaymentSettings ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      {savingPaymentSettings ? 'Saving Payment Settings...' : 'Save Payment Settings'}
                    </button>
                  </div>
                </form>
              )}

              {/* SUBSCRIPTION PLANS, PRICING & DISCOUNTS TAB */}
              {activeTab === 'subscription_plans' && (
                <SubscriptionPlansManager
                  plans={subscriptionPlans}
                  onSave={handleSaveSubscriptionPlans}
                  onReset={handleResetSubscriptionPlans}
                  isSuper={isSuper}
                  lastUpdatedAt={plansMeta.updatedAt}
                  lastUpdatedBy={plansMeta.updatedBy}
                />
              )}

              {/* ACTION AUDIT LOGS TAB */}
              {activeTab === 'logs' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-orange-500 animate-pulse" />
                      Visualizing active platform operations & Firestore updates
                    </p>
                    <div className="flex gap-2 w-full sm:w-auto">
                      <select
                        value={logFilter}
                        onChange={(e) => setLogFilter(e.target.value)}
                        className="rounded-xl border border-slate-800 bg-[#070b13] px-3.5 py-2 text-xs text-slate-200"
                      >
                        <option value="all">All Logs</option>
                        <option value="errors">Error Logs Only</option>
                        <option value="auth">Auth & User Events</option>
                        <option value="studio">Studio Directory Updates</option>
                      </select>
                    </div>
                  </div>

                  <div className="border border-slate-800 rounded-xl bg-[#070b13] max-h-[500px] overflow-y-auto font-mono text-xs">
                    {filteredLogs.length === 0 ? (
                      <p className="p-12 text-center text-slate-500">No matching operations log found in the registry.</p>
                    ) : (
                      <div className="divide-y divide-slate-800/40">
                        {filteredLogs.map((log) => {
                          const isErr = log.actionType?.toLowerCase().includes('error') || log.message?.toLowerCase().includes('fail');
                          return (
                            <div key={log.id} className="p-3.5 px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between hover:bg-slate-800/10 gap-2">
                              <div className="space-y-1">
                                <span className={`inline-block rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                                  isErr ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
                                }`}>
                                  {log.actionType}
                                </span>
                                <p className="text-slate-300 font-medium text-xs pt-1">{log.message}</p>
                              </div>
                              <div className="text-right text-[10px] text-slate-500 font-mono">
                                <p>{log.timestamp ? new Date(log.timestamp).toLocaleString() : ''}</p>
                                <p className="text-slate-600 font-bold">{log.adminEmail}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* =========================================================================
                                     MODALS & FORMS OVERLAYS 
         ========================================================================= */}
      
      <AnimatePresence>
        {/* ADD MANUALLY STUDIO MODAL */}
        {showAddStudio && (
          <div className="fixed inset-0 bg-[#04060b]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                  <Building2 className="h-5 w-5 text-orange-500" />
                  Add New Studio Profile
                </div>
                <button onClick={() => setShowAddStudio(false)} className="text-slate-400 hover:text-white p-1 rounded-lg">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateStudio} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Custom Studio ID (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. std_vikas"
                      value={newStudio.id}
                      onChange={(e) => setNewStudio({...newStudio, id: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Business Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Vikas Studio"
                      value={newStudio.businessName}
                      onChange={(e) => setNewStudio({...newStudio, businessName: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Owner Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="John Doe"
                      value={newStudio.ownerName}
                      onChange={(e) => setNewStudio({...newStudio, ownerName: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Owner Email</label>
                    <input
                      type="email"
                      required
                      placeholder="owner@example.com"
                      value={newStudio.email}
                      onChange={(e) => setNewStudio({...newStudio, email: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Mobile Number</label>
                    <input
                      type="text"
                      placeholder="+91 9999988888"
                      value={newStudio.mobileNumber}
                      onChange={(e) => setNewStudio({...newStudio, mobileNumber: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Assigned Plan</label>
                    <select
                      value={newStudio.plan}
                      onChange={(e) => setNewStudio({...newStudio, plan: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-2.5 py-2 text-xs text-white"
                    >
                      {subscriptionPlans.map((p) => (
                        <option key={p.id} value={p.planId}>
                          {p.name} ({p.durationLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 text-3xs font-bold mb-1">Studio Address</label>
                  <textarea
                    placeholder="Physical studio address location details..."
                    value={newStudio.address}
                    onChange={(e) => setNewStudio({...newStudio, address: e.target.value})}
                    className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white h-16 resize-none"
                  />
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddStudio(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Create Studio Record
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* EDIT STUDIO DETAILS MODAL */}
        {editingStudio && (
          <div className="fixed inset-0 bg-[#04060b]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                  <Building2 className="h-5 w-5 text-orange-500" />
                  Edit Studio Workspace Settings
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setEditingStudio(null);
                  }}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {formError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-300 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateStudio} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Studio Name</label>
                    <input
                      type="text"
                      required
                      value={editingStudio.studioName ?? editingStudio.businessName ?? ''}
                      onChange={(e) =>
                        setEditingStudio({
                          ...editingStudio,
                          studioName: e.target.value,
                          businessName: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Owner Name</label>
                    <input
                      type="text"
                      required
                      value={editingStudio.ownerName || ''}
                      onChange={(e) => setEditingStudio({...editingStudio, ownerName: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Owner Email</label>
                    <input
                      type="email"
                      required
                      value={editingStudio.email || ''}
                      onChange={(e) => setEditingStudio({...editingStudio, email: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Mobile Number</label>
                    <input
                      type="text"
                      value={editingStudio.mobileNumber || ''}
                      onChange={(e) => setEditingStudio({...editingStudio, mobileNumber: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Assigned Plan</label>
                    <select
                      value={editingStudio.plan || 'Free Trial'}
                      onChange={(e) => setEditingStudio({...editingStudio, plan: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-2 py-2 text-xs text-white"
                    >
                      {subscriptionPlans.map((p) => (
                        <option key={p.id} value={p.planId}>
                          {p.name} ({p.durationLabel})
                        </option>
                      ))}
                      {editingStudio.plan &&
                        !subscriptionPlans.some((p) => p.planId === editingStudio.plan) && (
                          <option value={editingStudio.plan}>{editingStudio.plan}</option>
                        )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Workspace Status</label>
                    <select
                      value={editingStudio.status || 'active'}
                      onChange={(e) => setEditingStudio({...editingStudio, status: e.target.value as 'active' | 'suspended'})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-2 py-2 text-xs text-white"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 text-3xs font-bold mb-1">Address</label>
                  <textarea
                    value={editingStudio.address || ''}
                    onChange={(e) => setEditingStudio({...editingStudio, address: e.target.value})}
                    className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white h-16 resize-none"
                  />
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingStudio(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Workspace Profile
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* ADD USER MANUAL MODAL */}
        {showAddUser && (
          <div className="fixed inset-0 bg-[#04060b]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                  <Users2 className="h-5 w-5 text-orange-500" />
                  Add User Account Manually
                </div>
                <button onClick={() => setShowAddUser(false)} className="text-slate-400 hover:text-white p-1 rounded-lg">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-3.5">
                <div className="flex items-center gap-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800/80">
                  <input
                    type="checkbox"
                    id="createAuth"
                    checked={newUser.createAuth}
                    onChange={(e) => setNewUser({...newUser, createAuth: e.target.checked})}
                    className="h-4 w-4 text-orange-500 border-slate-800 bg-[#070b13] rounded"
                  />
                  <label htmlFor="createAuth" className="text-xs text-slate-300 font-bold select-none cursor-pointer">
                    Create Firebase Authentication account dynamically
                  </label>
                </div>

                {!newUser.createAuth && (
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Existing Authentication UID</label>
                    <input
                      type="text"
                      required={!newUser.createAuth}
                      placeholder="e.g. h8rK3v9..."
                      value={newUser.uid}
                      onChange={(e) => setNewUser({...newUser, uid: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Vikas Kumar"
                      value={newUser.ownerName}
                      onChange={(e) => setNewUser({...newUser, ownerName: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="vikas@studio.com"
                      value={newUser.email}
                      onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                {newUser.createAuth && (
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Set Password</label>
                    <input
                      type="password"
                      required={newUser.createAuth}
                      placeholder="Minimum 6 characters"
                      value={newUser.password}
                      onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Assigned Role</label>
                    <select
                      value={newUser.role}
                      onChange={(e) => setNewUser({...newUser, role: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-2 py-2 text-xs text-white"
                    >
                      <option value="owner">owner (Primary Contact)</option>
                      <option value="staff">staff (Studio Associate)</option>
                      <option value="super_admin">super_admin (Portal Access)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Studio ID Link</label>
                    <input
                      type="text"
                      required={newUser.role !== 'super_admin'}
                      placeholder="e.g. std_vikas"
                      value={newUser.studioId}
                      onChange={(e) => setNewUser({...newUser, studioId: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Create User Account
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* EDIT USER PROFILE MODAL */}
        {editingUser && (
          <div className="fixed inset-0 bg-[#04060b]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                  <Users2 className="h-5 w-5 text-orange-500" />
                  Edit User Profile Details
                </div>
                <button onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-white p-1 rounded-lg">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleUpdateUser} className="space-y-3.5">
                <div>
                  <label className="block text-slate-300 text-3xs font-bold mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editingUser.ownerName || ''}
                    onChange={(e) => setEditingUser({...editingUser, ownerName: e.target.value})}
                    className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 text-3xs font-bold mb-1">Contact Email</label>
                  <input
                    type="email"
                    required
                    value={editingUser.email || ''}
                    onChange={(e) => setEditingUser({...editingUser, email: e.target.value})}
                    className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">System Role</label>
                    <select
                      value={editingUser.role || 'owner'}
                      onChange={(e) => setEditingUser({...editingUser, role: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-2 py-2 text-xs text-white"
                    >
                      <option value="owner">owner</option>
                      <option value="staff">staff</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 text-3xs font-bold mb-1">Studio ID</label>
                    <input
                      type="text"
                      required={editingUser.role !== 'super_admin'}
                      value={editingUser.studioId || ''}
                      onChange={(e) => setEditingUser({...editingUser, studioId: e.target.value})}
                      className="w-full rounded-lg border border-slate-800 bg-[#070b13] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save User Profile
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* SYSTEM RECOVERY DELETE OPTION DIALOG */}
        {deleteDialog?.show && (
          <div className="fixed inset-0 bg-[#04060b]/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 15 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[28px] max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-2.5 text-rose-500 font-extrabold text-lg">
                <ShieldAlert className="h-6 w-6 stroke-[2.25]" />
                Dangerous System Operation
              </div>

              <div className="space-y-2 bg-[#070b13] p-4 rounded-2xl border border-slate-800 text-xs leading-relaxed text-slate-300">
                <p>You are about to delete records for: <span className="font-extrabold text-white">{deleteDialog.name}</span></p>
                <p className="text-3xs text-slate-500 font-mono">ID / UID: {deleteDialog.id}</p>
                <p className="font-semibold text-rose-400 mt-2">Specify granular deletion options below:</p>
              </div>

              <div className="space-y-2.5 pt-2">
                <label className="flex items-start gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 cursor-pointer hover:border-slate-700 transition">
                  <input
                    type="radio"
                    name="delete-options"
                    checked={deleteDialog.deleteMode === 'firestore'}
                    onChange={() => setDeleteDialog({...deleteDialog, deleteMode: 'firestore'})}
                    className="h-4.5 w-4.5 text-rose-600 border-slate-800 bg-[#070b13] mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-bold text-white">Delete Firestore Documents Only</p>
                    <p className="text-[11px] text-slate-400 leading-normal">Purges the user/studio Firestore documents safely. Authentication remains intact.</p>
                  </div>
                </label>

                <label className="flex items-start gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 cursor-pointer hover:border-slate-700 transition">
                  <input
                    type="radio"
                    name="delete-options"
                    checked={deleteDialog.deleteMode === 'auth'}
                    onChange={() => setDeleteDialog({...deleteDialog, deleteMode: 'auth'})}
                    className="h-4.5 w-4.5 text-rose-600 border-slate-800 bg-[#070b13] mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-bold text-white">Delete Authentication User Only</p>
                    <p className="text-[11px] text-slate-400 leading-normal">Flags Authentication records for cleanup deep-linking. Firestore documents are preserved.</p>
                  </div>
                </label>

                <label className="flex items-start gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 cursor-pointer hover:border-slate-700 transition">
                  <input
                    type="radio"
                    name="delete-options"
                    checked={deleteDialog.deleteMode === 'both'}
                    onChange={() => setDeleteDialog({...deleteDialog, deleteMode: 'both'})}
                    className="h-4.5 w-4.5 text-rose-600 border-slate-800 bg-[#070b13] mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-bold text-white">Delete Firestore AND Auth records together</p>
                    <p className="text-[11px] text-slate-400 leading-normal">Strict Zero-Trust purge. Cleans database schema and provides Auth cleanup indicators simultaneously.</p>
                  </div>
                </label>
              </div>

              {deleteDialog.deleteMode !== 'firestore' && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-3 text-[11px] text-blue-400 leading-relaxed font-mono">
                  💡 Due to Client-SDK security limitations, full authentication deletion requires deep link execution:
                  <a 
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="block font-bold underline text-orange-400 hover:text-orange-300 mt-1"
                  >
                    → Open Firebase Authentication Console
                  </a>
                </div>
              )}

              <div className="flex gap-2 justify-end pt-2">
                <button
                  onClick={() => setDeleteDialog(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExecuteDelete}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-lg shadow-rose-600/15"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Confirm Permanent Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* VIEW PAYMENT PROOF MODAL */}
        {proofPreviewPayment && (
          <div className="fixed inset-0 bg-[#04060b]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[24px] max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-white">Payment Proof Inspection</h3>
                  <p className="text-xs text-slate-400">
                    {proofPreviewPayment.studioName} · UTR: <span className="font-mono text-amber-300">{proofPreviewPayment.transactionId}</span> · ₹{Number(proofPreviewPayment.amount || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProofPreviewPayment(null)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#070b13] p-3 flex items-center justify-center min-h-[260px]">
                {proofPreviewPayment.paymentProofType === 'application/pdf' ||
                proofPreviewPayment.paymentProofUrl?.startsWith('data:application/pdf') ? (
                  <iframe
                    src={proofPreviewPayment.paymentProofUrl}
                    title="Payment Proof PDF"
                    className="w-full h-[420px] rounded-xl bg-white"
                  />
                ) : (
                  <img
                    src={proofPreviewPayment.paymentProofUrl}
                    alt="Studio Payment Proof"
                    className="max-h-[460px] w-auto object-contain rounded-xl"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#070b13] border border-slate-800 rounded-xl p-3">
                <div>
                  <span className="text-slate-500 block text-[10px]">Plan</span>
                  <span className="font-bold text-white">{proofPreviewPayment.planName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Duration</span>
                  <span className="font-bold text-white">{proofPreviewPayment.billingDurationLabel}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Method</span>
                  <span className="font-bold text-white uppercase">{proofPreviewPayment.paymentMethod.replace('_', ' ')}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Payment Date</span>
                  <span className="font-bold text-white">{proofPreviewPayment.paymentDate}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <a
                  href={proofPreviewPayment.paymentProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={proofPreviewPayment.paymentProofFileName || 'payment-proof'}
                  className="text-xs font-bold text-blue-400 hover:text-blue-300 underline"
                >
                  Download / Open Original Proof
                </a>
                <div className="flex items-center gap-2">
                  {proofPreviewPayment.status === 'pending' && isSuper && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const target = proofPreviewPayment;
                          setProofPreviewPayment(null);
                          setRejectingPayment(target);
                          setRejectionReasonInput('');
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600 hover:text-white text-xs font-bold transition"
                      >
                        Reject Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = proofPreviewPayment;
                          setProofPreviewPayment(null);
                          setApprovingPayment(target);
                          setApprovalNotesInput('');
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                      >
                        Approve & Activate
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setProofPreviewPayment(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* APPROVE PAYMENT CONFIRMATION MODAL */}
        {approvingPayment && (
          <div className="fixed inset-0 bg-[#04060b]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[24px] max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  Approve Subscription Payment
                </h3>
                <button
                  type="button"
                  onClick={() => setApprovingPayment(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#070b13] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Studio:</span>
                  <span className="font-bold text-white">{approvingPayment.studioName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Plan & Duration:</span>
                  <span className="font-bold text-emerald-400">
                    {approvingPayment.planName} ({approvingPayment.validityDays} days)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount:</span>
                  <span className="font-extrabold text-white">₹{Number(approvingPayment.amount || 0).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">UTR / Transaction ID:</span>
                  <span className="font-mono font-bold text-amber-300">{approvingPayment.transactionId}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Verification Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified in HDFC bank statement"
                  value={approvalNotesInput}
                  onChange={(e) => setApprovalNotesInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#070b13] px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApprovingPayment(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmApprovePayment}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Confirm & Activate Plan
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* REJECT PAYMENT MODAL */}
        {rejectingPayment && (
          <div className="fixed inset-0 bg-[#04060b]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c1222] border border-slate-800 rounded-[24px] max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Ban className="h-5 w-5 text-rose-500" />
                  Reject Subscription Payment
                </h3>
                <button
                  type="button"
                  onClick={() => setRejectingPayment(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmRejectPayment} className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#070b13] p-3 text-xs text-slate-300 space-y-1">
                  <p>
                    Studio: <strong className="text-white">{rejectingPayment.studioName}</strong>
                  </p>
                  <p>
                    UTR: <strong className="font-mono text-amber-300">{rejectingPayment.transactionId}</strong> · ₹{Number(rejectingPayment.amount || 0).toLocaleString('en-IN')}
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Rejection Reason <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    required
                    minLength={3}
                    rows={3}
                    placeholder="e.g. UTR not found in statement / Screenshot unclear / Amount mismatch"
                    value={rejectionReasonInput}
                    onChange={(e) => setRejectionReasonInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#070b13] px-3.5 py-2.5 text-xs text-white"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectingPayment(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                    Reject Payment
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* APPROVED SUBSCRIPTION RECEIPT MODAL */}
        {receiptPayment && (
          <div className="fixed inset-0 bg-[#04060b]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white text-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div id="admin-sub-receipt-area" className="space-y-4 p-2">
                <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900">LensMaster Studio ERP</h3>
                    <p className="text-xs text-slate-500">Official Subscription Payment Receipt</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                      Paid & Verified
                    </span>
                    <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                      {receiptPayment.receiptNumber || receiptPayment.id}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-slate-500">Studio Name</p>
                    <p className="font-bold text-slate-900">{receiptPayment.studioName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{receiptPayment.studioId}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">Verified On</p>
                    <p className="font-bold text-slate-900">
                      {receiptPayment.verifiedAt ? new Date(receiptPayment.verifiedAt).toLocaleDateString() : receiptPayment.paymentDate}
                    </p>
                    <p className="text-[11px] text-slate-500">By {receiptPayment.verifiedBy || 'Super Admin'}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subscribed Plan</span>
                    <span className="font-bold text-slate-900">{receiptPayment.planName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Billing Duration</span>
                    <span className="font-semibold text-slate-800">
                      {receiptPayment.billingDurationLabel} ({receiptPayment.validityDays} Days)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Validity Period</span>
                    <span className="font-semibold text-slate-800">
                      {receiptPayment.subscriptionStartDate ? new Date(receiptPayment.subscriptionStartDate).toLocaleDateString() : '-'} — {receiptPayment.subscriptionExpiryDate ? new Date(receiptPayment.subscriptionExpiryDate).toLocaleDateString() : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Payment Mode / UTR</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {receiptPayment.paymentMethod.toUpperCase()} · {receiptPayment.transactionId}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 mt-2 text-sm">
                    <span className="font-bold text-slate-900">Total Paid</span>
                    <span className="font-extrabold text-emerald-700">
                      ₹{Number(receiptPayment.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => printElement('admin-sub-receipt-area', `Receipt_${receiptPayment.receiptNumber || receiptPayment.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition"
                >
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptPayment(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
