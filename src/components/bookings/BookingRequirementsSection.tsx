import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckSquare,
  ExternalLink,
  FileImage,
  Film,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BookingCustomerRequirements,
  BookingReferenceFile,
} from '../../types';
import { uploadBookingReferenceFile } from '../../firebase';
import {
  ALBUM_SIZE_PRESETS,
  createEmptyCustomRequirement,
  CUSTOM_REQUIREMENT_CATEGORIES,
  PHOTOGRAPHY_REQUIREMENTS,
  VIDEO_FORMAT_PRESETS,
  VIDEOGRAPHY_REQUIREMENTS,
} from '../../utils/bookingScheduleUtils';

interface BookingRequirementsSectionProps {
  requirements: BookingCustomerRequirements;
  internalStudioNotes: string;
  studioId: string;
  onChange: (next: BookingCustomerRequirements) => void;
  onInternalNotesChange: (val: string) => void;
}

export default function BookingRequirementsSection({
  requirements,
  internalStudioNotes,
  studioId,
  onChange,
  onInternalNotesChange,
}: BookingRequirementsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const updateField = <K extends keyof BookingCustomerRequirements>(
    key: K,
    value: BookingCustomerRequirements[K]
  ) => {
    onChange({ ...requirements, [key]: value });
  };

  const toggleArrayItem = (
    key: 'photographyRequirements' | 'videographyRequirements',
    item: string
  ) => {
    const current = Array.isArray(requirements[key]) ? requirements[key] : [];
    const next = current.includes(item)
      ? current.filter((v) => v !== item)
      : [...current, item];
    updateField(key, next);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadError('');
    try {
      const existingFiles = Array.isArray(requirements.referenceFiles)
        ? requirements.referenceFiles
        : [];
      const uploaded: BookingReferenceFile[] = [];

      for (const file of files.slice(0, 5)) {
        const res = await uploadBookingReferenceFile(studioId, file);
        uploaded.push({
          id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: res.fileName,
          url: res.url,
          type: res.fileType,
          sizeBytes: res.sizeBytes,
          uploadedAt: new Date().toISOString(),
        });
      }

      updateField('referenceFiles', [...existingFiles, ...uploaded]);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not upload reference file.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (id: string) => {
    updateField(
      'referenceFiles',
      (requirements.referenceFiles || []).filter((f) => f.id !== id)
    );
  };

  const handleAddCustomRequirement = () => {
    const current = Array.isArray(requirements.customRequirements)
      ? requirements.customRequirements
      : [];
    updateField('customRequirements', [...current, createEmptyCustomRequirement()]);
  };

  const handleUpdateCustomRequirement = (
    id: string,
    patch: { category?: string; title?: string; details?: string }
  ) => {
    updateField(
      'customRequirements',
      (requirements.customRequirements || []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    );
  };

  const handleRemoveCustomRequirement = (id: string) => {
    updateField(
      'customRequirements',
      (requirements.customRequirements || []).filter((item) => item.id !== id)
    );
  };

  const parseOptionalInt = (raw: string): number | undefined => {
    if (raw.trim() === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
  };

  return (
    <div className="space-y-4">
      {/* 1. Photography Requirements */}
      <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
            <Camera className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Photography Requirements
            </h4>
            <p className="text-[11px] text-[#718096]">
              Select all photography coverage styles requested by the customer.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {PHOTOGRAPHY_REQUIREMENTS.map((item) => {
            const checked = (requirements.photographyRequirements || []).includes(item);
            return (
              <label
                key={item}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                  checked
                    ? 'bg-[#EAF3FF] border-[#087BFF] text-[#071B3A]'
                    : 'bg-white border-[#E1EAF5] text-[#14233F] hover:border-[#B3D4FF]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleArrayItem('photographyRequirements', item)}
                  className="rounded text-[#087BFF]"
                />
                <span>{item}</span>
              </label>
            );
          })}
        </div>

        {(requirements.photographyRequirements || []).includes('Other Photography') && (
          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Other Photography Details
            </label>
            <input
              type="text"
              placeholder="Specify custom photography requirement..."
              value={requirements.otherPhotographyNotes || ''}
              onChange={(e) => updateField('otherPhotographyNotes', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
          </div>
        )}
      </section>

      {/* 2. Videography Requirements */}
      <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
            <Film className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Videography Requirements
            </h4>
            <p className="text-[11px] text-[#718096]">
              Select all video styles and edits requested for this booking.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {VIDEOGRAPHY_REQUIREMENTS.map((item) => {
            const checked = (requirements.videographyRequirements || []).includes(item);
            return (
              <label
                key={item}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                  checked
                    ? 'bg-[#EAF3FF] border-[#087BFF] text-[#071B3A]'
                    : 'bg-[#F5F8FC] border-[#E1EAF5] text-[#14233F] hover:border-[#B3D4FF]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleArrayItem('videographyRequirements', item)}
                  className="rounded text-[#087BFF]"
                />
                <span>{item}</span>
              </label>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-bold text-[#14233F] mb-1">
            Additional Videography Notes <span className="text-[#718096] font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            placeholder="Song preferences, slow-motion style, drone shots, etc."
            value={requirements.otherVideographyNotes || ''}
            onChange={(e) => updateField('otherVideographyNotes', e.target.value)}
            className="w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:bg-white focus:border-[#087BFF]"
          />
        </div>
      </section>

      {/* 3. Album & Printing Requirements */}
      <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
              <Printer className="h-4 w-4" />
            </span>
            <div>
              <h4 className="text-sm font-extrabold text-[#071B3A]">
                Album & Printing Requirements
              </h4>
              <p className="text-[11px] text-[#718096]">
                Album count, dimensions, sheets/pages, photo frames, and printing specs.
              </p>
            </div>
          </div>

          {/* Album Required (Yes / No) */}
          <div className="flex items-center gap-1.5 bg-white border border-[#E1EAF5] p-1 rounded-xl">
            <span className="text-[11px] font-bold text-[#14233F] pl-2 pr-1">
              Album Required:
            </span>
            <button
              type="button"
              onClick={() => updateField('albumRequired', true)}
              className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                requirements.albumRequired
                  ? 'bg-[#087BFF] text-white'
                  : 'text-[#718096] hover:bg-[#EAF3FF]'
              }`}
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => updateField('albumRequired', false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                !requirements.albumRequired
                  ? 'bg-[#071B3A] text-white'
                  : 'text-[#718096] hover:bg-[#EAF3FF]'
              }`}
            >
              No
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Number of Albums
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 2"
              value={requirements.numberOfAlbums ?? ''}
              onChange={(e) => updateField('numberOfAlbums', parseOptionalInt(e.target.value))}
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Album Size
            </label>
            <input
              type="text"
              list="album-size-presets"
              placeholder="e.g. 12×36"
              value={requirements.albumSize || ''}
              onChange={(e) => updateField('albumSize', e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
            <datalist id="album-size-presets">
              {ALBUM_SIZE_PRESETS.map((sz) => (
                <option key={sz} value={sz} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Album Pages / Sheets
            </label>
            <input
              type="text"
              placeholder="e.g. 40 Sheets / 80 Pages"
              value={requirements.albumPages || ''}
              onChange={(e) => updateField('albumPages', e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Number of Selected Photos
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 250"
              value={requirements.numberOfSelectedPhotos ?? ''}
              onChange={(e) =>
                updateField('numberOfSelectedPhotos', parseOptionalInt(e.target.value))
              }
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Photo Frames
            </label>
            <input
              type="text"
              placeholder="e.g. 2 Wooden Wall Frames + 1 Collage"
              value={requirements.photoFrames || ''}
              onChange={(e) => updateField('photoFrames', e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Frame Sizes
            </label>
            <input
              type="text"
              placeholder="e.g. 16×24, 12×18"
              value={requirements.frameSizes || ''}
              onChange={(e) => updateField('frameSizes', e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Other Printing Requirements
            </label>
            <textarea
              rows={2}
              placeholder="Invitation cards, mini albums, mugs, flex banners, acrylic prints..."
              value={requirements.otherPrintingRequirements || ''}
              onChange={(e) => updateField('otherPrintingRequirements', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
            />
          </div>
        </div>
      </section>

      {/* 4. Digital Deliverables */}
      <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
            <HardDrive className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Digital Deliverables
            </h4>
            <p className="text-[11px] text-[#718096]">
              Edited photo counts, raw data handoff, reels count, video duration, and format.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Number of Edited Photos
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 500"
              value={requirements.numberOfEditedPhotos ?? ''}
              onChange={(e) =>
                updateField('numberOfEditedPhotos', parseOptionalInt(e.target.value))
              }
              className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:bg-white focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Number of Reels
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 5"
              value={requirements.numberOfReels ?? ''}
              onChange={(e) => updateField('numberOfReels', parseOptionalInt(e.target.value))}
              className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] tabular-nums focus:outline-none focus:bg-white focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Video Duration
            </label>
            <input
              type="text"
              placeholder="e.g. 2–3 Hours Full + 4 Min Highlight"
              value={requirements.videoDuration || ''}
              onChange={(e) => updateField('videoDuration', e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:bg-white focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14233F] mb-1">
              Video Format
            </label>
            <input
              type="text"
              list="video-format-presets"
              placeholder="e.g. 4K MP4"
              value={requirements.videoFormat || ''}
              onChange={(e) => updateField('videoFormat', e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:bg-white focus:border-[#087BFF]"
            />
            <datalist id="video-format-presets">
              {VIDEO_FORMAT_PRESETS.map((fmt) => (
                <option key={fmt} value={fmt} />
              ))}
            </datalist>
          </div>

          {/* Raw Photos Required (Yes/No) */}
          <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#14233F]">Raw Photos Required</span>
            <div className="flex items-center gap-1 bg-white border border-[#E1EAF5] p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => updateField('rawPhotosRequired', true)}
                className={`px-3 py-1 rounded-md text-[11px] font-extrabold transition ${
                  requirements.rawPhotosRequired
                    ? 'bg-[#087BFF] text-white'
                    : 'text-[#718096] hover:bg-[#EAF3FF]'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => updateField('rawPhotosRequired', false)}
                className={`px-3 py-1 rounded-md text-[11px] font-extrabold transition ${
                  !requirements.rawPhotosRequired
                    ? 'bg-[#071B3A] text-white'
                    : 'text-[#718096] hover:bg-[#EAF3FF]'
                }`}
              >
                No
              </button>
            </div>
          </div>

          {/* Raw Footage Required (Yes/No) */}
          <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#14233F]">Raw Footage Required</span>
            <div className="flex items-center gap-1 bg-white border border-[#E1EAF5] p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => updateField('rawFootageRequired', true)}
                className={`px-3 py-1 rounded-md text-[11px] font-extrabold transition ${
                  requirements.rawFootageRequired
                    ? 'bg-[#087BFF] text-white'
                    : 'text-[#718096] hover:bg-[#EAF3FF]'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => updateField('rawFootageRequired', false)}
                className={`px-3 py-1 rounded-md text-[11px] font-extrabold transition ${
                  !requirements.rawFootageRequired
                    ? 'bg-[#071B3A] text-white'
                    : 'text-[#718096] hover:bg-[#EAF3FF]'
                }`}
              >
                No
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Custom Requirements Builder */}
      <section className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
              <CheckSquare className="h-4 w-4" />
            </span>
            <div>
              <h4 className="text-sm font-extrabold text-[#071B3A]">
                Custom Requirements
              </h4>
              <p className="text-[11px] text-[#718096]">
                Add any extra customer-specific requests or deliverables.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddCustomRequirement}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#087BFF] hover:bg-[#0663D1] text-white text-xs font-bold rounded-xl transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Custom Requirement
          </button>
        </div>

        {(requirements.customRequirements || []).length === 0 ? (
          <p className="text-xs text-[#718096] font-medium bg-white border border-dashed border-[#CBD8EB] rounded-xl px-4 py-3 text-center">
            No custom requirements added yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {(requirements.customRequirements || []).map((item, idx) => (
              <div
                key={item.id}
                className="bg-white border border-[#E1EAF5] rounded-xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B2450]">
                    Custom Requirement #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomRequirement(item.id)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                    title="Remove requirement"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <select
                    value={item.category || 'Other'}
                    onChange={(e) =>
                      handleUpdateCustomRequirement(item.id, { category: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-lg text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                  >
                    {CUSTOM_REQUIREMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    placeholder="Requirement title *"
                    value={item.title}
                    onChange={(e) =>
                      handleUpdateCustomRequirement(item.id, { title: e.target.value })
                    }
                    className="md:col-span-2 w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-lg text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                  />

                  <textarea
                    rows={2}
                    placeholder="Details, specifications, quantity, or deadlines..."
                    value={item.details || ''}
                    onChange={(e) =>
                      handleUpdateCustomRequirement(item.id, { details: e.target.value })
                    }
                    className="md:col-span-3 w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-lg text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. Additional Customer Demands & Reference Files */}
      <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
            <FileImage className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Additional Customer Requirements
            </h4>
            <p className="text-[11px] text-[#718096]">
              Record special customer demands and attach reference photos or documents.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#14233F] mb-1">
            Special Customer Demands
          </label>
          <textarea
            rows={4}
            placeholder="Describe any special poses, color grading tone, song choices, dress-code details, family photo list, or must-capture moments..."
            value={requirements.specialCustomerDemands || ''}
            onChange={(e) => updateField('specialCustomerDemands', e.target.value)}
            className="w-full px-3 py-2.5 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:bg-white focus:border-[#087BFF]"
          />
        </div>

        {/* Reference File / Image Upload */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-bold text-[#14233F]">
              Reference File / Image Upload
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              multiple
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EAF3FF] border border-[#B3D4FF] text-[#087BFF] hover:bg-[#087BFF] hover:text-white text-xs font-bold rounded-xl transition disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {isUploading ? 'Uploading...' : 'Upload Reference Files'}
            </button>
          </div>
          <p className="text-[10px] text-[#718096]">
            Supports PNG, JPG, WEBP images or PDF files (up to 5 MB each).
          </p>

          {uploadError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold rounded-xl">
              {uploadError}
            </div>
          )}

          {(requirements.referenceFiles || []).length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {(requirements.referenceFiles || []).map((file) => {
                const isImage = file.type?.startsWith('image/');
                return (
                  <div
                    key={file.id}
                    className="flex items-center gap-2.5 p-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl min-w-0"
                  >
                    {isImage ? (
                      <img
                        src={file.url}
                        alt={file.name}
                        className="h-11 w-11 rounded-lg object-cover border border-[#E1EAF5] shrink-0"
                      />
                    ) : (
                      <div className="h-11 w-11 rounded-lg bg-[#EAF3FF] text-[#087BFF] flex items-center justify-center shrink-0">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[11px] font-bold text-[#14233F] truncate"
                        title={file.name}
                      >
                        {file.name}
                      </p>
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#087BFF] hover:underline mt-0.5"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Open
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(file.id)}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                      title="Remove file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 7. Separated Internal Studio Notes (Not Visible to Customers) */}
      <section className="bg-[#071B3A]/[0.04] border border-[#0B2450]/20 rounded-2xl p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#071B3A]">
            <Lock className="h-3.5 w-3.5 text-[#0B2450]" />
            <span>Internal Studio Notes</span>
          </label>
          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#071B3A] text-white">
            Not visible to customers
          </span>
        </div>
        <textarea
          rows={3}
          placeholder="Private staff coordination notes, camera backup plan, vendor reminders, pricing margin notes..."
          value={internalStudioNotes}
          onChange={(e) => onInternalNotesChange(e.target.value)}
          className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
        />
      </section>
    </div>
  );
}
