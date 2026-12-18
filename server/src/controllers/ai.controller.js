import crypto from 'crypto';
import asyncHandler from '../middleware/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { getTopDestinations, getFullItinerary } from '../services/gemini.service.js';
import { redisGet, redisSet } from '../services/redis.service.js';
import { fetchDestinationImage } from '../services/image.service.js';
import { searchGlobalPlaces } from '../services/geo.service.js';
import Destination from '../models/Destination.model.js';
import { normalizeCoordinates } from '../utils/coords.js';

function toSlug(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function searchHash(payload) {
  return crypto
    .createHash('md5')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 16);
}

// GET /api/ai/places/search?q=...
export const searchPlaces = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) {
    return res.status(200).json({ status: 'success', data: [] });
  }
  const places = await searchGlobalPlaces(q);
  res.status(200).json({ status: 'success', data: places });
});

// POST /api/ai/recommend
// Phase 1: returns 3 style-variant cards for any worldwide destination/district/town
export const recommend = asyncHandler(async (req, res) => {
  const { location, budget, days, travelStyle, interests, placeContext: rawPlaceContext } = req.body;

  let placeContext =
    rawPlaceContext && typeof rawPlaceContext === 'object' && Object.keys(rawPlaceContext).length > 0
      ? rawPlaceContext
      : null;

  if (!placeContext) {
    try {
      const matches = await searchGlobalPlaces(location);
      if (Array.isArray(matches) && matches.length > 0) {
        placeContext = matches[0];
      }
    } catch {
      // Silently optional
    }
  }

  // v4 cache key — includes resolved placeContext displayName
  const hash = searchHash({
    location,
    placeDisplayName: placeContext?.displayName || '',
    budget,
    days,
    travelStyle,
    interests,
  });
  const searchCacheKey = `ai:search:v4:${hash}`;
  const cached = await redisGet(searchCacheKey);
  if (cached) {
    return res.status(200).json({ status: 'success', data: { destinations: cached, source: 'cache' } });
  }

  const resolvedCoordinates = normalizeCoordinates(placeContext);

  let destinations;
  try {
    const raw = await getTopDestinations({
      location,
      budget,
      days,
      travelStyle,
      interests,
      placeContext,
    });

    // Slug: "{destination}-{style}" or "{destination}"
    const withSlugs = raw.map((d) => ({
      ...d,
      slug: d.planStyle
        ? toSlug(`${d.destinationName}-${d.planStyle}`)
        : toSlug(`${d.destinationName}`),
    }));

    // Upsert lightweight DB entries so each card gets a real _id for wishlisting
    destinations = await Promise.all(
      withSlugs.map(async (d) => {
        const doc = await Destination.findOneAndUpdate(
          { slug: d.slug },
          {
            $setOnInsert: {
              name: d.destinationName,
              country: d.country,
              slug: d.slug,
              description: d.reason,
              bestTime: d.bestSeason,
              tags: d.tags || [],
              heroImage: '',
              aiGenerated: true,
              planStyle: d.planStyle || '',
              ...(resolvedCoordinates ? { coordinates: resolvedCoordinates } : {}),
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        return {
          ...d,
          _id: String(doc._id),
          heroImage: doc.heroImage || '',
          ...(doc.coordinates?.lat != null ? { coordinates: doc.coordinates } : {}),
        };
      })
    );
  } catch (err) {
    throw new AppError(err.message || 'AI recommendation failed. Please try again.', 502);
  }

  // Attach hero images in parallel and persist onto DB docs when missing
  destinations = await Promise.all(
    destinations.map(async (d) => {
      if (d.heroImage) return d;
      const heroImage = await fetchDestinationImage(d.destinationName, d.country);
      if (heroImage) {
        await Destination.updateOne(
          { _id: d._id, $or: [{ heroImage: '' }, { heroImage: { $exists: false } }] },
          { $set: { heroImage } }
        );
      }
      return { ...d, heroImage: heroImage || '' };
    })
  );

  // Cache search result (1d)
  await redisSet(searchCacheKey, destinations, 86400);

  res.status(200).json({ status: 'success', data: { destinations, source: 'ai' } });
});

// GET /api/ai/destination/:slug?budget=mid-range&days=5&name=...&style=...&lat=...&lng=...&country=...&state=...
// Phase 2 on demand: returns full itinerary for one destination
export const getDestinationBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const { budget = 'mid-range', days = 5, name, style, lat, lng, country, state } = req.query;
  if (!slug) throw new AppError('Slug is required', 400);

  // v5 cache key — includes budget + days with placeContext-aware generation
  const destCacheKey = `ai:dest:v5:${slug}:${budget}:${days}`;
  const cached = await redisGet(destCacheKey);
  if (cached) {
    return res.status(200).json({
      status: 'success',
      data: { destination: cached.destination, plans: cached.plans, source: 'cache' },
    });
  }

  // Resolve destination name from query param or slug
  const destinationName = name
    ? decodeURIComponent(name)
    : slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  const planStyle = style ? decodeURIComponent(style) : null;

  const queryCoords = normalizeCoordinates({ lat, lng });
  const decodedCountry = country ? decodeURIComponent(String(country)) : '';
  const decodedState = state ? decodeURIComponent(String(state)) : '';

  const placeContext =
    queryCoords || decodedCountry || decodedState
      ? {
          name: destinationName,
          ...(decodedCountry ? { country: decodedCountry } : {}),
          ...(decodedState ? { state: decodedState } : {}),
          ...(queryCoords ?? {}),
        }
      : null;

  // Always generate fresh itinerary from Gemini for this budget+days combo
  let itinerary;
  try {
    itinerary = await getFullItinerary(destinationName, budget, Number(days), planStyle, placeContext);
  } catch (err) {
    throw new AppError(err.message || 'Failed to generate itinerary.', 502);
  }

  const nameParts = destinationName.split(',');
  const destName = nameParts[0].trim();
  const destCountry = nameParts[1]?.trim() || decodedCountry || '';
  if (!destName || destName.toLowerCase() === 'undefined') {
    throw new AppError('Invalid destination name returned by AI', 502);
  }

  // Ensure MongoDB stub exists for wishlist _id — never store budget-specific travelPlans in DB
  let destination = await Destination.findOne({ slug, aiGenerated: true });
  if (!destination) {
    destination = await Destination.create({
      name: destName,
      country: destCountry,
      slug,
      description: itinerary.description,
      coordinates: itinerary.coordinates,
      travelPlans: [],
      aiGenerated: true,
      planStyle: planStyle || '',
      bestTime: '',
      heroImage: '',
      tags: [],
    });
  } else {
    // Update base info only — travelPlans stay empty in DB (budget-specific, cached in Redis only)
    destination = await Destination.findByIdAndUpdate(
      destination._id,
      { $set: { description: itinerary.description, coordinates: itinerary.coordinates } },
      { new: true }
    );
  }

  // Fetch hero image if missing on DB doc and persist it for wishlist cards
  let heroImage = destination.heroImage || '';
  if (!heroImage) {
    const fetched = await fetchDestinationImage(destName, destCountry);
    if (fetched) {
      heroImage = fetched;
      destination = await Destination.findByIdAndUpdate(
        destination._id,
        { $set: { heroImage } },
        { new: true }
      );
    }
  }
  const destinationObj = { ...destination.toObject(), heroImage };

  // Cache the full response (destination stub + generated plans) keyed by budget+days — 7d TTL
  await redisSet(destCacheKey, { destination: destinationObj, plans: itinerary.plans }, 604800);

  res.status(200).json({
    status: 'success',
    data: { destination: destinationObj, plans: itinerary.plans, source: 'ai' },
  });
});
