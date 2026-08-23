import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Clock, History, AlertCircle, X, ArrowRight, User } from 'lucide-react';
import { StatusModuleType, MODULE_STATUS_OPTIONS, getStatusOption, StatusOption } from '../utils/statusUtils';
import { StatusHistoryItem } from '../types';

interface StatusBadgeDropdownProps {
  module: StatusModuleType;
  currentStatus: string;
  onStatusChange: (newStatus: string, notes?: string) => Promise<void> | void;
  history?: StatusHistoryItem[];
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showHistoryButton?: boolean;
  onConvertToOrder?: () => void;
  entityTitle?: string;
}

export default function StatusBadgeDropdown({
  module,
  currentStatus,
  onStatusChange,
  history = [],
  disabled = false,
  size = 'md',
  className = '',
  showHistoryButton = false,
  onConvertToOrder,
  entityTitle,
}: StatusBadgeDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<'bottom' | 'top'>('bottom');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const currentOption = getStatusOption(module, currentStatus);
  const options = MODULE_STATUS_OPTIONS[module] || [];

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Adjust dropdown opening direction based on screen space
  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled || isUpdating) return;

    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 260 && rect.top > 260) {
        setDropdownPosition('top');
      } else {
        setDropdownPosition('bottom');
      }
    }
    setIsOpen(!isOpen);
  };

  const handleSelect = async (opt: StatusOption, e: React.MouseEvent) => {
    e.stopPropagation();
    if (opt.value === currentStatus) {
      setIsOpen(false);
      return;
    }

    try {
      setIsUpdating(true);
      setIsOpen(false);
      await onStatusChange(opt.value);
    } catch (error) {
      console.error('Failed to change status:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  // Size configurations
  const sizeClasses = {
    sm: 'text-[10px] px-2 py-0.5 font-bold',
    md: 'text-xs px-2.5 py-1 font-bold',
    lg: 'text-sm px-3.5 py-1.5 font-bold',
  };

  return (
    <div className={`relative inline-flex items-center gap-1.5 ${className}`} ref={dropdownRef}>
      {/* Interactive Status Badge Button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled || isUpdating}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all duration-150 select-none ${
          currentOption.badgeBg
        } ${currentOption.badgeText} ${currentOption.badgeBorder} ${sizeClasses[size]} ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:shadow-sm hover:brightness-95 active:scale-[0.98]'
        } ${isUpdating ? 'animate-pulse' : ''}`}
        title={`Status: ${currentOption.label}. Click to change.`}
      >
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${currentOption.dotColor}`} />
        <span className="truncate whitespace-nowrap">{currentOption.label}</span>
        {!disabled && (
          <ChevronDown
            className={`h-3 w-3 shrink-0 opacity-70 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* History Button if enabled or available */}
      {showHistoryButton && history && history.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowHistoryModal(true);
          }}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          title="View status update history"
        >
          <History className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className={`absolute left-0 z-50 min-w-[210px] bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 animate-in fade-in zoom-in-95 duration-100 ${
            dropdownPosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Select Status
            </span>
            {history && history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowHistoryModal(true);
                }}
                className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5"
              >
                <History className="h-3 w-3" /> Logs ({history.length})
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-64 overflow-y-auto py-1">
            {options.map((opt) => {
              const isSelected = opt.value === currentStatus;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={(e) => handleSelect(opt, e)}
                  className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition hover:bg-slate-50 cursor-pointer ${
                    isSelected ? 'bg-slate-50 font-bold' : 'font-medium text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full shrink-0 ${opt.dotColor}`} />
                    <span className={`px-2 py-0.5 rounded-md text-[11px] border ${opt.badgeBg} ${opt.badgeText} ${opt.badgeBorder}`}>
                      {opt.label}
                    </span>
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Quick Convert to Order for Approved Quotations */}
          {module === 'quotation' && currentStatus === 'approved' && onConvertToOrder && (
            <div className="p-2 border-t border-slate-100 bg-emerald-50/50">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onConvertToOrder();
                }}
                className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm"
              >
                <ArrowRight className="h-3.5 w-3.5" /> Convert to Order
              </button>
            </div>
          )}
        </div>
      )}

      {/* Status History Modal */}
      {showHistoryModal && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <History className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Status Update History</h3>
                  <p className="text-xs text-slate-500">
                    {entityTitle ? entityTitle : `${module.toUpperCase()} status audit log`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="py-4 max-h-80 overflow-y-auto space-y-3">
              {(!history || history.length === 0) ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  No status transition history recorded yet.
                </div>
              ) : (
                history
                  .slice()
                  .reverse()
                  .map((item, idx) => {
                    const toOpt = getStatusOption(module, item.toStatus);
                    const fromOpt = item.fromStatus ? getStatusOption(module, item.fromStatus) : null;
                    const dateStr = item.timestamp
                      ? new Date(item.timestamp).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Recently';

                    return (
                      <div
                        key={item.id || idx}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {fromOpt && (
                              <>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${fromOpt.badgeBg} ${fromOpt.badgeText} ${fromOpt.badgeBorder}`}>
                                  {fromOpt.label}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                              </>
                            )}
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${toOpt.badgeBg} ${toOpt.badgeText} ${toOpt.badgeBorder}`}>
                              {toOpt.label}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">{dateStr}</span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3 w-3 text-slate-400" />
                            <span>Updated by: <strong className="text-slate-700">{item.updatedBy || 'Admin'}</strong></span>
                          </span>
                          {item.notes && <span className="text-slate-500 italic">"{item.notes}"</span>}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
