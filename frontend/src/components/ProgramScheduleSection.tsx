import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { Clock, Pencil, Plus, Trash2, Calendar, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { formatDateOnlyDDMMYYYY, formatDateTime, formatTime12hIst } from '../lib/format';
import { StatusBadge } from './StatusBadge';

interface ProgramScheduleSectionProps {
  sessionToken: string;
  eventId: Id<'events'>;
  eventStartDate: string;
  eventEndDate: string;
  checkInOpenAt?: number;
  checkInCloseAt?: number;
  programStartAt?: number;
  registeredCount?: number;
  scheduleVersion?: number;
  readOnly?: boolean;
  onChanged?: (message: string) => void;
}

export const ProgramScheduleSection: React.FC<ProgramScheduleSectionProps> = ({
  sessionToken,
  eventId,
  eventStartDate,
  eventEndDate,
  checkInOpenAt,
  checkInCloseAt,
  programStartAt,
  registeredCount = 0,
  scheduleVersion = 0,
  readOnly = false,
  onChanged,
}) => {
  const programs = useQuery(api.events.listEventPrograms, { eventId }) as any[] | undefined;
  const addProgram = useMutation(api.events.addEventProgram);
  const updateProgram = useMutation(api.events.updateEventProgram);
  const removeProgram = useMutation(api.events.removeEventProgram);

  const [editingId, setEditingId] = useState<Id<'eventPrograms'> | null>(null);
  const [title, setTitle] = useState('');
  const [programDate, setProgramDate] = useState(eventStartDate);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setProgramDate(eventStartDate);
    setStartTime('10:00');
    setEndTime('');
    setDescription('');
    setError(null);
    setConfirmPending(false);
  };

  const performSave = async () => {
    setError(null);
    setSaving(true);
    try {
      if (editingId) {
        const res = (await updateProgram({
          sessionToken,
          programId: editingId,
          title,
          programDate,
          startTime,
          endTime: endTime || undefined,
          description: description || undefined,
        })) as any;
        if (res && res.changed === false) {
          onChanged?.('No schedule changes detected.');
        } else if (res && res.timingChanged === false) {
          onChanged?.('Session details updated.');
        } else {
          onChanged?.(
            `Schedule updated (v${res?.scheduleVersion ?? scheduleVersion + 1}). Check-in recalculated, tickets synced, and notifications sent.`
          );
        }
      } else {
        const res = (await addProgram({
          sessionToken,
          eventId,
          title,
          programDate,
          startTime,
          endTime: endTime || undefined,
          description: description || undefined,
        })) as any;
        onChanged?.(
          `Program session added (v${res?.scheduleVersion ?? scheduleVersion + 1}). Automatic check-in and reminders updated.`
        );
      }
      resetForm();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to save program session.');
    } finally {
      setSaving(false);
      setConfirmPending(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setError(null);
    if (title.trim().length < 2) {
      setError('Session name must be at least 2 characters.');
      return;
    }
    if (!programDate) {
      setError('A valid Program Date is required.');
      return;
    }
    if (!startTime) {
      setError('Start Time (IST) is required.');
      return;
    }
    if (endTime && startTime && endTime <= startTime) {
      setError('Program End Time must be later than Program Start Time.');
      return;
    }
    if (editingId && registeredCount > 0 && !confirmPending) {
      setConfirmPending(true);
      return;
    }
    await performSave();
  };

  const handleRemove = async (programId: Id<'eventPrograms'>) => {
    setError(null);
    setSaving(true);
    try {
      await removeProgram({ sessionToken, programId });
      if (editingId === programId) resetForm();
      onChanged?.('Program session removed and automatic check-in recalculated.');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to remove program session.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (p: any) => {
    setEditingId(p._id);
    setTitle(p.title);
    setProgramDate(p.programDate);
    setStartTime(p.startTime);
    setEndTime(p.endTime ?? '');
    setDescription(p.description ?? '');
    setError(null);
  };

  const hasSchedule = Boolean(programStartAt && checkInOpenAt && checkInCloseAt);

  return (
    <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#171936] flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-[#7047F5]" /> Program Schedule (Asia/Kolkata IST)
          </h3>
          <p className="text-[11px] text-[#747895] mt-0.5">
            {hasSchedule
              ? 'Automatic check-in opens 15 minutes before the earliest active program start time.'
              : 'Check-in timings will be calculated automatically once the program schedule is configured.'}
          </p>
        </div>
        <StatusBadge
          status={hasSchedule ? 'published' : 'pending'}
          label={
            hasSchedule
              ? scheduleVersion > 0
                ? `Schedule v${scheduleVersion}`
                : 'Schedule Configured'
              : 'Pending Program Schedule'
          }
        />
      </div>

      {/* Automatic check-in readout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-lg border border-[#E8E8F5] bg-white px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#747895]">
            Check-in Opening (Auto)
          </p>
          <p className="mt-0.5 font-semibold text-[#171936]">
            {hasSchedule ? formatDateTime(checkInOpenAt) : 'Pending Program Schedule'}
          </p>
        </div>
        <div className="rounded-lg border border-[#E8E8F5] bg-white px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#747895]">
            Check-in Closing (Auto)
          </p>
          <p className="mt-0.5 font-semibold text-[#171936]">
            {hasSchedule ? formatDateTime(checkInCloseAt) : 'Pending Program Schedule'}
          </p>
        </div>
      </div>

      {/* Existing sessions list */}
      <div className="space-y-2">
        {!programs ? (
          <p className="text-xs text-[#747895]">Loading schedule…</p>
        ) : programs.length === 0 ? (
          <p className="text-xs text-[#747895] rounded-lg border border-dashed border-[#E8E8F5] bg-white px-3 py-3 text-center">
            No program sessions scheduled yet.
          </p>
        ) : (
          programs.map((p) => (
            <div
              key={p._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8E8F5] bg-white px-3 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#171936] flex items-center gap-2">
                  <span>{p.title}</span>
                  {p.status === 'cancelled' && <StatusBadge status="cancelled" />}
                </p>
                <p className="text-[11px] text-[#747895] mt-0.5">
                  {formatDateOnlyDDMMYYYY(p.programDate)} • {formatTime12hIst(p.startTime)}
                  {p.endTime ? ` – ${formatTime12hIst(p.endTime)}` : ''}
                </p>
                {p.description && <p className="text-[11px] text-[#747895] mt-0.5">{p.description}</p>}
              </div>
              {!readOnly && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => startEdit(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#7047F5]/30 bg-[#F7F5FF] px-2 py-1 text-[11px] font-semibold text-[#5B33E0] hover:bg-[#EDE8FF] cursor-pointer"
                    aria-label={`Edit session ${p.title}`}
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleRemove(p._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                    aria-label={`Remove session ${p.title}`}
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {!readOnly && (
        <div
          role="group"
          aria-label={editingId ? 'Edit Program Session' : 'Add Program Session'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
              e.preventDefault();
              e.stopPropagation();
              void handleSubmit();
            }
          }}
          className="rounded-lg border border-[#E8E8F5] bg-white p-3 space-y-2.5"
        >
          <p className="text-xs font-bold text-[#171936]">
            {editingId ? 'Edit Program Session' : 'Add Program Session'}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="hc-label">Session Name</label>
              <input
                required
                className="hc-input text-xs py-2"
                placeholder="e.g. Opening Keynote & Kickoff"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="hc-label flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#7047F5]" /> Program Date ({formatDateOnlyDDMMYYYY(eventStartDate)} – {formatDateOnlyDDMMYYYY(eventEndDate)})
              </label>
              <input
                required
                type="date"
                min={eventStartDate}
                max={eventEndDate}
                className="hc-input text-xs py-2"
                value={programDate}
                onChange={(e) => setProgramDate(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="hc-label">Start Time (IST)</label>
                <input
                  required
                  type="time"
                  className="hc-input text-xs py-2"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-1">
                  <label className="hc-label">End Time (opt.)</label>
                  {endTime && (
                    <button
                      type="button"
                      onClick={() => setEndTime('')}
                      className="text-[10px] font-semibold text-[#7047F5] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  className="hc-input text-xs py-2"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="hc-label">Description (optional)</label>
              <input
                className="hc-input text-xs py-2"
                placeholder="Brief agenda notes…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
          {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
          {confirmPending && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                This update affects {registeredCount} registered Student(s).
              </p>
              <p>
                Saving will recalculate check-in opening time, update digital tickets automatically, reschedule reminders, and send notifications to affected Students and assigned Hosts. Existing QR codes remain valid.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPending(false)}
                  className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void performSave()}
                  className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                >
                  Confirm &amp; Update Schedule
                </button>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            {editingId && (
              <button type="button" onClick={resetForm} className="hc-btn-secondary text-[11px] py-1.5 px-3 min-h-[2rem]">
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              onClick={(e) => void handleSubmit(e)}
              disabled={saving || confirmPending}
              className="hc-btn-primary text-[11px] py-1.5 px-3 min-h-[2rem]"
            >
              <Plus className="h-3.5 w-3.5" /> {editingId ? 'Save Session' : 'Add Session'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

