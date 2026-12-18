import { jest, describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { fetchDestinationImage } from '../src/services/image.service.js';

describe('image.service', () => {
  const originalFetch = global.fetch;
  const originalUnsplashKey = process.env.UNSPLASH_ACCESS_KEY;
  const originalEnableInTests = process.env.ENABLE_IMAGE_FETCH_IN_TESTS;

  beforeEach(() => {
    delete process.env.UNSPLASH_ACCESS_KEY;
    process.env.ENABLE_IMAGE_FETCH_IN_TESTS = 'true';
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalUnsplashKey === undefined) delete process.env.UNSPLASH_ACCESS_KEY;
    else process.env.UNSPLASH_ACCESS_KEY = originalUnsplashKey;
    if (originalEnableInTests === undefined) delete process.env.ENABLE_IMAGE_FETCH_IN_TESTS;
    else process.env.ENABLE_IMAGE_FETCH_IN_TESTS = originalEnableInTests;
  });

  test('skips external fetch in test mode when ENABLE_IMAGE_FETCH_IN_TESTS is unset', async () => {
    delete process.env.ENABLE_IMAGE_FETCH_IN_TESTS;
    const result = await fetchDestinationImage('Paris', 'France');
    expect(result).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('uses Unsplash first when UNSPLASH_ACCESS_KEY is configured', async () => {
    process.env.UNSPLASH_ACCESS_KEY = 'test-key';
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ urls: { regular: 'https://images.unsplash.com/photo-test' } }),
    });

    const result = await fetchDestinationImage('Kyoto', 'Japan');
    expect(result).toBe('https://images.unsplash.com/photo-test');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toContain('api.unsplash.com');
  });

  test('falls back to Wikipedia summary and sets User-Agent header', async () => {
    global.fetch
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          originalimage: { source: 'https://upload.wikimedia.org/wikipedia/commons/kyoto.jpg' },
        }),
      });

    const result = await fetchDestinationImage('Kyoto', 'Japan');
    expect(result).toBe('https://upload.wikimedia.org/wikipedia/commons/kyoto.jpg');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[0][0]).toContain('/page/summary/Kyoto');
    expect(global.fetch.mock.calls[1][0]).toContain('/page/summary/Kyoto%2C%20Japan');
    expect(global.fetch.mock.calls[1][1].headers['User-Agent']).toBe('TravelAI/1.0');
  });

  test('falls back to Wikimedia Commons and filters out svg/map/flag files', async () => {
    global.fetch
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          query: {
            pages: {
              1: {
                index: 1,
                title: 'File:Flag_of_India.svg',
                imageinfo: [{ mime: 'image/svg+xml', url: 'https://upload.wikimedia.org/flag.svg' }],
              },
              2: {
                index: 2,
                title: 'File:Jaipur_locator_map.png',
                imageinfo: [{ mime: 'image/png', thumburl: 'https://upload.wikimedia.org/map.png' }],
              },
              3: {
                index: 3,
                title: 'File:Hawa_Mahal_Jaipur.jpg',
                imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/hawa-mahal.jpg' }],
              },
            },
          },
        }),
      });

    const result = await fetchDestinationImage('Jaipur', 'India');
    expect(result).toBe('https://upload.wikimedia.org/hawa-mahal.jpg');
    expect(global.fetch.mock.calls[2][0]).toContain('commons.wikimedia.org/w/api.php');
  });

  test('returns null silently when all providers fail or throw', async () => {
    global.fetch.mockRejectedValue(new Error('Network down'));
    const result = await fetchDestinationImage('Bali', 'Indonesia');
    expect(result).toBeNull();
  });
});
