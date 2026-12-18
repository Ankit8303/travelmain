import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import User from '../src/models/User.model.js';
import Destination from '../src/models/Destination.model.js';
import Wishlist from '../src/models/Wishlist.model.js';

dotenv.config();

const testId = Date.now();
const testEmail = `wishlist_user_${testId}@test.com`;
const testPassword = 'Test@12345';

const toCookieHeader = (cookies) =>
  Array.isArray(cookies) ? cookies.map((c) => c.split(';')[0]).join('; ') : '';

let authCookieHeader = '';
let userId = null;
let destinationId = null;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const registerRes = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Wishlist Tester', email: testEmail, password: testPassword });

  userId = registerRes.body.user._id;
  authCookieHeader = toCookieHeader(registerRes.headers['set-cookie']);

  const dest = await Destination.create({
    name: `Wishlist City ${testId}`,
    country: 'Wishlist Country',
    description: 'Destination for wishlist tests',
    bestTime: 'April to June',
    slug: `wishlist-city-${testId}`,
  });
  destinationId = dest._id.toString();
});

afterAll(async () => {
  if (userId) await Wishlist.deleteMany({ userId });
  if (destinationId) await Destination.findByIdAndDelete(destinationId);
  await User.deleteMany({ email: testEmail });
  await mongoose.connection.close();
});

describe('Wishlist API (/api/wishlist)', () => {
  test('returns 401 when unauthenticated across all wishlist routes', async () => {
    const getRes = await request(app).get('/api/wishlist');
    const idsRes = await request(app).get('/api/wishlist/ids');
    const addRes = await request(app).post('/api/wishlist/add').send({ destinationId });
    const delRes = await request(app).delete(`/api/wishlist/${destinationId}`);

    expect(getRes.statusCode).toBe(401);
    expect(idsRes.statusCode).toBe(401);
    expect(addRes.statusCode).toBe(401);
    expect(delRes.statusCode).toBe(401);
  });

  test('POST /api/wishlist/add returns 400 when destinationId is missing', async () => {
    const res = await request(app)
      .post('/api/wishlist/add')
      .set('Cookie', authCookieHeader)
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/destinationId is required/i);
  });

  test('POST /api/wishlist/add returns 404 for non-existent destination', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .post('/api/wishlist/add')
      .set('Cookie', authCookieHeader)
      .send({ destinationId: fakeId });

    expect(res.statusCode).toBe(404);
    expect(res.body.message).toMatch(/destination not found/i);
  });

  test('POST /api/wishlist/add returns 201 on success', async () => {
    const res = await request(app)
      .post('/api/wishlist/add')
      .set('Cookie', authCookieHeader)
      .send({ destinationId });

    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    expect(String(res.body.data.destinationId)).toBe(destinationId);
    expect(String(res.body.data.userId)).toBe(String(userId));
  });

  test('POST /api/wishlist/add returns 409 on duplicate destination', async () => {
    const res = await request(app)
      .post('/api/wishlist/add')
      .set('Cookie', authCookieHeader)
      .send({ destinationId });

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toMatch(/already in wishlist/i);
  });

  test('GET /api/wishlist returns populated destination', async () => {
    const res = await request(app)
      .get('/api/wishlist')
      .set('Cookie', authCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(String(res.body.data[0]._id)).toBe(destinationId);
    expect(res.body.data[0].name).toBe(`Wishlist City ${testId}`);
    expect(res.body.data[0]).toHaveProperty('wishlistId');
  });

  test('GET /api/wishlist/ids returns array of string destination IDs', async () => {
    const res = await request(app)
      .get('/api/wishlist/ids')
      .set('Cookie', authCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toEqual([destinationId]);
  });

  test('DELETE /api/wishlist/:id returns 200 on success', async () => {
    const res = await request(app)
      .delete(`/api/wishlist/${destinationId}`)
      .set('Cookie', authCookieHeader);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toMatch(/removed from wishlist/i);
  });

  test('DELETE /api/wishlist/:id returns 404 if not in wishlist', async () => {
    const res = await request(app)
      .delete(`/api/wishlist/${destinationId}`)
      .set('Cookie', authCookieHeader);

    expect(res.statusCode).toBe(404);
    expect(res.body.message).toMatch(/wishlist item not found/i);
  });
});
