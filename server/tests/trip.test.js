import { jest, describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const mockSwapTripDay = jest.fn();
const mockGetTopDestinations = jest.fn();
const mockGetFullItinerary = jest.fn();

jest.unstable_mockModule('../src/services/gemini.service.js', () => ({
  swapTripDay: mockSwapTripDay,
  getTopDestinations: mockGetTopDestinations,
  getFullItinerary: mockGetFullItinerary,
}));

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.model.js');
const { default: Trip } = await import('../src/models/Trip.model.js');

const testId = Date.now();
const ownerEmail = `trip_owner_${testId}@test.com`;
const otherEmail = `trip_other_${testId}@test.com`;
const testPassword = 'Test@12345';

const toCookieHeader = (cookies) =>
  Array.isArray(cookies) ? cookies.map((c) => c.split(';')[0]).join('; ') : '';

let ownerCookie = '';
let otherCookie = '';
let ownerId = null;
let otherId = null;
let createdTripId = null;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const ownerRes = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Trip Owner', email: ownerEmail, password: testPassword });
  ownerId = ownerRes.body.user._id;
  ownerCookie = toCookieHeader(ownerRes.headers['set-cookie']);

  const otherRes = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Other User', email: otherEmail, password: testPassword });
  otherId = otherRes.body.user._id;
  otherCookie = toCookieHeader(otherRes.headers['set-cookie']);
});

afterAll(async () => {
  const userIds = [ownerId, otherId].filter(Boolean);
  if (userIds.length > 0) {
    await Trip.deleteMany({ userId: { $in: userIds } });
  }
  await User.deleteMany({ email: { $in: [ownerEmail, otherEmail] } });
  await mongoose.connection.close();
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Trips API (/api/trips)', () => {
  test('returns 401 when unauthenticated across all trip routes', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();

    const [listRes, createRes, getRes, updateRes, delRes, swapRes] = await Promise.all([
      request(app).get('/api/trips'),
      request(app).post('/api/trips').send({ title: 'No Auth', destinationName: 'Kyoto' }),
      request(app).get(`/api/trips/${fakeId}`),
      request(app).put(`/api/trips/${fakeId}`).send({ title: 'Updated' }),
      request(app).delete(`/api/trips/${fakeId}`),
      request(app).post(`/api/trips/${fakeId}/days/1/swap`),
    ]);

    expect(listRes.statusCode).toBe(401);
    expect(createRes.statusCode).toBe(401);
    expect(getRes.statusCode).toBe(401);
    expect(updateRes.statusCode).toBe(401);
    expect(delRes.statusCode).toBe(401);
    expect(swapRes.statusCode).toBe(401);
  });

  test('POST /api/trips returns 400 when title is missing', async () => {
    const res = await request(app)
      .post('/api/trips')
      .set('Cookie', ownerCookie)
      .send({ destinationName: 'Kyoto' });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/title and destinationName are required/i);
  });

  test('POST /api/trips returns 201 and creates trip with normalized items', async () => {
    const res = await request(app)
      .post('/api/trips')
      .set('Cookie', ownerCookie)
      .send({
        title: 'Autumn in Kyoto',
        destinationName: 'Kyoto',
        country: 'Japan',
        days: 3,
        travelers: 2,
        budget: 'mid-range',
        planStyle: 'Cultural Immersion',
        coordinates: { lat: 35.0116, lng: 135.7681 },
        items: [
          {
            dayIndex: 1,
            name: 'Fushimi Inari Shrine',
            category: 'Temple',
            timeSlot: 'Morning',
            description: 'Walk through iconic vermilion torii gates.',
            notes: 'Arrive before 7am',
            visited: true,
            coordinates: { lat: 34.9671, lng: 135.7727 },
            restaurants: [
              { name: 'Kendonya', cuisine: 'Japanese', priceLevel: 'mid-range', rating: 4.6 },
            ],
            stays: [
              { name: 'Sakura Terrace', type: 'Hotel', priceLevel: 'mid-range', rating: 4.5, priceRange: '$95/night' },
            ],
          },
          {
            dayIndex: 2,
            name: 'Arashiyama Bamboo Grove',
            category: 'Nature',
            timeSlot: 'Afternoon',
            description: 'Stroll beneath towering bamboo stalks.',
            coordinates: { lat: 35.0168, lng: 135.6713 },
          },
        ],
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data.title).toBe('Autumn in Kyoto');
    expect(String(res.body.data.userId)).toBe(String(ownerId));
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0]._id).toBeDefined();
    expect(res.body.data.items[0].dayIndex).toBe(1);
    expect(res.body.data.items[1].dayIndex).toBe(2);

    createdTripId = res.body.data._id;
  });

  test('GET /api/trips lists trips owned by the authenticated user', async () => {
    const res = await request(app)
      .get('/api/trips')
      .set('Cookie', ownerCookie);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((t) => String(t._id) === String(createdTripId))).toBe(true);

    const otherRes = await request(app)
      .get('/api/trips')
      .set('Cookie', otherCookie);

    expect(otherRes.statusCode).toBe(200);
    expect(otherRes.body.data).toHaveLength(0);
  });

  test('GET /api/trips/:id returns 200 for owner and 403 for another user', async () => {
    const ownerRes = await request(app)
      .get(`/api/trips/${createdTripId}`)
      .set('Cookie', ownerCookie);

    expect(ownerRes.statusCode).toBe(200);
    expect(ownerRes.body.status).toBe('success');
    expect(String(ownerRes.body.data._id)).toBe(String(createdTripId));

    const otherRes = await request(app)
      .get(`/api/trips/${createdTripId}`)
      .set('Cookie', otherCookie);

    expect(otherRes.statusCode).toBe(403);
  });

  test('PUT /api/trips/:id updates title, travelers, notes, visited, and reorders items', async () => {
    const currentRes = await request(app)
      .get(`/api/trips/${createdTripId}`)
      .set('Cookie', ownerCookie);

    const existingItems = currentRes.body.data.items;
    const reorderedItems = [
      { ...existingItems[1], dayIndex: 1, notes: 'Rent a bicycle', visited: true },
      { ...existingItems[0], dayIndex: 2, notes: 'Keep morning slot', visited: false },
    ];

    const res = await request(app)
      .put(`/api/trips/${createdTripId}`)
      .set('Cookie', ownerCookie)
      .send({
        title: 'Autumn in Kyoto Updated',
        travelers: 4,
        items: reorderedItems,
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.title).toBe('Autumn in Kyoto Updated');
    expect(res.body.data.travelers).toBe(4);
    expect(res.body.data.items[0].name).toBe('Arashiyama Bamboo Grove');
    expect(res.body.data.items[0].dayIndex).toBe(1);
    expect(res.body.data.items[0].notes).toBe('Rent a bicycle');
    expect(res.body.data.items[0].visited).toBe(true);
    expect(res.body.data.items[1].name).toBe('Fushimi Inari Shrine');
    expect(res.body.data.items[1].dayIndex).toBe(2);
  });

  test('POST /api/trips/:id/days/:dayIndex/swap replaces day stop with mocked swapTripDay and preserves timeSlot/notes', async () => {
    mockSwapTripDay.mockResolvedValueOnce({
      dayIndex: 1,
      name: 'Kiyomizu-dera Temple',
      category: 'Temple',
      description: 'Historic wooden stage temple overlooking Kyoto city. Known for autumn foliage.',
      coordinates: { lat: 34.9949, lng: 135.785 },
      restaurants: [
        { name: 'Okutan Kiyomizu', cuisine: 'Tofu Kaiseki', priceLevel: 'mid-range', rating: 4.5 },
      ],
      stays: [
        { name: 'Higashiyama Ryokan', type: 'Boutique', priceLevel: 'mid-range', rating: 4.7, priceRange: '$110/night' },
      ],
    });

    const res = await request(app)
      .post(`/api/trips/${createdTripId}/days/1/swap`)
      .set('Cookie', ownerCookie);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(mockSwapTripDay).toHaveBeenCalledWith(
      expect.objectContaining({
        destinationName: 'Kyoto',
        country: 'Japan',
        budget: 'mid-range',
        dayIndex: 1,
        currentPlaceName: 'Arashiyama Bamboo Grove',
        existingPlaceNames: ['Arashiyama Bamboo Grove', 'Fushimi Inari Shrine'],
        planStyle: 'Cultural Immersion',
      })
    );

    const swapped = res.body.data.items.find((it) => it.dayIndex === 1);
    expect(swapped.name).toBe('Kiyomizu-dera Temple');
    expect(swapped.category).toBe('Temple');
    expect(swapped.timeSlot).toBe('Afternoon');
    expect(swapped.notes).toBe('Rent a bicycle');
    expect(swapped.visited).toBe(false);
    expect(swapped.restaurants).toHaveLength(1);
    expect(swapped.stays).toHaveLength(1);
  });

  test('POST /api/trips/:id/days/:dayIndex/swap returns 404 for invalid dayIndex', async () => {
    const res = await request(app)
      .post(`/api/trips/${createdTripId}/days/99/swap`)
      .set('Cookie', ownerCookie);

    expect(res.statusCode).toBe(404);
    expect(mockSwapTripDay).not.toHaveBeenCalled();
  });

  test('POST /api/trips/:id/days/:dayIndex/swap returns 502 when swapTripDay rejects', async () => {
    mockSwapTripDay.mockRejectedValueOnce(new Error('Gemini swap upstream error'));

    const res = await request(app)
      .post(`/api/trips/${createdTripId}/days/1/swap`)
      .set('Cookie', ownerCookie);

    expect(res.statusCode).toBe(502);
    expect(res.body.message).toMatch(/gemini swap upstream error/i);
  });

  test('DELETE /api/trips/:id deletes the trip and returns 200', async () => {
    const delRes = await request(app)
      .delete(`/api/trips/${createdTripId}`)
      .set('Cookie', ownerCookie);

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.status).toBe('success');
    expect(delRes.body.message).toMatch(/trip deleted/i);

    const getRes = await request(app)
      .get(`/api/trips/${createdTripId}`)
      .set('Cookie', ownerCookie);

    expect(getRes.statusCode).toBe(404);
  });
});
