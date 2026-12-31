import React from 'react';
import { CalendarDays, MapPin, Plus, Sparkles, Trash2 } from 'lucide-react';
import { BookingProgramItem } from '../../types';
import {
  createEmptyProgram,
  PROGRAM_SERVICE_OPTIONS,
  PROGRAM_TYPES,
} from '../../utils/bookingScheduleUtils';

interface BookingProgramsSectionProps {
  programs: BookingProgramItem[];
  onChange: (next: BookingProgramItem[]) => void;
}

export default function BookingProgramsSection({
  programs,
  onChange,
}: BookingProgramsSectionProps) {
  const handleAddProgram = () => {
    onChange([...programs, createEmptyProgram()]);
  };

  const handleUpdateProgram = (
    id: string,
    patch: Partial<BookingProgramItem>
  ) => {
    onChange(programs.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleRemoveProgram = (id: string) => {
    onChange(programs.filter((p) => p.id !== id));
  };

  const handleToggleService = (program: BookingProgramItem, serviceName: string) => {
    const current = Array.isArray(program.services) ? program.services : [];
    const exists = current.includes(serviceName);
    const nextServices = exists
      ? current.filter((s) => s !== serviceName)
      : [...current, serviceName];
    handleUpdateProgram(program.id, { services: nextServices });
  };

  return (
    <section className="bg-white border border-[#E1EAF5] rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E1EAF5]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-1.5 rounded-lg bg-[#EAF3FF] text-[#087BFF] shrink-0">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold text-[#071B3A]">
              Program / Event Details
            </h4>
            <p className="text-[11px] text-[#718096]">
              Add one or more booked programs (Haldi, Mehndi, Wedding, Reception, etc.). Program dates stay separate from booking & delivery dates.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddProgram}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#087BFF] hover:bg-[#0663D1] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Another Program
        </button>
      </div>

      {programs.length === 0 ? (
        <div className="bg-[#F5F8FC] border border-dashed border-[#CBD8EB] rounded-2xl p-6 text-center space-y-3">
          <p className="text-xs font-semibold text-[#718096]">
            No programs added yet. Add Wedding, Engagement, Haldi, Mehndi, Reception, Birthday, or any custom event program.
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {(['Wedding', 'Haldi', 'Mehndi', 'Engagement', 'Reception', 'Pre-Wedding'] as const).map(
              (type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    onChange([
                      ...programs,
                      { ...createEmptyProgram(type), programName: type },
                    ])
                  }
                  className="px-2.5 py-1.5 bg-white border border-[#E1EAF5] hover:border-[#087BFF] hover:text-[#087BFF] rounded-lg text-[11px] font-bold text-[#14233F] transition"
                >
                  + {type}
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {programs.map((program, idx) => {
            const selectedServices = Array.isArray(program.services)
              ? program.services
              : [];

            return (
              <div
                key={program.id}
                className="bg-[#F5F8FC] border border-[#E1EAF5] rounded-2xl p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1EAF5]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#071B3A] text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                      Program #{idx + 1}
                    </span>
                    <span className="text-xs font-extrabold text-[#0B2450] truncate">
                      {program.programName.trim() || program.programType || 'New Program'}
                    </span>
                    {program.programDate && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#087BFF] bg-[#EAF3FF] border border-[#D5E8FF] px-2 py-0.5 rounded-full tabular-nums shrink-0">
                        <CalendarDays className="h-3 w-3" />
                        {program.programDate}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveProgram(program.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition"
                    title="Remove program"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>

                {/* Core Program Identity */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Type *
                    </label>
                    <select
                      value={program.programType}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          programType: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    >
                      {PROGRAM_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Name / Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Evening Haldi Ceremony"
                      value={program.programName}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          programName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Bride Name <span className="text-[#718096] font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Bride full name"
                      value={program.brideName || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          brideName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Groom Name <span className="text-[#718096] font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Groom full name"
                      value={program.groomName || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          groomName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Main Person / Event Contact Name
                    </label>
                    <input
                      type="text"
                      placeholder="Primary coordinator or family contact"
                      value={program.contactPersonName || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          contactPersonName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Venue
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#718096]" />
                      <input
                        type="text"
                        placeholder="e.g. Royal Lawn, Grand Palace"
                        value={program.venue || ''}
                        onChange={(e) =>
                          handleUpdateProgram(program.id, {
                            venue: e.target.value,
                          })
                        }
                        className="w-full pl-8 pr-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Complete Venue Address
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Full street address, landmark, city, pincode..."
                      value={program.venueAddress || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          venueAddress: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>
                </div>

                {/* Program Date & Timings */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Date
                    </label>
                    <input
                      type="date"
                      value={program.programDate || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          programDate: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Start Time
                    </label>
                    <input
                      type="time"
                      value={program.startTime || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          startTime: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program End Time
                    </label>
                    <input
                      type="time"
                      value={program.endTime || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          endTime: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 bg-white border border-[#E1EAF5] rounded-xl text-xs font-semibold text-[#14233F] tabular-nums focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>
                </div>

                {/* Per-Program Services Selection */}
                <div className="bg-white border border-[#E1EAF5] rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B2450]">
                      Services Required for This Program
                    </p>
                    <span className="text-[10px] font-bold text-[#718096]">
                      {selectedServices.length} selected
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {PROGRAM_SERVICE_OPTIONS.map((serviceName) => {
                      const active = selectedServices.includes(serviceName);
                      return (
                        <button
                          key={serviceName}
                          type="button"
                          onClick={() => handleToggleService(program, serviceName)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                            active
                              ? 'bg-[#087BFF] text-white border-[#087BFF]'
                              : 'bg-[#F5F8FC] text-[#14233F] border-[#E1EAF5] hover:bg-[#EAF3FF] hover:border-[#B3D4FF]'
                          }`}
                        >
                          {serviceName}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <input
                      type="text"
                      placeholder="Add custom services for this program (comma-separated)..."
                      value={program.customServices || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          customServices: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-[#F5F8FC] border border-[#E1EAF5] rounded-lg text-xs font-medium text-[#14233F] focus:outline-none focus:bg-white focus:border-[#087BFF]"
                    />
                  </div>
                </div>

                {/* Description & Special Instructions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Program Description
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Schedule overview, rituals, or key moments..."
                      value={program.description || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          description: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#14233F] mb-1">
                      Special Program Instructions
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Specific angles, VIP family shots, timing notes..."
                      value={program.specialInstructions || ''}
                      onChange={(e) =>
                        handleUpdateProgram(program.id, {
                          specialInstructions: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-[#E1EAF5] rounded-xl text-xs font-medium text-[#14233F] focus:outline-none focus:border-[#087BFF]"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddProgram}
            className="w-full py-2.5 border-2 border-dashed border-[#B3D4FF] bg-[#EAF3FF]/40 hover:bg-[#EAF3FF] text-[#087BFF] text-xs font-extrabold rounded-xl transition flex items-center justify-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add Another Program
          </button>
        </div>
      )}
    </section>
  );
}
