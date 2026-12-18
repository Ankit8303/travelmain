import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import app from '../src/app.js';
import User from '../src/models/User.model.js';
import Destination from '../src/models/Destination.model.js';
import Place from '../src/models/Place.model.js';
import Restaurant from '../src/models/Restaurant.model.js';
import PropertyStay from '../src/models/PropertyStay.model.js';

dotenv.config();

const testId = Date.now();
const regularEmail = `admin_test_user_${testId}@test.com`;
const adminEmail = `admin_test_admin_${testId}@test.com`;
const testPassword = 'Test@12345';

const toCookieHeader = (cookies) =>
  Array.isArray(cookies) ? cookies.map((c) => c.split(';')[0]).join('; ') : '';

let userCookieHeader = '';
let adminCookieHeader = '';
let createdDestinationId = null;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  // Register regular user
  const userReg = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Regular User', email: regularEmail, password: testPassword });
  userCookieHeader = toCookieHeader(userReg.headers['set-cookie']);

  // Create temporary admin user directly via User.create and log in
  const hashedPassword = await bcrypt.hash(testPassword, 10);
  await User.create({
    name: 'Admin User',
    email: adminEmail,
    password: hashedPassword,
    role: 'admin',
  });

  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: adminEmail, password: testPassword });
  adminCookieHeader = toCookieHeader(adminLogin.headers['set-cookie']);
});

afterAll(async () => {
  if (createdDestinationId) {
    await Promise.all([
      Place.deleteMany({ destinationId: createdDestinationId }),
      Restaurant.deleteMany({ destinationId: createdDestinationId }),
      PropertyStay.deleteMany({ destinationId: createdDestinationId }),
      Destination.findByIdAndDelete(createdDestinationId),
    ]);
  }
  await Destination.deleteMany({ name: { $regex: new RegExp(`AdminTest_${testId}`) } });
  await User.deleteMany({ email: { $in: [regularEmail, adminEmail] } });
  await mongoose.connection.close();
});

describe('Admin authorization (/api/admin/*)', () => {
  test('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/admin/destinations');
    expect(res.statusCode).toBe(401);
  });

  test('returns 403 when logged in as user role', async () => {
    const res = await request(app)
      .get('/api/admin/destinations')
      .set('Cookie', userCookieHeader);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/admin access required/i);
  });
});

describe('Admin Destinations CRUD', () => {
  let destId;

  test('POST /api/admin/destinations creates a destination', async () => {
    const res = await request(app)
      .post('/api/admin/destinations')
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest_${testId} City`,
        country: 'Testland',
        description: 'Admin test destination',
        bestTime: 'May to September',
        heroImage: 'https://example.com/hero.jpg',
        tags: ['culture', 'food'],
        lat: '12.34',
        lng: '56.78',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.name).toBe(`AdminTest_${testId} City`);
    expect(res.body.data.aiGenerated).toBe(false);
    destId = res.body.data._id;
    createdDestinationId = destId;
  });

  test('GET /api/admin/destinations lists non-AI destinations including created one', async () => {
    const res = await request(app)
      .get('/api/admin/destinations')
      .set('Cookie', adminCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((d) => String(d._id) === String(destId))).toBe(true);
  });

  test('PUT /api/admin/destinations/:id updates the destination', async () => {
    const res = await request(app)
      .put(`/api/admin/destinations/${destId}`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest_${testId} City Updated`,
        country: 'Updated Country',
        tags: 'nature,history',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.name).toBe(`AdminTest_${testId} City Updated`);
    expect(res.body.data.country).toBe('Updated Country');
    expect(res.body.data.tags).toEqual(['nature', 'history']);
  });

  test('DELETE /api/admin/destinations/:id deletes the destination', async () => {
    const res = await request(app)
      .delete(`/api/admin/destinations/${destId}`)
      .set('Cookie', adminCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toMatch(/deleted successfully/i);
    createdDestinationId = null;
  });
});

describe('Admin nested resources CRUD (Places, Restaurants, Stays)', () => {
  let parentDestId;
  let placeId;
  let restaurantId;
  let stayId;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/admin/destinations')
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest_${testId} Parent`,
        country: 'Testland',
        description: 'Parent destination for nested CRUD tests',
        bestTime: 'January to March',
      });
    parentDestId = res.body.data._id;
    createdDestinationId = parentDestId;
  });

  // ── Places ──
  test('POST /api/admin/destinations/:id/places creates a place', async () => {
    const res = await request(app)
      .post(`/api/admin/destinations/${parentDestId}/places`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Place ${testId}`,
        description: 'Historic monument',
        category: 'Monument',
        image: 'https://example.com/place.jpg',
        lat: '10.1',
        lng: '20.2',
        dayIndex: '1',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.name).toBe(`AdminTest Place ${testId}`);
    placeId = res.body.data._id;
  });

  test('GET /api/admin/destinations/:id/places lists places', async () => {
    const res = await request(app)
      .get(`/api/admin/destinations/${parentDestId}/places`)
      .set('Cookie', adminCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.some((p) => String(p._id) === String(placeId))).toBe(true);
  });

  test('PUT /api/admin/destinations/:id/places/:placeId updates the place', async () => {
    const res = await request(app)
      .put(`/api/admin/destinations/${parentDestId}/places/${placeId}`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Place Updated ${testId}`,
        category: 'Museum',
        dayIndex: '2',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.name).toBe(`AdminTest Place Updated ${testId}`);
    expect(res.body.data.category).toBe('Museum');
    expect(res.body.data.dayIndex).toBe(2);
  });

  test('DELETE /api/admin/destinations/:id/places/:placeId deletes the place and returns 404 when missing', async () => {
    const delRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/places/${placeId}`)
      .set('Cookie', adminCookieHeader);

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.message).toMatch(/deleted/i);

    const missingRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/places/${placeId}`)
      .set('Cookie', adminCookieHeader);

    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.body.message).toMatch(/place not found/i);
  });

  // ── Restaurants ──
  test('POST /api/admin/destinations/:id/restaurants creates a restaurant', async () => {
    const res = await request(app)
      .post(`/api/admin/destinations/${parentDestId}/restaurants`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Restaurant ${testId}`,
        cuisine: 'Japanese',
        priceLevel: 'mid-range',
        rating: '4.5',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.name).toBe(`AdminTest Restaurant ${testId}`);
    restaurantId = res.body.data._id;
  });

  test('GET /api/admin/destinations/:id/restaurants lists restaurants', async () => {
    const res = await request(app)
      .get(`/api/admin/destinations/${parentDestId}/restaurants`)
      .set('Cookie', adminCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.some((r) => String(r._id) === String(restaurantId))).toBe(true);
  });

  test('PUT /api/admin/destinations/:id/restaurants/:restaurantId updates the restaurant', async () => {
    const res = await request(app)
      .put(`/api/admin/destinations/${parentDestId}/restaurants/${restaurantId}`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Restaurant Updated ${testId}`,
        priceLevel: 'luxury',
        rating: '4.9',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.name).toBe(`AdminTest Restaurant Updated ${testId}`);
    expect(res.body.data.priceLevel).toBe('luxury');
    expect(res.body.data.rating).toBe(4.9);
  });

  test('DELETE /api/admin/destinations/:id/restaurants/:restaurantId deletes the restaurant and returns 404 when missing', async () => {
    const delRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/restaurants/${restaurantId}`)
      .set('Cookie', adminCookieHeader);

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.message).toMatch(/deleted/i);

    const missingRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/restaurants/${restaurantId}`)
      .set('Cookie', adminCookieHeader);

    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.body.message).toMatch(/restaurant not found/i);
  });

  // ── Stays ──
  test('POST /api/admin/destinations/:id/stays creates a stay', async () => {
    const res = await request(app)
      .post(`/api/admin/destinations/${parentDestId}/stays`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Stay ${testId}`,
        priceRange: '$80-120/night',
        priceLevel: 'mid-range',
        rating: '4.3',
        location: 'Downtown',
        bookingUrl: '  https://www.booking.com/hotel/example.html  ',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.name).toBe(`AdminTest Stay ${testId}`);
    expect(res.body.data.bookingUrl).toBe('https://www.booking.com/hotel/example.html');
    stayId = res.body.data._id;
  });

  test('GET /api/admin/destinations/:id/stays lists stays', async () => {
    const res = await request(app)
      .get(`/api/admin/destinations/${parentDestId}/stays`)
      .set('Cookie', adminCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.some((s) => String(s._id) === String(stayId))).toBe(true);
  });

  test('PUT /api/admin/destinations/:id/stays/:stayId updates the stay', async () => {
    const res = await request(app)
      .put(`/api/admin/destinations/${parentDestId}/stays/${stayId}`)
      .set('Cookie', adminCookieHeader)
      .send({
        name: `AdminTest Stay Updated ${testId}`,
        priceLevel: 'budget',
        rating: '4.6',
        location: 'Old Town',
        bookingUrl: 'https://www.booking.com/hotel/updated-example.html',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.name).toBe(`AdminTest Stay Updated ${testId}`);
    expect(res.body.data.priceLevel).toBe('budget');
    expect(res.body.data.location).toBe('Old Town');
    expect(res.body.data.bookingUrl).toBe('https://www.booking.com/hotel/updated-example.html');
  });

  test('DELETE /api/admin/destinations/:id/stays/:stayId deletes the stay and returns 404 when missing', async () => {
    const delRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/stays/${stayId}`)
      .set('Cookie', adminCookieHeader);

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.message).toMatch(/deleted/i);

    const missingRes = await request(app)
      .delete(`/api/admin/destinations/${parentDestId}/stays/${stayId}`)
      .set('Cookie', adminCookieHeader);

    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.body.message).toMatch(/stay not found/i);
  });
});
