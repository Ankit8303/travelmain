import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { getDestinations } from '../store/slices/destinationSlice';
import { searchGlobalPlaces } from '../api/aiApi';
import DestinationSlider from '../components/DestinationSlider';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const REGIONS = ['All', 'India', 'Worldwide'];

const TAGS = [
  'All', 'Beach', 'Culture', 'Adventure', 'History',
  'Nature', 'Spiritual', 'Food', 'City',
];

function extractPlaces(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.places)) return res.data.places;
  if (Array.isArray(res?.places)) return res.places;
  return [];
}

function buildAISearchUrl(place) {
  const parts = [place.name, place.state, place.country].filter(Boolean);
  const seen = new Set();
  const label = parts
    .filter((p) => {
      const k = String(p).trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join(', ') || place.name || '';

  const params = new URLSearchParams({ location: label });
  if (place.lat !== undefined && place.lat !== null && Number.isFinite(Number(place.lat))) {
    params.set('lat', String(place.lat));
  }
  if (place.lng !== undefined && place.lng !== null && Number.isFinite(Number(place.lng))) {
    params.set('lng', String(place.lng));
  }
  if (place.country) params.set('country', place.country);
  if (place.state) params.set('state', place.state);

  return `/ai-search?${params.toString()}`;
}

function formatPlaceSubtitle(place) {
  const parts = [place.district, place.state, place.country].filter(Boolean);
  const primary = (place.name || '').trim().toLowerCase();
  const seen = new Set();
  return parts
    .filter((p) => {
      const key = String(p).trim().toLowerCase();
      if (!key || key === primary || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

/**
 * Checks if `month` falls within a destination's bestTime string.
 * Handles:
 *   - Single: "April"
 *   - Range: "April to October"
 *   - Wrap-around: "November to February"
 *   - Multiple: "March to May, October to November"
 */
function isMonthInBestTime(bestTime, month) {
  if (!bestTime) return false;
  const targetIdx = MONTHS.findIndex(
    (m) => m.toLowerCase() === month.toLowerCase()
  );
  if (targetIdx === -1) return false;

  const ranges = bestTime.split(',').map((r) => r.trim());

  for (const range of ranges) {
    const parts = range.split(/\s+to\s+/i).map((p) => p.trim());

    if (parts.length === 1) {
      const idx = MONTHS.findIndex(
        (m) => m.toLowerCase() === parts[0].toLowerCase()
      );
      if (idx === targetIdx) return true;
    } else if (parts.length === 2) {
      const startIdx = MONTHS.findIndex(
        (m) => m.toLowerCase() === parts[0].toLowerCase()
      );
      const endIdx = MONTHS.findIndex(
        (m) => m.toLowerCase() === parts[1].toLowerCase()
      );
      if (startIdx === -1 || endIdx === -1) continue;

      if (startIdx <= endIdx) {
        if (targetIdx >= startIdx && targetIdx <= endIdx) return true;
      } else {
        if (targetIdx >= startIdx || targetIdx <= endIdx) return true;
      }
    }
  }
  return false;
}

function SkeletonSlider() {
  return (
    <section className="mb-14">
      <div className="h-7 w-64 bg-gray-200 rounded-lg animate-pulse mb-6" />
      <div className="flex gap-6 overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="shrink-0 w-[296px] bg-white rounded-2xl overflow-hidden shadow-sm animate-pulse">
            <div className="h-48 bg-gray-200" />
            <div className="p-4 space-y-3">
              <div className="h-4 bg-gray-200 rounded w-3/4" />
              <div className="h-3 bg-gray-100 rounded w-1/3" />
              <div className="h-3 bg-gray-100 rounded w-full" />
              <div className="h-3 bg-gray-100 rounded w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const dispatch = useDispatch();
  const { list, loading, error } = useSelector((state) => state.destinations);

  const [activeMonth, setActiveMonth] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRegion, setActiveRegion] = useState('All');
  const [activeTag, setActiveTag] = useState('All');

  const [globalPlaces, setGlobalPlaces] = useState([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    dispatch(getDestinations());
  }, [dispatch]);

  // Debounced worldwide place lookup when user types >= 2 chars
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const currentReqId = ++reqIdRef.current;
    const timer = setTimeout(async () => {
      setGlobalLoading(true);
      try {
        const res = await searchGlobalPlaces(trimmed);
        if (currentReqId !== reqIdRef.current) return;
        setGlobalPlaces(extractPlaces(res));
      } catch {
        if (currentReqId !== reqIdRef.current) return;
        setGlobalPlaces([]);
      } finally {
        if (currentReqId === reqIdRef.current) {
          setGlobalLoading(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchChange = (e) => {
    const next = e.target.value;
    setSearchQuery(next);
    if (next.trim().length < 2) {
      reqIdRef.current += 1;
      setGlobalPlaces([]);
      setGlobalLoading(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    activeRegion !== 'All' ||
    activeTag !== 'All' ||
    activeMonth !== null;

  const clearFilters = () => {
    reqIdRef.current += 1;
    setSearchQuery('');
    setActiveRegion('All');
    setActiveTag('All');
    setActiveMonth(null);
    setGlobalPlaces([]);
    setGlobalLoading(false);
  };

  // Split by country
  const india = useMemo(() => list.filter((d) => d.country === 'India'), [list]);
  const worldwide = useMemo(() => list.filter((d) => d.country !== 'India'), [list]);

  // Filter helper
  const filterDestinations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tagLower = activeTag === 'All' ? '' : activeTag.toLowerCase();

    return (items) =>
      items.filter((d) => {
        if (activeMonth && !isMonthInBestTime(d.bestTime, activeMonth)) return false;
        if (tagLower && !d.tags?.some((t) => String(t).toLowerCase().includes(tagLower))) {
          return false;
        }
        if (q) {
          const haystacks = [d.name, d.country, d.description, ...(d.tags || [])];
          const matched = haystacks.some((val) => String(val || '').toLowerCase().includes(q));
          if (!matched) return false;
        }
        return true;
      });
  }, [activeMonth, activeTag, searchQuery]);

  const filteredIndia = useMemo(
    () => (activeRegion === 'Worldwide' ? [] : filterDestinations(india)),
    [activeRegion, filterDestinations, india]
  );

  const filteredWorldwide = useMemo(
    () => (activeRegion === 'India' ? [] : filterDestinations(worldwide)),
    [activeRegion, filterDestinations, worldwide]
  );

  const toggleMonth = (month) => setActiveMonth((prev) => (prev === month ? null : month));

  const trimmedQuery = searchQuery.trim();
  const showGlobalStrip = trimmedQuery.length >= 2;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative h-[80vh] flex items-center justify-center overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=1600&auto=format&fit=crop&q=80"
          alt="Travel hero"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/50 via-[#0F172A]/30 to-[#0F172A]/60" />
        <div className="relative z-10 text-center px-6 max-w-3xl mx-auto">
          <h1 className="text-5xl md:text-6xl font-bold text-white leading-tight mb-4">
            Discover Your Next
            <span className="text-[#06B6D4]"> Adventure</span>
          </h1>
          <p className="text-lg text-white/80 mb-8">
            AI-powered travel recommendations tailored just for you. Explore destinations, find hidden gems, and plan your perfect trip.
          </p>
          <Link
            to="/ai-search"
            className="inline-flex items-center gap-2 bg-[#4F46E5] hover:bg-indigo-700 text-white font-semibold px-8 py-3.5 rounded-xl transition-colors text-base shadow-lg shadow-indigo-500/25"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            Plan with AI
          </Link>
        </div>
      </section>

      {/* ── Search, Region, Tag & Month Filter Bar ─────────────────── */}
      <div className="sticky top-[72px] z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-[1200px] mx-auto px-6 py-3 space-y-2.5">
          {/* Row 1: Global search input + Region pills + Clear */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
                </svg>
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search any destination, district, or place worldwide..."
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm text-[#111827] placeholder-gray-400 focus:outline-none focus:border-[#4F46E5] focus:ring-1 focus:ring-[#4F46E5] transition"
              />
            </div>

            {/* Region pills */}
            <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
              {REGIONS.map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setActiveRegion(region)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeRegion === region
                      ? 'bg-white text-[#4F46E5] shadow-sm'
                      : 'text-gray-600 hover:text-[#0F172A]'
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="shrink-0 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-xl transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>

          {/* Row 2: Tag filter pills */}
          <div className="flex items-center gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            <span className="shrink-0 text-xs text-gray-500 font-medium">Tags:</span>
            {TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  activeTag === tag
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:text-indigo-600'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Row 3: Month filter */}
          <div className="flex items-center gap-3">
            <div className="shrink-0 flex items-center gap-1.5 text-sm text-gray-500 font-medium">
              <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Filter by Month:
            </div>

            <div className="flex items-center gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
              {MONTHS.map((month) => (
                <button
                  key={month}
                  onClick={() => toggleMonth(month)}
                  className={`shrink-0 px-4 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    activeMonth === month
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:text-indigo-600'
                  }`}
                >
                  {month}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────── */}
      <div className="max-w-[1200px] mx-auto px-6 py-12">

        {/* Worldwide search fallback strip */}
        {showGlobalStrip && (
          <section className="mb-12 bg-gradient-to-br from-indigo-50 via-white to-cyan-50 border border-indigo-100 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Explore Anywhere in the World
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Global cities, districts, and towns matching &ldquo;{trimmedQuery}&rdquo;
                </p>
              </div>
              <Link
                to={`/ai-search?location=${encodeURIComponent(trimmedQuery)}`}
                className="text-xs font-semibold text-[#4F46E5] hover:text-indigo-700"
              >
                Plan &ldquo;{trimmedQuery}&rdquo; with AI →
              </Link>
            </div>

            {globalLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="bg-white rounded-xl p-4 border border-gray-100 animate-pulse space-y-2">
                    <div className="h-4 bg-gray-200 rounded w-1/2" />
                    <div className="h-3 bg-gray-100 rounded w-3/4" />
                    <div className="h-7 bg-indigo-50 rounded-lg w-28" />
                  </div>
                ))}
              </div>
            ) : globalPlaces.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {globalPlaces.map((place, idx) => {
                  const subtitle = formatPlaceSubtitle(place);
                  return (
                    <div
                      key={`${place.name}-${place.lat ?? idx}-${place.lng ?? idx}`}
                      className="bg-white rounded-xl p-4 border border-gray-100 shadow-xs flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#0F172A] truncate">
                            {place.name}
                          </h3>
                          {subtitle && (
                            <p className="text-xs text-gray-500 truncate mt-0.5">{subtitle}</p>
                          )}
                        </div>
                        {place.type && (
                          <span className="shrink-0 text-[11px] font-medium capitalize bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                            {place.type}
                          </span>
                        )}
                      </div>
                      <Link
                        to={buildAISearchUrl(place)}
                        className="inline-flex items-center justify-center gap-1 bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors w-fit"
                      >
                        Plan with AI →
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white/80 rounded-xl p-4 border border-indigo-100 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600">
                  Couldn&apos;t find an exact place match, but our AI can still build an itinerary for &ldquo;{trimmedQuery}&rdquo;.
                </p>
                <Link
                  to={`/ai-search?location=${encodeURIComponent(trimmedQuery)}`}
                  className="inline-flex items-center gap-1 bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
                >
                  Plan with AI →
                </Link>
              </div>
            )}
          </section>
        )}

        {error && (
          <div className="text-center py-16">
            <p className="text-red-500 font-medium">{error}</p>
          </div>
        )}

        {loading && (
          <>
            <SkeletonSlider />
            <SkeletonSlider />
          </>
        )}

        {!loading && !error && (
          <>
            <DestinationSlider
              title="Top Destinations in India"
              destinations={filteredIndia}
            />
            <DestinationSlider
              title="Top Destinations Worldwide"
              destinations={filteredWorldwide}
            />

            {/* Empty state when curated destinations yield nothing */}
            {filteredIndia.length === 0 && filteredWorldwide.length === 0 && (
              <div className="text-center py-16">
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center">
                  <svg className="w-7 h-7 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-[#0F172A] mb-1">
                  No curated destinations match your filters
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Try adjusting your search, region, tag, or month filters — or plan anywhere worldwide with AI.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2 rounded-xl transition-colors"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
