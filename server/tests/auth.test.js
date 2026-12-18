import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import User from '../src/models/User.model.js';

dotenv.config();

// Unique email prefix for test isolation
const testId = Date.now();
const testEmail = `testuser_${testId}@test.com`;
const testPassword = 'Test@12345';
const updatedPassword = 'Updated@12345';
const testName = 'Test User';

const extractCookieValue = (cookies, name) => {
  if (!Array.isArray(cookies)) return null;
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  if (!match) return null;
  return match.split(';')[0].slice(name.length + 1);
};

const toCookieHeader = (cookies) =>
  Array.isArray(cookies) ? cookies.map((c) => c.split(';')[0]).join('; ') : '';

let authCookies = [];

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);
});

afterAll(async () => {
  // Cleanup test users
  await User.deleteMany({ email: { $regex: /^testuser_/ } });
  await mongoose.connection.close();
});

// ─────────────────────────────────────────────
// REGISTRATION TESTS
// ─────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  test('should register a new user successfully and set auth cookies without token in body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, email: testEmail, password: testPassword });

    expect(res.statusCode).toBe(201);
    expect(res.body).not.toHaveProperty('token');
    expect(res.body).toHaveProperty('user');
    expect(res.body.user.name).toBe(testName);
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user.role).toBe('user');
    // Password should NOT be in the response
    expect(res.body.user).not.toHaveProperty('password');

    const cookies = res.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    const accessToken = extractCookieValue(cookies, 'accessToken');
    const refreshToken = extractCookieValue(cookies, 'refreshToken');
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(accessToken.split('.')).toHaveLength(3);
    expect(cookies.some((c) => c.startsWith('accessToken=') && /HttpOnly/i.test(c))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refreshToken=') && /HttpOnly/i.test(c))).toBe(true);

    authCookies = cookies;
  });

  test('should always assign role "user" even if "admin" is passed in body', async () => {
    const adminEmail = `testuser_admin_${testId}@test.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Malicious Admin',
        email: adminEmail,
        password: testPassword,
        role: 'admin', // Attempting privilege escalation — stripped by validate middleware (stripUnknown)
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.user.role).toBe('user'); // Must be "user" regardless
  });

  test('should return 409 if email already exists', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, email: testEmail, password: testPassword });

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toMatch(/email already in use/i);
  });

  test('should return 400 with field errors if name is missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: `testuser_noname_${testId}@test.com`, password: testPassword });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/validation failed/i);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'name' }),
      ])
    );
  });

  test('should return 400 with field errors if email is missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, password: testPassword });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email' }),
      ])
    );
  });

  test('should return 400 with field errors if password is missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, email: `testuser_nopw_${testId}@test.com` });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'password' }),
      ])
    );
  });

  test('should return 400 if body is empty', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3); // name, email, password
  });

  test('should return 400 if password is too short', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, email: `testuser_short_${testId}@test.com`, password: '123' });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'password',
          message: expect.stringMatching(/at least 6 characters/i),
        }),
      ])
    );
  });

  test('should return 400 if email format is invalid', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: testName, email: 'not-an-email', password: testPassword });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'email',
          message: expect.stringMatching(/invalid email/i),
        }),
      ])
    );
  });
});

// ─────────────────────────────────────────────
// LOGIN TESTS
// ─────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  test('should login successfully with correct credentials and set auth cookies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: testPassword });

    expect(res.statusCode).toBe(200);
    expect(res.body).not.toHaveProperty('token');
    expect(res.body).toHaveProperty('user');
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user.name).toBe(testName);
    expect(res.body.user.role).toBe('user');
    expect(res.body.user).not.toHaveProperty('password');

    const cookies = res.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    expect(extractCookieValue(cookies, 'accessToken')).toBeTruthy();
    expect(extractCookieValue(cookies, 'refreshToken')).toBeTruthy();
    authCookies = cookies;
  });

  test('should set accessToken JWT cookie with 3 dot-separated parts', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: testPassword });

    expect(res.statusCode).toBe(200);
    const cookies = res.headers['set-cookie'];
    const accessToken = extractCookieValue(cookies, 'accessToken');
    const refreshToken = extractCookieValue(cookies, 'refreshToken');
    expect(typeof accessToken).toBe('string');
    expect(accessToken.length).toBeGreaterThan(0);
    expect(accessToken.split('.')).toHaveLength(3);
    expect(typeof refreshToken).toBe('string');
    expect(refreshToken.split('.')).toHaveLength(3);
  });

  test('should return 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'WrongPassword123' });

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/invalid email or password/i);
  });

  test('should return 401 for non-existent email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nonexistent@fake.com', password: testPassword });

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/invalid email or password/i);
  });

  test('should return 400 with field errors if email is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: testPassword });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email' }),
      ])
    );
  });

  test('should return 400 with field errors if password is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail });

    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'password' }),
      ])
    );
  });

  test('should return 400 if body is empty', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2); // email, password
  });
});

// ─────────────────────────────────────────────
// PROFILE & SESSION TESTS (/me, /refresh, /logout)
// ─────────────────────────────────────────────

describe('GET /api/auth/me', () => {
  test('should return 401 without accessToken cookie', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.statusCode).toBe(401);
  });

  test('should return 200 with current user when authenticated', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', toCookieHeader(authCookies));

    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user.name).toBe(testName);
    expect(res.body.user).not.toHaveProperty('password');
  });
});

describe('PUT /api/auth/me', () => {
  test('should update user name', async () => {
    const res = await request(app)
      .put('/api/auth/me')
      .set('Cookie', toCookieHeader(authCookies))
      .send({ name: 'Updated Test User' });

    expect(res.statusCode).toBe(200);
    expect(res.body.user.name).toBe('Updated Test User');
  });

  test('should reject short newPassword with 400', async () => {
    const res = await request(app)
      .put('/api/auth/me')
      .set('Cookie', toCookieHeader(authCookies))
      .send({ currentPassword: testPassword, newPassword: '123' });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/at least 6 characters/i);
  });

  test('should reject wrong currentPassword with 401', async () => {
    const res = await request(app)
      .put('/api/auth/me')
      .set('Cookie', toCookieHeader(authCookies))
      .send({ currentPassword: 'WrongPassword123', newPassword: updatedPassword });

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/current password is incorrect/i);
  });

  test('should update password with valid currentPassword and allow login with new password', async () => {
    const updateRes = await request(app)
      .put('/api/auth/me')
      .set('Cookie', toCookieHeader(authCookies))
      .send({ currentPassword: testPassword, newPassword: updatedPassword });

    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.user.email).toBe(testEmail);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: updatedPassword });

    expect(loginRes.statusCode).toBe(200);
    expect(extractCookieValue(loginRes.headers['set-cookie'], 'accessToken')).toBeTruthy();
    authCookies = loginRes.headers['set-cookie'];
  });
});

describe('POST /api/auth/refresh', () => {
  test('should return 401 without refreshToken cookie', async () => {
    const res = await request(app).post('/api/auth/refresh');

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/no refresh token/i);
  });

  test('should return 200 and issue a new accessToken cookie when refreshToken cookie is present', async () => {
    const refreshToken = extractCookieValue(authCookies, 'refreshToken');
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe(testEmail);
    const newAccessToken = extractCookieValue(res.headers['set-cookie'], 'accessToken');
    expect(newAccessToken).toBeTruthy();
    expect(newAccessToken.split('.')).toHaveLength(3);
  });
});

describe('POST /api/auth/logout', () => {
  test('should return 200 and clear auth cookies', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', toCookieHeader(authCookies));

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toMatch(/logged out/i);

    const cookies = res.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    expect(extractCookieValue(cookies, 'accessToken')).toBe('');
    expect(extractCookieValue(cookies, 'refreshToken')).toBe('');
  });
});

// ─────────────────────────────────────────────
// HEALTH CHECK
// ─────────────────────────────────────────────

describe('GET /api/health', () => {
  test('should return health status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─────────────────────────────────────────────
// ERROR HANDLING INFRASTRUCTURE TESTS
// ─────────────────────────────────────────────

describe('Error handling infrastructure', () => {
  test('validate middleware returns consistent error shape', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty('status', 'fail');
    expect(res.body).toHaveProperty('message', 'Validation failed');
    expect(res.body).toHaveProperty('errors');
    expect(Array.isArray(res.body.errors)).toBe(true);
    res.body.errors.forEach((err) => {
      expect(err).toHaveProperty('field');
      expect(err).toHaveProperty('message');
    });
  });

  test('AppError produces correct status code and message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@none.com', password: 'anything123' });

    // 401 from AppError thrown in login controller
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty('status', 'fail');
    expect(res.body).toHaveProperty('message');
  });

  test('unknown routes return 404 (Express default)', async () => {
    const res = await request(app).get('/api/nonexistent');

    expect(res.statusCode).toBe(404);
  });
});
