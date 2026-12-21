import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, signOut, sendEmailVerification, User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { doc, getDoc, onSnapshot, setDoc, collection, writeBatch } from 'firebase/firestore';
import { 
  Camera, 
  Printer, 
  Users, 
  UserCheck,
  Calendar, 
  FileText, 
  DollarSign, 
  Warehouse, 
  LogOut, 
  Menu, 
  X, 
  Sparkles,
  Lock,
  Loader2,
  Settings,
  ShieldCheck,
  HelpCircle,
  Send,
  Briefcase,
  AlertCircle,
  Layers,
  LayoutDashboard,
  Package,
  BarChart3,
  Plus,
  Boxes,
  Grid,
  Search
} from 'lucide-react';

import { auth, signInWithGoogle, db, isConfigValid } from './firebase';
import { Customer, Booking, Invoice, Expense, InventoryItem, Employee, Team, CalendarItem, Inquiry, Quotation, WorkOrder, PaymentRecord, StudioService, ServiceCategory, StudioPackage } from './types';
import { 
  dbCustomers, 
  dbBookings, 
  dbInvoices, 
  dbExpenses, 
  dbInventory,
  dbEmployees,
  dbTeams,
  dbCalendar,
  dbInquiries,
  dbQuotations,
  dbOrders,
  dbPayments,
  dbServiceCategories,
  dbStudioServices,
  dbStudioPackages,
  tenantContext,
  cleanUndefined,
  dbSystemSettings,
  dbPublicCatalog
} from './services/dbService';
import { getSourceLabel, normalizeInquiryStatus } from './utils/inquiryUtils';
import defaultAppLogo from './assets/logo.jpg';

// Component imports
import Dashboard from './components/Dashboard';
import Inquiries from './components/Inquiries';
import Quotations from './components/Quotations';
import WorkOrders from './components/WorkOrders';
import Customers from './components/Customers';
import Bookings from './components/Bookings';
import Invoices from './components/Invoices';
import Expenses from './components/Expenses';
import Inventory from './components/Inventory';
import InventoryAndExpenses from './components/InventoryAndExpenses';
import AuthScreen from './components/AuthScreen';
import BusinessSettings from './components/BusinessSettings';
import AdminDashboard from './components/AdminDashboard';
import TeamsAndEmployees from './components/TeamsAndEmployees';
import EmployeeManagement from './components/EmployeeManagement';
import CalendarView from './components/CalendarView';
import ServicesAndPackages from './components/ServicesAndPackages';
import SidebarMenu from './components/SidebarMenu';
import TopHeader from './components/TopHeader';
import SubscriptionModal from './components/SubscriptionModal';
import ReportsSuite from './components/ReportsSuite';
import OrdersSuite from './components/OrdersSuite';

export default function App() {
  // Auth States
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isRegistering, setIsRegistering] = useState(false);
  const isRegisteringRef = useRef<boolean>(false);
  const handleRegisterStatusChange = (status: boolean) => {
    isRegisteringRef.current = status;
    setIsRegistering(status);
  };
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [emailVerificationSent, setEmailVerificationSent] = useState(false);

  // Tenant SaaS States
  const [studioId, setStudioId] = useState<string | null>(null);
  const studioIdRef = useRef<string | null>(null);
  const isStudioLoadedRef = useRef<boolean>(false);
  const [studioProfile, setStudioProfile] = useState<any>(null);
  const [studioDocMeta, setStudioDocMeta] = useState<any>(null);
  const [studioSettings, setStudioSettings] = useState<any>(null);
  const [adminRole, setAdminRole] = useState<'admin' | 'super_admin' | null>(null);

  // Routing and admin state
  const [isAdminPath, setIsAdminPath] = useState(window.location.hash === '#/admin');

  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminPath(window.location.hash === '#/admin');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Tab State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeSubSection, setActiveSubSection] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);

  // Quick-action create triggers from Dashboard shortcuts
  const [quickCustomerTrigger, setQuickCustomerTrigger] = useState(0);
  const [quickBookingTrigger, setQuickBookingTrigger] = useState(0);
  const [quickQuotationTrigger, setQuickQuotationTrigger] = useState(0);
  const [quickExpenseTrigger, setQuickExpenseTrigger] = useState(0);

  // Firestore DB States
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [calendarItems, setCalendarItems] = useState<CalendarItem[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [studioServices, setStudioServices] = useState<StudioService[]>([]);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>([]);
  const [studioPackages, setStudioPackages] = useState<StudioPackage[]>([]);

  // Inter-component pre-selection states (shortcuts)
  const [preselectedCustomer, setPreselectedCustomer] = useState<Customer | null>(null);
  const [preselectedBooking, setPreselectedBooking] = useState<Booking | null>(null);
  const [preselectedInquiryForQuotation, setPreselectedInquiryForQuotation] = useState<Inquiry | null>(null);

  // Real-time new inquiry notification tracking
  const knownInquiryIdsRef = useRef<Set<string>>(new Set());
  const inquiriesInitializedRef = useRef<boolean>(false);
  const [newInquiryAlert, setNewInquiryAlert] = useState<Inquiry | null>(null);

  // Application branding logo state
  const [customAppLogo, setCustomAppLogo] = useState<string | null>(null);

  useEffect(() => {
    const unsub = dbSystemSettings.subscribeBranding((branding) => {
      if (branding && branding.applicationLogo) {
        setCustomAppLogo(branding.applicationLogo);
      } else {
        setCustomAppLogo(null);
      }
    });
    return () => unsub();
  }, []);

  const activeAppLogo = customAppLogo || defaultAppLogo;

  // Auth Observer
  useEffect(() => {
    if (!isConfigValid || !auth) {
      setAuthLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        console.log(`[AUTH_SUCCESS] User is authenticated successfully. Email: ${firebaseUser.email}, UID: ${firebaseUser.uid}`);
      } else {
        console.log("[AUTH_STATE] No user is authenticated.");
        setWorkspaceError(null);
        setStudioId(null);
        setAdminRole(null);
      }
    });
    return unsubscribe;
  }, []);

  // Real-time tenant profile loading & Admin redirection logic
  useEffect(() => {
    if (!isConfigValid || !user || !db || isRegistering || isRegisteringRef.current) {
      setStudioId(null);
      studioIdRef.current = null;
      isStudioLoadedRef.current = false;
      setStudioProfile(null);
      setStudioSettings(null);
      setAdminRole(null);
      tenantContext.setStudioId(null);
      return;
    }

    let unsubUser: (() => void) | null = null;
    let unsubStudio: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let active = true;

    // 15-second timeout to allow initial connection handshake
    const initializationTimeout = setTimeout(() => {
      if (active && !isStudioLoadedRef.current) {
        console.error("[Errors] Workspace initialization timed out after 15 seconds.");
        setWorkspaceError("Workspace Initialization Failed: No studio record or user document was found. Timeout (15 seconds). Please check your internet or Firebase connection and try again.");
      }
    }, 15000);

    const loadWorkspaceFlow = async () => {
      try {
        console.log("Loading user profile...");
        const userDocRef = doc(db, 'users', user.uid);
        
        unsubUser = onSnapshot(userDocRef, async (userSnap) => {
          if (!active) return;

          if (userSnap.exists()) {
            const uData = userSnap.data();
            console.log("[User Loaded] Loaded user document:", uData);
            
            // Check for Admin or Super Admin role
            let uRole = uData.role;
            const userEmailLower = (user.email || '').toLowerCase();
            const isDefaultAdmin = userEmailLower === 'admin@lensmaster.com';

            if (isDefaultAdmin && uRole !== 'super_admin') {
              console.log("[AUTH_SUCCESS] Upgrading existing user document to super_admin for default admin email");
              try {
                await setDoc(userDocRef, {
                  role: 'super_admin',
                  studioId: 'admin'
                }, { merge: true });
                uRole = 'super_admin';
              } catch (upgErr) {
                console.error("Failed to upgrade admin user role:", upgErr);
              }
            }

            if (uRole === 'admin' || uRole === 'super_admin') {
              console.log(`[AUTH_SUCCESS] Authenticated Admin detected. Email: ${user.email}, Role: ${uRole}`);
              setAdminRole(uRole);
              setStudioId('admin');
              studioIdRef.current = 'admin';
              isStudioLoadedRef.current = true;
              clearTimeout(initializationTimeout);
              return;
            }

            const sId = uData.studioId;
            if (!sId) {
              console.error("[Errors] No studio ID was associated with this user profile.");
              setWorkspaceError("Workspace Initialization Failed: No studio associated with user document.");
              clearTimeout(initializationTimeout);
              return;
            }

            setStudioId(sId);
            studioIdRef.current = sId;
            tenantContext.setStudioId(sId);

            // Mark studio as loaded immediately so workspace opens without timeout
            const currentName =
              (typeof uData.studioName === 'string' && uData.studioName.trim()) ||
              (uData.ownerName ? `${uData.ownerName} Studio` : 'Studio');
            setStudioProfile((prev: any) => prev || {
              businessName: currentName,
              studioName: currentName,
              ownerName: uData.ownerName || 'Owner',
              mobileNumber: '',
              email: user.email || '',
              address: '',
              gstNumber: '',
              studioLogo: user.photoURL || '',
              _source: 'fallback'
            });
            isStudioLoadedRef.current = true;
            clearTimeout(initializationTimeout);

            // Subscribe to studios/{studioId} for live updates
            const studioDocRef = doc(db, 'studios', sId);
            if (unsubStudio) unsubStudio();
            unsubStudio = onSnapshot(studioDocRef, (studioSnap) => {
              if (!active) return;
              if (studioSnap.exists()) {
                const sData = studioSnap.data();
                console.log("[Studio Loaded] Loaded studio document:", sData);

                // Check if the studio is suspended
                if (sData.status === 'suspended') {
                  console.error("[Errors] Studio workspace is suspended.");
                  setWorkspaceError("Workspace Initialization Failed: This studio workspace has been suspended by the administrator. Please contact support.");
                  clearTimeout(initializationTimeout);
                  return;
                }

                // Save plan & root studio metadata
                setStudioDocMeta({
                  plan: sData.plan || 'Free Trial',
                  isPremium: Boolean(sData.isPremium),
                  status: sData.status || 'active',
                  subscriptionStatus: sData.subscriptionStatus || 'active',
                  subscriptionStartDate: sData.subscriptionStartDate || sData.createdAt || '',
                  subscriptionExpiryDate: sData.subscriptionExpiryDate || '',
                  lastPaymentId: sData.lastPaymentId || '',
                  lastReceiptNumber: sData.lastReceiptNumber || '',
                  createdAt: sData.createdAt || '',
                });

                // Treat profile and settings as nested or fetch from settings subcollection
                setStudioProfile((prev: any) => {
                  if (prev && prev._source === 'sub') {
                    return {
                      ...prev,
                      plan: sData.plan || prev.plan || 'Free Trial',
                      isPremium: sData.isPremium ?? prev.isPremium ?? false,
                      status: sData.status || prev.status || 'active',
                      subscriptionStatus: sData.subscriptionStatus || prev.subscriptionStatus || 'active',
                      subscriptionStartDate: sData.subscriptionStartDate || prev.subscriptionStartDate || sData.createdAt || '',
                      subscriptionExpiryDate: sData.subscriptionExpiryDate || prev.subscriptionExpiryDate || '',
                      lastPaymentId: sData.lastPaymentId || prev.lastPaymentId || '',
                      lastReceiptNumber: sData.lastReceiptNumber || prev.lastReceiptNumber || '',
                    };
                  }
                  // If main document has a businessName but no direct profile subdocument, construct a fallback profile
                  const currentName = sData.businessName || sData.studioName || 'Studio';
                  return {
                    businessName: currentName,
                    studioName: currentName,
                    ownerName: sData.ownerName || 'Owner',
                    mobileNumber: sData.mobileNumber || '',
                    email: sData.email || '',
                    address: sData.address || '',
                    gstNumber: sData.gstNumber || '',
                    studioLogo: sData.studioLogo || '',
                    plan: sData.plan || 'Free Trial',
                    isPremium: Boolean(sData.isPremium),
                    status: sData.status || 'active',
                    subscriptionStatus: sData.subscriptionStatus || 'active',
                    subscriptionStartDate: sData.subscriptionStartDate || sData.createdAt || '',
                    subscriptionExpiryDate: sData.subscriptionExpiryDate || '',
                    lastPaymentId: sData.lastPaymentId || '',
                    lastReceiptNumber: sData.lastReceiptNumber || '',
                    _source: 'main'
                  };
                });
              } else {
                if (isRegisteringRef.current) return;
                console.log("[Studio Missing] Studio document not found in Firestore. Checking before automatic recreation...");
                const recreateStudioFlow = async () => {
                  try {
                    if (isRegisteringRef.current) return;
                    // Re-verify studio doc does not exist before recreating (avoids overwriting in-flight registration)
                    const existingStudioSnap = await getDoc(doc(db, 'studios', sId));
                    if (existingStudioSnap.exists() || isRegisteringRef.current) return;

                    // Preserve real studio name if already stored in profile/settings subdocs or user doc
                    const [subProfileSnap, subSettingsSnap] = await Promise.all([
                      getDoc(doc(db, 'studios', sId, 'profile', 'profile')).catch(() => null),
                      getDoc(doc(db, 'studios', sId, 'settings', 'settings')).catch(() => null),
                    ]);
                    const subProf = subProfileSnap?.exists() ? subProfileSnap.data() : null;
                    const subSetProf = subSettingsSnap?.exists() ? subSettingsSnap.data()?.profile : null;

                    const batch = writeBatch(db);
                    const nowStr = new Date().toISOString();
                    
                    const currentName =
                      (typeof subProf?.studioName === 'string' && subProf.studioName.trim()) ||
                      (typeof subProf?.businessName === 'string' && subProf.businessName.trim()) ||
                      (typeof subSetProf?.studioName === 'string' && subSetProf.studioName.trim()) ||
                      (typeof subSetProf?.businessName === 'string' && subSetProf.businessName.trim()) ||
                      (typeof uData.studioName === 'string' && uData.studioName.trim()) ||
                      (user.displayName ? `${user.displayName} Studio` : 'Studio');
                    // Create studios/{sId}
                    batch.set(doc(db, 'studios', sId), cleanUndefined({
                      studioId: sId,
                      businessName: currentName,
                      studioName: currentName,
                      ownerName: subProf?.ownerName || subSetProf?.ownerName || user.displayName || uData.ownerName || 'Owner',
                      mobileNumber: subProf?.mobileNumber || subSetProf?.mobileNumber || uData.mobileNumber || '',
                      email: subProf?.email || subSetProf?.email || user.email || uData.email || '',
                      address: subProf?.address || subSetProf?.address || '',
                      gstNumber: subProf?.gstNumber || subSetProf?.gstNumber || '',
                      plan: 'Free Trial',
                      status: 'active',
                      invoiceCounter: 100,
                      createdAt: nowStr
                    }));

                    // Create settings subcollection doc
                    const defaultProfile = {
                      studioName: currentName,
                      businessName: currentName,
                      ownerName: user.displayName || uData.ownerName || 'Owner',
                      mobileNumber: '',
                      email: user.email || uData.email || '',
                      address: '',
                      gstNumber: '',
                      studioLogo: user.photoURL || '',
                      createdAt: nowStr,
                      updatedAt: nowStr
                    };

                    const defaultSettings = {
                      taxRate: 18,
                      currency: 'INR',
                      invoicePrefix: 'INV-',
                      invoiceFooter: 'Thank you for your business!',
                      terms: '1. All disputes are subject to local jurisdiction.\n2. Goods once sold/printed cannot be returned or cancelled.\n3. Please pay dues before delivery.',
                      authorizedSignatory: user.displayName || uData.ownerName || 'Owner',
                      printPreferences: {
                        showLogo: true,
                        showSignature: true,
                        paperSize: 'A4'
                      }
                    };

                    batch.set(doc(db, 'studios', sId, 'settings', 'settings'), cleanUndefined({
                      profile: defaultProfile,
                      settings: defaultSettings,
                      createdAt: nowStr
                    }));

                    // Create user subcollection doc
                    batch.set(doc(db, 'studios', sId, 'users', user.uid), cleanUndefined({
                      uid: user.uid,
                      email: user.email || '',
                      role: 'owner',
                      ownerName: user.displayName || uData.ownerName || 'Owner',
                      createdAt: nowStr
                    }));

                    // Create subcollections init docs
                    batch.set(doc(db, 'studios', sId, 'customers', '_init'), { initialized: true });
                    batch.set(doc(db, 'studios', sId, 'bookings', '_init'), { initialized: true });
                    batch.set(doc(db, 'studios', sId, 'expenses', '_init'), { initialized: true });
                    batch.set(doc(db, 'studios', sId, 'inventory', '_init'), { initialized: true });

                    await batch.commit();
                    console.log("[AUTO_PROVISION_SUCCESS] Automatically recreated missing studio document for:", sId);
                    isStudioLoadedRef.current = true;
                    clearTimeout(initializationTimeout);
                  } catch (provErr: any) {
                    console.error("[Errors] Failed to recreate missing studio document:", provErr);
                    setWorkspaceError(`Workspace Initialization Failed: Studio not found and automatic creation failed: ${provErr.message}`);
                    clearTimeout(initializationTimeout);
                  }
                };

                recreateStudioFlow();
              }
            }, (err) => {
              console.error("[Errors] Error loading studio snapshot:", err);
              // Non-fatal error log for studio snapshot, fallback profile already in place
            });

            // Subscribe to settings subcollection
            const settingsDocRef = doc(db, 'studios', sId, 'settings', 'settings');
            if (unsubSettings) unsubSettings();
            unsubSettings = onSnapshot(settingsDocRef, (settingsSnap) => {
              if (!active) return;
              if (settingsSnap.exists()) {
                const settingsData = settingsSnap.data();
                const profileObj = { ...(settingsData.profile || {}) };
                const settingsObj = { ...(settingsData.settings || {}) };

                // Migration layer: Ensure businessName and studioName are set & synchronized
                const migrationBizName = profileObj.businessName || profileObj.studioName || settingsObj.businessName || settingsObj.studioName || 'Studio';
                
                if (!profileObj.businessName) profileObj.businessName = migrationBizName;
                if (!profileObj.studioName) profileObj.studioName = migrationBizName;
                if (!settingsObj.businessName) settingsObj.businessName = migrationBizName;
                if (!settingsObj.studioName) settingsObj.studioName = migrationBizName;

                setStudioProfile((prev: any) => ({
                  ...(studioDocMeta || {}),
                  ...(prev?.plan
                    ? {
                        plan: prev.plan,
                        isPremium: prev.isPremium,
                        status: prev.status,
                        subscriptionStatus: prev.subscriptionStatus,
                        subscriptionStartDate: prev.subscriptionStartDate,
                        subscriptionExpiryDate: prev.subscriptionExpiryDate,
                        lastPaymentId: prev.lastPaymentId,
                        lastReceiptNumber: prev.lastReceiptNumber
                      }
                    : {}),
                  ...profileObj,
                  _source: 'sub'
                }));
                setStudioSettings({ ...settingsObj, _source: 'sub' });

                // Auto-persist migration back to firestore if it was missing in the db
                if (!settingsData.profile?.businessName || !settingsData.settings?.businessName) {
                  console.log("[Migration] Automatically migrating settings subcollection to include businessName:", migrationBizName);
                  setDoc(settingsDocRef, cleanUndefined({
                    profile: profileObj,
                    settings: settingsObj
                  }), { merge: true }).catch(err => console.error("Auto-migration write failed:", err));
                }
              }
            }, (err) => {
              console.error("[Errors] Error loading settings snapshot:", err);
              setWorkspaceError(`Workspace Initialization Failed: Error loading studio settings. Details: ${err.message}`);
              clearTimeout(initializationTimeout);
            });

          } else {
            // Skip auto-recreation while RegisterStudio/AuthScreen is actively committing its batch
            if (isRegisteringRef.current) return;
            // Document does not exist - verify server state before recreating (Rule 7)
            console.log("No user document found. [Errors] User profile missing. Attempting automatic profile recreation to prevent lockout...");
            try {
              const generatedStudioId = user.uid; // Using UID as studioId for simplicity and consistency
              const existingStudioCheck = await getDoc(doc(db, 'studios', generatedStudioId)).catch(() => null);
              if (isRegisteringRef.current) return;

              const batch = writeBatch(db);
              const nowStr = new Date().toISOString();

              const userEmailLower = (user.email || '').toLowerCase();
              const isDefaultAdmin = userEmailLower === 'admin@lensmaster.com';
              const targetRole = isDefaultAdmin ? 'super_admin' : 'owner';

              if (isDefaultAdmin) {
                console.log("[AUTH_SUCCESS] Seeding Super Admin role for:", userEmailLower);
                // Create Super Admin profile
                batch.set(doc(db, 'users', user.uid), cleanUndefined({
                  uid: user.uid,
                  studioId: 'admin',
                  email: user.email || '',
                  ownerName: 'Super Admin',
                  role: 'super_admin',
                  createdAt: nowStr
                }));
              } else if (existingStudioCheck && existingStudioCheck.exists()) {
                // Studio already exists! Only restore the missing users/{uid} pointer without overwriting the studio doc
                const sExisting = existingStudioCheck.data();
                batch.set(doc(db, 'users', user.uid), cleanUndefined({
                  uid: user.uid,
                  studioId: generatedStudioId,
                  studioName: sExisting.studioName || sExisting.businessName || '',
                  email: user.email || sExisting.email || '',
                  ownerName: sExisting.ownerName || user.displayName || 'Owner',
                  mobileNumber: sExisting.mobileNumber || '',
                  role: targetRole,
                  createdAt: nowStr
                }));
              } else {
                // Recreate users/{uid}
                batch.set(doc(db, 'users', user.uid), cleanUndefined({
                  uid: user.uid,
                  studioId: generatedStudioId,
                  email: user.email || '',
                  ownerName: user.displayName || 'Owner',
                  role: targetRole,
                  createdAt: nowStr
                }));

                const currentName = user.displayName ? `${user.displayName} Studio` : 'Studio';
                // Recreate studios/{studioId}
                batch.set(doc(db, 'studios', generatedStudioId), cleanUndefined({
                  studioId: generatedStudioId,
                  businessName: currentName,
                  studioName: currentName,
                  ownerName: user.displayName || 'Owner',
                  mobileNumber: '',
                  email: user.email || '',
                  address: '',
                  gstNumber: '',
                  plan: 'Free Trial',
                  status: 'active',
                  invoiceCounter: 100,
                  createdAt: nowStr
                }));

                // Recreate settings subcollection doc
                const defaultProfile = {
                  studioName: currentName,
                  businessName: currentName,
                  ownerName: user.displayName || 'Owner',
                  mobileNumber: '',
                  email: user.email || '',
                  address: '',
                  gstNumber: '',
                  studioLogo: user.photoURL || '',
                  createdAt: nowStr,
                  updatedAt: nowStr
                };

                const defaultSettings = {
                  taxRate: 18,
                  currency: 'INR',
                  invoicePrefix: 'INV-',
                  invoiceFooter: 'Thank you for your business!',
                  terms: '1. All disputes are subject to local jurisdiction.\n2. Goods once sold/printed cannot be returned or cancelled.\n3. Please pay dues before delivery.',
                  authorizedSignatory: user.displayName || 'Owner',
                  printPreferences: {
                    showLogo: true,
                    showSignature: true,
                    paperSize: 'A4'
                  }
                };

                batch.set(doc(db, 'studios', generatedStudioId, 'settings', 'settings'), cleanUndefined({
                  profile: defaultProfile,
                  settings: defaultSettings,
                  createdAt: nowStr
                }));

                // Recreate user subcollection doc
                batch.set(doc(db, 'studios', generatedStudioId, 'users', user.uid), cleanUndefined({
                  uid: user.uid,
                  email: user.email || '',
                  role: 'owner',
                  ownerName: user.displayName || 'Owner',
                  createdAt: nowStr
                }));

                // Recreate subcollections init docs
                batch.set(doc(db, 'studios', generatedStudioId, 'customers', '_init'), { initialized: true });
                batch.set(doc(db, 'studios', generatedStudioId, 'bookings', '_init'), { initialized: true });
                batch.set(doc(db, 'studios', generatedStudioId, 'expenses', '_init'), { initialized: true });
                batch.set(doc(db, 'studios', generatedStudioId, 'inventory', '_init'), { initialized: true });
              }

              await batch.commit();
              console.log("Firestore Success");
              console.log("[AUTO_PROVISION_SUCCESS] Recreated missing user profile & studio documents for user:", user.uid);

              if (isDefaultAdmin) {
                setAdminRole('super_admin');
                setStudioId('admin');
                studioIdRef.current = 'admin';
              } else {
                const currentName = user.displayName ? `${user.displayName} Studio` : 'Studio';
                setStudioId(generatedStudioId);
                studioIdRef.current = generatedStudioId;
                tenantContext.setStudioId(generatedStudioId);
                setStudioProfile({
                  businessName: currentName,
                  studioName: currentName,
                  ownerName: user.displayName || 'Owner',
                  mobileNumber: '',
                  email: user.email || '',
                  address: '',
                  gstNumber: '',
                  studioLogo: user.photoURL || '',
                  _source: 'main'
                });
              }
              isStudioLoadedRef.current = true;
              clearTimeout(initializationTimeout);
            } catch (provErr: any) {
              console.error("[Errors] Failed to recreate missing profile:", provErr);
              setWorkspaceError(`Workspace Initialization Failed: User profile missing. Failed to recreate missing documents: ${provErr.message}`);
              clearTimeout(initializationTimeout);
            }
          }
        }, (snapErr) => {
          console.error("[Errors] Snapshot error fetching user:", snapErr);
          setWorkspaceError(`Workspace Initialization Failed: Firestore permissions or connection error. Please contact support. Details: ${snapErr.message}`);
          clearTimeout(initializationTimeout);
        });
      } catch (flowErr: any) {
        console.error("[Errors] Workspace flow error:", flowErr);
        setWorkspaceError(`Workspace Initialization Failed: ${flowErr.message}`);
        clearTimeout(initializationTimeout);
      }
    };

    loadWorkspaceFlow();

    return () => {
      active = false;
      clearTimeout(initializationTimeout);
      if (unsubUser) unsubUser();
      if (unsubStudio) unsubStudio();
      if (unsubSettings) unsubSettings();
    };
  }, [user, isRegistering]);

  // Update Browser Title
  useEffect(() => {
    document.title = studioProfile?.businessName || studioProfile?.studioName || 'Studio';
  }, [studioProfile]);

  // Firestore Subscriptions (triggered ONLY after studioId is loaded)
  useEffect(() => {
    if (!isConfigValid || !user || !studioId || studioId === 'admin' || !db) {
      // Reset state if logged out or studio context is not fully initialized
      setCustomers([]);
      setBookings([]);
      setInvoices([]);
      setExpenses([]);
      setInventory([]);
      return;
    }

    let active = true;
    let unsubCustomers: (() => void) | null = null;
    let unsubBookings: (() => void) | null = null;
    let unsubInvoices: (() => void) | null = null;
    let unsubExpenses: (() => void) | null = null;
    let unsubInventory: (() => void) | null = null;
    let unsubEmployees: (() => void) | null = null;
    let unsubTeams: (() => void) | null = null;
    let unsubCalendar: (() => void) | null = null;
    let unsubInquiries: (() => void) | null = null;
    let unsubQuotations: (() => void) | null = null;
    let unsubOrders: (() => void) | null = null;
    let unsubPayments: (() => void) | null = null;
    let unsubCategories: (() => void) | null = null;
    let unsubServices: (() => void) | null = null;
    let unsubPackages: (() => void) | null = null;

    const maxSubRetries = 5;
    const retries = {
      customers: 0,
      bookings: 0,
      invoices: 0,
      expenses: 0,
      inventory: 0,
      employees: 0,
      teams: 0,
    };

    const subCustomers = () => {
      if (!active) return;
      unsubCustomers = dbCustomers.subscribe(
        (data) => {
          if (active) setCustomers(data);
        },
        (err) => {
          console.error("Customers subscription error:", err);
          if (active && retries.customers < maxSubRetries) {
            retries.customers++;
            const delay = Math.min(1000 * Math.pow(2, retries.customers), 10000);
            console.log(`Retrying Customers subscription (attempt ${retries.customers}) in ${delay}ms...`);
            setTimeout(() => {
              if (active) {
                if (unsubCustomers) unsubCustomers();
                subCustomers();
              }
            }, delay);
          }
        }
      );
    };

    const subBookings = () => {
      if (!active) return;
      unsubBookings = dbBookings.subscribe(
        (data) => {
          if (active) setBookings(data);
        },
        (err) => {
          console.error("Bookings subscription error:", err);
          if (active && retries.bookings < maxSubRetries) {
            retries.bookings++;
            const delay = Math.min(1000 * Math.pow(2, retries.bookings), 10000);
            console.log(`Retrying Bookings subscription (attempt ${retries.bookings}) in ${delay}ms...`);
            setTimeout(() => {
              if (active) {
                if (unsubBookings) unsubBookings();
                subBookings();
              }
            }, delay);
          }
        }
      );
    };

    const subInvoices = () => {
      if (!active) return;
      unsubInvoices = dbInvoices.subscribe(
        (data) => {
          if (active) setInvoices(data);
        },
        (err) => {
          console.error("Invoices subscription error:", err);
          if (active && retries.invoices < maxSubRetries) {
            retries.invoices++;
            const delay = Math.min(1000 * Math.pow(2, retries.invoices), 10000);
            console.log(`Retrying Invoices subscription (attempt ${retries.invoices}) in ${delay}ms...`);
            setTimeout(() => {
              if (active) {
                if (unsubInvoices) unsubInvoices();
                subInvoices();
              }
            }, delay);
          }
        }
      );
    };

    const subExpenses = () => {
      if (!active) return;
      unsubExpenses = dbExpenses.subscribe(
        (data) => {
          if (active) setExpenses(data);
        },
        (err) => {
          console.error("Expenses subscription error:", err);
          if (active && retries.expenses < maxSubRetries) {
            retries.expenses++;
            const delay = Math.min(1000 * Math.pow(2, retries.expenses), 10000);
            console.log(`Retrying Expenses subscription (attempt ${retries.expenses}) in ${delay}ms...`);
            setTimeout(() => {
              if (active) {
                if (unsubExpenses) unsubExpenses();
                subExpenses();
              }
            }, delay);
          }
        }
      );
    };

    const subInventory = () => {
      if (!active) return;
      unsubInventory = dbInventory.subscribe(
        (data) => {
          if (active) setInventory(data);
        },
        (err) => {
          console.error("Inventory subscription error:", err);
          if (active && retries.inventory < maxSubRetries) {
            retries.inventory++;
            const delay = Math.min(1000 * Math.pow(2, retries.inventory), 10000);
            console.log(`Retrying Inventory subscription (attempt ${retries.inventory}) in ${delay}ms...`);
            setTimeout(() => {
              if (active) {
                if (unsubInventory) unsubInventory();
                subInventory();
              }
            }, delay);
          }
        }
      );
    };

    const subEmployees = () => {
      if (!active) return;
      unsubEmployees = dbEmployees.subscribe(
        (data) => {
          if (active) setEmployees(data);
        },
        (err) => {
          console.error("Employees subscription error:", err);
        }
      );
    };

    const subTeams = () => {
      if (!active) return;
      unsubTeams = dbTeams.subscribe(
        (data) => {
          if (active) setTeams(data);
        },
        (err) => {
          console.error("Teams subscription error:", err);
        }
      );
    };

    const subCalendar = () => {
      if (!active) return;
      unsubCalendar = dbCalendar.subscribe(
        (data) => {
          if (active) setCalendarItems(data);
        },
        (err) => {
          console.error("Calendar subscription error:", err);
        }
      );
    };

    const subInquiries = () => {
      if (!active) return;
      inquiriesInitializedRef.current = false;
      knownInquiryIdsRef.current = new Set();
      unsubInquiries = dbInquiries.subscribe(
        (data) => {
          if (!active) return;
          if (inquiriesInitializedRef.current) {
            const newlyAdded = data.find(
              (inq) => !knownInquiryIdsRef.current.has(inq.id) && normalizeInquiryStatus(inq.status) === 'new'
            );
            if (newlyAdded) {
              setNewInquiryAlert(newlyAdded);
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification(`New Inquiry: ${newlyAdded.customerName}`, {
                    body: `${newlyAdded.eventCategory || newlyAdded.eventType} • via ${getSourceLabel(newlyAdded.source)}`,
                  });
                } catch {
                  // ignore browser notification failures
                }
              }
            }
          } else {
            inquiriesInitializedRef.current = true;
          }
          knownInquiryIdsRef.current = new Set(data.map((i) => i.id));
          setInquiries(data);
        },
        (err) => {
          console.error("Inquiries subscription error:", err);
        }
      );
    };

    const subQuotations = () => {
      if (!active) return;
      unsubQuotations = dbQuotations.subscribe(
        (data) => {
          if (active) setQuotations(data);
        },
        (err) => {
          console.error("Quotations subscription error:", err);
        }
      );
    };

    const subOrders = () => {
      if (!active) return;
      unsubOrders = dbOrders.subscribe(
        (data) => {
          if (active) setOrders(data);
        },
        (err) => {
          console.error("Orders subscription error:", err);
        }
      );
    };

    const subPayments = () => {
      if (!active) return;
      unsubPayments = dbPayments.subscribe(
        (data) => {
          if (active) setPayments(data);
        },
        (err) => {
          console.error("Payments subscription error:", err);
        }
      );
    };

    const subCategories = () => {
      if (!active) return;
      unsubCategories = dbServiceCategories.subscribe(
        (data) => {
          if (active) setServiceCategories(data);
        },
        (err) => {
          console.error("Categories subscription error:", err);
        }
      );
    };

    const subServices = () => {
      if (!active) return;
      unsubServices = dbStudioServices.subscribe(
        (data) => {
          if (active) setStudioServices(data);
        },
        (err) => {
          console.error("Services subscription error:", err);
        }
      );
    };

    const subPackages = () => {
      if (!active) return;
      unsubPackages = dbStudioPackages.subscribe(
        (data) => {
          if (active) setStudioPackages(data);
        },
        (err) => {
          console.error("Packages subscription error:", err);
        }
      );
    };

    // Initialize all subscriptions
    subCustomers();
    subBookings();
    subInvoices();
    subExpenses();
    subInventory();
    subEmployees();
    subTeams();
    subCalendar();
    subInquiries();
    subQuotations();
    subOrders();
    subPayments();
    subCategories();
    subServices();
    subPackages();

    // Cleanup subscriptions on unmount
    return () => {
      active = false;
      if (unsubCustomers) unsubCustomers();
      if (unsubBookings) unsubBookings();
      if (unsubInvoices) unsubInvoices();
      if (unsubExpenses) unsubExpenses();
      if (unsubInventory) unsubInventory();
      if (unsubEmployees) unsubEmployees();
      if (unsubTeams) unsubTeams();
      if (unsubCalendar) unsubCalendar();
      if (unsubInquiries) unsubInquiries();
      if (unsubQuotations) unsubQuotations();
      if (unsubOrders) unsubOrders();
      if (unsubPayments) unsubPayments();
      if (unsubCategories) unsubCategories();
      if (unsubServices) unsubServices();
      if (unsubPackages) unsubPackages();
    };
  }, [user, studioId]);

  // Keep public_catalog/{studioId} synced non-fatally for the public QR Inquiry Page
  useEffect(() => {
    if (!studioId || studioId === 'admin' || !user) return;
    if (!studioProfile && !studioDocMeta && serviceCategories.length === 0 && studioServices.length === 0 && studioPackages.length === 0) {
      return;
    }
    const timer = setTimeout(() => {
      const mergedProfile = studioProfile ? { ...(studioDocMeta || {}), ...studioProfile } : studioDocMeta;
      dbPublicCatalog
        .sync(studioId, mergedProfile, serviceCategories, studioServices, studioPackages)
        .then(() => {
          try {
            localStorage.setItem(`lensmaster_catalog_sync_${studioId}`, new Date().toISOString());
          } catch {
            // ignore storage errors
          }
        })
        .catch((err) => {
          console.warn('Background public catalog sync warning:', err?.message || err);
        });
    }, 1500);
    return () => clearTimeout(timer);
  }, [studioId, user, studioProfile, studioDocMeta, serviceCategories, studioServices, studioPackages]);

  // Shortcut triggers
  const handleBookForCustomer = (customer: Customer) => {
    setPreselectedCustomer(customer);
    setActiveTab('bookings');
  };

  const handleGenerateInvoice = (booking: Booking) => {
    setPreselectedBooking(booking);
    setActiveTab('invoices');
  };

  const handleSignOut = () => {
    setWorkspaceError(null);
    setStudioId(null);
    signOut(auth).catch(err => console.error("Error signing out:", err));
  };

  if (!isConfigValid) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0a0f1d] p-6 text-center relative overflow-hidden">
        {/* Decorative ambient background lights */}
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-red-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-amber-600/10 rounded-full blur-[120px] pointer-events-none" />
        
        <div className="max-w-md w-full bg-white p-8 rounded-[28px] shadow-2xl border border-slate-100 space-y-5 relative z-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Settings className="h-7 w-7 animate-pulse" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0f172a] tracking-tight">
            Firebase Configuration Missing
          </h2>
          <p className="text-sm text-[#64748b] leading-relaxed">
            The Firebase project configuration is missing, incomplete, or contains placeholder/invalid credentials.
          </p>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 text-xs text-left text-slate-600 font-mono space-y-1">
            <p className="font-semibold text-rose-600 mb-1">Required setup:</p>
            <p>1. Open <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-bold">firebase-applet-config.json</code></p>
            <p>2. Verify apiKey starts with "AIzaSy"</p>
            <p>3. Verify appId starts with "1:"</p>
            <p>4. Verify projectId, authDomain, storageBucket are set</p>
          </div>
          <p className="text-xs text-slate-400">
            Please run the setup or fill in your valid credentials to enable Authentication and Database services safely.
          </p>
        </div>
      </div>
    );
  }

  if (workspaceError) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0a0f1d] p-6 text-center relative overflow-hidden">
        {/* Decorative ambient background lights */}
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-red-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-amber-600/10 rounded-full blur-[120px] pointer-events-none" />

        <div className="max-w-md w-full bg-white p-8 rounded-[28px] shadow-2xl border border-slate-100 space-y-5 relative z-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <Settings className="h-7 w-7 animate-bounce" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0f172a] tracking-tight text-rose-600">
            Workspace Initialization Failed
          </h2>
          <p className="text-sm text-[#64748b] leading-relaxed">
            {workspaceError}
          </p>
          <div className="pt-2">
            <button
              onClick={handleSignOut}
              className="w-full inline-flex justify-center items-center px-5 py-3 border border-transparent text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/20"
            >
              Sign Out & Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authLoading || (user && !studioId && !isRegistering)) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
        <div className="text-center space-y-3">
          <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto" />
          <p className="text-sm font-semibold text-gray-500">Initializing secure workspace...</p>
        </div>
      </div>
    );
  }

  // Not logged in OR in process of registration -> Render login/register screen
  if (!user || isRegistering) {
    return <AuthScreen onRegisterStatusChange={handleRegisterStatusChange} isAdminMode={isAdminPath} />;
  }

  // Access Denied if regular user tries to access /admin
  if (isAdminPath && studioId && studioId !== 'admin') {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#0a0f1d] p-4 font-sans relative overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-red-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="w-full max-w-[460px] rounded-[28px] bg-white p-8 md:p-10 shadow-2xl relative z-10 text-center space-y-6">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-red-600 mx-auto">
            <ShieldCheck className="h-10 w-10 stroke-[2.25]" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-[#0f172a] tracking-tight">
              Access Denied
            </h1>
            <p className="text-slate-500 text-sm">
              Your account does not have administrative privileges required to access the Administrative Portal.
            </p>
          </div>
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-left space-y-1.5">
            <div className="text-xs font-semibold text-slate-400">LOGGED IN AS</div>
            <div className="text-sm font-bold text-slate-800 truncate">{user?.email}</div>
          </div>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => {
                window.location.hash = '#/';
              }}
              className="w-full bg-[#f97316] hover:bg-[#ea580c] active:scale-[0.98] text-white font-bold py-3 px-4 rounded-xl transition text-sm"
            >
              Return to Studio Workspace
            </button>
            <button
              onClick={handleSignOut}
              className="w-full bg-white border border-slate-200 hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-bold py-3 px-4 rounded-xl transition text-sm"
            >
              Sign Out & Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Admin Portal Redirect
  if (studioId === 'admin') {
    return (
      <AdminDashboard 
        currentAdminRole={adminRole || 'super_admin'} 
        onSignOut={handleSignOut} 
      />
    );
  }

  // Handle sidebar navigation selection
  const handleSelectSection = (sectionId: string, subSectionId?: string) => {
    setActiveTab(sectionId);
    setActiveSubSection(subSectionId || '');
  };

  const effectiveStudioProfile = studioProfile
    ? { ...(studioDocMeta || {}), ...studioProfile }
    : studioDocMeta || null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex antialiased text-slate-900">
      {/* Real-time New Inquiry In-App Alert */}
      {newInquiryAlert && (
        <div className="fixed bottom-5 right-5 z-[70] max-w-sm w-[calc(100%-2.5rem)] bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              New Client Inquiry ({getSourceLabel(newInquiryAlert.source)})
            </p>
            <p className="text-sm font-bold truncate">{newInquiryAlert.customerName}</p>
            <p className="text-xs text-slate-300 truncate">
              {newInquiryAlert.eventCategory || newInquiryAlert.eventType} • {newInquiryAlert.mobileNumber}
            </p>
            <button
              type="button"
              onClick={() => {
                setNewInquiryAlert(null);
                setActiveTab('enquiry');
                setActiveSubSection('overview');
              }}
              className="mt-1 inline-flex items-center text-xs font-semibold text-blue-300 hover:text-blue-200 underline cursor-pointer"
            >
              Open Inquiry
            </button>
          </div>
          <button
            type="button"
            onClick={() => setNewInquiryAlert(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss inquiry alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Light SaaS Left Sidebar Navigation */}
      <SidebarMenu
        activeSection={activeTab}
        activeSubSection={activeSubSection}
        onSelectSection={handleSelectSection}
        studioProfile={effectiveStudioProfile}
        categories={serviceCategories}
        inquiriesCount={inquiries.length}
        quotationsCount={quotations.length}
        customersCount={customers.length}
        ordersCount={orders.length}
        bookingsCount={bookings.length}
        invoicesCount={invoices.length}
        userEmail={user.email || ''}
        onSignOut={handleSignOut}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />

      {/* Right Main Column: Top Header + Workspace Viewport */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopHeader
          activeTab={activeTab}
          studioProfile={effectiveStudioProfile}
          userEmail={user.email}
          userPhotoUrl={user.photoURL}
          customers={customers}
          bookings={bookings}
          invoices={invoices}
          quotations={quotations}
          inquiries={inquiries}
          inventory={inventory}
          services={studioServices}
          onNavigate={handleSelectSection}
          onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
          onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
          onSignOut={handleSignOut}
        />

        {/* Main Workspace Frame */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] mx-auto w-full pb-24 md:pb-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeTab}-${activeSubSection}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
            >
              {/* 1. DASHBOARD MODULE */}
              {activeTab === 'dashboard' && (
                activeSubSection === 'calendar' ? (
                  <CalendarView
                    bookings={bookings}
                    teams={teams}
                    employees={employees}
                    calendarItems={calendarItems}
                  />
                ) : (
                  <Dashboard
                    customers={customers}
                    bookings={bookings}
                    invoices={invoices}
                    expenses={expenses}
                    inventory={inventory}
                    payments={payments}
                    inquiries={inquiries}
                    quotations={quotations}
                    teams={teams}
                    employees={employees}
                    services={studioServices}
                    setActiveTab={handleSelectSection}
                    studioName={effectiveStudioProfile?.businessName || effectiveStudioProfile?.studioName || 'Studio'}
                    studioProfile={effectiveStudioProfile}
                    onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
                    onQuickBooking={() => {
                      setPreselectedCustomer(null);
                      setActiveTab('bookings');
                      setQuickBookingTrigger((c) => c + 1);
                    }}
                    onQuickCustomer={() => {
                      setActiveTab('customers');
                      setActiveSubSection('customer_list');
                      setQuickCustomerTrigger((c) => c + 1);
                    }}
                    onQuickQuotation={() => {
                      setPreselectedInquiryForQuotation(null);
                      setActiveTab('quotations');
                      setQuickQuotationTrigger((c) => c + 1);
                    }}
                    onQuickExpense={() => {
                      setActiveTab('expenses');
                      setActiveSubSection('expenses_tab');
                      setQuickExpenseTrigger((c) => c + 1);
                    }}
                  />
                )
              )}

              {/* 2. CALENDAR MODULE */}
              {activeTab === 'calendar' && (
                <CalendarView
                  bookings={bookings}
                  teams={teams}
                  employees={employees}
                  calendarItems={calendarItems}
                />
              )}

              {/* 3. CLIENTS / CUSTOMERS MODULE */}
              {activeTab === 'customers' && (
                <Customers
                  customers={customers}
                  bookings={bookings}
                  orders={orders}
                  invoices={invoices}
                  employees={employees}
                  teams={teams}
                  studioProfile={effectiveStudioProfile}
                  activeSubSection={activeSubSection}
                  openCreateTrigger={quickCustomerTrigger}
                  onBookForCustomer={handleBookForCustomer}
                />
              )}

              {/* 4. SERVICE GROUP MODULE */}
              {activeTab === 'service_groups' && (
                <ServicesAndPackages
                  services={studioServices}
                  categories={serviceCategories}
                  packages={studioPackages}
                  studioProfile={effectiveStudioProfile}
                  initialSubTab="categories"
                  activeSubSection={activeSubSection}
                />
              )}

              {/* 5. SERVICES MODULE */}
              {(activeTab === 'services' || activeTab === 'store') && (
                <ServicesAndPackages
                  services={studioServices}
                  categories={serviceCategories}
                  packages={studioPackages}
                  studioProfile={effectiveStudioProfile}
                  initialSubTab={activeTab === 'store' || activeSubSection === 'package_pricing' ? 'packages' : 'services'}
                  activeSubSection={activeSubSection}
                />
              )}

              {/* 6. ENQUIRY MODULE */}
              {(activeTab === 'enquiry' || activeTab === 'inquiries') && (
                activeSubSection === 'quotation' ? (
                  <Quotations
                    quotations={quotations}
                    customers={customers}
                    inquiries={inquiries}
                    bookings={bookings}
                    studioServices={studioServices}
                    studioPackages={studioPackages}
                    studioProfile={effectiveStudioProfile}
                    preselectedInquiry={preselectedInquiryForQuotation}
                    openCreateTrigger={quickQuotationTrigger}
                    onBookingConverted={() => setActiveTab('bookings')}
                    onNavigateToBookings={() => setActiveTab('bookings')}
                  />
                ) : (
                  <Inquiries
                    inquiries={inquiries}
                    bookings={bookings}
                    customers={customers}
                    services={studioServices}
                    categories={serviceCategories}
                    packages={studioPackages}
                    studioId={studioId || ''}
                    studioProfile={effectiveStudioProfile}
                    currentUserLabel={user.displayName || user.email || 'Studio Admin'}
                    onCreateQuotationFromInquiry={(inq) => {
                      setPreselectedInquiryForQuotation(inq);
                      setActiveTab('quotations');
                    }}
                    onBookingConverted={() => setActiveTab('bookings')}
                  />
                )
              )}

              {/* 7. QUOTATIONS MODULE */}
              {(activeTab === 'quotations' || activeTab === 'quotation') && (
                <Quotations
                  quotations={quotations}
                  customers={customers}
                  inquiries={inquiries}
                  bookings={bookings}
                  studioServices={studioServices}
                  studioPackages={studioPackages}
                  studioProfile={effectiveStudioProfile}
                  preselectedInquiry={preselectedInquiryForQuotation}
                  openCreateTrigger={quickQuotationTrigger}
                  onBookingConverted={() => setActiveTab('bookings')}
                  onNavigateToBookings={() => setActiveTab('bookings')}
                />
              )}

              {/* 8. BOOKINGS MODULE */}
              {activeTab === 'bookings' && (
                <Bookings
                  bookings={bookings}
                  customers={customers}
                  employees={employees}
                  teams={teams}
                  payments={payments}
                  studioProfile={effectiveStudioProfile}
                  studioSettings={studioSettings}
                  currentUserLabel={user.displayName || user.email || 'Studio Admin'}
                  preselectedCustomer={preselectedCustomer}
                  clearPreselectedCustomer={() => setPreselectedCustomer(null)}
                  openCreateTrigger={quickBookingTrigger}
                  onGenerateInvoice={handleGenerateInvoice}
                />
              )}

              {/* 9. ORDERS SUITE */}
              {activeTab === 'orders' && (
                <OrdersSuite
                  bookings={bookings}
                  orders={orders}
                  customers={customers}
                  teams={teams}
                  employees={employees}
                  invoices={invoices}
                  payments={payments}
                  currentUserLabel={user.displayName || user.email || 'Studio Admin'}
                  preselectedBooking={preselectedBooking}
                  clearPreselectedBooking={() => setPreselectedBooking(null)}
                  studioProfile={effectiveStudioProfile}
                  studioSettings={studioSettings}
                  activeSubSection={activeSubSection}
                  onNewBooking={() => {
                    setPreselectedCustomer(null);
                    setActiveTab('bookings');
                    setQuickBookingTrigger((c) => c + 1);
                  }}
                  onOpenWorkOrder={() => {
                    setActiveTab('work_orders');
                  }}
                />
              )}

              {/* 10. INVOICES MODULE */}
              {(activeTab === 'invoice' || activeTab === 'invoices') && (
                <Invoices
                  invoices={invoices}
                  bookings={bookings}
                  customers={customers}
                  preselectedBooking={preselectedBooking}
                  clearPreselectedBooking={() => setPreselectedBooking(null)}
                  studioProfile={effectiveStudioProfile}
                  studioSettings={studioSettings}
                />
              )}

              {/* 11. POST PRODUCTION (WORK ORDERS) MODULE */}
              {activeTab === 'work_orders' && (
                <WorkOrders orders={orders} />
              )}

              {/* 12. EMPLOYEES MODULE */}
              {(activeTab === 'employees' || activeTab === 'employee_management') && (
                <EmployeeManagement
                  employees={employees}
                  bookings={bookings}
                  workOrders={orders}
                  userRole={adminRole || 'owner'}
                />
              )}

              {/* 13. TEAMS MODULE */}
              {activeTab === 'teams' && (
                <TeamsAndEmployees
                  employees={employees}
                  teams={teams}
                />
              )}

              {/* 14 & 15. INVENTORY & EXPENSE MODULE */}
              {(activeTab === 'inventory_expenses' || activeTab === 'inventory' || activeTab === 'expenses' || activeTab === 'expense') && (
                <InventoryAndExpenses
                  inventory={inventory}
                  expenses={expenses}
                  studioProfile={effectiveStudioProfile}
                  initialSubTab={activeTab === 'expenses' || activeTab === 'expense' ? 'expenses' : 'inventory'}
                  activeSubSection={activeSubSection}
                  openExpenseCreateTrigger={quickExpenseTrigger}
                />
              )}

              {/* 16. REPORTS MODULE */}
              {activeTab === 'reports' && (
                <ReportsSuite
                  invoices={invoices}
                  expenses={expenses}
                  bookings={bookings}
                  customers={customers}
                  employees={employees}
                  payments={payments}
                  inventory={inventory}
                  activeSubSection={activeSubSection}
                  studioName={effectiveStudioProfile?.businessName || effectiveStudioProfile?.studioName}
                  studioProfile={effectiveStudioProfile}
                  studioSettings={studioSettings}
                />
              )}

              {/* 17. SETTINGS MODULE */}
              {activeTab === 'settings' && (
                <BusinessSettings
                  studioId={studioId || ''}
                  studioProfile={effectiveStudioProfile}
                  studioSettings={studioSettings}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Subscription Management Modal */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        studioId={studioId || ''}
        studioProfile={effectiveStudioProfile}
        usage={{
          clients: customers.length,
          bookings: bookings.length,
          invoices: invoices.length,
          employees: employees.length
        }}
      />

      {/* Light Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around shadow-lg">
        <button
          type="button"
          onClick={() => handleSelectSection('dashboard')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-semibold transition-all ${
            activeTab === 'dashboard'
              ? 'text-blue-600 bg-blue-50'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <LayoutDashboard className="h-5 w-5 mb-0.5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectSection('calendar')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-semibold transition-all ${
            activeTab === 'calendar'
              ? 'text-blue-600 bg-blue-50'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Calendar className="h-5 w-5 mb-0.5" />
          <span>Calendar</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectSection('bookings')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-semibold transition-all ${
            activeTab === 'bookings' || activeTab === 'orders'
              ? 'text-blue-600 bg-blue-50'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Briefcase className="h-5 w-5 mb-0.5" />
          <span>Bookings</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectSection('invoices')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-semibold transition-all ${
            activeTab === 'invoice' || activeTab === 'invoices'
              ? 'text-blue-600 bg-blue-50'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="h-5 w-5 mb-0.5" />
          <span>Invoice</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-semibold text-slate-500 hover:text-slate-900 transition-all"
        >
          <Menu className="h-5 w-5 mb-0.5" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
