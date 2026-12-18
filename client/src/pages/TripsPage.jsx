import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { apiDeleteTrip, apiFetchTrips } from '../api/tripsApi';

const BUDGET_BADGE = {
  budget: { label: 'Budget', className: 'bg-green-100 text-green-700' },
  'mid-range': { label: 'Mid-Range', className: 'bg-amber-100 text-amber-700' },
  luxury: { label: 'Luxury', className: 'bg-purple-100 text-purple-700' },
};

function formatDate(dateStr) {
  if (!dateStr) return null;
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function TripCard({ trip, onDelete, deletingId, confirmDeleteId, setConfirmDeleteId }) {
  const items = Array.isArray(trip.items) ? trip.items : [];
  const totalStops = items.length;
  const visitedStops = items.filter((item) => item.visited).length;
  const progressPct = totalStops > 0 ? Math.round((visitedStops / totalStops) * 100) : 0;
  const dayCount = totalStops || trip.days || 0;
  const budgetMeta = BUDGET_BADGE[trip.budget] || BUDGET_BADGE['mid-range'];
  const formattedStart = formatDate(trip.startDate);
  const isConfirming = confirmDeleteId === trip._id;
  const isDeleting = deletingId === trip._id;

  return (
    <div className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 border border-gray-100 flex flex-col">
      {/* Cover image or gradient fallback */}
      <div className="relative h-44 overflow-hidden bg-gradient-to-br from-[#4F46E5] via-[#7C3AED] to-[#06B6D4]">
        {trip.heroImage && (
          <img
            src={trip.heroImage}
            alt={trip.destinationName || trip.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/60 via-transparent to-transparent" />
        <span
          className={`absolute top-3 left-3 text-xs font-bold px-2.5 py-1 rounded-full ${budgetMeta.className}`}
        >
          {budgetMeta.label}
        </span>
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <p className="text-xs font-medium text-white/90 truncate">
            {trip.destinationName}
            {trip.country ? `, ${trip.country}` : ''}
          </p>
        </div>
      </div>

      {/* Card body */}
      <div className="p-5 flex-1 flex flex-col">
        <h2 className="text-base font-bold text-[#0F172A] line-clamp-1 mb-2">{trip.title}</h2>

        {/* Metadata pills */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280] mb-4">
          {formattedStart && (
            <span className="inline-flex items-center gap-1">
              <span>🗓</span>
              {formattedStart}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span>📍</span>
            {dayCount} {dayCount === 1 ? 'day' : 'days'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span>👥</span>
            {trip.travelers || 1} {(trip.travelers || 1) === 1 ? 'traveler' : 'travelers'}
          </span>
        </div>

        {/* Visited progress */}
        <div className="mb-4 mt-auto">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-[#6B7280]">Progress</span>
            <span className="font-semibold text-[#0F172A]">
              {visitedStops}/{totalStops} stops visited
            </span>
          </div>
          <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
          <Link
            to={`/trips/${trip._id}`}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
          >
            Open Workspace →
          </Link>

          {isConfirming ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDelete(trip._id)}
                disabled={isDeleting}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {isDeleting ? 'Deleting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                disabled={isDeleting}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(trip._id)}
              className="text-xs font-semibold text-gray-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors"
              title="Delete trip"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TripsPage() {
  const { user } = useSelector((state) => state.auth);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiFetchTrips()
      .then((res) => {
        if (cancelled) return;
        setTrips(Array.isArray(res?.data) ? res.data : []);
        setError('');
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || 'Failed to load your trips.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDelete = async (tripId) => {
    setDeletingId(tripId);
    setError('');
    try {
      await apiDeleteTrip(tripId);
      setTrips((prev) => prev.filter((t) => t._id !== tripId));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete trip.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-6 py-10">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-[#0F172A]">My Trips</h1>
            <p className="text-[#6B7280] mt-1">
              {user?.name ? `${user.name}'s` : 'Your'} interactive travel workspaces
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/ai-search"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
            >
              + Plan with AI
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-6 py-10">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 rounded-xl px-4 py-3 mb-6 text-sm">
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 animate-pulse">
                <div className="h-44 bg-gray-200" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-100 rounded w-1/2" />
                  <div className="h-2 bg-gray-100 rounded w-full" />
                  <div className="h-4 bg-gray-100 rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && trips.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-2xl border border-gray-100 shadow-sm px-6">
            <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mb-5 text-3xl">
              🧳
            </div>
            <h2 className="text-xl font-bold text-[#0F172A] mb-2">No saved trips yet</h2>
            <p className="text-[#6B7280] mb-6 max-w-md text-sm">
              Explore a destination or generate a custom itinerary with AI, then click &ldquo;Save to My Trips&rdquo; to start customizing your trip.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/"
                className="bg-[#4F46E5] hover:bg-indigo-700 text-white font-semibold px-6 py-3 rounded-xl text-sm transition-colors"
              >
                Browse Destinations
              </Link>
              <Link
                to="/ai-search"
                className="border border-indigo-600 text-indigo-600 hover:bg-indigo-50 font-semibold px-6 py-3 rounded-xl text-sm transition-colors"
              >
                Try AI Planner
              </Link>
            </div>
          </div>
        )}

        {/* Trips grid */}
        {!loading && trips.length > 0 && (
          <>
            <p className="text-sm text-[#6B7280] mb-6">
              {trips.length} saved trip{trips.length !== 1 ? 's' : ''}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {trips.map((trip) => (
                <TripCard
                  key={trip._id}
                  trip={trip}
                  onDelete={handleDelete}
                  deletingId={deletingId}
                  confirmDeleteId={confirmDeleteId}
                  setConfirmDeleteId={setConfirmDeleteId}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
