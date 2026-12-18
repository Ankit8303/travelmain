/**
 * Normalizes a coordinates-like object into `{ lat, lng }` when both values
 * are valid finite numbers, or returns `undefined` otherwise.
 */
export function normalizeCoordinates(coords) {
  if (!coords || typeof coords !== 'object') return undefined;
  const { lat: rawLat, lng: rawLng } = coords;
  if (
    rawLat == null ||
    rawLng == null ||
    typeof rawLat === 'boolean' ||
    typeof rawLng === 'boolean' ||
    (typeof rawLat === 'string' && rawLat.trim() === '') ||
    (typeof rawLng === 'string' && rawLng.trim() === '')
  ) {
    return undefined;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return undefined;
}
