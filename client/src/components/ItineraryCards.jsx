import BookStayModal from './BookStayModal';
import { googleMapsPlaceUrl } from '../utils/geoUtils';

// eslint-disable-next-line react-refresh/only-export-components
export const CATEGORY_COLORS = {
  Nature:    { bg: 'bg-emerald-50', text: 'text-emerald-600', icon: '🌿' },
  History:   { bg: 'bg-amber-50',   text: 'text-amber-600',   icon: '🏛' },
  Culture:   { bg: 'bg-purple-50',  text: 'text-purple-600',  icon: '🎭' },
  Adventure: { bg: 'bg-orange-50',  text: 'text-orange-600',  icon: '⛰' },
  Beach:     { bg: 'bg-cyan-50',    text: 'text-cyan-600',    icon: '🏖' },
  Museum:    { bg: 'bg-indigo-50',  text: 'text-indigo-600',  icon: '🖼' },
  Temple:    { bg: 'bg-rose-50',    text: 'text-rose-600',    icon: '⛩' },
  Market:    { bg: 'bg-yellow-50',  text: 'text-yellow-600',  icon: '🛒' },
  Monument:  { bg: 'bg-slate-50',   text: 'text-slate-600',   icon: '🗽' },
  Park:      { bg: 'bg-green-50',   text: 'text-green-600',   icon: '🌳' },
  Castle:    { bg: 'bg-stone-50',   text: 'text-stone-600',   icon: '🏰' },
  Palace:    { bg: 'bg-pink-50',    text: 'text-pink-600',    icon: '🏯' },
  Food:      { bg: 'bg-orange-50',  text: 'text-orange-600',  icon: '🍽' },
  Other:     { bg: 'bg-indigo-50',  text: 'text-indigo-600',  icon: '📍' },
};

// eslint-disable-next-line react-refresh/only-export-components
export function getCategoryStyle(category) {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS.Other;
}

function MiniStarRating({ rating }) {
  return (
    <div className="flex items-center gap-0.5 mt-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg
          key={i}
          className={`w-2.5 h-2.5 ${i < Math.round(rating) ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
      <span className="text-xs text-gray-400 ml-0.5">{rating}</span>
    </div>
  );
}

export function RestaurantMini({
  r,
  placeName = '',
  destinationName = '',
  showRating = false,
  showPriceLevel = false,
}) {
  const mapUrl = googleMapsPlaceUrl(
    [r.name, placeName, destinationName].filter(Boolean).join(', '),
    r.coordinates
  );
  const subtitle = showPriceLevel
    ? [r.cuisine, r.priceLevel].filter(Boolean).join(' · ')
    : r.cuisine;

  return (
    <div className="flex items-center gap-2 bg-gray-50 rounded-lg p-2.5">
      <span className="text-base shrink-0">🍽</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#0F172A] truncate">{r.name}</p>
          <a
            href={mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="no-print shrink-0 text-[11px] font-semibold text-[#4F46E5] hover:text-indigo-700 hover:underline"
          >
            Map ↗
          </a>
        </div>
        <p className="text-xs text-gray-400">{subtitle}</p>
        {showRating && r.rating > 0 && <MiniStarRating rating={r.rating} />}
      </div>
    </div>
  );
}

export function StayMini({
  s,
  placeName = '',
  destinationName = '',
  destinationCountry = '',
  defaultCheckIn = '',
  defaultCheckOut = '',
  defaultGuests = 1,
  showRating = false,
}) {
  const mapUrl = googleMapsPlaceUrl(
    [s.name, placeName, destinationName].filter(Boolean).join(', '),
    s.coordinates
  );
  return (
    <div className="flex items-center gap-2 bg-gray-50 rounded-lg p-2.5">
      <span className="text-base shrink-0">🏨</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#0F172A] truncate">{s.name}</p>
          <div className="no-print shrink-0 flex items-center gap-2">
            <BookStayModal
              stay={s}
              placeName={placeName}
              destinationName={destinationName}
              country={destinationCountry}
              defaultCheckIn={defaultCheckIn}
              defaultCheckOut={defaultCheckOut}
              defaultGuests={defaultGuests}
            />
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[#4F46E5] hover:text-indigo-700 hover:underline"
            >
              Map ↗
            </a>
          </div>
        </div>
        <p className="text-xs text-gray-400">
          {[s.priceRange || s.priceLevel, s.type].filter(Boolean).join(' · ')}
        </p>
        {showRating && s.rating > 0 && <MiniStarRating rating={s.rating} />}
      </div>
    </div>
  );
}
