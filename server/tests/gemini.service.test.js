import { describe, test, expect, afterEach } from '@jest/globals';
import { getTopDestinations } from '../src/services/gemini.service.js';

describe('gemini.service', () => {
  const originalApiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  });

  test('getTopDestinations rejects when GEMINI_API_KEY is empty', async () => {
    process.env.GEMINI_API_KEY = '';

    await expect(
      getTopDestinations({
        location: 'Kashmir',
        budget: 'mid-range',
        days: 5,
        travelStyle: 'adventure',
        interests: ['mountains'],
      })
    ).rejects.toThrow('AI service is not configured: GEMINI_API_KEY is missing in server/.env.');
  });
});
