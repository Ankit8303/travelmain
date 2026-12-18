import { useEffect, useRef, useState } from 'react';
import { searchGlobalPlaces } from '../api/aiApi';

function extractPlaces(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.places)) return res.data.places;
  if (Array.isArray(res?.places)) return res.places;
  return [];
}

function formatSubtitle(place) {
  const parts = [place.district, place.state, place.country].filter(Boolean);
  const seen = new Set();
  const primaryLower = (place.name || '').trim().toLowerCase();
  return parts
    .filter((part) => {
      const key = String(part).trim().toLowerCase();
      if (!key || key === primaryLower || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

export default function PlaceAutocomplete({
  value = '',
  onChange,
  onSelect,
  onBlur,
  name = 'location',
  id,
  placeholder = 'Search any city, district, town, or village worldwide...',
  hasError = false,
  disabled = false,
}) {
  const containerRef = useRef(null);
  const skipNextLookupRef = useRef(false);
  const reqIdRef = useRef(0);

  const [suggestions, setSuggestions] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState('');

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced lookup (350ms)
  useEffect(() => {
    const trimmed = value.trim();
    if (skipNextLookupRef.current) {
      skipNextLookupRef.current = false;
      return;
    }

    if (trimmed.length < 2) {
      return;
    }

    const currentReqId = ++reqIdRef.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchGlobalPlaces(trimmed);
        if (currentReqId !== reqIdRef.current) return;
        const list = extractPlaces(res);
        setSuggestions(list);
        setSearchedQuery(trimmed);
        setIsOpen(true);
      } catch {
        if (currentReqId !== reqIdRef.current) return;
        setSuggestions([]);
        setSearchedQuery(trimmed);
      } finally {
        if (currentReqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [value]);

  const handleInputChange = (e) => {
    const text = e.target.value;
    if (text.trim().length < 2) {
      reqIdRef.current += 1;
      setSuggestions([]);
      setIsOpen(false);
      setLoading(false);
      setSearchedQuery('');
    }
    onChange?.(text);
  };

  const handleSelect = (place) => {
    skipNextLookupRef.current = true;
    setIsOpen(false);
    setSuggestions([]);
    onSelect?.(place);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const handleFocus = () => {
    if (suggestions.length > 0 && value.trim().length >= 2) {
      setIsOpen(true);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </span>

        <input
          id={id}
          type="text"
          name={name}
          value={value}
          disabled={disabled}
          autoComplete="off"
          onChange={handleInputChange}
          onFocus={handleFocus}
          onBlur={onBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full pl-10 pr-10 py-3 border rounded-xl text-sm text-[#111827] placeholder-gray-400 focus:outline-none focus:ring-1 transition ${
            hasError
              ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]'
              : 'border-gray-200 focus:border-[#4F46E5] focus:ring-[#4F46E5]'
          }`}
        />

        {loading && (
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-indigo-500">
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </span>
        )}
      </div>

      {isOpen && (suggestions.length > 0 || (searchedQuery && !loading)) && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-gray-100">
          {suggestions.length > 0 ? (
            suggestions.map((place, idx) => {
              const title = place.name || place.displayName || place.label || '';
              const subtitle = formatSubtitle(place);
              const badge = place.type || 'place';

              return (
                <button
                  key={`${title}-${place.lat ?? idx}-${place.lng ?? idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(place)}
                  className="w-full text-left px-4 py-2.5 hover:bg-indigo-50/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">{title}</p>
                    {subtitle && (
                      <p className="text-xs text-gray-500 truncate mt-0.5">{subtitle}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] font-medium capitalize bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    {badge}
                  </span>
                </button>
              );
            })
          ) : (
            <div className="px-4 py-3 text-xs text-gray-500">
              No exact autocomplete matches — you can still search &ldquo;{searchedQuery}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
