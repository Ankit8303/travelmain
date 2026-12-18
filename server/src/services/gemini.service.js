import { GoogleGenerativeAI } from '@google/generative-ai';

const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.0-flash'];

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error('AI service is not configured: GEMINI_API_KEY is missing in server/.env.');
  }
  const genAI = new GoogleGenerativeAI(key);

  let lastError;
  for (const modelName of MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      const text = result.response.text().trim();
      return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    } catch (err) {
      lastError = err;
      const msg = err.message || '';
      if (
        msg.includes('403') ||
        msg.includes('ACCESS_DENIED') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('API key not valid')
      ) {
        throw new Error(
          'Gemini API access denied (403). Verify GEMINI_API_KEY in server/.env is valid and the Generative Language API is enabled.'
        );
      }
      if (!msg.includes('429') && !msg.includes('404') && !msg.includes('quota') && !msg.includes('not found')) {
        throw err;
      }
    }
  }
  throw lastError;
}

function buildPlaceContextNote(placeContext) {
  if (!placeContext || typeof placeContext !== 'object') return '';
  const parts = [];
  if (placeContext.displayName) parts.push(`Resolved place: ${placeContext.displayName}`);
  if (placeContext.district) parts.push(`District/County: ${placeContext.district}`);
  if (placeContext.state) parts.push(`State/Region: ${placeContext.state}`);
  if (placeContext.country) parts.push(`Country: ${placeContext.country}`);
  if (Number.isFinite(Number(placeContext.lat)) && Number.isFinite(Number(placeContext.lng))) {
    parts.push(`Coordinates: ${Number(placeContext.lat).toFixed(4)}, ${Number(placeContext.lng).toFixed(4)}`);
  }
  if (parts.length === 0) return '';
  return `Geographic context: ${parts.join(' | ')}.`;
}

/**
 * Phase 1: Get destination recommendations for any target place worldwide
 * (city, district, town, village, island, or country).
 * Returns 3 different travel-style variants for the target place.
 */
export async function getTopDestinations({
  location,
  budget,
  days,
  travelStyle,
  interests,
  placeContext = null,
}) {
  const interestList = Array.isArray(interests) ? interests.join(', ') : interests;
  const loc = (location || placeContext?.name || '').trim();
  if (!loc) {
    throw new Error('Destination location is required');
  }

  const contextNote = buildPlaceContextNote(placeContext);
  const countryHint = placeContext?.country
    ? ` (must be "${placeContext.country}")`
    : ' (e.g. "India" for Kashmir, not "Jammu & Kashmir")';

  const prompt = `You are an expert global travel planner. The traveller wants to explore "${loc}" (this can be a city, district, town, village, island, region, or country anywhere in the world).
${contextNote ? `${contextNote}\n` : ''}Budget: ${budget}. Duration: ${days} days. Travel style: ${travelStyle}. Interests: ${interestList}.

Generate 3 different ${days}-day trip styles tailored to "${loc}". Each style highlights different experiences, places, and vibes within "${loc}" (and if "${loc}" is a small town, district, or village, include notable highlights both inside "${loc}" and within a ~30–50 km surrounding radius).

Return ONLY a JSON array with exactly 3 items, no other text:
[
  {
    "destinationName": "${loc}",
    "country": "Sovereign country name",
    "planStyle": "Style name",
    "reason": "2 sentences describing what makes this travel style special for ${loc} and which specific local or nearby places/experiences it covers",
    "bestSeason": "Best time to visit (e.g. October to April)",
    "tags": ["tag1", "tag2", "tag3"]
  }
]
Rules:
- All 3 must have "destinationName" exactly as "${loc}"
- "country" must be the sovereign country${countryHint}
- Each "planStyle" must be DIFFERENT — choose 3 from: Classic Explorer, Adventure Route, Hidden Gems, Cultural Immersion, Luxury Escape, Budget Journey, Nature Retreat, Romantic Getaway, Family Fun — pick styles that best match ${travelStyle} style and ${interestList} interests
- Each "reason" describes DIFFERENT places and experiences within "${loc}" (or within ~30–50 km around it if it is a small town/district/village)
- "tags" should reflect that specific travel style
- No markdown, no extra text outside the JSON array`;

  const text = await callGemini(prompt);
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Gemini returned non-JSON response'); }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Gemini returned empty destinations list');
  return parsed.map((d) => ({
    destinationName: String(d.destinationName || ''),
    country:         String(d.country || ''),
    planStyle:       d.planStyle ? String(d.planStyle) : null,
    reason:          String(d.reason || ''),
    bestSeason:      String(d.bestSeason || ''),
    tags:            Array.isArray(d.tags) ? d.tags : [],
  }));
}

/**
 * Phase 2: Get full itinerary for ONE destination (called on-demand from detail page).
 * planStyle — optional travel style (e.g. "Adventure Route"). When provided, the
 * itinerary covers multiple places spread across the whole region in that style.
 * placeContext — optional geographic context (district/state/country/coordinates).
 * Returns { description, coordinates, plans[2] }
 */
// Explicit per-budget price constraints — must match frontend BUDGET_BASE per-day rates
const BUDGET_PRICE_GUIDE = {
  budget:      'stays $15–40/night (hostels, guesthouses, budget hotels), meals $5–15/person, total ~$30–65/day',
  'mid-range': 'stays $65–120/night (3-star hotels, boutique), meals $15–40/person, total ~$90–160/day',
  luxury:      'stays $200–500+/night (5-star hotels, luxury resorts), meals $50–120/person, total ~$260+/day',
};

export async function getFullItinerary(
  destinationName,
  budget,
  days,
  planStyle = null,
  placeContext = null
) {
  const numPlaces = Math.max(3, Math.min(days, 7));
  const budgetLabel = budget === 'budget' ? 'budget-friendly' : budget === 'luxury' ? 'luxury' : 'mid-range';
  const priceGuide = BUDGET_PRICE_GUIDE[budget] || BUDGET_PRICE_GUIDE['mid-range'];
  const contextNote = buildPlaceContextNote(placeContext);
  const hasResolvedCoords =
    placeContext &&
    Number.isFinite(Number(placeContext.lat)) &&
    Number.isFinite(Number(placeContext.lng));

  const styleGuide = planStyle
    ? `Travel style: "${planStyle}". Tailor ALL place selections, restaurants, and stays to match this style:
- Classic Explorer → iconic landmarks, famous sights, must-see spots
- Adventure Route → outdoor activities, treks, hikes, sport activities
- Hidden Gems → offbeat spots, local neighbourhoods, lesser-known places
- Cultural Immersion → temples, museums, history, local cuisine, festivals
- Luxury Escape → premium experiences, fine dining, luxury stays
- Budget Journey → affordable activities, street food, budget-friendly stays
- Nature Retreat → parks, wildlife, forests, scenic landscapes
- Romantic Getaway → scenic spots, sunset views, couple activities
- Family Fun → family-friendly attractions, parks, easy walks`
    : '';

  const regionGuide = planStyle
    ? `Each day must visit a DIFFERENT area or sub-region of "${destinationName}" — spread the itinerary across the area, not just one spot.`
    : '';

  const localityGuide = `If "${destinationName}" is a small town, district, or village, cover notable attractions both inside "${destinationName}" and within ~30–50 km of its surrounding area.`;
  const coordsGuide = hasResolvedCoords
    ? `All coordinates must be accurate real decimal numbers near (${Number(placeContext.lat).toFixed(4)}, ${Number(placeContext.lng).toFixed(4)}) for the destination and each attraction.`
    : `All coordinates must be real decimal numbers for the specific location.`;

  const plan1Title = planStyle || 'Classic Explorer';
  const plan2Title = planStyle ? `${planStyle} — Alternative` : 'Hidden Gems';

  const prompt = `You are an expert travel guide. Generate a detailed ${days}-day travel itinerary for "${destinationName}" suited for ${budgetLabel} travellers.
${contextNote ? `${contextNote}\n` : ''}Budget constraints (MUST follow): ${priceGuide}
${styleGuide}
${regionGuide}
${localityGuide}

Return ONLY strict JSON with this exact structure, no markdown:
{
  "description": "3-4 sentence overview of this ${planStyle ? planStyle + ' trip to ' : ''}${destinationName}",
  "coordinates": { "lat": <decimal>, "lng": <decimal> },
  "plans": [
    {
      "title": "${plan1Title}",
      "places": [
        {
          "dayIndex": 1,
          "name": "specific place name within or near ${destinationName}",
          "category": "Nature|History|Culture|Adventure|Beach|Market|Museum|Temple|Monument|Other",
          "description": "2 sentences about this place",
          "coordinates": { "lat": <decimal>, "lng": <decimal> },
          "restaurants": [
            { "name": "restaurant name", "cuisine": "cuisine type", "priceLevel": "${budget}", "rating": 4.5 },
            { "name": "restaurant name 2", "cuisine": "cuisine type", "priceLevel": "${budget}", "rating": 4.3 }
          ],
          "stays": [
            { "name": "stay name", "type": "Hotel|Resort|Hostel|Boutique|Guesthouse", "priceLevel": "${budget}", "rating": 4.4, "priceRange": "$XX/night" },
            { "name": "stay name 2", "type": "Hotel|Resort|Hostel|Boutique|Guesthouse", "priceLevel": "${budget}", "rating": 4.2, "priceRange": "$XX/night" }
          ]
        }
      ]
    },
    {
      "title": "${plan2Title}",
      "places": []
    }
  ]
}
Rules:
- Plan 1 "${plan1Title}": exactly ${numPlaces} places, dayIndex 1 to ${numPlaces}${planStyle ? `, each place must reflect the "${planStyle}" theme and cover a different part of "${destinationName}" or its ~30–50 km surroundings` : ''}
- Plan 2 "${plan2Title}": exactly ${numPlaces} DIFFERENT places, dayIndex 1 to ${numPlaces}
- Each place must have exactly 2 restaurants and 2 stays matching "${budget}" price level
- priceRange in stays MUST match the budget: ${priceGuide}
- ${coordsGuide}`;

  const text = await callGemini(prompt);
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Gemini returned non-JSON for itinerary'); }
  if (!parsed.description || !parsed.coordinates || !Array.isArray(parsed.plans)) {
    throw new Error('Gemini itinerary response missing required fields');
  }
  return parsed;
}

/**
 * Swap a single itinerary day stop with a fresh alternative place via Gemini.
 */
export async function swapTripDay({
  destinationName,
  country = '',
  budget = 'mid-range',
  dayIndex = 1,
  currentPlaceName = '',
  existingPlaceNames = [],
  planStyle = '',
}) {
  const dest = String(destinationName || '').trim();
  if (!dest) {
    throw new Error('destinationName is required');
  }

  const normalizedBudget = BUDGET_PRICE_GUIDE[budget] ? budget : 'mid-range';
  const priceGuide = BUDGET_PRICE_GUIDE[normalizedBudget];
  const locationLabel = country ? `${dest}, ${String(country).trim()}` : dest;

  const excludedNames = Array.from(
    new Set(
      [currentPlaceName, ...(Array.isArray(existingPlaceNames) ? existingPlaceNames : [])]
        .map((n) => String(n || '').trim())
        .filter(Boolean)
    )
  );

  const excludeInstruction =
    excludedNames.length > 0
      ? `DO NOT repeat "${currentPlaceName || excludedNames[0]}" or any of these existing places: ${excludedNames.join(', ')}.`
      : '';

  const styleInstruction = planStyle
    ? `Travel style: "${planStyle}". Choose a replacement stop that fits this style.`
    : '';

  const prompt = `You are an expert travel planner. Suggest ONE replacement stop for Day ${dayIndex} in "${locationLabel}" for a ${normalizedBudget} traveller.
${styleInstruction}
${excludeInstruction}
Budget constraints (MUST follow): ${priceGuide}

Return ONLY strict JSON for ONE replacement day stop, no markdown or extra text:
{
  "name": "specific replacement place name",
  "category": "Nature|History|Culture|Adventure|Beach|Market|Museum|Temple|Monument|Other",
  "description": "2 sentences describing this replacement stop",
  "coordinates": { "lat": <num>, "lng": <num> },
  "restaurants": [
    { "name": "restaurant name", "cuisine": "cuisine type", "priceLevel": "${normalizedBudget}", "rating": 4.5 },
    { "name": "restaurant name 2", "cuisine": "cuisine type", "priceLevel": "${normalizedBudget}", "rating": 4.3 }
  ],
  "stays": [
    { "name": "stay name", "type": "Hotel|Resort|Hostel|Boutique|Guesthouse", "priceLevel": "${normalizedBudget}", "rating": 4.4, "priceRange": "$XX/night" },
    { "name": "stay name 2", "type": "Hotel|Resort|Hostel|Boutique|Guesthouse", "priceLevel": "${normalizedBudget}", "rating": 4.2, "priceRange": "$XX/night" }
  ]
}`;

  const text = await callGemini(prompt);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini returned non-JSON for day swap');
  }

  if (!parsed || typeof parsed !== 'object' || !String(parsed.name || '').trim()) {
    throw new Error('Gemini day swap response missing required name');
  }

  const lat = Number(parsed.coordinates?.lat);
  const lng = Number(parsed.coordinates?.lng);
  const coordinates =
    Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {};

  const restaurants = Array.isArray(parsed.restaurants)
    ? parsed.restaurants.slice(0, 2).map((r) => ({
        name: String(r?.name || ''),
        cuisine: String(r?.cuisine || ''),
        priceLevel: String(r?.priceLevel || normalizedBudget),
        rating: Number.isFinite(Number(r?.rating)) ? Number(r.rating) : undefined,
      }))
    : [];

  const stays = Array.isArray(parsed.stays)
    ? parsed.stays.slice(0, 2).map((s) => ({
        name: String(s?.name || ''),
        type: String(s?.type || ''),
        priceLevel: String(s?.priceLevel || normalizedBudget),
        rating: Number.isFinite(Number(s?.rating)) ? Number(s.rating) : undefined,
        priceRange: String(s?.priceRange || ''),
      }))
    : [];

  return {
    dayIndex: Math.max(1, Number(dayIndex) || 1),
    name: String(parsed.name).trim(),
    category: String(parsed.category || 'Other').trim() || 'Other',
    description: String(parsed.description || '').trim(),
    coordinates,
    restaurants,
    stays,
  };
}
