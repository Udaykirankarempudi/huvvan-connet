import React from 'react';
import { Calendar, Globe, MapPin } from 'lucide-react';
import { formatCurrencyINR, formatDateOnlyDDMMYYYY, timestampToIstDateOnly } from '../lib/format';
import { StatusBadge } from './StatusBadge';

export interface EventCardData {
  _id: string;
  eventCode: string;
  title: string;
  category: string;
  description: string;
  resolvedBannerUrl?: string | null;
  bannerUrl?: string;
  startDate?: string;
  endDate?: string;
  registrationOpenDate?: string;
  registrationCloseDate?: string;
  startAt: number;
  endAt?: number;
  registrationCloseAt: number;
  mode: string;
  venue: string;
  feeInr: number;
  capacity: number;
  registeredCount: number;
  status: string;
}

export const EventCard: React.FC<{
  event: EventCardData;
  action: React.ReactNode;
}> = ({ event, action }) => {
  const seatsLeft = Math.max(0, event.capacity - event.registeredCount);
  const banner = event.resolvedBannerUrl ?? event.bannerUrl;
  const startDate = event.startDate ?? timestampToIstDateOnly(event.startAt);
  const endDate = event.endDate ?? timestampToIstDateOnly(event.endAt ?? event.startAt);
  const regCloseDate = event.registrationCloseDate ?? timestampToIstDateOnly(event.registrationCloseAt);
  const dateDisplay =
    startDate === endDate
      ? formatDateOnlyDDMMYYYY(startDate)
      : `${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}`;

  return (
    <article className="hc-card hc-card-hover overflow-hidden flex flex-col">
      {banner ? (
        <div className="relative aspect-video w-full overflow-hidden bg-[#17145C]">
          <img
            src={banner}
            alt={event.title}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#17145C]/85 via-[#17145C]/20 to-transparent" />
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#17145C]/70 backdrop-blur-xs px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {event.category}
            </span>
            <StatusBadge status={event.status} />
          </div>
          <div className="absolute bottom-3 left-4 right-4 text-white">
            <h3 className="font-display text-lg font-bold leading-snug line-clamp-2">
              {event.title}
            </h3>
            <p className="mt-0.5 text-xs text-indigo-100 font-mono">{event.eventCode}</p>
          </div>
        </div>
      ) : (
        <div className="hc-hero-gradient p-5 text-white relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 relative z-10">
            <span className="rounded-full bg-white/15 backdrop-blur-xs px-2.5 py-0.5 text-[11px] font-semibold">
              {event.category}
            </span>
            <StatusBadge status={event.status} />
          </div>
          <h3 className="mt-3.5 font-display text-lg font-bold leading-snug relative z-10">
            {event.title}
          </h3>
          <p className="mt-1 text-xs text-indigo-200 font-mono relative z-10">{event.eventCode}</p>
        </div>
      )}
      <div className="p-5 flex-1 flex flex-col">
        <p className="text-sm text-[#747895] line-clamp-2">{event.description}</p>
        <div className="mt-4 space-y-1.5 text-xs text-[#171936]">
          <p className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-[#7047F5] shrink-0" />
            <span className="tabular-nums">{dateDisplay}</span>
          </p>
          <p className="flex items-center gap-2">
            {event.mode === 'online' ? (
              <Globe className="h-3.5 w-3.5 text-[#3987FF] shrink-0" />
            ) : (
              <MapPin className="h-3.5 w-3.5 text-[#3987FF] shrink-0" />
            )}
            <span className="truncate">{event.venue}</span>
          </p>
          <div className="flex items-center justify-between text-[#747895] pt-1">
            <span>Seats: <strong className="text-[#171936]">{seatsLeft}</strong> / {event.capacity}</span>
            <span className="tabular-nums">Closes {formatDateOnlyDDMMYYYY(regCloseDate)}</span>
          </div>
        </div>
        <div className="mt-5 pt-4 border-t border-[#E8E8F5] flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] text-[#747895]">Registration Fee</p>
            <p className="font-display text-base font-bold text-[#171936]">
              {event.feeInr === 0 ? 'Free' : formatCurrencyINR(event.feeInr)}
            </p>
          </div>
          {action}
        </div>
      </div>
    </article>
  );
};
