import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'menu-item' | 'sheet-card';
  onAfterAction?: () => void;
}

export default function PWAInstallButton({
  variant = 'menu-item',
  onAfterAction,
}: PWAInstallButtonProps) {
  const { isInstallable, canPromptNatively, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!isInstallable) return null;

  const handleClick = async () => {
    if (canPromptNatively) {
      await install();
      onAfterAction?.();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'sheet-card' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF] text-left active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#087BFF] text-white flex items-center justify-center shrink-0">
              <Download className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#071B3A] truncate">Install LensMaster App</p>
              <p className="text-[11px] text-[#4A5B75] truncate">
                {isIOS ? 'Add to your iPhone Home Screen' : 'Fast native app experience'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#087BFF] shrink-0">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#14233F] hover:bg-[#EAF3FF] transition text-left"
        >
          <Download className="h-4 w-4 text-[#087BFF]" />
          <span>Install App</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[90] bg-[#071B3A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl border border-[#E1EAF5] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#071B3A]">Install on iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg text-[#718096] hover:bg-[#F5F8FC] hover:text-[#14233F]"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[#4A5B75]">
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F5F8FC]">
                <Share className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>1. Tap the <strong>Share</strong> button in Safari.</span>
              </div>
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F5F8FC]">
                <PlusSquare className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>2. Scroll and tap <strong>Add to Home Screen</strong>.</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                onAfterAction?.();
              }}
              className="w-full py-2.5 rounded-xl bg-[#087BFF] text-white text-xs font-bold hover:bg-[#0663D1] transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
