import asyncHandler from '../middleware/asyncHandler.js';
import AppError from '../utils/AppError.js';
import Trip from '../models/Trip.model.js';
import * as geminiService from '../services/gemini.service.js';
import { normalizeCoordinates } from '../utils/coords.js';

function normalizeTripItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item, idx) => {
    const rawDay = Number(item?.dayIndex);
    const dayIndex = Number.isFinite(rawDay) && rawDay >= 1 ? Math.trunc(rawDay) : idx + 1;
    const normalized = {
      ...(item?._id ? { _id: item._id } : {}),
      dayIndex,
      name: typeof item?.name === 'string' ? item.name.trim() : '',
      category: typeof item?.category === 'string' && item.category.trim() ? item.category.trim() : 'Other',
      ...(item?.timeSlot ? { timeSlot: item.timeSlot } : {}),
      description: typeof item?.description === 'string' ? item.description.trim() : '',
      notes: typeof item?.notes === 'string' ? item.notes.trim() : '',
      visited: Boolean(item?.visited),
      restaurants: Array.isArray(item?.restaurants) ? item.restaurants : [],
      stays: Array.isArray(item?.stays)
        ? item.stays.map((stay) =>
            stay && typeof stay === 'object'
              ? {
                  ...stay,
                  ...(typeof stay.bookingUrl === 'string'
                    ? { bookingUrl: stay.bookingUrl.trim() }
                    : {}),
                }
              : stay
          )
        : [],
    };
    const coords = normalizeCoordinates(item?.coordinates);
    if (coords) {
      normalized.coordinates = coords;
    }
    return normalized;
  });
}

async function findOwnedTrip(tripId, userId) {
  const trip = await Trip.findById(tripId);
  if (!trip) {
    throw new AppError('Trip not found', 404);
  }
  if (String(trip.userId) !== String(userId)) {
    throw new AppError('Not authorized to access this trip', 403);
  }
  return trip;
}

// GET /api/trips
export const listTrips = asyncHandler(async (req, res) => {
  const trips = await Trip.find({ userId: req.user._id }).sort({ updatedAt: -1 });
  res.status(200).json({ status: 'success', data: trips });
});

// GET /api/trips/:id
export const getTrip = asyncHandler(async (req, res) => {
  const trip = await findOwnedTrip(req.params.id, req.user._id);
  res.status(200).json({ status: 'success', data: trip });
});

// POST /api/trips
export const createTrip = asyncHandler(async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const destinationName =
    typeof req.body.destinationName === 'string' ? req.body.destinationName.trim() : '';

  if (!title || !destinationName) {
    throw new AppError('title and destinationName are required', 400);
  }

  const coords = normalizeCoordinates(req.body.coordinates);
  const tripData = {
    userId: req.user._id,
    destinationId: req.body.destinationId || null,
    title,
    destinationName,
    country: typeof req.body.country === 'string' ? req.body.country.trim() : '',
    heroImage: typeof req.body.heroImage === 'string' ? req.body.heroImage : '',
    startDate: typeof req.body.startDate === 'string' ? req.body.startDate : '',
    ...(req.body.days !== undefined ? { days: req.body.days } : {}),
    ...(req.body.travelers !== undefined ? { travelers: req.body.travelers } : {}),
    ...(req.body.budget !== undefined ? { budget: req.body.budget } : {}),
    planStyle: typeof req.body.planStyle === 'string' ? req.body.planStyle : '',
    ...(coords ? { coordinates: coords } : {}),
    items: normalizeTripItems(req.body.items),
  };

  const trip = await Trip.create(tripData);
  res.status(201).json({ status: 'success', data: trip });
});

// PUT /api/trips/:id
export const updateTrip = asyncHandler(async (req, res) => {
  const trip = await findOwnedTrip(req.params.id, req.user._id);

  if (req.body.title !== undefined) {
    trip.title = typeof req.body.title === 'string' ? req.body.title.trim() : req.body.title;
  }
  if (req.body.startDate !== undefined) trip.startDate = req.body.startDate;
  if (req.body.days !== undefined) trip.days = req.body.days;
  if (req.body.travelers !== undefined) trip.travelers = req.body.travelers;
  if (req.body.budget !== undefined) trip.budget = req.body.budget;
  if (req.body.items !== undefined) {
    trip.items = normalizeTripItems(req.body.items);
  }

  await trip.save();
  res.status(200).json({ status: 'success', data: trip });
});

// DELETE /api/trips/:id
export const deleteTrip = asyncHandler(async (req, res) => {
  const trip = await findOwnedTrip(req.params.id, req.user._id);
  await trip.deleteOne();
  res.status(200).json({ status: 'success', message: 'Trip deleted' });
});

// POST /api/trips/:id/days/:dayIndex/swap
export const swapDay = asyncHandler(async (req, res) => {
  const trip = await findOwnedTrip(req.params.id, req.user._id);

  const dayIndex = Number(req.params.dayIndex);
  const item =
    Number.isInteger(dayIndex) && dayIndex >= 1
      ? trip.items.find((it) => it.dayIndex === dayIndex)
      : null;

  if (!item) {
    throw new AppError('Trip day item not found', 404);
  }

  const existingPlaceNames = trip.items.map((it) => it.name).filter(Boolean);

  let replacement;
  try {
    replacement = await geminiService.swapTripDay({
      destinationName: trip.destinationName,
      country: trip.country,
      budget: trip.budget,
      dayIndex,
      currentPlaceName: item.name,
      existingPlaceNames,
      planStyle: trip.planStyle,
    });
  } catch (err) {
    throw new AppError(err.message || 'Failed to swap trip day', 502);
  }

  item.name = replacement.name;
  item.category = replacement.category || 'Other';
  item.description = replacement.description || '';
  const replacementCoords = normalizeCoordinates(replacement.coordinates);
  if (replacementCoords) {
    item.coordinates = replacementCoords;
  }
  item.restaurants = Array.isArray(replacement.restaurants) ? replacement.restaurants : [];
  item.stays = Array.isArray(replacement.stays) ? replacement.stays : [];
  item.visited = false;

  await trip.save();
  res.status(200).json({ status: 'success', data: trip });
});
