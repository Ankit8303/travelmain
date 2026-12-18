const WIKI_HEADERS = {
  'User-Agent': 'TravelAI/1.0',
  Accept: 'application/json',
};

const FETCH_TIMEOUT_MS = 6000;

function isExcludedImage(url = '', title = '') {
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  if (/\.svg(\?|$)/i.test(lowerUrl)) return true;
  if (/(^|[^a-z])(map|maps|flag|flags|locator|coat[_ ]of[_ ]arms|emblem|seal)([^a-z]|$)/i.test(lowerTitle)) {
    return true;
  }
  if (/(^|[^a-z])(map|maps|flag|flags)([^a-z]|$)/i.test(lowerUrl)) {
    return true;
  }
  return false;
}

async function fetchFromUnsplash(placeName, country) {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return null;

  const query = [placeName, country, 'travel'].filter(Boolean).join(' ').trim();
  try {
    const res = await fetch(
      `https://api.unsplash.com/photos/random?query=${encodeURIComponent(query)}&orientation=landscape`,
      {
        headers: { Authorization: `Client-ID ${key}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.urls?.regular || null;
  } catch {
    return null;
  }
}

async function fetchFromWikipediaSummary(placeName, country) {
  const titles = [placeName];
  if (country && !placeName.toLowerCase().includes(country.toLowerCase())) {
    titles.push(`${placeName}, ${country}`);
  }

  for (const title of titles) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        {
          headers: WIKI_HEADERS,
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.type === 'disambiguation') continue;
      const imageUrl = data?.originalimage?.source || data?.thumbnail?.source || null;
      if (imageUrl && !isExcludedImage(imageUrl)) {
        return imageUrl;
      }
    } catch {
      // Try next candidate title silently
    }
  }

  return null;
}

async function fetchFromWikimediaCommons(placeName, country) {
  const query = [placeName, country].filter(Boolean).join(' ').trim();
  if (!query) return null;

  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200&format=json`;
    const res = await fetch(url, {
      headers: WIKI_HEADERS,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {}).sort(
      (a, b) => (a.index ?? 0) - (b.index ?? 0)
    );

    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      if (!info) continue;
      if (info.mime !== 'image/jpeg' && info.mime !== 'image/png') continue;
      const candidate = info.thumburl || info.url;
      if (!candidate || isExcludedImage(candidate, page.title || '')) continue;
      return candidate;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve a destination photo URL.
 * Order: Unsplash (when UNSPLASH_ACCESS_KEY is set) -> Wikipedia REST summary -> Wikimedia Commons.
 * Returns null silently on errors, timeouts, or in test mode unless ENABLE_IMAGE_FETCH_IN_TESTS is set.
 */
export async function fetchDestinationImage(placeName, country = '') {
  if (!placeName || typeof placeName !== 'string') return null;
  if (process.env.NODE_ENV === 'test' && !process.env.ENABLE_IMAGE_FETCH_IN_TESTS) {
    return null;
  }

  const trimmedName = placeName.trim();
  const trimmedCountry = typeof country === 'string' ? country.trim() : '';
  if (!trimmedName) return null;

  const unsplashUrl = await fetchFromUnsplash(trimmedName, trimmedCountry);
  if (unsplashUrl) return unsplashUrl;

  const wikiUrl = await fetchFromWikipediaSummary(trimmedName, trimmedCountry);
  if (wikiUrl) return wikiUrl;

  const commonsUrl = await fetchFromWikimediaCommons(trimmedName, trimmedCountry);
  if (commonsUrl) return commonsUrl;

  return null;
}
