import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiCreateTrip } from '../api/tripsApi';
import { isValidCoords } from '../utils/geoUtils';

const BUDGET_OPTIONS = [
  { value: 'budget', label: 'Budget', desc: 'Hostels, street food & free sights' },
  { value: 'mid-range', label: 'Mid-Range', desc: 'Boutique stays & local dining' },
  { value: 'luxury', label: 'Luxury', desc: '5-star hotels & fine experiences' },
];

export default function SaveTripModal({
  destination,
  places = [],
  defaultBudget = 'mid-range',
  planStyle = '',
  days,
  className = '',
}) {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const location = useLocation();

  const normalizedDefaultBudget = BUDGET_OPTIONS.some((b) => b.value === defaultBudget)
    ? defaultBudget
    : 'mid-range';

  const dayCount = places?.length || Number(days) || 5;
  const defaultTitle = `${destination?.name || 'My'} · ${dayCount}-Day Trip`;

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [startDate, setStartDate] = useState('');
  const [travelers, setTravelers] = useState(1);
  const [budget, setBudget] = useState(normalizedDefaultBudget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving]);

  const handleTriggerClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }

    setTitle(`${destination?.name || 'My'} · ${places?.length || Number(days) || 5}-Day Trip`);
    setStartDate('');
    setTravelers(1);
    setBudget(normalizedDefaultBudget);
    setError('');
    setOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a trip title.');
      return;
    }
    if (!destination?.name) {
      setError('Destination information is missing.');
      return;
    }

    setSaving(true);
    setError('');

    const mappedItems = (places || []).map((place, idx) => {
      const item = {
        dayIndex: place.dayIndex ?? idx + 1,
        name: place.name || `Day ${idx + 1} Stop`,
        category: place.category || 'Other',
        timeSlot: 'Full Day',
        description: place.description || '',
        restaurants: Array.isArray(place.restaurants)
          ? place.restaurants.map((r) => ({
              name: r.name || '',
              cuisine: r.cuisine || '',
              priceLevel: r.priceLevel || '',
              ...(typeof r.rating === 'number' ? { rating: r.rating } : {}),
            }))
          : [],
        stays: Array.isArray(place.stays)
          ? place.stays.map((s) => ({
              name: s.name || '',
              type: s.type || '',
              priceLevel: s.priceLevel || '',
              priceRange: s.priceRange || '',
              ...(typeof s.rating === 'number' ? { rating: s.rating } : {}),
            }))
          : [],
      };

      if (isValidCoords(place.coordinates)) {
        item.coordinates = {
          lat: Number(place.coordinates.lat),
          lng: Number(place.coordinates.lng),
        };
      }

      return item;
    });

    const payload = {
      destinationId: destination._id || null,
      title: trimmedTitle,
      destinationName: destination.name,
      country: destination.country || '',
      heroImage: destination.heroImage || '',
      startDate: startDate || '',
      days: mappedItems.length || Number(days) || 5,
      travelers: Math.min(10, Math.max(1, Number(travelers) || 1)),
      budget,
      planStyle: planStyle || destination.planStyle || '',
      ...(isValidCoords(destination.coordinates)
        ? {
            coordinates: {
              lat: Number(destination.coordinates.lat),
              lng: Number(destination.coordinates.lng),
            },
          }
        : {}),
      items: mappedItems,
    };

    try {
      const res = await apiCreateTrip(payload);
      setOpen(false);
      navigate(`/trips/${res.data._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save trip. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTriggerClick}
        className={`h-10 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-md inline-flex items-center gap-1.5 transition-colors shrink-0 ${className}`}
      >
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
        </svg>
        Save to My Trips
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-sm p-4"
          onClick={() => !saving && setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-trip-modal-title"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 id="save-trip-modal-title" className="text-lg font-bold text-[#0F172A]">
                  Save to My Trips
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {destination?.name}
                  {destination?.country ? `, ${destination.country}` : ''} · {places?.length || 0} stops
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 text-xs font-medium px-3.5 py-2.5 rounded-xl">
                  {error}
                </div>
              )}

              {/* Title */}
              <div>
                <label htmlFor="trip-title" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Trip Title
                </label>
                <input
                  id="trip-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  placeholder="e.g. Kyoto Autumn Adventure"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                />
              </div>

              {/* Start Date + Travelers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trip-start-date" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Start Date <span className="text-gray-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="trip-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Travelers (1–10)
                  </span>
                  <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-[#F8FAFC] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => setTravelers((t) => Math.max(1, t - 1))}
                      disabled={travelers <= 1}
                      aria-label="Decrease travelers"
                      className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-sm font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      -
                    </button>
                    <span className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {travelers} {travelers === 1 ? 'Traveler' : 'Travelers'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTravelers((t) => Math.min(10, t + 1))}
                      disabled={travelers >= 10}
                      aria-label="Increase travelers"
                      className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-sm font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Budget */}
              <div>
                <span className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Budget Tier
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = budget === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBudget(opt.value)}
                        aria-pressed={active}
                        className={`px-3 py-2.5 rounded-xl border text-center transition-all ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white text-[#0F172A] border-gray-200 hover:border-indigo-300'
                        }`}
                      >
                        <span className="block text-xs font-bold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#6B7280] mt-1.5">
                  {BUDGET_OPTIONS.find((b) => b.value === budget)?.desc}
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-[#0F172A] hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  {saving ? (
                    <>
                      <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      Saving...
                    </>
                  ) : (
                    'Create Trip Workspace'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
