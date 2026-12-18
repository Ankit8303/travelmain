import { redisGet, redisSet } from './redis.service.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const GEO_CACHE_TTL_SECONDS = 86400;
const FETCH_TIMEOUT_MS = 5000;

/**
 * Search worldwide places (cities, districts, towns, villages, regions, countries)
 * via OpenStreetMap Nominatim with Redis caching.
 * Returns [] silently on errors, timeouts, or in test mode unless ENABLE_GEO_FETCH_IN_TESTS is set.
 */
export async function searchGlobalPlaces(query) {
  if (!query || typeof query !== 'string') return [];
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  if (process.env.NODE_ENV === 'test' && !process.env.ENABLE_GEO_FETCH_IN_TESTS) {
    return [];
  }

  const cacheKey = `geo:search:${trimmed.toLowerCase()}`;
  const cached = await redisGet(cacheKey);
  if (Array.isArray(cached)) {
    return cached;
  }

  try {
    const url = `${NOMINATIM_URL}?q=${encodeURIComponent(trimmed)}&format=jsonv2&addressdetails=1&limit=6`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TravelAI/1.0',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const seenDisplayNames = new Set();
    const seenPlaceKeys = new Set();
    const results = [];

    for (const item of data) {
      const displayName = typeof item.display_name === 'string' ? item.display_name : '';
      const name =
        item.name ||
        item.address?.city ||
        item.address?.town ||
        item.address?.village ||
        item.address?.county ||
        item.address?.state_district ||
        item.address?.state ||
        (displayName ? displayName.split(',')[0].trim() : '');

      if (!name) continue;

      const country = item.address?.country || '';
      const state = item.address?.state || item.address?.region || '';
      const district = item.address?.state_district || item.address?.county || '';
      const type = item.addresstype || item.type || 'place';
      const lat = Number(item.lat);
      const lng = Number(item.lon);

      const displayKey = displayName.toLowerCase().trim();
      const placeKey = `${name}|${state}|${country}`.toLowerCase().trim();

      if ((displayKey && seenDisplayNames.has(displayKey)) || seenPlaceKeys.has(placeKey)) {
        continue;
      }

      if (displayKey) seenDisplayNames.add(displayKey);
      seenPlaceKeys.add(placeKey);

      results.push({
        name,
        country,
        state,
        district,
        type,
        displayName,
        lat,
        lng,
      });
    }

    await redisSet(cacheKey, results, GEO_CACHE_TTL_SECONDS);
    return results;
  } catch {
    return [];
  }
}
