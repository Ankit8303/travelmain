import { useEffect, useId, useState } from 'react';
import { buildBookingPlatforms } from '../utils/geoUtils';

const PLATFORM_STYLES = {
  booking: {
    icon: '🏨',
    accent: 'text-blue-700 bg-blue-50 border-blue-100',
  },
  oyo: {
    icon: '🛏️',
    accent: 'text-rose-700 bg-rose-50 border-rose-100',
  },
  makemytrip: {
    icon: '✈️',
    accent: 'text-sky-700 bg-sky-50 border-sky-100',
  },
  agoda: {
    icon: '🏷️',
    accent: 'text-purple-700 bg-purple-50 border-purple-100',
  },
  airbnb: {
    icon: '🏡',
    accent: 'text-pink-700 bg-pink-50 border-pink-100',
  },
};

function clampGuests(val) {
  return Math.min(10, Math.max(1, Number(val) || 1));
}

export default function BookStayModal({
  stay,
  placeName = '',
  destinationName = '',
  country = '',
  defaultCheckIn = '',
  defaultCheckOut = '',
  defaultGuests = 1,
  buttonClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const [checkIn, setCheckIn] = useState(defaultCheckIn || '');
  const [checkOut, setCheckOut] = useState(defaultCheckOut || '');
  const [guests, setGuests] = useState(() => clampGuests(defaultGuests));

  const titleId = useId();
  const checkInId = useId();
  const checkOutId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleOpen = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCheckIn(defaultCheckIn || '');
    setCheckOut(defaultCheckOut || '');
    setGuests(clampGuests(defaultGuests));
    setOpen(true);
  };

  const handleClose = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setOpen(false);
  };

  const handleCheckInChange = (e) => {
    const nextCheckIn = e.target.value;
    setCheckIn(nextCheckIn);
    if (checkOut && nextCheckIn && checkOut < nextCheckIn) {
      setCheckOut('');
    }
  };

  const stayName = stay?.name || 'Stay';
  const contextParts = [];
  for (const part of [stay?.location, placeName, destinationName, country]) {
    const trimmed = String(part || '').trim();
    if (trimmed && !contextParts.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      contextParts.push(trimmed);
    }
  }
  const locationContext = contextParts.join(', ');

  const effectivePlace = String(destinationName || stay?.location || placeName || '').trim();
  const platforms = buildBookingPlatforms({
    stayName,
    placeName: effectivePlace,
    country,
    checkIn,
    checkOut,
    guests,
    directUrl: stay?.bookingUrl || '',
  });

  const directPlatform = platforms.find((p) => p.id === 'direct');
  const primaryPlatform = platforms.find((p) => p.primary);
  const platformGrid = platforms.filter((p) => !p.primary && p.id !== 'direct');
  const ratingValue = Number(stay?.rating) || 0;

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer ${buttonClassName}`}
      >
        Book / View ↗
      </button>

      {open && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-sm p-4"
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-lg shrink-0" aria-hidden="true">🏨</span>
                  <h2 id={titleId} className="text-lg font-bold text-[#0F172A] truncate">
                    {stayName}
                  </h2>
                </div>
                {locationContext && (
                  <p className="text-xs text-[#6B7280] mt-1">{locationContext}</p>
                )}
                <div className="flex items-center flex-wrap gap-1.5 mt-2.5">
                  {stay?.priceRange && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                      {stay.priceRange}
                    </span>
                  )}
                  {stay?.priceLevel && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 capitalize">
                      {stay.priceLevel}
                    </span>
                  )}
                  {stay?.type && (
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                      {stay.type}
                    </span>
                  )}
                  {ratingValue > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
                      <svg className="w-3 h-3 text-amber-400" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                      {ratingValue}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close booking modal"
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors shrink-0"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {/* Optional Trip Details */}
              <div>
                <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider mb-2.5">
                  Trip Details <span className="font-normal normal-case text-gray-400">(optional — pre-fills partner search)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor={checkInId} className="block text-xs font-semibold text-[#0F172A] mb-1">
                      Check-in
                    </label>
                    <input
                      id={checkInId}
                      type="date"
                      value={checkIn}
                      onChange={handleCheckInChange}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label htmlFor={checkOutId} className="block text-xs font-semibold text-[#0F172A] mb-1">
                      Check-out
                    </label>
                    <input
                      id={checkOutId}
                      type="date"
                      value={checkOut}
                      min={checkIn || undefined}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A] mb-1">
                      Guests
                    </span>
                    <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-[#F8FAFC] px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.max(1, g - 1))}
                        disabled={guests <= 1}
                        aria-label="Decrease guests"
                        className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-xs font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        -
                      </button>
                      <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                        {guests} {guests === 1 ? 'Guest' : 'Guests'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.min(10, g + 1))}
                        disabled={guests >= 10}
                        aria-label="Increase guests"
                        className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-xs font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary CTA: Google Hotels */}
              {primaryPlatform && (
                <a
                  href={primaryPlatform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl bg-gradient-to-r from-[#4F46E5] to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white p-4 shadow-md transition-all group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full mb-1">
                        {primaryPlatform.badge}
                      </span>
                      <p className="text-sm font-bold leading-snug">
                        Compare Prices on Google Hotels ↗
                      </p>
                      <p className="text-xs text-indigo-100 mt-0.5">
                        Checks Booking.com, OYO, MakeMyTrip, Agoda &amp; more
                      </p>
                    </div>
                    <span className="w-9 h-9 rounded-xl bg-white/15 group-hover:bg-white/25 flex items-center justify-center text-base shrink-0 transition-colors" aria-hidden="true">
                      ↗
                    </span>
                  </div>
                </a>
              )}

              {/* Direct Property / Official Booking Card */}
              {directPlatform && (
                <a
                  href={directPlatform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 p-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                          {directPlatform.badge}
                        </span>
                        <p className="text-sm font-bold text-emerald-900 truncate">
                          Direct Property / Official Booking ↗
                        </p>
                      </div>
                      <p className="text-xs text-emerald-700 mt-1 truncate">
                        {directPlatform.url}
                      </p>
                    </div>
                  </div>
                </a>
              )}

              {/* Platform Grid */}
              <div>
                <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider mb-2.5">
                  Or Book Directly on a Platform
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {platformGrid.map((platform) => {
                    const style = PLATFORM_STYLES[platform.id] || {
                      icon: '🔗',
                      accent: 'text-gray-700 bg-gray-50 border-gray-200',
                    };
                    return (
                      <a
                        key={platform.id}
                        href={platform.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-3 p-3 rounded-xl border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all group"
                      >
                        <span
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center text-base shrink-0 ${style.accent}`}
                          aria-hidden="true"
                        >
                          {style.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="text-xs font-bold text-[#0F172A] group-hover:text-indigo-700 truncate">
                              {platform.name} ↗
                            </p>
                            <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded shrink-0">
                              {platform.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-2">
                            {platform.description}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
