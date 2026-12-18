import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetchTrip, apiSwapTripDay, apiUpdateTrip } from '../api/tripsApi';
import WeatherCard from '../components/WeatherCard';
import TripCostSummary from '../components/TripCostSummary';
import { getCategoryStyle, RestaurantMini, StayMini } from '../components/ItineraryCards';
import {
  estimateDriveTime,
  googleMapsDirectionsUrl,
  haversineKm,
  isValidCoords,
} from '../utils/geoUtils';

const TIME_SLOTS = ['Full Day', 'Morning', 'Afternoon', 'Evening'];
const STOP_CATEGORIES = [
  'Nature',
  'History',
  'Culture',
  'Adventure',
  'Beach',
  'Museum',
  'Temple',
  'Market',
  'Monument',
  'Food',
  'Other',
];

const BUDGET_OPTIONS = [
  { value: 'budget', label: 'Budget' },
  { value: 'mid-range', label: 'Mid-Range' },
  { value: 'luxury', label: 'Luxury' },
];

function computeDefaultCheckOut(startDate, totalDays) {
  const str = String(startDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
  const days = Math.max(1, Number(totalDays) || 1);
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function StopCard({
  item,
  index,
  total,
  prevItem,
  destinationName,
  destinationCountry,
  defaultCheckIn,
  defaultCheckOut,
  defaultGuests,
  busy,
  isSwapping,
  onToggleVisited,
  onTimeSlotChange,
  onMove,
  onSwapAI,
  onRemove,
  onSaveNote,
}) {
  const [noteDraft, setNoteDraft] = useState(item.notes || '');
  const colors = getCategoryStyle(item.category);
  const noteDirty = noteDraft.trim() !== (item.notes || '').trim();

  const km = prevItem ? haversineKm(prevItem.coordinates, item.coordinates) : null;
  const driveLabel = km !== null ? estimateDriveTime(km) : null;
  const distLabel = km !== null ? (km < 1 ? '< 1 km' : `~${Math.round(km)} km`) : null;

  const directionsUrl = googleMapsDirectionsUrl(
    isValidCoords(prevItem?.coordinates) ? prevItem.coordinates : null,
    isValidCoords(item.coordinates)
      ? item.coordinates
      : [item.name, destinationName].filter(Boolean).join(', ')
  );

  const handleNoteCommit = () => {
    if (noteDirty && !busy) {
      onSaveNote(index, noteDraft.trim());
    }
  };

  return (
    <div
      className={`bg-white rounded-2xl shadow-sm border transition-all overflow-hidden ${
        item.visited ? 'border-emerald-200 ring-1 ring-emerald-100' : 'border-gray-100'
      }`}
    >
      {/* Card Header */}
      <div className={`${colors.bg} px-5 py-4`}>
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-white/80 flex items-center justify-center text-xl shrink-0">
            {colors.icon}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center flex-wrap gap-2 mb-1.5">
              <span className="text-xs font-bold text-white bg-[#4F46E5] px-2.5 py-0.5 rounded-full">
                Day {item.dayIndex}
              </span>
              <span className={`text-xs font-semibold ${colors.text}`}>{item.category || 'Other'}</span>
              {distLabel && driveLabel && prevItem && (
                <span className="text-xs font-medium bg-white/80 text-indigo-700 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                  {distLabel} · {driveLabel} from Day {prevItem.dayIndex}
                </span>
              )}
              {item.visited && (
                <span className="text-xs font-semibold bg-emerald-100 text-emerald-700 px-2.5 py-0.5 rounded-full">
                  ✓ Visited
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3
                className={`text-base font-bold leading-tight ${
                  item.visited ? 'text-gray-500 line-through' : 'text-[#0F172A]'
                }`}
              >
                {item.name}
              </h3>

              <div className="no-print flex items-center flex-wrap gap-2">
                {/* Time slot dropdown */}
                <select
                  value={item.timeSlot || 'Full Day'}
                  onChange={(e) => onTimeSlotChange(index, e.target.value)}
                  disabled={busy}
                  aria-label={`Time slot for Day ${item.dayIndex}`}
                  className="text-xs font-semibold text-[#0F172A] bg-white border border-gray-200 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>

                {/* Done checkbox */}
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] bg-white border border-gray-200 rounded-lg px-2.5 py-1 cursor-pointer select-none hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={Boolean(item.visited)}
                    onChange={() => onToggleVisited(index)}
                    disabled={busy}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Done
                </label>

                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] bg-white hover:bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Directions ↗
                </a>
              </div>
            </div>

            {item.description && (
              <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{item.description}</p>
            )}
          </div>
        </div>

        {/* Workspace action toolbar */}
        <div className="no-print mt-3 pt-3 border-t border-black/5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onMove(index, -1)}
              disabled={busy || index === 0}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Move Up"
            >
              ↑ Move Up
            </button>
            <button
              type="button"
              onClick={() => onMove(index, 1)}
              disabled={busy || index === total - 1}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[#0F172A] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Move Down"
            >
              ↓ Move Down
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSwapAI(item.dayIndex)}
              disabled={busy}
              className="text-xs font-semibold px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white inline-flex items-center gap-1.5 transition-colors"
            >
              {isSwapping ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Swapping with AI...
                </>
              ) : (
                '✨ Swap Day with AI'
              )}
            </button>
            <button
              type="button"
              onClick={() => onRemove(index)}
              disabled={busy}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors"
            >
              Remove
            </button>
          </div>
        </div>
      </div>

      {/* Body: Notes + Restaurants + Stays */}
      <div className="p-5 space-y-4">
        {/* Personal Notes */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={`note-${item._id || index}`}
              className="text-xs font-bold text-[#6B7280] uppercase tracking-wider"
            >
              Personal Notes
            </label>
            {noteDirty && (
              <button
                type="button"
                onClick={handleNoteCommit}
                disabled={busy}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
              >
                Save Note
              </button>
            )}
          </div>
          <textarea
            id={`note-${item._id || index}`}
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onBlur={handleNoteCommit}
            maxLength={1000}
            placeholder="Add booking codes, timings, packing reminders, or local tips..."
            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-[#F8FAFC] focus:bg-white text-sm text-[#0F172A] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-y"
          />
        </div>

        {/* Restaurants + Stays */}
        {(item.restaurants?.length > 0 || item.stays?.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            {item.restaurants?.length > 0 && (
              <div>
                <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider mb-2">
                  Where to Eat
                </p>
                <div className="space-y-2">
                  {item.restaurants.map((r, rIdx) => (
                    <RestaurantMini
                      key={`${r.name}-${rIdx}`}
                      r={r}
                      placeName={item.name}
                      destinationName={destinationName}
                      showPriceLevel
                    />
                  ))}
                </div>
              </div>
            )}
            {item.stays?.length > 0 && (
              <div>
                <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider mb-2">
                  Where to Stay
                </p>
                <div className="space-y-2">
                  {item.stays.map((s, sIdx) => (
                    <StayMini
                      key={`${s.name}-${sIdx}`}
                      s={s}
                      placeName={item.name}
                      destinationName={destinationName}
                      destinationCountry={destinationCountry}
                      defaultCheckIn={defaultCheckIn}
                      defaultCheckOut={defaultCheckOut}
                      defaultGuests={defaultGuests}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TripDetailPage() {
  const { id } = useParams();

  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Editable header state
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [travelers, setTravelers] = useState(1);
  const [budget, setBudget] = useState('mid-range');

  // Mutation / feedback state
  const [savingHeader, setSavingHeader] = useState(false);
  const [savingItems, setSavingItems] = useState(false);
  const [swappingDay, setSwappingDay] = useState(null);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  // Add custom stop form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStop, setNewStop] = useState({
    name: '',
    category: 'Other',
    timeSlot: 'Full Day',
    description: '',
    notes: '',
  });

  useEffect(() => {
    let cancelled = false;
    apiFetchTrip(id)
      .then((res) => {
        if (cancelled) return;
        const loaded = res?.data;
        setTrip(loaded);
        setTitle(loaded?.title || '');
        setStartDate(loaded?.startDate || '');
        setTravelers(loaded?.travelers || 1);
        setBudget(loaded?.budget || 'mid-range');
        setLoadError('');
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.response?.data?.message || 'Failed to load trip workspace.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!feedback || feedback.type !== 'success') return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const applyTripUpdate = async (payload, successText = 'Changes saved') => {
    setSavingItems(true);
    setFeedback(null);
    try {
      const res = await apiUpdateTrip(trip._id, payload);
      setTrip(res.data);
      setFeedback({ type: 'success', text: successText });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not save changes. Please try again.',
      });
    } finally {
      setSavingItems(false);
    }
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFeedback({ type: 'error', text: 'Trip title cannot be empty.' });
      return;
    }

    setSavingHeader(true);
    setFeedback(null);
    try {
      const res = await apiUpdateTrip(trip._id, {
        title: trimmedTitle,
        startDate,
        travelers,
        budget,
      });
      setTrip(res.data);
      setTitle(res.data.title || trimmedTitle);
      setStartDate(res.data.startDate || '');
      setTravelers(res.data.travelers || 1);
      setBudget(res.data.budget || 'mid-range');
      setFeedback({ type: 'success', text: 'Trip details saved!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save trip details.',
      });
    } finally {
      setSavingHeader(false);
    }
  };

  const renumberItems = (list) =>
    list.map((item, idx) => ({
      ...item,
      dayIndex: idx + 1,
    }));

  const handleToggleVisited = (index) => {
    const updated = trip.items.map((item, idx) =>
      idx === index ? { ...item, visited: !item.visited } : item
    );
    applyTripUpdate({ items: updated }, 'Stop status updated');
  };

  const handleTimeSlotChange = (index, timeSlot) => {
    const updated = trip.items.map((item, idx) =>
      idx === index ? { ...item, timeSlot } : item
    );
    applyTripUpdate({ items: updated }, 'Time slot updated');
  };

  const handleMoveStop = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= trip.items.length) return;
    const copy = [...trip.items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const renumbered = renumberItems(copy);
    applyTripUpdate({ items: renumbered }, 'Itinerary reordered');
  };

  const handleRemoveStop = (index) => {
    const filtered = trip.items.filter((_, idx) => idx !== index);
    const renumbered = renumberItems(filtered);
    applyTripUpdate(
      { items: renumbered, days: Math.max(1, renumbered.length) },
      'Stop removed from itinerary'
    );
  };

  const handleSaveNote = (index, notes) => {
    const updated = trip.items.map((item, idx) =>
      idx === index ? { ...item, notes } : item
    );
    applyTripUpdate({ items: updated }, 'Note saved');
  };

  const handleSwapAI = async (dayIndex) => {
    setSwappingDay(dayIndex);
    setFeedback(null);
    try {
      const res = await apiSwapTripDay(trip._id, dayIndex);
      setTrip(res.data);
      setFeedback({ type: 'success', text: `Day ${dayIndex} swapped with a fresh AI suggestion!` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'AI Day Swap failed. Please try again.',
      });
    } finally {
      setSwappingDay(null);
    }
  };

  const handleAddCustomStop = async (e) => {
    e.preventDefault();
    const stopName = newStop.name.trim();
    if (!stopName) {
      setFeedback({ type: 'error', text: 'Please enter a name for the custom stop.' });
      return;
    }

    const nextItems = [
      ...(trip.items || []),
      {
        dayIndex: (trip.items?.length || 0) + 1,
        name: stopName,
        category: newStop.category || 'Other',
        timeSlot: newStop.timeSlot || 'Full Day',
        description: newStop.description.trim(),
        notes: newStop.notes.trim(),
        visited: false,
        restaurants: [],
        stays: [],
      },
    ];

    setSavingItems(true);
    setFeedback(null);
    try {
      const res = await apiUpdateTrip(trip._id, {
        items: nextItems,
        days: nextItems.length,
      });
      setTrip(res.data);
      setNewStop({
        name: '',
        category: 'Other',
        timeSlot: 'Full Day',
        description: '',
        notes: '',
      });
      setShowAddForm(false);
      setFeedback({ type: 'success', text: `Added "${stopName}" as Day ${nextItems.length}!` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to add custom stop.',
      });
    } finally {
      setSavingItems(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <div className="h-56 bg-gray-200 animate-pulse" />
        <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-5">
          <div className="h-28 bg-white rounded-2xl animate-pulse" />
          <div className="h-44 bg-white rounded-2xl animate-pulse" />
          <div className="h-44 bg-white rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !trip) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-md w-full">
          <h2 className="text-2xl font-bold text-[#0F172A] mb-2">
            {loadError || 'Trip not found'}
          </h2>
          <p className="text-sm text-[#6B7280] mb-6">
            This trip workspace could not be loaded or may have been deleted.
          </p>
          <Link
            to="/trips"
            className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
          >
            ← Back to My Trips
          </Link>
        </div>
      </div>
    );
  }

  const items = Array.isArray(trip.items) ? trip.items : [];
  const totalStops = items.length;
  const visitedStops = items.filter((it) => it.visited).length;
  const progressPct = totalStops > 0 ? Math.round((visitedStops / totalStops) * 100) : 0;
  const isBusy = savingItems || savingHeader || swappingDay !== null;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Hero Banner */}
      <section className="relative py-12 overflow-hidden bg-gradient-to-br from-[#4F46E5] via-[#7C3AED] to-[#06B6D4]">
        {trip.heroImage && (
          <img
            src={trip.heroImage}
            alt={trip.destinationName}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-[#0F172A]/65" />
        <div className="relative z-10 max-w-[1200px] mx-auto px-6">
          <Link
            to="/trips"
            className="no-print inline-flex items-center gap-1.5 text-white/80 hover:text-white text-sm mb-4 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to My Trips
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200 mb-1">
                Trip Workspace · {trip.destinationName}
                {trip.country ? `, ${trip.country}` : ''}
              </p>
              <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight">
                {trip.title}
              </h1>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <span className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-full">
                {totalStops || trip.days} {(totalStops || trip.days) === 1 ? 'Day' : 'Days'}
              </span>
              <span className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-full">
                {trip.travelers || 1} {(trip.travelers || 1) === 1 ? 'Traveler' : 'Travelers'}
              </span>
              {trip.planStyle && (
                <span className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-full">
                  ✦ {trip.planStyle}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-8">
        {/* Save Feedback Banner */}
        {feedback && (
          <div
            role="status"
            className={`mb-6 px-4 py-3 rounded-xl text-sm font-medium border flex items-center justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-red-50 border-red-200 text-red-600'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-bold opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* Editable Trip Header */}
        <form
          onSubmit={handleSaveDetails}
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label htmlFor="workspace-title" className="block text-xs font-semibold text-[#6B7280] mb-1.5">
                Trip Title
              </label>
              <input
                id="workspace-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                required
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="workspace-date" className="block text-xs font-semibold text-[#6B7280] mb-1.5">
                Start Date
              </label>
              <input
                id="workspace-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-2">
              <span className="block text-xs font-semibold text-[#6B7280] mb-1.5">
                Travelers
              </span>
              <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-[#F8FAFC] px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setTravelers((t) => Math.max(1, t - 1))}
                  disabled={travelers <= 1 || isBusy}
                  aria-label="Decrease travelers"
                  className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-sm font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40"
                >
                  -
                </button>
                <span className="text-sm font-bold text-[#0F172A] tabular-nums">{travelers}</span>
                <button
                  type="button"
                  onClick={() => setTravelers((t) => Math.min(20, t + 1))}
                  disabled={travelers >= 20 || isBusy}
                  aria-label="Increase travelers"
                  className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-sm font-bold text-[#0F172A] hover:bg-gray-50 disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="workspace-budget" className="block text-xs font-semibold text-[#6B7280] mb-1.5">
                Budget
              </label>
              <select
                id="workspace-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                disabled={isBusy}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {BUDGET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-end">
              <button
                type="submit"
                disabled={isBusy}
                className="w-full md:w-auto whitespace-nowrap px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {savingHeader ? 'Saving...' : 'Save Details'}
              </button>
            </div>
          </div>
        </form>

        {/* Progress Bar */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">✅</span>
              <h2 className="text-sm font-bold text-[#0F172A]">Trip Checklist Progress</h2>
            </div>
            <span className="text-sm font-bold text-indigo-600">
              {visitedStops} of {totalStops} stops visited ({progressPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Weather Card */}
        <WeatherCard
          lat={trip.coordinates?.lat}
          lng={trip.coordinates?.lng}
          name={trip.destinationName}
        />

        {/* Day-by-Day Itinerary */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">🗺</span>
              <h2 className="text-xl font-bold text-[#0F172A]">
                Interactive Itinerary · {totalStops} {totalStops === 1 ? 'Stop' : 'Stops'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="no-print px-4 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-600 hover:bg-indigo-50 text-sm font-semibold transition-colors"
            >
              {showAddForm ? 'Close Form' : '+ Add Custom Stop'}
            </button>
          </div>

          {/* Expandable Add Custom Stop Form */}
          {showAddForm && (
            <form
              onSubmit={handleAddCustomStop}
              className="bg-white rounded-2xl shadow-sm border border-indigo-200 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#0F172A]">Add Custom Stop (Day {totalStops + 1})</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="custom-stop-name" className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Stop Name *
                  </label>
                  <input
                    id="custom-stop-name"
                    type="text"
                    required
                    value={newStop.name}
                    onChange={(e) => setNewStop((s) => ({ ...s, name: e.target.value }))}
                    placeholder="e.g. Local Street Food Tour"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label htmlFor="custom-stop-category" className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Category
                  </label>
                  <select
                    id="custom-stop-category"
                    value={newStop.category}
                    onChange={(e) => setNewStop((s) => ({ ...s, category: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {STOP_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="custom-stop-slot" className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Time Slot
                  </label>
                  <select
                    id="custom-stop-slot"
                    value={newStop.timeSlot}
                    onChange={(e) => setNewStop((s) => ({ ...s, timeSlot: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="custom-stop-desc" className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Description
                  </label>
                  <textarea
                    id="custom-stop-desc"
                    rows={2}
                    value={newStop.description}
                    onChange={(e) => setNewStop((s) => ({ ...s, description: e.target.value }))}
                    placeholder="What do you plan to see or do here?"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label htmlFor="custom-stop-notes" className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Personal Notes
                  </label>
                  <textarea
                    id="custom-stop-notes"
                    rows={2}
                    maxLength={1000}
                    value={newStop.notes}
                    onChange={(e) => setNewStop((s) => ({ ...s, notes: e.target.value }))}
                    placeholder="Reservation info, tickets, or reminders..."
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-[#0F172A] hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {savingItems ? 'Adding...' : 'Add Stop'}
                </button>
              </div>
            </form>
          )}

          {/* Stops list */}
          {items.length > 0 ? (
            items.map((item, idx) => (
              <StopCard
                key={`${item._id || idx}-${item.name}-${item.notes || ''}`}
                item={item}
                index={idx}
                total={items.length}
                prevItem={idx > 0 ? items[idx - 1] : null}
                destinationName={trip.destinationName}
                destinationCountry={trip.country}
                defaultCheckIn={trip.startDate || ''}
                defaultCheckOut={computeDefaultCheckOut(trip.startDate, items.length)}
                defaultGuests={trip.travelers || 1}
                busy={isBusy}
                isSwapping={swappingDay === item.dayIndex}
                onToggleVisited={handleToggleVisited}
                onTimeSlotChange={handleTimeSlotChange}
                onMove={handleMoveStop}
                onSwapAI={handleSwapAI}
                onRemove={handleRemoveStop}
                onSaveNote={handleSaveNote}
              />
            ))
          ) : (
            <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 shadow-sm">
              <p className="text-sm text-[#6B7280] mb-4">
                No stops in this itinerary yet. Add a custom stop to get started!
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
              >
                + Add Custom Stop
              </button>
            </div>
          )}
        </div>

        {/* Trip Cost Summary */}
        <TripCostSummary
          key={`${trip.budget}-${trip.items.length}`}
          budget={trip.budget}
          days={trip.items.length || trip.days}
          country={trip.country}
        />
      </div>
    </div>
  );
}
