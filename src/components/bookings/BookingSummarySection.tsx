import React from 'react';
import {
  Camera,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Film,
  HardDrive,
  Lock,
  MapPin,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  BookingCustomerRequirements,
  BookingProgramItem,
} from '../../types';
import {
  formatTimeDisplay,
  getProgramServicesList,
  hasDetailedRequirementsData,
} from '../../utils/bookingScheduleUtils';

interface BookingSummarySectionProps {
  programs: BookingProgramItem[];
  requirements?: BookingCustomerRequirements | null;
  specialInstructions?: string;
  internalStudioNotes?: string;
  compact?: boolean;
}

export default function BookingSummarySection({
  programs,
  requirements,
  specialInstructions,
  internalStudioNotes,
  compact = false,
}: BookingSummarySectionProps) {
  const hasPrograms = programs.length > 0;
  const hasReqs = hasDetailedRequirementsData(requirements);
  const hasAnyCustomerNotes = Boolean(
    requirements?.specialCustomerDemands?.trim() || specialInstructions?.trim()
  );

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex items-center gap-2 pb-2 border-b border-[#E1EAF5]">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF]">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Final Customer Requirement Summary
            </h4>
            <p className="text-[11px] text-[#718096]">
              Review all programs, services, deliverables, and special customer requests before saving.
            </p>
          </div>
        </div>
      )}

      {/* Selected Programs */}
      <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#087BFF]" />
            <span>Selected Programs ({programs.length})</span>
          </p>
        </div>

        {!hasPrograms ? (
          <p className="text-xs text-[#718096] italic">
            No programs added yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {programs.map((program, idx) => {
              const serviceList = getProgramServicesList(program);
              const timeText = formatTimeDisplay(program.startTime, program.endTime);
              return (
                <div
                  key={program.id}
                  className="bg-white border border-[#E1EAF5] rounded-xl p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#087BFF]">
                        #{idx + 1} • {program.programType}
                      </span>
                      <h5 className="text-sm font-black text-[#14233F] leading-snug break-words">
                        {program.programName || program.programType}
                      </h5>
                    </div>
                    {program.programDate && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EAF3FF] text-[#087BFF] text-[10px] font-bold tabular-nums shrink-0">
                        <CalendarDays className="h-3 w-3" />
                        {program.programDate}
                      </span>
                    )}
                  </div>

                  {(program.brideName || program.groomName || program.contactPersonName) && (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#4A5B75]">
                      {program.brideName && (
                        <span>
                          Bride: <strong className="text-[#14233F]">{program.brideName}</strong>
                        </span>
                      )}
                      {program.groomName && (
                        <span>
                          Groom: <strong className="text-[#14233F]">{program.groomName}</strong>
                        </span>
                      )}
                      {program.contactPersonName && (
                        <span>
                          Contact: <strong className="text-[#14233F]">{program.contactPersonName}</strong>
                        </span>
                      )}
                    </div>
                  )}

                  {(program.venue || program.venueAddress || timeText) && (
                    <div className="space-y-0.5 text-[11px] text-[#718096]">
                      {timeText && (
                        <p className="font-semibold text-[#14233F] tabular-nums">
                          Time: {timeText}
                        </p>
                      )}
                      {program.venue && (
                        <p className="flex items-start gap-1 text-[#14233F] font-semibold">
                          <MapPin className="h-3.5 w-3.5 text-[#087BFF] shrink-0 mt-0.5" />
                          <span>{program.venue}</span>
                        </p>
                      )}
                      {program.venueAddress && (
                        <p className="pl-4 break-words">{program.venueAddress}</p>
                      )}
                    </div>
                  )}

                  {serviceList.length > 0 && (
                    <div className="pt-1 flex flex-wrap gap-1">
                      {serviceList.map((svc) => (
                        <span
                          key={svc}
                          className="px-2 py-0.5 rounded-md bg-[#EAF3FF] border border-[#D5E8FF] text-[#0B2450] text-[10px] font-bold"
                        >
                          {svc}
                        </span>
                      ))}
                    </div>
                  )}

                  {program.description && (
                    <p className="text-[11px] text-[#4A5B75] pt-1 border-t border-[#E1EAF5]">
                      {program.description}
                    </p>
                  )}

                  {program.specialInstructions && (
                    <p className="text-[11px] font-semibold text-[#0B2450] bg-[#F5F8FC] rounded-lg px-2.5 py-1.5">
                      Instructions: {program.specialInstructions}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Photography & Videography Requirements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450] flex items-center gap-1.5">
            <Camera className="h-3.5 w-3.5 text-[#087BFF]" />
            <span>Photography Requirements</span>
          </p>
          {requirements?.photographyRequirements &&
          requirements.photographyRequirements.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {requirements.photographyRequirements.map((item) => (
                <span
                  key={item}
                  className="px-2.5 py-1 rounded-lg bg-[#EAF3FF] text-[#071B3A] border border-[#D5E8FF] text-[11px] font-bold"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#718096] italic">None selected.</p>
          )}
          {requirements?.otherPhotographyNotes && (
            <p className="text-xs text-[#4A5B75] pt-1">
              Note: <strong className="text-[#14233F]">{requirements.otherPhotographyNotes}</strong>
            </p>
          )}
        </div>

        <div className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450] flex items-center gap-1.5">
            <Film className="h-3.5 w-3.5 text-[#087BFF]" />
            <span>Videography Requirements</span>
          </p>
          {requirements?.videographyRequirements &&
          requirements.videographyRequirements.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {requirements.videographyRequirements.map((item) => (
                <span
                  key={item}
                  className="px-2.5 py-1 rounded-lg bg-[#EAF3FF] text-[#071B3A] border border-[#D5E8FF] text-[11px] font-bold"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#718096] italic">None selected.</p>
          )}
          {requirements?.otherVideographyNotes && (
            <p className="text-xs text-[#4A5B75] pt-1">
              Note: <strong className="text-[#14233F]">{requirements.otherVideographyNotes}</strong>
            </p>
          )}
        </div>
      </div>

      {/* Album & Printing + Digital Deliverables */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-2 text-xs">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450] flex items-center gap-1.5">
            <Printer className="h-3.5 w-3.5 text-[#087BFF]" />
            <span>Album & Printing</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[#718096]">Album Required:</span>{' '}
              <strong className="text-[#14233F]">
                {requirements?.albumRequired ? 'Yes' : 'No'}
              </strong>
            </div>
            {requirements?.numberOfAlbums !== undefined && (
              <div>
                <span className="text-[#718096]">Albums:</span>{' '}
                <strong className="text-[#14233F] tabular-nums">{requirements.numberOfAlbums}</strong>
              </div>
            )}
            {requirements?.albumSize && (
              <div>
                <span className="text-[#718096]">Size:</span>{' '}
                <strong className="text-[#14233F]">{requirements.albumSize}</strong>
              </div>
            )}
            {requirements?.albumPages && (
              <div>
                <span className="text-[#718096]">Pages:</span>{' '}
                <strong className="text-[#14233F]">{requirements.albumPages}</strong>
              </div>
            )}
            {requirements?.numberOfSelectedPhotos !== undefined && (
              <div>
                <span className="text-[#718096]">Selected Photos:</span>{' '}
                <strong className="text-[#14233F] tabular-nums">{requirements.numberOfSelectedPhotos}</strong>
              </div>
            )}
            {requirements?.photoFrames && (
              <div className="col-span-2">
                <span className="text-[#718096]">Photo Frames:</span>{' '}
                <strong className="text-[#14233F]">{requirements.photoFrames}</strong>
              </div>
            )}
            {requirements?.frameSizes && (
              <div className="col-span-2">
                <span className="text-[#718096]">Frame Sizes:</span>{' '}
                <strong className="text-[#14233F]">{requirements.frameSizes}</strong>
              </div>
            )}
            {requirements?.otherPrintingRequirements && (
              <div className="col-span-2">
                <span className="text-[#718096]">Other Printing:</span>{' '}
                <strong className="text-[#14233F]">{requirements.otherPrintingRequirements}</strong>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-2 text-xs">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450] flex items-center gap-1.5">
            <HardDrive className="h-3.5 w-3.5 text-[#087BFF]" />
            <span>Digital Deliverables</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {requirements?.numberOfEditedPhotos !== undefined && (
              <div>
                <span className="text-[#718096]">Edited Photos:</span>{' '}
                <strong className="text-[#14233F] tabular-nums">{requirements.numberOfEditedPhotos}</strong>
              </div>
            )}
            {requirements?.numberOfReels !== undefined && (
              <div>
                <span className="text-[#718096]">Reels:</span>{' '}
                <strong className="text-[#14233F] tabular-nums">{requirements.numberOfReels}</strong>
              </div>
            )}
            <div>
              <span className="text-[#718096]">Raw Photos:</span>{' '}
              <strong className="text-[#14233F]">
                {requirements?.rawPhotosRequired ? 'Yes' : 'No'}
              </strong>
            </div>
            <div>
              <span className="text-[#718096]">Raw Footage:</span>{' '}
              <strong className="text-[#14233F]">
                {requirements?.rawFootageRequired ? 'Yes' : 'No'}
              </strong>
            </div>
            {requirements?.videoDuration && (
              <div className="col-span-2">
                <span className="text-[#718096]">Video Duration:</span>{' '}
                <strong className="text-[#14233F]">{requirements.videoDuration}</strong>
              </div>
            )}
            {requirements?.videoFormat && (
              <div className="col-span-2">
                <span className="text-[#718096]">Video Format:</span>{' '}
                <strong className="text-[#14233F]">{requirements.videoFormat}</strong>
              </div>
            )}
          </div>
          {!hasReqs && (
            <p className="text-[11px] text-[#718096] italic">
              No detailed deliverable specs recorded yet.
            </p>
          )}
        </div>
      </div>

      {/* Custom Requirements */}
      {requirements?.customRequirements && requirements.customRequirements.length > 0 && (
        <div className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-2 text-xs">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450]">
            Custom Requirements ({requirements.customRequirements.length})
          </p>
          <div className="space-y-1.5">
            {requirements.customRequirements.map((item) => (
              <div
                key={item.id}
                className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
              >
                <div className="min-w-0">
                  <span className="font-bold text-[#14233F]">{item.title}</span>
                  {item.details && (
                    <p className="text-[11px] text-[#718096] mt-0.5">{item.details}</p>
                  )}
                </div>
                {item.category && (
                  <span className="self-start sm:self-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF3FF] text-[#087BFF] shrink-0">
                    {item.category}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Special Customer Instructions & Reference Files */}
      {(hasAnyCustomerNotes ||
        (requirements?.referenceFiles && requirements.referenceFiles.length > 0)) && (
        <div className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-3 text-xs">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2450]">
            Special Customer Instructions & References
          </p>

          {requirements?.specialCustomerDemands && (
            <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl p-3">
              <p className="text-[10px] font-bold uppercase text-[#718096] mb-1">
                Special Customer Demands
              </p>
              <p className="text-[#14233F] whitespace-pre-wrap break-words">
                {requirements.specialCustomerDemands}
              </p>
            </div>
          )}

          {specialInstructions && (
            <div className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-xl p-3">
              <p className="text-[10px] font-bold uppercase text-[#718096] mb-1">
                General Event Instructions
              </p>
              <p className="text-[#14233F] whitespace-pre-wrap break-words">
                {specialInstructions}
              </p>
            </div>
          )}

          {requirements?.referenceFiles && requirements.referenceFiles.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-[#718096]">
                Reference Files ({requirements.referenceFiles.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {requirements.referenceFiles.map((file) => (
                  <a
                    key={file.id}
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EAF3FF] border border-[#D5E8FF] text-[#0B2450] hover:text-[#087BFF] rounded-lg text-[11px] font-bold transition"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="max-w-[180px] truncate">{file.name}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Internal Studio Notes (Explicitly Separated) */}
      {internalStudioNotes && internalStudioNotes.trim().length > 0 && (
        <div className="bg-[#071B3A]/[0.05] border border-[#0B2450]/20 rounded-2xl p-3.5 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#071B3A]">
              <Lock className="h-3.5 w-3.5" />
              Internal Studio Notes
            </span>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#071B3A] text-white">
              Internal Only
            </span>
          </div>
          <p className="text-[#14233F] whitespace-pre-wrap break-words">
            {internalStudioNotes}
          </p>
        </div>
      )}
    </div>
  );
}
