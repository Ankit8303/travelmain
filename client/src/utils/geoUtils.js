/**
 * Checks whether a `{ lat, lng }` object holds valid finite coordinates.
 * Treats `(0, 0)` as invalid since it is commonly used as an unset sentinel.
 */
export function isValidCoords(point) {
  if (!point || point.lat === null || point.lat === undefined || point.lng === null || point.lng === undefined) {
    return false;
  }
  if (point.lat === '' || point.lng === '') return false;
  const lat = Number(point.lat);
  const lng = Number(point.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/**
 * Computes great-circle distance in kilometres between two `{ lat, lng }` points.
 * Returns `null` if either coordinate is missing or invalid.
 */
export function haversineKm(a, b) {
  if (!isValidCoords(a) || !isValidCoords(b)) return null;

  const lat1 = Number(a.lat);
  const lng1 = Number(a.lng);
  const lat2 = Number(b.lat);
  const lng2 = Number(b.lng);

  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinDLng * sinDLng;

  const km = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(km * 10) / 10;
}

/**
 * Estimates drive time from distance in km using ~40 km/h average road speed.
 * Returns strings like `'15 min'` or `'1h 20m'`, or `null` if invalid.
 */
export function estimateDriveTime(km) {
  if (km === null || km === undefined || !Number.isFinite(Number(km)) || Number(km) < 0) {
    return null;
  }
  const totalMinutes = Math.max(5, Math.round((Number(km) / 40) * 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatMapParam(pointOrQuery) {
  if (isValidCoords(pointOrQuery)) {
    return `${Number(pointOrQuery.lat)},${Number(pointOrQuery.lng)}`;
  }
  return encodeURIComponent(String(pointOrQuery || '').trim());
}

/**
 * Builds a Google Maps place search URL, preferring valid `{ lat, lng }` coords.
 */
export function googleMapsPlaceUrl(query, coords) {
  const q = isValidCoords(coords)
    ? `${Number(coords.lat)},${Number(coords.lng)}`
    : encodeURIComponent(String(query || '').trim());
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/**
 * Builds a Google Maps directions URL between an optional `origin` and `dest`.
 * Each argument may be a `{ lat, lng }` object or a query string.
 */
export function googleMapsDirectionsUrl(origin, dest) {
  const destinationParam = formatMapParam(dest);
  if (origin && (isValidCoords(origin) || String(origin).trim())) {
    const originParam = formatMapParam(origin);
    return `https://www.google.com/maps/dir/?api=1&origin=${originParam}&destination=${destinationParam}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${destinationParam}`;
}

/**
 * Sanitizes a URL string, allowing only `http:` and `https:` protocols.
 */
export function sanitizeHttpUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function normalizeDateParam(value) {
  const str = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
  const parsed = Date.parse(`${str}T00:00:00Z`);
  return Number.isNaN(parsed) ? '' : str;
}

/**
 * Builds booking & price-comparison platform entries for a stay.
 */
export function buildBookingPlatforms({
  stayName,
  placeName = '',
  country = '',
  checkIn = '',
  checkOut = '',
  guests = 1,
  directUrl = '',
}) {
  const safeStay = String(stayName || '').trim();
  const safePlace = String(placeName || '').trim();
  const safeCountry = String(country || '').trim();
  const query = `${safeStay} ${safePlace} ${safeCountry}`.replace(/\s+/g, ' ').trim();

  const validCheckIn = normalizeDateParam(checkIn);
  const validCheckOut = normalizeDateParam(checkOut);
  const safeGuests = Math.min(10, Math.max(1, Number(guests) || 1));
  const safeDirectUrl = sanitizeHttpUrl(directUrl);

  const googleHotelsUrl =
    `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}` +
    (validCheckIn ? `&checkin=${encodeURIComponent(validCheckIn)}` : '') +
    (validCheckOut ? `&checkout=${encodeURIComponent(validCheckOut)}` : '') +
    `&adults=${safeGuests}`;

  const bookingUrl =
    `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(query)}` +
    (validCheckIn ? `&checkin=${encodeURIComponent(validCheckIn)}` : '') +
    (validCheckOut ? `&checkout=${encodeURIComponent(validCheckOut)}` : '') +
    `&group_adults=${safeGuests}`;

  const agodaUrl =
    `https://www.agoda.com/search?text=${encodeURIComponent(query)}` +
    (validCheckIn ? `&checkIn=${encodeURIComponent(validCheckIn)}` : '') +
    (validCheckOut ? `&checkOut=${encodeURIComponent(validCheckOut)}` : '') +
    `&adults=${safeGuests}`;

  const oyoLocation = `${safeStay} ${safePlace}`.replace(/\s+/g, ' ').trim() || query;
  const oyoUrl = `https://www.oyorooms.com/search/?location=${encodeURIComponent(oyoLocation)}`;

  const mmtQuery = `${safeStay} ${safePlace} site:makemytrip.com`.replace(/\s+/g, ' ').trim();
  const makeMyTripUrl = `https://www.google.com/search?q=${encodeURIComponent(mmtQuery)}`;

  const airbnbLocation = safePlace || safeStay || 'stays';
  const airbnbUrl =
    `https://www.airbnb.com/s/${encodeURIComponent(airbnbLocation)}/homes?query=${encodeURIComponent(query)}` +
    (validCheckIn ? `&checkin=${encodeURIComponent(validCheckIn)}` : '') +
    (validCheckOut ? `&checkout=${encodeURIComponent(validCheckOut)}` : '') +
    `&adults=${safeGuests}`;

  const platforms = [
    {
      id: 'google-hotels',
      name: 'Google Hotels',
      badge: 'Compare Prices',
      description: 'Checks Booking.com, OYO, MakeMyTrip, Agoda & more',
      url: googleHotelsUrl,
      primary: true,
    },
    {
      id: 'booking',
      name: 'Booking.com',
      badge: 'Hotels & Stays',
      description: 'Verified guest reviews & flexible cancellation',
      url: bookingUrl,
      primary: false,
    },
    {
      id: 'oyo',
      name: 'OYO',
      badge: 'Budget Stays',
      description: 'Search OYO properties & value rooms nearby',
      url: oyoUrl,
      primary: false,
    },
    {
      id: 'makemytrip',
      name: 'MakeMyTrip',
      badge: 'India & Global',
      description: 'Open this property directly on MakeMyTrip',
      url: makeMyTripUrl,
      primary: false,
    },
    {
      id: 'agoda',
      name: 'Agoda',
      badge: 'Member Deals',
      description: 'Compare Agoda rates & last-minute hotel offers',
      url: agodaUrl,
      primary: false,
    },
    {
      id: 'airbnb',
      name: 'Airbnb',
      badge: 'Homes & Villas',
      description: 'Browse nearby apartments, villas & boutique stays',
      url: airbnbUrl,
      primary: false,
    },
  ];

  if (safeDirectUrl) {
    platforms.unshift({
      id: 'direct',
      name: 'Direct Property / Official Booking',
      badge: 'Official Link',
      description: 'Open the curated direct booking page for this stay',
      url: safeDirectUrl,
      primary: false,
    });
  }

  return platforms;
}
