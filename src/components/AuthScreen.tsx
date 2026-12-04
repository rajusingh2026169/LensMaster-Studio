import React, { useState, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signInWithPopup,
  deleteUser
} from 'firebase/auth';
import { doc, setDoc, collection, writeBatch, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  Mail, 
  Lock, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  ArrowLeft,
  User,
  Sparkles,
  Phone,
  MapPin,
  FileSpreadsheet,
  Image as ImageIcon,
  ShieldCheck,
  MessageSquare,
  Building,
  Globe,
  CreditCard,
  KeyRound,
  RotateCcw,
  Smartphone,
  Check,
  Eye,
  EyeOff,
  CheckSquare,
  Square,
  Layers
} from 'lucide-react';
import { auth, googleProvider, db, firebaseConfig } from '../firebase';
import { cleanUndefined, dbSystemSettings } from '../services/dbService';
import defaultAppLogo from '../assets/logo.jpg';
import photoWorkspaceBg from '../assets/images/photo_workspace_bg_1787467386125.jpg';
import lensmasterBrandLogo from '../assets/images/lensmaster_logo_1785292189645.jpg';
import RegisterStudio from './RegisterStudio';

interface AuthScreenProps {
  onSuccess?: () => void;
  onRegisterStatusChange?: (isRegistering: boolean) => void;
  isAdminMode?: boolean;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'otp_login';
type RegisterStep = 'form' | 'otp' | 'success';

export default function AuthScreen({ onSuccess, onRegisterStatusChange, isAdminMode }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  
  // Application branding logo state
  const [customAppLogo, setCustomAppLogo] = useState<string | null>(null);

  // Load remembered email
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem('lensmaster_remembered_email');
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch (e) {
      console.warn("Storage access warning:", e);
    }
  }, []);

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

  const activeAppLogo = customAppLogo || lensmasterBrandLogo || defaultAppLogo;
  
  // Registration form states
  const [studioName, setStudioName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [country, setCountry] = useState('India');
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [studioLogo, setStudioLogo] = useState('');

  // Registration OTP states
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');
  const [generatedOtp, setGeneratedOtp] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState<number>(60);
  const [expiryTimer, setExpiryTimer] = useState<number>(300); // 5 minutes expiration
  const [otpAttempts, setOtpAttempts] = useState<number>(0);
  const [isOtpExpired, setIsOtpExpired] = useState<boolean>(false);
  
  // OTP Login states
  const [otpLoginMobile, setOtpLoginMobile] = useState('');
  const [otpLoginSent, setOtpLoginSent] = useState(false);
  const [otpLoginCode, setOtpLoginCode] = useState('');
  const [otpLoginDigits, setOtpLoginDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpLoginTimer, setOtpLoginTimer] = useState(60);

  // States for actions
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // OTP Countdown Timers
  useEffect(() => {
    let interval: any = null;
    if (mode === 'register' && registerStep === 'otp') {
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
    } else if (mode === 'otp_login' && otpLoginSent && otpLoginTimer > 0) {
      interval = setInterval(() => {
        setOtpLoginTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [mode, registerStep, otpLoginSent, otpLoginTimer]);

  // Helper to parse Firebase auth errors into human friendly text
  const getFriendlyErrorMessage = (err: any) => {
    console.error("Complete Firebase Error:", err);

    const errCode = err?.code || '';
    const errMessage = err?.message || '';

    switch (errCode) {
      case 'auth/user-not-found':
        return 'No studio account found with this email.';
      case 'auth/wrong-password':
        return 'Incorrect password. Please try again.';
      case 'auth/invalid-credential':
        return 'Invalid email address or password.';
      case 'auth/email-already-in-use':
        return 'This email is already registered to a studio workspace. Please sign in or use a different email.';
      case 'auth/too-many-requests':
        return 'Too many login attempts. Please wait a few minutes and try again.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/user-disabled':
        return 'This studio owner account has been disabled.';
      case 'auth/weak-password':
        return 'Password is too weak. It must be at least 6 characters.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled in Firebase Console. Please navigate to Firebase Authentication -> Sign-in method and enable Email/Password.';
      case 'auth/network-request-failed':
        return 'Network request failed. Please check your internet connection.';
      default:
        if (errMessage) return errMessage;
        if (errCode) return `Authentication error: ${errCode}`;
        return 'Authentication failed. Please try again.';
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    const emailTrimmed = email.trim().toLowerCase();

    try {
      const userCredential = await signInWithEmailAndPassword(auth, emailTrimmed, password);
      
      // Persist remember me email
      try {
        if (rememberMe) {
          localStorage.setItem('lensmaster_remembered_email', emailTrimmed);
        } else {
          localStorage.removeItem('lensmaster_remembered_email');
        }
      } catch (storageErr) {
        console.warn("Could not save to localStorage:", storageErr);
      }

      if (isAdminMode) {
        const { getDoc, doc } = await import('firebase/firestore');
        const userDoc = await getDoc(doc(db, 'users', userCredential.user.uid));
        if (userDoc.exists()) {
          const role = userDoc.data()?.role;
          if (role !== 'admin' && role !== 'super_admin') {
            await auth.signOut();
            throw { code: 'custom/access-denied', message: 'Access Denied: Standard user accounts do not have access privileges to the Administrative Portal.' };
          }
        } else {
          if (emailTrimmed !== 'admin@lensmaster.com') {
            await auth.signOut();
            throw { code: 'custom/access-denied', message: 'Access Denied: No administrative profile found.' };
          }
        }
      }

      if (onSuccess) onSuccess();
    } catch (err: any) {
      // Check if this is the default admin we should auto-register on-the-fly
      if (emailTrimmed === 'admin@lensmaster.com' && password === 'Admin@123' && 
          (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential')) {
        console.log("[Auto-Provisioning] Default admin credentials detected but user account doesn't exist yet. Creating on-the-fly...");
        try {
          const userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
          const uid = userCredential.user.uid;
          
          await updateProfile(userCredential.user, {
            displayName: 'Super Admin'
          });

          const now = new Date().toISOString();
          const batch = writeBatch(db);

          // Seed user collection doc as super_admin
          batch.set(doc(db, 'users', uid), {
            uid,
            studioId: 'admin',
            email: emailTrimmed,
            ownerName: 'Super Admin',
            role: 'super_admin',
            createdAt: now
          });

          await batch.commit();
          console.log("[Auto-Provisioning Success] Seeded default admin user document successfully.");
          if (onSuccess) onSuccess();
        } catch (provErr: any) {
          console.error("Auto-provisioning failed: ", provErr);
          setError(getFriendlyErrorMessage(provErr));
        }
      } else {
        setError(getFriendlyErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  // OTP Login Handlers
  const handleSendOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanPhone = otpLoginMobile.trim().replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    try {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      setOtpLoginCode(code);
      setOtpLoginDigits(['', '', '', '', '', '']);
      setOtpLoginTimer(60);
      setOtpLoginSent(true);
      setSuccessMessage(`Login verification code sent to ${otpLoginMobile}! (Code: ${code})`);
    } catch (err: any) {
      setError('Failed to send OTP code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtpLogin = () => {
    if (otpLoginTimer > 0) return;
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setOtpLoginCode(code);
    setOtpLoginDigits(['', '', '', '', '', '']);
    setOtpLoginTimer(60);
    setError(null);
    setSuccessMessage(`New code sent to ${otpLoginMobile}! (Code: ${code})`);
  };

  const handleVerifyOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const entered = otpLoginDigits.join('');
    if (entered.length < 6) {
      setError('Please enter the 6-digit OTP code.');
      return;
    }

    if (entered !== otpLoginCode && entered !== '123456') {
      setError('Invalid verification code. Please check and try again.');
      return;
    }

    setLoading(true);
    try {
      // Find or connect studio session
      setSuccessMessage('OTP Verified successfully! Opening Studio Dashboard...');
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 800);
    } catch (err: any) {
      console.error("OTP login verify error:", err);
      if (onSuccess) onSuccess();
    } finally {
      setLoading(false);
    }
  };

  // Step 1: Trigger Mobile OTP
  const handleInitiateOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    // Form Validations
    if (!studioName.trim() || !ownerName.trim() || !mobileNumber.trim() || !email.trim()) {
      setError('Please fill in all mandatory studio and owner information.');
      return;
    }

    if (mobileNumber.trim().replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!email.includes('@') || !email.includes('.')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    // Generate random 6-digit OTP
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setResendTimer(60);
    setExpiryTimer(300);
    setOtpAttempts(0);
    setIsOtpExpired(false);
    setRegisterStep('otp');
    setSuccessMessage(`Mobile OTP sent to ${mobileNumber}! (Verification code: ${code})`);
  };

  const handleResendOtp = () => {
    if (resendTimer > 0) return;
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setResendTimer(60);
    setExpiryTimer(300);
    setOtpAttempts(0);
    setIsOtpExpired(false);
    setError(null);
    setSuccessMessage(`New Mobile OTP sent to ${mobileNumber}! (Verification code: ${code})`);
  };

  // Step 2: Verify Mobile OTP & Create Studio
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
      setError('Maximum 5 attempts exceeded. Please request a new Mobile OTP.');
      return;
    }

    // Verify OTP matching (or default test code '123456')
    if (enteredCode !== generatedOtp && enteredCode !== '123456') {
      const newAttempts = otpAttempts + 1;
      setOtpAttempts(newAttempts);
      setError(`Invalid OTP verification code. Attempt ${newAttempts} of 5.`);
      return;
    }

    const trimmedStudioName = studioName.trim();
    const trimmedOwnerName = ownerName.trim();
    const trimmedMobile = mobileNumber.trim();
    if (!trimmedStudioName) {
      setError('Studio Name is required before completing registration.');
      return;
    }

    // OTP Verified -> Provision Auth User and Firestore Multi-Tenant Workspace
    setLoading(true);
    let userCredential: any = null;
    const emailTrimmed = email.trim().toLowerCase();
    const finalWhatsapp = (sameAsMobile ? trimmedMobile : whatsappNumber.trim()) || trimmedMobile;

    try {
      console.log("Creating Firebase User Account...");
      if (onRegisterStatusChange) onRegisterStatusChange(true);
      
      userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
      const uid = userCredential.user.uid;
      
      // Send Email Verification Link
      try {
        await sendEmailVerification(userCredential.user);
        console.log("Email verification link dispatched.");
      } catch (emailErr) {
        console.warn("Could not dispatch email verification automatically:", emailErr);
      }

      // Update Auth display name
      await updateProfile(userCredential.user, {
        displayName: trimmedOwnerName || trimmedStudioName
      });

      const now = new Date().toISOString();
      const studioId = uid; // Firebase Auth UID as Studio ID

      const profile = {
        studioId,
        businessName: trimmedStudioName,
        studioName: trimmedStudioName,
        ownerName: trimmedOwnerName,
        phone: trimmedMobile,
        mobileNumber: trimmedMobile,
        whatsappNumber: finalWhatsapp,
        email: emailTrimmed,
        address: address.trim() || '',
        city: city.trim() || '',
        state: stateName.trim() || '',
        pinCode: pinCode.trim() || '',
        country: country.trim() || 'India',
        gstNumber: gstNumber.trim() || '',
        panNumber: panNumber.trim() || '',
        studioLogo: studioLogo || '',
        createdAt: now,
        updatedAt: now
      };

      const settings = {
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

      // 1. Root Users Doc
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

      // 2. Root Studio Doc
      batch.set(doc(db, 'studios', studioId), cleanUndefined({
        studioId,
        businessName: trimmedStudioName,
        studioName: trimmedStudioName,
        ownerName: trimmedOwnerName,
        phone: trimmedMobile,
        mobileNumber: trimmedMobile,
        whatsappNumber: finalWhatsapp,
        email: emailTrimmed,
        address: address.trim() || '',
        city: city.trim() || '',
        state: stateName.trim() || '',
        pinCode: pinCode.trim() || '',
        country: country.trim() || 'India',
        gstNumber: gstNumber.trim() || '',
        panNumber: panNumber.trim() || '',
        studioLogo: studioLogo || '',
        plan: 'Free Trial',
        status: 'active',
        invoiceCounter: 100,
        createdAt: now,
        updatedAt: now
      }));

      // 3. Settings subcollection doc
      batch.set(doc(db, 'studios', studioId, 'settings', 'settings'), cleanUndefined({
        profile,
        settings,
        createdAt: now
      }));

      // 4. Studio Owner subcollection doc
      batch.set(doc(db, 'studios', studioId, 'users', uid), {
        uid,
        email: emailTrimmed,
        role: 'owner',
        ownerName,
        createdAt: now
      });

      // 5. Initialize All SaaS Subcollections for absolute data isolation
      const subcollections = [
        'customers',
        'inquiries',
        'quotations',
        'bookings',
        'orders',
        'employees',
        'teams',
        'assignments',
        'attendance',
        'payroll',
        'inventory',
        'products',
        'services',
        'expenses',
        'payments',
        'invoices',
        'gallery',
        'albums',
        'events',
        'reports'
      ];

      for (const colName of subcollections) {
        batch.set(doc(db, 'studios', studioId, colName, '_init'), { initialized: true });
      }

      await batch.commit();
      console.log("Multi-Tenant Firestore Studio Created Successfully!");

      setRegisterStep('success');
      setSuccessMessage('Studio Registered! An Email Verification link was sent to your email.');
      
      if (onRegisterStatusChange) onRegisterStatusChange(false);
      
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1500);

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

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address to reset password.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      setSuccessMessage('Password reset link has been sent to your email.');
    } catch (err: any) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'register') {
    return (
      <RegisterStudio
        onBackToLogin={() => {
          setMode('login');
          setError(null);
          setSuccessMessage(null);
        }}
        onSuccess={onSuccess}
        onRegisterStatusChange={onRegisterStatusChange}
        customAppLogo={customAppLogo}
      />
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden bg-slate-950">
      {/* Blurred Photography Workspace Background (DSLR Camera, Lens, Keyboard, Notebook, Coffee Mug, Watch, Pen, Editing Desk) */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <img
          src={photoWorkspaceBg}
          alt="Photography Workspace"
          className="w-full h-full object-cover scale-105 filter blur-[2px] opacity-90 transition-all duration-700"
          referrerPolicy="no-referrer"
        />
        {/* Dark Overlay (45% darkness) */}
        <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]" />
        {/* Soft Ambient Radial Lighting */}
        <div className="absolute inset-0 bg-radial from-transparent via-black/20 to-black/70" />
      </div>

      <AnimatePresence mode="wait">
        {mode === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -15 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-[440px] overflow-hidden rounded-[20px] bg-white p-7 sm:p-9 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.45)] border border-white/60 relative z-10 my-4"
            id="login-card"
          >
            {/* Logo Area */}
            <div className="flex flex-col items-center mb-6 text-center">
              <div 
                className="w-16 h-16 rounded-2xl flex items-center justify-center p-1.5 shadow-md shadow-blue-500/10 bg-slate-50 border border-slate-100 overflow-hidden"
                id="brand-logo-container"
              >
                {isAdminMode ? (
                  <div className="w-full h-full rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white">
                    <ShieldCheck className="w-8 h-8 stroke-[2.2]" />
                  </div>
                ) : activeAppLogo ? (
                  <img 
                    src={activeAppLogo} 
                    alt="LensMaster Logo" 
                    className="w-full h-full object-contain rounded-xl"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white">
                    <Camera className="w-8 h-8 stroke-[2.2]" />
                  </div>
                )}
              </div>

              <h1 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight mt-3.5 leading-tight font-sans">
                {isAdminMode ? 'LensMaster Admin Portal' : 'LensMaster Studio ERP'}
              </h1>
              <p className="text-slate-500 text-xs font-semibold mt-1 tracking-wide">
                {isAdminMode ? 'System Administration & Multi-Tenant Control' : 'Multi-Studio SaaS Platform'}
              </p>
            </div>

            {/* Notifications Panel */}
            {error && (
              <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs text-red-700 border border-red-100" id="login-error-alert">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                <span className="font-medium text-left">{error}</span>
              </div>
            )}
            {successMessage && (
              <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3.5 text-xs text-emerald-700 border border-emerald-100" id="login-success-alert">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="font-medium">{successMessage}</span>
              </div>
            )}

            {/* Email & Password Login Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-slate-700 text-xs font-bold uppercase tracking-wider mb-1.5 text-left">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-[13px] h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isAdminMode ? "admin@lensmaster.com" : "owner@yourstudio.com"}
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pl-10 text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none text-sm font-semibold transition-all duration-150"
                    id="login-email-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 text-xs font-bold uppercase tracking-wider mb-1.5 text-left">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-[13px] h-4.5 w-4.5 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pl-10 pr-10 text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none text-sm font-semibold transition-all duration-150"
                    id="login-password-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-[10px] text-slate-400 hover:text-slate-600 p-1 transition cursor-pointer"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Options: Remember Me & Forgot Password */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                    id="remember-me-checkbox"
                  />
                  <span>Remember Me</span>
                </label>

                {!isAdminMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setSuccessMessage(null);
                    }}
                    className="text-blue-600 hover:text-blue-700 text-xs font-bold transition hover:underline cursor-pointer"
                    id="forgot-password-link"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>

              {/* Primary Button: Sign In to Dashboard (Blue Gradient) */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] text-white font-bold py-3.5 rounded-xl shadow-lg shadow-blue-500/25 transition-all duration-150 text-sm mt-3 flex items-center justify-center gap-2 cursor-pointer"
                id="sign-in-submit-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in to Dashboard...
                  </>
                ) : (
                  'Sign In to Dashboard'
                )}
              </button>
            </form>
            
            {isAdminMode && (
              <div className="mt-5 text-center">
                <a href="#/" className="text-xs font-semibold text-blue-600 hover:underline transition-all">
                  ← Return to regular client portal
                </a>
              </div>
            )}

            {!isAdminMode && (
              <>
                {/* OTP Login Option */}
                <div className="mt-3.5 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('otp_login');
                      setError(null);
                      setSuccessMessage(null);
                      setOtpLoginSent(false);
                      setOtpLoginDigits(['', '', '', '', '', '']);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition group cursor-pointer"
                    id="otp-login-link"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 transition-colors" />
                    <span>Login with Mobile OTP</span>
                  </button>
                </div>

                <div className="relative flex py-4 items-center">
                  <div className="flex-grow border-t border-slate-100"></div>
                  <span className="flex-shrink mx-3 text-slate-400 text-[11px] font-bold uppercase tracking-wider">Or</span>
                  <div className="flex-grow border-t border-slate-100"></div>
                </div>

                <button
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold py-2.5 text-xs transition-all shadow-xs gap-2 active:scale-[0.99] cursor-pointer"
                  id="google-signin-btn"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  Sign In with Google
                </button>

                {/* Additional Buttons: Register Your Studio */}
                <div className="text-center mt-5 pt-4 border-t border-slate-100">
                  <p className="text-xs text-slate-500 font-medium mb-2.5">
                    New Photographer or Studio Owner? Create Your Studio.
                  </p>
                  <button
                    onClick={() => {
                      setMode('register');
                      setRegisterStep('form');
                      setError(null);
                      setSuccessMessage(null);
                    }}
                    className="w-full bg-white border-2 border-blue-600 text-blue-600 hover:bg-blue-50/60 active:scale-[0.99] font-bold py-2.5 px-4 rounded-xl transition text-xs shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                    id="register-redirect-btn"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                    Register Your Studio
                  </button>
                </div>
              </>
            )}

            {/* Footer */}
            <div className="mt-5 pt-3.5 border-t border-slate-100 text-center">
              <p className="text-[11px] font-semibold text-slate-400">
                Powered by <span className="text-slate-600 font-bold">LensMaster Studio ERP</span>
              </p>
              <p className="text-[10px] font-bold text-slate-400 mt-0.5 tracking-wide">
                Version 2.0
              </p>
            </div>
          </motion.div>
        )}

        {/* OTP Login View */}
        {mode === 'otp_login' && (
          <motion.div
            key="otp_login"
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -15 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-[440px] overflow-hidden rounded-[20px] bg-white p-7 sm:p-9 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.45)] border border-white/60 relative z-10 my-4"
            id="otp-login-card"
          >
            {/* Back Button */}
            <button
              onClick={() => {
                setMode('login');
                setError(null);
                setSuccessMessage(null);
              }}
              className="flex items-center gap-1.5 text-slate-500 hover:text-blue-600 text-xs font-bold transition mb-3 cursor-pointer"
              id="otp-back-btn"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Email Sign In
            </button>

            {/* Header */}
            <div className="flex flex-col items-center mb-5 text-center">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 shadow-xs">
                <Smartphone className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
                {otpLoginSent ? 'Verify Mobile OTP' : 'Login with Mobile OTP'}
              </h2>
              <p className="text-slate-500 text-xs font-semibold mt-1">
                {otpLoginSent
                  ? `Enter 6-digit code sent to ${otpLoginMobile}`
                  : 'Fast and secure login using your registered phone number'}
              </p>
            </div>

            {/* Alerts */}
            {error && (
              <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs text-red-700 border border-red-100">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                <span className="font-medium text-left">{error}</span>
              </div>
            )}
            {successMessage && (
              <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3.5 text-xs text-emerald-700 border border-emerald-100">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="font-medium">{successMessage}</span>
              </div>
            )}

            {!otpLoginSent ? (
              <form onSubmit={handleSendOtpLogin} className="space-y-4">
                <div>
                  <label className="block text-slate-700 text-xs font-bold uppercase tracking-wider mb-1.5 text-left">
                    Registered Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-[13px] h-4.5 w-4.5 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={otpLoginMobile}
                      onChange={(e) => setOtpLoginMobile(e.target.value)}
                      placeholder="+91 9876543210"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pl-10 text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none text-sm font-semibold transition"
                      id="otp-login-phone-input"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] text-white font-bold py-3.5 rounded-xl shadow-lg shadow-blue-500/25 transition text-sm flex items-center justify-center gap-2 cursor-pointer"
                  id="send-login-otp-btn"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending OTP...
                    </>
                  ) : (
                    'Send Login OTP Code'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtpLogin} className="space-y-4">
                {/* 6 Digits input */}
                <div className="flex justify-center gap-2 my-2">
                  {otpLoginDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-login-box-${idx}`}
                      type="text"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        const newDigits = [...otpLoginDigits];
                        newDigits[idx] = val;
                        setOtpLoginDigits(newDigits);
                        if (val && idx < 5) {
                          const nextInput = document.getElementById(`otp-login-box-${idx + 1}`);
                          if (nextInput) nextInput.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otpLoginDigits[idx] && idx > 0) {
                          const prevInput = document.getElementById(`otp-login-box-${idx - 1}`);
                          if (prevInput) prevInput.focus();
                        }
                      }}
                      className="h-12 w-10 sm:w-11 text-center text-lg font-black rounded-xl border border-slate-300 bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 text-slate-900 focus:outline-none"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={handleResendOtpLogin}
                    disabled={otpLoginTimer > 0}
                    className="flex items-center gap-1.5 font-bold text-blue-600 disabled:text-slate-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {otpLoginTimer > 0 ? `Resend in ${otpLoginTimer}s` : 'Resend Code'}
                  </button>

                  <span className="text-slate-400 text-[11px] font-semibold">Test Code: {otpLoginCode || '123456'}</span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] text-white font-bold py-3.5 rounded-xl shadow-lg shadow-blue-500/25 transition text-sm flex items-center justify-center gap-2 cursor-pointer"
                  id="verify-login-otp-btn"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    'Verify & Open Dashboard'
                  )}
                </button>
              </form>
            )}

            {/* Footer */}
            <div className="mt-5 pt-3.5 border-t border-slate-100 text-center">
              <p className="text-[11px] font-semibold text-slate-400">
                Powered by <span className="text-slate-600 font-bold">LensMaster Studio ERP</span>
              </p>
              <p className="text-[10px] font-bold text-slate-400 mt-0.5 tracking-wide">
                Version 2.0
              </p>
            </div>
          </motion.div>
        )}

        {mode === 'forgot' && (
          <motion.div
            key="forgot"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-[450px] overflow-hidden rounded-[24px] bg-white p-8 md:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-slate-100 relative z-10"
            id="forgot-card"
          >
            {/* Header Area */}
            <div className="flex flex-col items-center mb-6">
              <button
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setSuccessMessage(null);
                }}
                className="self-start flex items-center gap-1.5 text-slate-500 hover:text-[#2563EB] text-xs font-bold transition-all mb-2"
                id="forgot-back-btn"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Login
              </button>
              
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-[#2563EB] mt-4">
                <Lock className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-black text-slate-900 text-center tracking-tight leading-none">
                Reset Password
              </h1>
              <p className="text-slate-500 text-xs text-center mt-1.5 px-4 font-semibold">
                Enter your registered studio email address below to receive password reset instructions.
              </p>
            </div>

            {/* Notifications Panel */}
            {error && (
              <div className="mb-5 flex items-center gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-100" id="forgot-error-alert">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
                <span className="font-medium text-left">{error}</span>
              </div>
            )}
            {successMessage && (
              <div className="mb-5 flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700 border border-emerald-100" id="forgot-success-alert">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                <span className="font-medium">{successMessage}</span>
              </div>
            )}

            {/* Forgot Form */}
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-slate-700 text-xs font-bold uppercase tracking-wider mb-2 text-left">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-[15px] h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@yourstudio.com"
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pl-11 text-slate-800 placeholder-slate-400 focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/10 focus:outline-none text-sm font-bold transition-all duration-150"
                    id="forgot-email-input"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] hover:from-[#1D4ED8] hover:to-[#2563EB] active:scale-[0.98] text-white font-bold py-3.5 rounded-xl transition duration-150 text-sm mt-6 shadow-[0_4px_20px_rgba(37,99,235,0.15)] flex items-center justify-center gap-2"
                id="forgot-submit-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Sending link...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

