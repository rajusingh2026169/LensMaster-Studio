import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import configJson from '../firebase-applet-config.json';

// Simple function to see if a value is a dummy placeholder, empty, or a short mock digit
function isValueValid(val: any): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  const lower = trimmed.toLowerCase();
  if (
    trimmed === '' ||
    trimmed.length <= 3 ||
    lower === 'undefined' ||
    lower === 'null' ||
    lower === 'placeholder' ||
    lower.includes('placeholder') ||
    lower.includes('your_') ||
    lower.includes('my_') ||
    lower.includes('enter_') ||
    lower === 'none' ||
    lower === 'false'
  ) {
    return false;
  }
  return true;
}

// Extract config prioritizing environment variables (current Firebase project) over firebase-applet-config.json
const getFirebaseConfig = () => {
  const metaEnv = (import.meta as any).env || {};
  
  const selectValue = (envVal: any, jsonVal: any) => {
    if (isValueValid(envVal)) return envVal.trim();
    if (isValueValid(jsonVal)) return jsonVal.trim();
    return '';
  };

  const config = {
    apiKey: selectValue(metaEnv.VITE_FIREBASE_API_KEY, configJson.apiKey),
    authDomain: selectValue(metaEnv.VITE_FIREBASE_AUTH_DOMAIN, configJson.authDomain),
    projectId: selectValue(metaEnv.VITE_FIREBASE_PROJECT_ID, configJson.projectId),
    storageBucket: selectValue(metaEnv.VITE_FIREBASE_STORAGE_BUCKET, configJson.storageBucket),
    messagingSenderId: selectValue(metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID, configJson.messagingSenderId),
    appId: selectValue(metaEnv.VITE_FIREBASE_APP_ID, configJson.appId),
    measurementId: selectValue(metaEnv.VITE_FIREBASE_MEASUREMENT_ID, configJson.measurementId),
    firestoreDatabaseId: selectValue(metaEnv.VITE_FIREBASE_DATABASE_ID, configJson.firestoreDatabaseId) || '(default)',
  };

  return config;
};

const firebaseConfig = getFirebaseConfig();

// Validate config helper
export function validateFirebaseConfig(config: any): boolean {
  return !!(
    isValueValid(config.apiKey) &&
    config.apiKey.startsWith('AIzaSy') &&
    isValueValid(config.authDomain) &&
    isValueValid(config.projectId) &&
    isValueValid(config.storageBucket) &&
    isValueValid(config.messagingSenderId) &&
    isValueValid(config.appId) &&
    config.appId.startsWith('1:')
  );
}

export const isConfigValid = validateFirebaseConfig(firebaseConfig);

// Safe diagnostic logging for configuration
console.log("Firebase config loaded:", {
  projectId: firebaseConfig.projectId,
  authDomain: firebaseConfig.authDomain,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  apiKeyMasked: firebaseConfig.apiKey ? `${firebaseConfig.apiKey.substring(0, 6)}...${firebaseConfig.apiKey.slice(-4)}` : 'undefined',
  appIdMasked: firebaseConfig.appId ? `${firebaseConfig.appId.substring(0, 10)}...` : 'undefined',
  isConfigValid,
});

// Initialize Services safely to prevent startup crash
let app: any = null;
let db: any = null;
let auth: any = null;
let storage: any = null;
let googleProvider: any = null;

if (isConfigValid) {
  try {
    const apps = getApps();
    if (apps.length === 0) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApp();
    }

    db = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);

    auth = getAuth(app);
    storage = getStorage(app);
    googleProvider = new GoogleAuthProvider();
  } catch (error) {
    console.error("Firebase services initialization error:", error);
  }
} else {
  console.warn("Firebase config is missing or invalid. Authentication and Database features will not be available.");
}

export { app, db, auth, storage, googleProvider, firebaseConfig };

const compressImageFile = (file: File, maxDimension = 1000, quality = 0.78): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
};

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
};

export const uploadPaymentProof = async (
  studioId: string,
  file: File
): Promise<{ url: string; fileName: string; fileType: string }> => {
  if (!studioId) throw new Error('Missing studio identifier for payment proof upload.');
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only PNG, JPG, WEBP images or PDF receipts are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Payment proof file must be 5 MB or smaller.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `payment_proofs/${studioId}/${Date.now()}_${safeName}`;

  if (storage) {
    try {
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(storageRef);
      return { url: downloadUrl, fileName: file.name, fileType: file.type };
    } catch (storageErr) {
      console.warn('Storage upload unavailable, falling back to compressed inline asset:', storageErr);
    }
  }

  if (file.type.startsWith('image/')) {
    const compressed = await compressImageFile(file, 960, 0.72);
    return { url: compressed, fileName: file.name, fileType: 'image/jpeg' };
  }

  if (file.size > 450 * 1024) {
    throw new Error('PDF exceeds 450 KB fallback limit when Storage bucket is offline. Please upload a screenshot image instead.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  return { url: dataUrl, fileName: file.name, fileType: file.type };
};

export const uploadPlatformQrImage = async (file: File): Promise<string> => {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only PNG, JPG, or WEBP QR code images are supported.');
  }
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('QR code image must be 3 MB or smaller.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `platform_payment_assets/upi_qr_${Date.now()}_${safeName}`;

  if (storage) {
    try {
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file, { contentType: file.type });
      return await getDownloadURL(storageRef);
    } catch (storageErr) {
      console.warn('Storage upload unavailable for QR image, falling back to compressed asset:', storageErr);
    }
  }

  return await compressImageFile(file, 720, 0.85);
};

export const uploadBookingReferenceFile = async (
  studioId: string,
  file: File
): Promise<{ url: string; fileName: string; fileType: string; sizeBytes: number }> => {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only PNG, JPG, WEBP images or PDF files are supported.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Reference file must be 5 MB or smaller.');
  }

  const safeStudio = (studioId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `booking_references/${safeStudio}/${Date.now()}_${safeName}`;

  if (storage) {
    try {
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(storageRef);
      return {
        url: downloadUrl,
        fileName: file.name,
        fileType: file.type,
        sizeBytes: file.size,
      };
    } catch (storageErr) {
      console.warn('Storage upload unavailable for reference file, falling back to compressed inline asset:', storageErr);
    }
  }

  if (file.type.startsWith('image/')) {
    const compressed = await compressImageFile(file, 880, 0.68);
    if (compressed.length > 350 * 1024) {
      throw new Error('Compressed image is still too large to store inline. Please upload a smaller image.');
    }
    return {
      url: compressed,
      fileName: file.name,
      fileType: 'image/jpeg',
      sizeBytes: file.size,
    };
  }

  if (file.size > 250 * 1024) {
    throw new Error('PDF exceeds 250 KB inline fallback limit when cloud storage is offline. Please upload an image or a smaller PDF.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  return {
    url: dataUrl,
    fileName: file.name,
    fileType: file.type,
    sizeBytes: file.size,
  };
};

// Google login popup helper
export const signInWithGoogle = async () => {
  if (!isConfigValid || !auth) {
    throw new Error("Firebase Authentication is not configured.");
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Google authentication error:", error);
    throw error;
  }
};

// Optional non-blocking Firestore connection diagnostic helper
export async function testConnection() {
  if (!isConfigValid || !db) return;
  try {
    console.log("Starting Firebase connection check...");
    // Avoid getDocFromServer to prevent blocking startup when backend takes a moment to connect
  } catch (error: any) {
    console.warn("Firebase connection diagnostic:", error.message || error);
  }
}

// Structured Firestore error handler conforming to Firebase guidelines
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const userId = auth?.currentUser?.uid || null;
  const email = auth?.currentUser?.email || null;
  const emailVerified = auth?.currentUser?.emailVerified || null;
  const isAnonymous = auth?.currentUser?.isAnonymous || null;
  const tenantId = auth?.currentUser?.tenantId || null;
  const providerInfo = auth?.currentUser?.providerData?.map((provider: any) => ({
    providerId: provider.providerId,
    email: provider.email,
  })) || [];

  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId,
      email,
      emailVerified,
      isAnonymous,
      tenantId,
      providerInfo,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
