export interface AndroidApkConfig {
  apkUrl: string;
  version: string;
  fileSize: string;
  fileName: string;
  isConfigured: boolean;
}

const DISMISS_STORAGE_KEY = 'lensmaster_apk_banner_dismissed_v1';

function isValidApkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  const looksLikeApkPath = /\.apk(\?.*|#.*)?$/i.test(trimmed);
  if (!looksLikeApkPath) return false;

  if (trimmed.startsWith('/')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getAndroidApkConfig(): AndroidApkConfig {
  const env = import.meta.env;
  const apkUrl = typeof env.VITE_ANDROID_APK_URL === 'string' ? env.VITE_ANDROID_APK_URL.trim() : '';
  const version =
    typeof env.VITE_ANDROID_APK_VERSION === 'string' ? env.VITE_ANDROID_APK_VERSION.trim() : '';
  const fileSize =
    typeof env.VITE_ANDROID_APK_SIZE === 'string' ? env.VITE_ANDROID_APK_SIZE.trim() : '';

  const isConfigured = isValidApkUrl(apkUrl);
  const fileName = version
    ? `LensMaster-Studio-${version.replace(/[^a-zA-Z0-9._-]/g, '')}.apk`
    : 'LensMaster-Studio.apk';

  return {
    apkUrl: isConfigured ? apkUrl : '',
    version,
    fileSize,
    fileName,
    isConfigured,
  };
}

export function isRunningAsStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isAndroidDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /android/i.test(window.navigator.userAgent);
}

export function isApkBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissApkBanner(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors in restricted webviews
  }
}
