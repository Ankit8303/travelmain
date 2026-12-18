import { jest, describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();
// Prevent external Unsplash API calls during AI tests
delete process.env.UNSPLASH_ACCESS_KEY;

const mockGetTopDestinations = jest.fn();
const mockGetFullItinerary = jest.fn();
const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockFetchDestinationImage = jest.fn();
const mockSearchGlobalPlaces = jest.fn();

jest.unstable_mockModule('../src/services/gemini.service.js', () => ({
  getTopDestinations: mockGetTopDestinations,
  getFullItinerary: mockGetFullItinerary,
}));

jest.unstable_mockModule('../src/services/redis.service.js', () => ({
  redisGet: mockRedisGet,
  redisSet: mockRedisSet,
  redisDel: jest.fn(),
}));

jest.unstable_mockModule('../src/services/image.service.js', () => ({
  fetchDestinationImage: mockFetchDestinationImage,
}));

jest.unstable_mockModule('../src/services/geo.service.js', () => ({
  searchGlobalPlaces: mockSearchGlobalPlaces,
}));

const { default: app } = await import('../src/app.js');
const { default: Destination } = await import('../src/models/Destination.model.js');

const testId = Date.now();
const slugPrefix = `testai-${testId}`;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);
});

afterAll(async () => {
  await Destination.deleteMany({ slug: { $regex: new RegExp(`^${slugPrefix}`) } });
  await mongoose.connection.close();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockRedisGet.mockResolvedValue(null);
  mockRedisSet.mockResolvedValue(undefined);
  mockFetchDestinationImage.mockResolvedValue(null);
  mockSearchGlobalPlaces.mockResolvedValue([]);
});

describe('GET /api/ai/places/search', () => {
  test('returns empty array when q is missing or shorter than 2 characters', async () => {
    const resMissing = await request(app).get('/api/ai/places/search');
    expect(resMissing.statusCode).toBe(200);
    expect(resMissing.body).toEqual({ status: 'success', data: [] });

    const resShort = await request(app).get('/api/ai/places/search').query({ q: 'a' });
    expect(resShort.statusCode).toBe(200);
    expect(resShort.body).toEqual({ status: 'success', data: [] });
    expect(mockSearchGlobalPlaces).not.toHaveBeenCalled();
  });

  test('returns resolved places from searchGlobalPlaces when q is valid', async () => {
    const mockedPlaces = [
      {
        name: 'Ziro',
        country: 'India',
        state: 'Arunachal Pradesh',
        district: 'Lower Subansiri',
        type: 'town',
        displayName: 'Ziro, Lower Subansiri, Arunachal Pradesh, India',
        lat: 27.5949,
        lng: 93.8385,
      },
    ];
    mockSearchGlobalPlaces.mockResolvedValueOnce(mockedPlaces);

    const res = await request(app).get('/api/ai/places/search').query({ q: 'Ziro' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'success', data: mockedPlaces });
    expect(mockSearchGlobalPlaces).toHaveBeenCalledWith('Ziro');
  });
});

describe('POST /api/ai/recommend', () => {
  test('returns 400 when location is missing', async () => {
    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        budget: 'mid-range',
        days: 5,
        travelStyle: 'adventure',
        interests: ['mountains'],
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'location' }),
      ])
    );
  });

  test('returns 400 when location is empty', async () => {
    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: '   ',
        budget: 'mid-range',
        days: 5,
        travelStyle: 'adventure',
        interests: ['mountains'],
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'location' }),
      ])
    );
  });

  test('returns 400 when interests array is empty', async () => {
    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: 'Kashmir',
        budget: 'mid-range',
        days: 5,
        travelStyle: 'adventure',
        interests: [],
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'interests' }),
      ])
    );
  });

  test('returns 400 when budget is invalid', async () => {
    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: 'Kashmir',
        budget: 'ultra-cheap',
        days: 5,
        travelStyle: 'adventure',
        interests: ['mountains'],
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'budget' }),
      ])
    );
  });

  test('location mode returns mocked destinations with real MongoDB _id upserted', async () => {
    mockGetTopDestinations.mockResolvedValueOnce([
      {
        destinationName: `TestAI ${testId} Kashmir`,
        country: 'India',
        planStyle: 'Classic Explorer',
        reason: 'Scenic valleys and iconic lakes.',
        bestSeason: 'April to October',
        tags: ['mountains', 'lakes'],
      },
      {
        destinationName: `TestAI ${testId} Kashmir`,
        country: 'India',
        planStyle: 'Adventure Route',
        reason: 'High-altitude treks and river rafting.',
        bestSeason: 'May to September',
        tags: ['trekking', 'adventure'],
      },
    ]);

    mockFetchDestinationImage
      .mockResolvedValueOnce('https://upload.wikimedia.org/example-classic.jpg')
      .mockResolvedValueOnce('https://upload.wikimedia.org/example-adventure.jpg');

    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: `TestAI ${testId} Kashmir`,
        budget: 'mid-range',
        days: 5,
        travelStyle: 'adventure',
        interests: ['mountains', 'trekking'],
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.source).toBe('ai');
    expect(res.body.data.destinations).toHaveLength(2);

    const first = res.body.data.destinations[0];
    expect(first.slug).toBe(`${slugPrefix}-kashmir-classic-explorer`);
    expect(first.heroImage).toBe('https://upload.wikimedia.org/example-classic.jpg');
    expect(mongoose.Types.ObjectId.isValid(first._id)).toBe(true);

    const dbDoc = await Destination.findById(first._id);
    expect(dbDoc).not.toBeNull();
    expect(dbDoc.aiGenerated).toBe(true);
    expect(dbDoc.planStyle).toBe('Classic Explorer');
    expect(dbDoc.heroImage).toBe('https://upload.wikimedia.org/example-classic.jpg');
    expect(mockRedisSet).toHaveBeenCalledTimes(1);
  });

  test('worldwide place with placeContext forwards context and stores resolved coordinates', async () => {
    const placeContext = {
      name: 'Ziro District',
      country: 'India',
      state: 'Arunachal Pradesh',
      district: 'Lower Subansiri',
      displayName: 'Ziro, Lower Subansiri, Arunachal Pradesh, India',
      lat: 27.5949,
      lng: 93.8385,
    };

    mockGetTopDestinations.mockResolvedValueOnce([
      {
        destinationName: `TestAI ${testId} Ziro District`,
        country: 'India',
        planStyle: 'Nature Retreat',
        reason: 'Pine-clad valleys and Apatani villages with nearby wildlife sanctuaries.',
        bestSeason: 'March to October',
        tags: ['valley', 'culture', 'nature'],
      },
      {
        destinationName: `TestAI ${testId} Ziro District`,
        country: 'India',
        planStyle: 'Hidden Gems',
        reason: 'Offbeat hill trails and scenic viewpoints around Lower Subansiri.',
        bestSeason: 'October to April',
        tags: ['offbeat', 'hills'],
      },
    ]);

    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: `TestAI ${testId} Ziro District, India`,
        placeContext,
        budget: 'budget',
        days: 4,
        travelStyle: 'solo',
        interests: ['culture', 'nature'],
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.source).toBe('ai');
    expect(res.body.data.destinations).toHaveLength(2);
    expect(mockSearchGlobalPlaces).not.toHaveBeenCalled();
    expect(mockGetTopDestinations).toHaveBeenCalledWith(
      expect.objectContaining({
        location: `TestAI ${testId} Ziro District, India`,
        placeContext,
      })
    );

    const first = res.body.data.destinations[0];
    expect(first.slug).toBe(`${slugPrefix}-ziro-district-nature-retreat`);
    expect(mongoose.Types.ObjectId.isValid(first._id)).toBe(true);

    const dbDoc = await Destination.findById(first._id);
    expect(dbDoc).not.toBeNull();
    expect(dbDoc.aiGenerated).toBe(true);
    expect(dbDoc.coordinates.lat).toBeCloseTo(27.5949, 4);
    expect(dbDoc.coordinates.lng).toBeCloseTo(93.8385, 4);
  });

  test('returns cached destinations with source "cache" when redisGet hits', async () => {
    const cachedDestinations = [
      {
        _id: new mongoose.Types.ObjectId().toString(),
        destinationName: `TestAI ${testId} Cached`,
        country: 'Italy',
        slug: `${slugPrefix}-cached`,
        planStyle: null,
        reason: 'Cached reason',
        bestSeason: 'Spring',
        tags: ['food'],
        heroImage: '',
      },
    ];
    mockRedisGet.mockResolvedValueOnce(cachedDestinations);

    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: 'Italy',
        budget: 'luxury',
        days: 3,
        travelStyle: 'couple',
        interests: ['food'],
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.source).toBe('cache');
    expect(res.body.data.destinations).toEqual(cachedDestinations);
    expect(mockGetTopDestinations).not.toHaveBeenCalled();
  });

  test('returns 502 when getTopDestinations rejects', async () => {
    mockGetTopDestinations.mockRejectedValueOnce(new Error('Gemini upstream error'));

    const res = await request(app)
      .post('/api/ai/recommend')
      .send({
        location: 'Peru',
        budget: 'mid-range',
        days: 6,
        travelStyle: 'adventure',
        interests: ['hiking'],
      });

    expect(res.statusCode).toBe(502);
    expect(res.body.message).toMatch(/gemini upstream error/i);
  });
});

describe('GET /api/ai/destination/:slug', () => {
  test('returns mocked itinerary plans and destination stub', async () => {
    const slug = `${slugPrefix}-kyoto-itinerary`;
    mockGetFullItinerary.mockResolvedValueOnce({
      description: 'A serene cultural journey through Kyoto.',
      coordinates: { lat: 35.0116, lng: 135.7681 },
      plans: [
        {
          title: 'Classic Explorer',
          places: [
            {
              dayIndex: 1,
              name: 'Fushimi Inari Shrine',
              category: 'Temple',
              description: 'Iconic thousands of vermilion torii gates.',
              coordinates: { lat: 34.9671, lng: 135.7727 },
              restaurants: [
                { name: 'Kendonya', cuisine: 'Japanese', priceLevel: 'mid-range', rating: 4.6 },
              ],
              stays: [
                { name: 'Sakura Terrace', type: 'Hotel', priceLevel: 'mid-range', rating: 4.5, priceRange: '$95/night' },
              ],
            },
          ],
        },
      ],
    });

    mockFetchDestinationImage.mockResolvedValueOnce('https://upload.wikimedia.org/example-kyoto.jpg');

    const res = await request(app)
      .get(`/api/ai/destination/${slug}`)
      .query({
        budget: 'mid-range',
        days: '3',
        name: `TestAI ${testId} Kyoto, Japan`,
        style: 'Classic Explorer',
        lat: '35.0116',
        lng: '135.7681',
        country: 'Japan',
        state: 'Kyoto Prefecture',
      });

    expect(res.statusCode).toBe(200);
    expect(mockGetFullItinerary).toHaveBeenCalledWith(
      `TestAI ${testId} Kyoto, Japan`,
      'mid-range',
      3,
      'Classic Explorer',
      {
        name: `TestAI ${testId} Kyoto, Japan`,
        country: 'Japan',
        state: 'Kyoto Prefecture',
        lat: 35.0116,
        lng: 135.7681,
      }
    );
    expect(res.body.status).toBe('success');
    expect(res.body.data.source).toBe('ai');
    expect(res.body.data.destination.slug).toBe(slug);
    expect(res.body.data.destination.name).toBe(`TestAI ${testId} Kyoto`);
    expect(res.body.data.destination.country).toBe('Japan');
    expect(res.body.data.destination.heroImage).toBe('https://upload.wikimedia.org/example-kyoto.jpg');
    expect(res.body.data.plans).toHaveLength(1);
    expect(res.body.data.plans[0].title).toBe('Classic Explorer');
    expect(mockRedisSet).toHaveBeenCalledTimes(1);

    const dbDoc = await Destination.findOne({ slug });
    expect(dbDoc.heroImage).toBe('https://upload.wikimedia.org/example-kyoto.jpg');
  });

  test('returns 502 when getFullItinerary rejects', async () => {
    const slug = `${slugPrefix}-failing-slug`;
    mockGetFullItinerary.mockRejectedValueOnce(new Error('Itinerary generation failed'));

    const res = await request(app)
      .get(`/api/ai/destination/${slug}`)
      .query({
        budget: 'mid-range',
        days: '4',
        name: `TestAI ${testId} Failing`,
      });

    expect(res.statusCode).toBe(502);
    expect(res.body.message).toMatch(/itinerary generation failed/i);
  });
});
