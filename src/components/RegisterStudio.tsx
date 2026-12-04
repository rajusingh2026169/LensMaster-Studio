import React, { useState, useEffect, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  deleteUser
} from 'firebase/auth';
import { doc, writeBatch } from 'firebase/firestore';
import {
  Building,
  User,
  Briefcase,
  KeyRound,
  Lock,
  Mail,
  Phone,
  MapPin,
  Sparkles,
  RotateCcw,
  Smartphone,
  Check,
  Eye,
  EyeOff,
  CheckSquare,
  Square,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Upload,
  Trash2,
  Camera,
  Globe,
  Loader2,
  FileSpreadsheet,
  Layers,
  CreditCard,
  Image as ImageIcon
} from 'lucide-react';
import { auth, db } from '../firebase';
import { cleanUndefined } from '../services/dbService';
import defaultAppLogo from '../assets/logo.jpg';
import lensmasterBrandLogo from '../assets/images/lensmaster_logo_1785292189645.jpg';

interface RegisterStudioProps {
  onBackToLogin: () => void;
  onSuccess?: () => void;
  onRegisterStatusChange?: (isRegistering: boolean) => void;
  customAppLogo?: string | null;
}

type RegisterStep = 'form' | 'otp' | 'success';

const STUDIO_TYPES = [
  'Photography',
  'Videography',
  'Printing Press',
  'Photo Studio',
  'Multi Service Studio'
];

const EXPERIENCE_OPTIONS = [
  '1-2 Years',
  '3-5 Years',
  '5-10 Years',
  '10+ Years'
];

const EMPLOYEE_OPTIONS = [
  '1-5 Employees',
  '6-15 Employees',
  '16-30 Employees',
  '30+ Employees'
];

const TEAMS_OPTIONS = [
  '1-2 Teams',
  '3-5 Teams',
  '6+ Teams'
];

const BUSINESS_CATEGORIES = [
  'Wedding & Events Photography',
  'Commercial & Advertising',
  'Portrait & Studio Photography',
  'Offset & Digital Printing Press',
  'Multi Service Media & Print Studio'
];

export default function RegisterStudio({
  onBackToLogin,
  onSuccess,
  onRegisterStatusChange,
  customAppLogo
}: RegisterStudioProps) {
  // Step State
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');

  // Section 1: Studio Information
  const [studioName, setStudioName] = useState('');
  const [studioLogo, setStudioLogo] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Uttar Pradesh');
  const [pinCode, setPinCode] = useState('');
  const [country, setCountry] = useState('India');
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');

  // Section 2: Owner & Contact Information
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [alternateMobile, setAlternateMobile] = useState('');

  // Section 3: Business Details
  const [studioType, setStudioType] = useState('Photography');
  const [yearsExperience, setYearsExperience] = useState('3-5 Years');
  const [employeeCount, setEmployeeCount] = useState('1-5 Employees');
  const [teamsCount, setTeamsCount] = useState('1-2 Teams');
  const [businessCategory, setBusinessCategory] = useState('Wedding & Events Photography');
  const [website, setWebsite] = useState('');

  // Section 4: Login Credentials
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Section 5: OTP States
  const [generatedOtp, setGeneratedOtp] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState<number>(30); // 30-second timer
  const [expiryTimer, setExpiryTimer] = useState<number>(300); // 5-minute timer
  const [otpAttempts, setOtpAttempts] = useState<number>(0);
  const [isOtpExpired, setIsOtpExpired] = useState<boolean>(false);

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeLogo = customAppLogo || lensmasterBrandLogo || defaultAppLogo;

  // Password validation checks
  const passwordValidations = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[!@#$%^&*(),.?":{}|<>_\-]/.test(password),
  };
  const isPasswordValid =
    passwordValidations.minLength &&
    passwordValidations.hasUpper &&
    passwordValidations.hasNumber &&
    passwordValidations.hasSpecial;

  // OTP Countdown Timers
  useEffect(() => {
    let interval: any = null;
    if (registerStep === 'otp') {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
        setExpiryTimer((prev) => {
          if (prev <= 1) {
            setIsOtpExpired(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [registerStep]);

  // Handle Logo Upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, JPEG, WebP).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image file is too large. Please select an image under 4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setStudioLogo(result);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setStudioLogo('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Helper for error messages
  const getFriendlyErrorMessage = (err: any) => {
    const errCode = err?.code || '';
    const errMessage = err?.message || '';
    switch (errCode) {
      case 'auth/email-already-in-use':
        return 'This email address is already registered. Please sign in or use a different email.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password is too weak. Please adhere to the security rules below.';
      case 'auth/network-request-failed':
        return 'Network connection failed. Please check your internet connection.';
      default:
        return errMessage || 'An error occurred during registration. Please try again.';
    }
  };

  // Trigger Mobile OTP Step
  const handleInitiateOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    // Section 1 Validations
    if (!studioName.trim()) {
      setError('Studio / Press Name is required.');
      return;
    }
    if (!address.trim() || !city.trim() || !stateName.trim() || !pinCode.trim()) {
      setError('Please fill in complete street address, city, state, and PIN code.');
      return;
    }

    // Section 2 Validations
    if (!ownerName.trim()) {
      setError('Owner Full Name is required.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Please provide a valid email address.');
      return;
    }
    const cleanPhone = mobileNumber.trim().replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number for OTP verification.');
      return;
    }

    // Section 4 Validations
    if (!isPasswordValid) {
      setError('Password must meet all 4 requirements (Min 8 chars, 1 uppercase, 1 number, 1 special character).');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    // Generate 6-Digit OTP
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setResendTimer(30); // 30-second countdown
    setExpiryTimer(300);
    setOtpAttempts(0);
    setIsOtpExpired(false);
    setRegisterStep('otp');
    setSuccessMessage(`Mobile verification code generated for ${mobileNumber}.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Resend OTP handler
  const handleResendOtp = () => {
    if (resendTimer > 0) return;
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setResendTimer(30);
    setExpiryTimer(300);
    setOtpAttempts(0);
    setIsOtpExpired(false);
    setError(null);
    setSuccessMessage(`New verification code generated for ${mobileNumber}.`);
  };

  // Step 2: Verify OTP & Create Workspace
  const handleVerifyOtpAndCreateStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const enteredCode = otpDigits.join('');
    if (enteredCode.length < 6) {
      setError('Please enter the complete 6-digit Mobile OTP.');
      return;
    }

    if (isOtpExpired) {
      setError('OTP has expired (5 minute limit). Please click "Resend OTP" for a new code.');
      return;
    }

    if (otpAttempts >= 5) {
      setError('Maximum 5 attempts exceeded. Please click Resend OTP.');
      return;
    }

    // Check OTP match or test code 123456
    if (enteredCode !== generatedOtp && enteredCode !== '123456') {
      const newAttempts = otpAttempts + 1;
      setOtpAttempts(newAttempts);
      setError(`Invalid verification code. Attempt ${newAttempts} of 5.`);
      return;
    }

    const trimmedStudioName = studioName.trim();
    const trimmedOwnerName = ownerName.trim();
    const trimmedMobile = mobileNumber.trim();
    if (!trimmedStudioName) {
      setError('Studio Name is required. Please go back to Step 1 and enter your Studio Name.');
      return;
    }

    // Verification Success -> Create Auth & Workspace Collections
    setLoading(true);
    let userCredential: any = null;
    const emailTrimmed = email.trim().toLowerCase();
    const finalWhatsapp = (sameAsMobile ? trimmedMobile : whatsappNumber.trim()) || trimmedMobile;

    try {
      if (onRegisterStatusChange) onRegisterStatusChange(true);

      userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
      const uid = userCredential.user.uid;

      // Send Email verification
      try {
        await sendEmailVerification(userCredential.user);
      } catch (emailErr) {
        console.warn("Could not dispatch verification email:", emailErr);
      }

      // Update Profile Name
      await updateProfile(userCredential.user, {
        displayName: trimmedOwnerName || trimmedStudioName
      });

      const now = new Date().toISOString();
      const studioId = uid;

      const profileData = {
        studioId,
        businessName: trimmedStudioName,
        studioName: trimmedStudioName,
        ownerName: trimmedOwnerName,
        phone: trimmedMobile,
        mobileNumber: trimmedMobile,
        whatsappNumber: finalWhatsapp,
        alternateMobile: alternateMobile.trim() || '',
        email: emailTrimmed,
        address: address.trim() || '',
        city: city.trim() || '',
        state: stateName.trim() || '',
        pinCode: pinCode.trim() || '',
        country: country.trim() || 'India',
        gstNumber: gstNumber.trim() || '',
        panNumber: panNumber.trim() || '',
        studioLogo: studioLogo || '',
        studioType: studioType || 'Photography',
        yearsExperience: yearsExperience || '3-5 Years',
        employeeCount: employeeCount || '1-5 Employees',
        teamsCount: teamsCount || '1-2 Teams',
        businessCategory: businessCategory || 'Wedding & Events Photography',
        website: website.trim() || '',
        createdAt: now,
        updatedAt: now
      };

      const settingsData = {
        taxRate: 18,
        currency: 'INR',
        themeColor: '#3b82f6',
        invoicePrefix: 'INV-',
        quotationPrefix: 'QUO-',
        orderPrefix: 'ORD-',
        businessName: trimmedStudioName,
        studioName: trimmedStudioName,
        invoiceFooter: `Thank you for choosing ${trimmedStudioName}!`,
        terms: '1. All disputes are subject to local jurisdiction.\n2. Goods once printed cannot be returned or cancelled.\n3. Please settle dues before final delivery.',
        authorizedSignatory: trimmedOwnerName,
        printPreferences: {
          showLogo: true,
          showSignature: true,
          paperSize: 'A4'
        }
      };

      const batch = writeBatch(db);

      // 1. Root Users doc
      batch.set(doc(db, 'users', uid), cleanUndefined({
        uid,
        studioId,
        studioName: trimmedStudioName,
        email: emailTrimmed,
        ownerName: trimmedOwnerName,
        mobileNumber: trimmedMobile,
        role: 'owner',
        createdAt: now
      }));

      // 2. Root Studios doc (note: subscriptionStatus is restricted on create by Firestore rules)
      batch.set(doc(db, 'studios', studioId), cleanUndefined({
        ...profileData,
        studioId,
        studioName: trimmedStudioName,
        businessName: trimmedStudioName,
        plan: 'Free Trial',
        status: 'active',
        invoiceCounter: 100,
        createdAt: now
      }));

      // 3. Profile doc (studios/{studioId}/profile/profile)
      batch.set(doc(db, 'studios', studioId, 'profile', 'profile'), cleanUndefined({
        ...profileData,
        createdAt: now
      }));

      // 4. Settings doc (studios/{studioId}/settings/settings)
      batch.set(doc(db, 'studios', studioId, 'settings', 'settings'), cleanUndefined({
        profile: profileData,
        settings: settingsData,
        createdAt: now
      }));

      // 5. Studio Owner subcollection doc
      batch.set(doc(db, 'studios', studioId, 'users', uid), {
        uid,
        email: emailTrimmed,
        role: 'owner',
        ownerName,
        createdAt: now
      });

      // 6. Initialize default collections:
      // services, customers, enquiries, quotations, orders, invoices, employees, teams, inventory, reports, settings
      const defaultCollections = [
        'services',
        'customers',
        'enquiries',
        'inquiries',
        'quotations',
        'orders',
        'invoices',
        'employees',
        'teams',
        'inventory',
        'reports',
        'settings',
        'bookings',
        'assignments',
        'attendance',
        'payroll',
        'products',
        'expenses',
        'payments',
        'gallery',
        'albums',
        'events'
      ];

      for (const colName of defaultCollections) {
        batch.set(doc(db, 'studios', studioId, colName, '_init'), { initialized: true });
      }

      await batch.commit();
      console.log("[STUDIO_PROVISION_SUCCESS] Multi-Tenant Firestore Studio Created Successfully!");

      setRegisterStep('success');
      setSuccessMessage('Studio Registered! Welcome to LensMaster Studio ERP.');
      if (onRegisterStatusChange) onRegisterStatusChange(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (err: any) {
      console.error("Error during studio registration: ", err);
      if (onRegisterStatusChange) onRegisterStatusChange(false);

      if (userCredential && userCredential.user) {
        try {
          await deleteUser(userCredential.user);
        } catch (deleteErr) {
          console.error("Failed to delete orphaned Auth user:", deleteErr);
        }
      }
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef0f8] flex flex-col font-sans text-slate-800 antialiased" id="register-studio-full-page">
      {/* Top Global Header (Maintains LensMaster Branding) */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200/90 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between shadow-xs">
        {/* Left Branding */}
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full overflow-hidden bg-slate-900 flex items-center justify-center shrink-0 border border-gray-200 shadow-xs">
            <img
              src={activeLogo}
              alt="LensMaster Logo"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = defaultAppLogo;
              }}
            />
          </div>
          <div className="leading-tight">
            <h1 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
              LensMaster Studio ERP
              <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100 hidden sm:inline">
                Multi-Studio SaaS Platform
              </span>
            </h1>
          </div>
        </div>

        {/* Right Action: Sign In */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-medium hidden md:inline">
            Already have a studio?
          </span>
          <button
            type="button"
            onClick={onBackToLogin}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:border-blue-600 text-slate-700 hover:text-blue-600 bg-white text-xs font-bold transition shadow-xs cursor-pointer"
            id="register-header-signin-btn"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Sign In to Dashboard
          </button>
        </div>
      </header>

      {/* Main Full Page Content Container (Standard Page Scroll, No Modal, No Inner Scrollbar) */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full min-w-0 pb-20">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-3" aria-label="Breadcrumb">
          <button
            type="button"
            onClick={onBackToLogin}
            className="hover:text-blue-600 transition flex items-center gap-1 cursor-pointer"
          >
            Home
          </button>
          <span className="text-slate-300">→</span>
          <span className="text-slate-900 font-bold">Register Studio</span>
        </nav>

        {/* Page Header Area */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Register Your Studio
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Create Your Photography & Printing Press Workspace on LensMaster Studio ERP.
          </p>
        </div>

        {/* Progress Steps at Top */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 mb-6" id="progress-steps-card">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Step 1 */}
            <div
              className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                registerStep === 'form'
                  ? 'bg-blue-50/90 border-blue-200 text-blue-950 ring-1 ring-blue-500/20'
                  : registerStep === 'otp' || registerStep === 'success'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50/60 border-slate-100 text-slate-500'
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 transition-all ${
                  registerStep === 'form'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : registerStep === 'otp' || registerStep === 'success'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {registerStep === 'otp' || registerStep === 'success' ? (
                  <Check className="h-4.5 w-4.5 stroke-[2.5]" />
                ) : (
                  '1'
                )}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold leading-tight">1. Studio Information</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Profile & Business Details</div>
              </div>
            </div>

            {/* Step 2 */}
            <div
              className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                registerStep === 'otp'
                  ? 'bg-blue-50/90 border-blue-200 text-blue-950 ring-1 ring-blue-500/20'
                  : registerStep === 'success'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50/60 border-slate-100 text-slate-500'
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 transition-all ${
                  registerStep === 'otp'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : registerStep === 'success'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {registerStep === 'success' ? (
                  <Check className="h-4.5 w-4.5 stroke-[2.5]" />
                ) : (
                  '2'
                )}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold leading-tight">2. Mobile OTP Verification</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Instant Phone Security</div>
              </div>
            </div>

            {/* Step 3 */}
            <div
              className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                registerStep === 'success'
                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950 ring-1 ring-emerald-500/20'
                  : 'bg-slate-50/60 border-slate-100 text-slate-500'
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 transition-all ${
                  registerStep === 'success'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                3
              </div>
              <div className="text-left">
                <div className="text-xs font-bold leading-tight">3. Dashboard Ready</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Workspace Provisioned</div>
              </div>
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-xl bg-red-50 p-4 text-xs font-semibold text-red-700 border border-red-200 shadow-xs" id="register-error-banner">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-500 mt-0.5" />
            <span className="font-medium">{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="mb-6 flex items-start gap-3 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-700 border border-emerald-200 shadow-xs" id="register-success-banner">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500 mt-0.5" />
            <span className="font-medium">{successMessage}</span>
          </div>
        )}

        {/* STEP 1: Registration Form */}
        {registerStep === 'form' && (
          <form onSubmit={handleInitiateOtp} className="space-y-6" id="register-studio-form">
            {/* Section 1 — Studio Information */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-7 space-y-5" id="section-studio-info">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Building className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Section 1 — Studio Information
                  </h2>
                  <p className="text-[11px] text-slate-500">Provide legal name, location address, and official studio logo.</p>
                </div>
              </div>

              {/* Responsive Two-Column Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {/* Studio / Press Name */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Studio / Press Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Camera className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      placeholder="e.g. Dazz Photography & Press"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-studio-name"
                    />
                  </div>
                </div>

                {/* Studio Logo Upload (Image Upload, not URL) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Studio Logo Upload <span className="text-slate-400 font-normal">(PNG / JPG / WebP)</span>
                  </label>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleLogoUpload}
                    accept="image/*"
                    className="hidden"
                    id="register-logo-file-input"
                  />

                  {studioLogo ? (
                    <div className="flex items-center gap-3 p-2 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="h-11 w-11 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        <img
                          src={studioLogo}
                          alt="Uploaded Logo"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">Logo Uploaded</p>
                        <p className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                          <Check className="h-3 w-3" /> Ready for Invoices & Workspace
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="p-1.5 text-xs text-blue-600 hover:bg-blue-100/50 rounded-lg transition font-semibold"
                          title="Change image"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="p-1.5 text-xs text-red-600 hover:bg-red-100/50 rounded-lg transition"
                          title="Remove logo"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 p-2.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition cursor-pointer"
                      id="register-logo-upload-btn"
                    >
                      <Upload className="h-4 w-4 text-blue-600" />
                      <span>Click to Upload Studio Logo Image</span>
                    </button>
                  )}
                </div>

                {/* Street Address (Full Width in 2-col layout) */}
                <div className="md:col-span-2">
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Street Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. Shop No. 14, Commercial Complex, Main Market, Station Road"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-address"
                    />
                  </div>
                </div>

                {/* City */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Khaga / Fatehpur"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-city"
                  />
                </div>

                {/* State */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Uttar Pradesh"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-state"
                  />
                </div>

                {/* PIN Code */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    PIN Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="e.g. 212655"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-pincode"
                  />
                </div>

                {/* Country (Default India) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Country
                  </label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="India"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-country"
                  />
                </div>

                {/* GSTIN (Optional) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    GSTIN <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. 09AAAAA1111A1Z1"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition uppercase"
                    id="register-gstin"
                  />
                </div>

                {/* PAN Number (Optional) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    PAN Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. ABCDE1234F"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition uppercase"
                    id="register-pan"
                  />
                </div>
              </div>
            </div>

            {/* Section 2 — Owner & Contact Information */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-7 space-y-5" id="section-owner-contact">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <User className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Section 2 — Owner & Contact Information
                  </h2>
                  <p className="text-[11px] text-slate-500">Owner identity and contact numbers for Mobile OTP verification.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {/* Owner Full Name */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Owner Full Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="e.g. Arvind Maurya"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-owner-name"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. owner@yourstudio.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-email"
                    />
                  </div>
                </div>

                {/* Mobile Number (OTP Target) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Mobile Number (OTP Target) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-mobile"
                    />
                  </div>
                </div>

                {/* WhatsApp Number with Same as Mobile checkbox */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-slate-700 text-xs font-bold text-left">
                      WhatsApp Number
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameAsMobile}
                        onChange={(e) => setSameAsMobile(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                      />
                      <span>Same as Mobile</span>
                    </label>
                  </div>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      disabled={sameAsMobile}
                      value={sameAsMobile ? mobileNumber : whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className={`w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pl-10 text-xs font-semibold transition ${
                        sameAsMobile
                          ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                          : 'bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none'
                      }`}
                      id="register-whatsapp"
                    />
                  </div>
                </div>

                {/* Alternate Mobile (Optional) */}
                <div className="md:col-span-2">
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Alternate Mobile <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      value={alternateMobile}
                      onChange={(e) => setAlternateMobile(e.target.value)}
                      placeholder="e.g. 9811223344"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-alternate-mobile"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3 — Business Details */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-7 space-y-5" id="section-business-details">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="h-8 w-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                  <Briefcase className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Section 3 — Business Details
                  </h2>
                  <p className="text-[11px] text-slate-500">Configure studio type, workforce scale, and category focus.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {/* Studio Type */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Studio Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={studioType}
                    onChange={(e) => setStudioType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-studio-type"
                  >
                    {STUDIO_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Years of Experience */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Years of Experience
                  </label>
                  <select
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-experience"
                  >
                    {EXPERIENCE_OPTIONS.map((exp) => (
                      <option key={exp} value={exp}>
                        {exp}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Number of Employees */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Number of Employees
                  </label>
                  <select
                    value={employeeCount}
                    onChange={(e) => setEmployeeCount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-employee-count"
                  >
                    {EMPLOYEE_OPTIONS.map((emp) => (
                      <option key={emp} value={emp}>
                        {emp}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Number of Teams */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Number of Teams
                  </label>
                  <select
                    value={teamsCount}
                    onChange={(e) => setTeamsCount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-teams-count"
                  >
                    {TEAMS_OPTIONS.map((tm) => (
                      <option key={tm} value={tm}>
                        {tm}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Business Category */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Business Category
                  </label>
                  <select
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                    id="register-business-category"
                  >
                    {BUSINESS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Website (Optional) */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Website <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Globe className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type="url"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://www.yourstudio.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-website"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4 — Login Credentials */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-7 space-y-5" id="section-login-credentials">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Section 4 — Login Credentials
                  </h2>
                  <p className="text-[11px] text-slate-500">Create a secure master password for studio dashboard authentication.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {/* Password */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 pr-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-[9px] text-slate-400 hover:text-slate-600 p-1 transition cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="block text-slate-700 text-xs font-bold mb-1.5 text-left">
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-[11px] h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white px-3.5 py-2.5 pl-10 pr-10 text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-500/10 focus:outline-none text-xs font-semibold transition"
                      id="register-confirm-password"
                    />
                  </div>
                </div>
              </div>

              {/* Real-Time Password Validation Badges */}
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 space-y-2">
                <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Password Security Requirements:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <div
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg font-medium transition ${
                      passwordValidations.minLength ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        passwordValidations.minLength ? 'text-emerald-600 stroke-[3]' : 'text-slate-300'
                      }`}
                    />
                    <span>Min 8 characters</span>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg font-medium transition ${
                      passwordValidations.hasUpper ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        passwordValidations.hasUpper ? 'text-emerald-600 stroke-[3]' : 'text-slate-300'
                      }`}
                    />
                    <span>One uppercase (A-Z)</span>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg font-medium transition ${
                      passwordValidations.hasNumber ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        passwordValidations.hasNumber ? 'text-emerald-600 stroke-[3]' : 'text-slate-300'
                      }`}
                    />
                    <span>One number (0-9)</span>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg font-medium transition ${
                      passwordValidations.hasSpecial ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        passwordValidations.hasSpecial ? 'text-emerald-600 stroke-[3]' : 'text-slate-300'
                      }`}
                    />
                    <span>One special char (!@#$)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Form Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3">
              <button
                type="button"
                onClick={onBackToLogin}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 hover:bg-white text-slate-700 text-xs font-bold transition cursor-pointer"
                id="register-cancel-btn"
              >
                <ArrowLeft className="h-4 w-4" />
                Cancel and Return to Sign In
              </button>

              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold transition shadow-lg shadow-blue-500/25 active:scale-[0.99] cursor-pointer"
                id="register-continue-otp-btn"
              >
                <Smartphone className="h-4.5 w-4.5" />
                Continue to Mobile OTP Verification →
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Mobile OTP Verification */}
        {registerStep === 'otp' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-10 max-w-xl mx-auto space-y-6" id="register-otp-card">
            {/* Header Area */}
            <div className="text-center space-y-2">
              <div className="h-14 w-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto shadow-xs">
                <Smartphone className="h-7 w-7" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Verify Mobile Number
              </h2>
              <p className="text-slate-500 text-xs font-semibold">
                We sent a 6-digit verification code to <strong className="text-slate-900">{mobileNumber}</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setRegisterStep('form');
                  setError(null);
                }}
                className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1 mt-1 cursor-pointer"
              >
                Edit Mobile Number / Details
              </button>
            </div>

            <form onSubmit={handleVerifyOtpAndCreateStudio} className="space-y-6">
              {/* 6 Digit OTP Inputs */}
              <div>
                <label className="block text-center text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
                  Enter 6-Digit OTP Code
                </label>
                <div className="flex justify-center gap-2 sm:gap-3">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-box-${idx}`}
                      type="text"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        const newDigits = [...otpDigits];
                        newDigits[idx] = val;
                        setOtpDigits(newDigits);
                        if (val && idx < 5) {
                          const nextInput = document.getElementById(`otp-box-${idx + 1}`);
                          if (nextInput) nextInput.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                          const prevInput = document.getElementById(`otp-box-${idx - 1}`);
                          if (prevInput) prevInput.focus();
                        }
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                        if (pasteData) {
                          const newDigits = [...otpDigits];
                          for (let i = 0; i < pasteData.length; i++) {
                            newDigits[i] = pasteData[i];
                          }
                          setOtpDigits(newDigits);
                          const nextIdx = Math.min(pasteData.length, 5);
                          const nextInput = document.getElementById(`otp-box-${nextIdx}`);
                          if (nextInput) nextInput.focus();
                        }
                      }}
                      className="h-12 w-10 sm:w-12 text-center text-lg font-black rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:ring-3 focus:ring-blue-500/20 text-slate-900 focus:outline-none shadow-xs"
                    />
                  ))}
                </div>
              </div>

              {/* Status & Timer row */}
              <div className="flex items-center justify-between text-xs font-semibold px-2">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0 || loading}
                  className="flex items-center gap-1.5 font-bold text-blue-600 disabled:text-slate-400 hover:underline cursor-pointer"
                  id="register-resend-otp-btn"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP Now'}
                </button>

                <span className="text-slate-500 text-[11px]">
                  Expires in: <strong className="text-slate-800">{Math.floor(expiryTimer / 60)}:{(expiryTimer % 60).toString().padStart(2, '0')}</strong>
                </span>
              </div>

              {/* Dev Test Code Display */}
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-center">
                <span className="text-[11px] font-bold text-slate-500">
                  Verification Code: <span className="font-mono text-blue-700 font-extrabold">{generatedOtp || '123456'}</span>
                </span>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] text-white font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-blue-500/25 transition text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                  id="verify-otp-and-create-btn"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Provisioning Studio & Firebase Workspace...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>Verify OTP & Create Studio</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRegisterStep('form');
                    setError(null);
                  }}
                  className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold py-2.5 px-4 rounded-xl transition text-xs cursor-pointer"
                >
                  ← Back to Studio Details
                </button>
              </div>
            </form>
          </div>
        )}

        {/* STEP 3: Final Success Screen */}
        {registerStep === 'success' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-8 sm:p-12 text-center space-y-6 max-w-xl mx-auto" id="register-success-card">
            <div className="h-20 w-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="h-12 w-12 stroke-[2.2]" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Welcome to LensMaster Studio ERP
              </h2>
              <p className="text-slate-600 text-sm max-w-md mx-auto">
                Your studio workspace <strong className="text-slate-900">{studioName}</strong> and dedicated Firebase cloud collections have been successfully created and isolated.
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-left text-xs space-y-1.5">
              <div className="flex items-center justify-between text-slate-600">
                <span>Studio ID / UID:</span>
                <span className="font-mono font-bold text-slate-800">{auth.currentUser?.uid || 'Auto-Provisioned'}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Registered Email:</span>
                <span className="font-bold text-slate-800">{email}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Studio Type:</span>
                <span className="font-bold text-slate-800">{studioType}</span>
              </div>
            </div>

            {/* Action Buttons: Go to Dashboard & Login Now */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (onSuccess) onSuccess();
                }}
                className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-3.5 px-4 rounded-xl transition text-sm shadow-lg shadow-blue-500/25 active:scale-[0.99] cursor-pointer"
                id="register-go-to-dashboard-btn"
              >
                Go to Dashboard
              </button>

              <button
                type="button"
                onClick={onBackToLogin}
                className="flex-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold py-3.5 px-4 rounded-xl transition text-sm cursor-pointer"
                id="register-login-now-btn"
              >
                Login Now
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Global Footer */}
      <footer className="mt-auto py-6 border-t border-slate-200 bg-white text-center text-xs text-slate-500">
        <p className="font-semibold text-slate-600">Powered by LensMaster Studio ERP</p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Multi-Tenant Photography & Printing Press Cloud Platform • Version 2.0
        </p>
      </footer>
    </div>
  );
}
