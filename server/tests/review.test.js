import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import User from '../src/models/User.model.js';
import Destination from '../src/models/Destination.model.js';
import Review from '../src/models/Review.model.js';

dotenv.config();

const testId = Date.now();
const user1Email = `review_user1_${testId}@test.com`;
const user2Email = `review_user2_${testId}@test.com`;
const testPassword = 'Test@12345';

const toCookieHeader = (cookies) =>
  Array.isArray(cookies) ? cookies.map((c) => c.split(';')[0]).join('; ') : '';

let user1Cookie = '';
let user2Cookie = '';
let user1Id = null;
let destinationId = null;
let user1ReviewId = null;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const register1 = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Reviewer One', email: user1Email, password: testPassword });
  user1Id = register1.body.user._id;
  user1Cookie = toCookieHeader(register1.headers['set-cookie']);

  const register2 = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Reviewer Two', email: user2Email, password: testPassword });
  user2Cookie = toCookieHeader(register2.headers['set-cookie']);

  const dest = await Destination.create({
    name: `Review City ${testId}`,
    country: 'Review Country',
    description: 'Destination for review tests',
    bestTime: 'April to June',
    slug: `review-city-${testId}`,
  });
  destinationId = dest._id.toString();
});

afterAll(async () => {
  if (destinationId) await Review.deleteMany({ destinationId });
  if (destinationId) await Destination.findByIdAndDelete(destinationId);
  await User.deleteMany({ email: { $in: [user1Email, user2Email] } });
  await mongoose.connection.close();
});

describe('Destination Reviews API (/api/destinations/:id/reviews)', () => {
  test('GET /api/destinations/:id/reviews returns empty list initially', async () => {
    const res = await request(app).get(`/api/destinations/${destinationId}/reviews`);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toEqual({
      reviews: [],
      averageRating: 0,
      totalReviews: 0,
    });
  });

  test('GET /api/destinations/:id/reviews returns 404 for missing destination', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app).get(`/api/destinations/${fakeId}/reviews`);

    expect(res.statusCode).toBe(404);
    expect(res.body.message).toMatch(/destination not found/i);
  });

  test('POST /api/destinations/:id/reviews returns 401 when unauthenticated', async () => {
    const res = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .send({ rating: 5, comment: 'Great place!' });

    expect(res.statusCode).toBe(401);
  });

  test('POST /api/destinations/:id/reviews returns 400 for invalid rating or comment', async () => {
    const badRatingLow = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 0, comment: 'Too low' });

    const badRatingHigh = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 6, comment: 'Too high' });

    const emptyComment = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 4, comment: '   ' });

    const longComment = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 4, comment: 'a'.repeat(601) });

    expect(badRatingLow.statusCode).toBe(400);
    expect(badRatingHigh.statusCode).toBe(400);
    expect(emptyComment.statusCode).toBe(400);
    expect(longComment.statusCode).toBe(400);
  });

  test('POST /api/destinations/:id/reviews creates review with 201', async () => {
    const res = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 5, comment: 'Amazing destination!' });

    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data.rating).toBe(5);
    expect(res.body.data.comment).toBe('Amazing destination!');
    expect(res.body.data.userName).toBe('Reviewer One');
    expect(String(res.body.data.userId)).toBe(String(user1Id));
    expect(String(res.body.data.destinationId)).toBe(destinationId);

    user1ReviewId = res.body.data._id;
  });

  test('POST /api/destinations/:id/reviews updates existing review for same user with 200', async () => {
    const res = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user1Cookie)
      .send({ rating: 4, comment: 'Updated: still great!' });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data._id).toBe(user1ReviewId);
    expect(res.body.data.rating).toBe(4);
    expect(res.body.data.comment).toBe('Updated: still great!');
  });

  test('GET /api/destinations/:id/reviews calculates averageRating accurately with 2 users', async () => {
    const res2 = await request(app)
      .post(`/api/destinations/${destinationId}/reviews`)
      .set('Cookie', user2Cookie)
      .send({ rating: 5, comment: 'Loved every moment!' });

    expect(res2.statusCode).toBe(201);
    expect(res2.body.data._id).toBeTruthy();

    const getRes = await request(app).get(`/api/destinations/${destinationId}/reviews`);

    expect(getRes.statusCode).toBe(200);
    expect(getRes.body.status).toBe('success');
    expect(getRes.body.data.totalReviews).toBe(2);
    expect(getRes.body.data.averageRating).toBe(4.5);
    expect(getRes.body.data.reviews).toHaveLength(2);
  });

  test('DELETE /api/destinations/:id/reviews/:reviewId returns 403 for non-owner', async () => {
    const res = await request(app)
      .delete(`/api/destinations/${destinationId}/reviews/${user1ReviewId}`)
      .set('Cookie', user2Cookie);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/not authorized/i);
  });

  test('DELETE /api/destinations/:id/reviews/:reviewId deletes review for owner with 200', async () => {
    const res = await request(app)
      .delete(`/api/destinations/${destinationId}/reviews/${user1ReviewId}`)
      .set('Cookie', user1Cookie);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toMatch(/review deleted/i);
  });

  test('DELETE /api/destinations/:id/reviews/:reviewId returns 404 for missing review', async () => {
    const res = await request(app)
      .delete(`/api/destinations/${destinationId}/reviews/${user1ReviewId}`)
      .set('Cookie', user1Cookie);

    expect(res.statusCode).toBe(404);
    expect(res.body.message).toMatch(/review not found/i);
  });
});
