import { useState } from 'react';

const BUDGET_TIERS = ['budget', 'mid-range', 'luxury'];

const CURRENCIES = [
  { code: 'USD', label: 'USD $', symbol: '$', rate: 1,    locale: 'en-US' },
  { code: 'INR', label: 'INR ₹', symbol: '₹', rate: 83,   locale: 'en-IN' },
  { code: 'EUR', label: 'EUR €', symbol: '€', rate: 0.92, locale: 'en-US' },
  { code: 'GBP', label: 'GBP £', symbol: '£', rate: 0.79, locale: 'en-US' },
];

// USD baseline daily rates (stay is per room/night; meal is per meal/person; act is per person/day)
const COST_GUIDE_USD = {
  budget: {
    stayMin: 15,
    stayMax: 40,
    mealMin: 5,
    mealMax: 15,
    actMin: 5,
    actMax: 15,
    label: 'Budget',
    color: 'text-green-600',
    bg: 'bg-green-50',
    border: 'border-green-200',
    pillActive: 'bg-green-600 text-white border-green-600',
  },
  'mid-range': {
    stayMin: 65,
    stayMax: 120,
    mealMin: 15,
    mealMax: 40,
    actMin: 15,
    actMax: 35,
    label: 'Mid-Range',
    color: 'text-yellow-600',
    bg: 'bg-yellow-50',
    border: 'border-yellow-200',
    pillActive: 'bg-amber-500 text-white border-amber-500',
  },
  luxury: {
    stayMin: 200,
    stayMax: 500,
    mealMin: 50,
    mealMax: 120,
    actMin: 50,
    actMax: 120,
    label: 'Luxury',
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    border: 'border-purple-200',
    pillActive: 'bg-purple-600 text-white border-purple-600',
  },
};

// Tuned INR rates — used for India destinations when INR is selected
const COST_GUIDE_INR = {
  budget:      { stayMin: 1200,  stayMax: 3500,  mealMin: 300,  mealMax: 800,  actMin: 400,  actMax: 1000 },
  'mid-range': { stayMin: 5000,  stayMax: 10000, mealMin: 800,  mealMax: 2500, actMin: 1000, actMax: 2500 },
  luxury:      { stayMin: 15000, stayMax: 50000, mealMin: 3000, mealMax: 8000, actMin: 3500, actMax: 10000 },
};

function isIndia(country) {
  if (!country) return false;
  return country.trim().toLowerCase() === 'india';
}

function fmt(val, symbol, locale) {
  return `${symbol}${Math.round(val).toLocaleString(locale)}`;
}

function range(min, max, symbol, locale) {
  return max ? `${fmt(min, symbol, locale)} – ${fmt(max, symbol, locale)}` : `${fmt(min, symbol, locale)}+`;
}

// country prop: pass destination country for default currency detection (undefined = USD)
export default function TripCostSummary({ budget = 'mid-range', days = 5, country }) {
  const initialBudget = COST_GUIDE_USD[budget] ? budget : 'mid-range';
  const defaultCurrency = isIndia(country) ? 'INR' : 'USD';

  const [travelers, setTravelers] = useState(1);
  const [selectedBudget, setSelectedBudget] = useState(initialBudget);
  const [currency, setCurrency] = useState(defaultCurrency);

  const d = Math.max(1, Number(days) || 5);
  const rooms = Math.ceil(travelers / 2);

  const meta = COST_GUIDE_USD[selectedBudget] || COST_GUIDE_USD['mid-range'];
  const currencyMeta = CURRENCIES.find((c) => c.code === currency) || CURRENCIES[0];
  const useTunedINR = isIndia(country) && currency === 'INR';

  const rates = useTunedINR ? COST_GUIDE_INR[selectedBudget] : meta;
  const multiplier = useTunedINR ? 1 : currencyMeta.rate;

  const stayUnitMin = Math.round(rates.stayMin * multiplier);
  const stayUnitMax = Math.round(rates.stayMax * multiplier);
  const mealUnitMin = Math.round(rates.mealMin * multiplier);
  const mealUnitMax = Math.round(rates.mealMax * multiplier);
  const actUnitMin  = Math.round(rates.actMin  * multiplier);
  const actUnitMax  = Math.round(rates.actMax  * multiplier);

  const stayTotal  = [stayUnitMin * d * rooms, stayUnitMax * d * rooms];
  const mealTotal  = [mealUnitMin * d * 3 * travelers, mealUnitMax * d * 3 * travelers];
  const actTotal   = [actUnitMin * d * travelers, actUnitMax * d * travelers];
  const grandTotal = [
    stayTotal[0] + mealTotal[0] + actTotal[0],
    stayTotal[1] + mealTotal[1] + actTotal[1],
  ];

  const minSum   = grandTotal[0] || 1;
  const stayPct  = Math.round((stayTotal[0] / minSum) * 100);
  const mealPct  = Math.min(100 - stayPct, Math.round((mealTotal[0] / minSum) * 100));
  const otherPct = Math.max(0, 100 - stayPct - mealPct);

  const { symbol, locale } = currencyMeta;

  return (
    <div className={`bg-white rounded-2xl shadow-sm border ${meta.border} p-5 mt-8`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">💰</span>
          <h3 className="font-bold text-[#0F172A]">Estimated Trip Cost</h3>
        </div>
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${meta.bg} ${meta.color}`}>
          {meta.label} · {d} day{d !== 1 ? 's' : ''} · {travelers} traveler{travelers !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Interactive controls */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-gray-100">
        {/* Travelers stepper */}
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold text-gray-500">Travelers</span>
          <div className="inline-flex items-center rounded-xl border border-gray-200 bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setTravelers((t) => Math.max(1, t - 1))}
              disabled={travelers <= 1}
              aria-label="Decrease travelers"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold text-[#0F172A] hover:bg-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              -
            </button>
            <span className="w-8 text-center text-sm font-bold text-[#0F172A] tabular-nums">
              {travelers}
            </span>
            <button
              type="button"
              onClick={() => setTravelers((t) => Math.min(10, t + 1))}
              disabled={travelers >= 10}
              aria-label="Increase travelers"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold text-[#0F172A] hover:bg-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              +
            </button>
          </div>
          <span className="text-xs text-gray-400">
            ({rooms} room{rooms !== 1 ? 's' : ''})
          </span>
        </div>

        {/* Budget tier pills + currency selector */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Budget tier">
            {BUDGET_TIERS.map((tier) => {
              const tierMeta = COST_GUIDE_USD[tier];
              const active = selectedBudget === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setSelectedBudget(tier)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? tierMeta.pillActive
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {tierMeta.label}
                </button>
              );
            })}
          </div>

          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label="Currency"
            className="text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Breakdown rows */}
      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 text-gray-600">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0" />
            Accommodation ({d} night{d !== 1 ? 's' : ''} · {rooms} room{rooms !== 1 ? 's' : ''})
          </span>
          <span className="font-semibold text-[#0F172A]">{range(...stayTotal, symbol, locale)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 text-gray-600">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 shrink-0" />
            Food &amp; Drinks (3 meals/day × {travelers})
          </span>
          <span className="font-semibold text-[#0F172A]">{range(...mealTotal, symbol, locale)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 text-gray-600">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
            Activities &amp; Misc ({travelers} traveler{travelers !== 1 ? 's' : ''})
          </span>
          <span className="font-semibold text-[#0F172A]">{range(...actTotal, symbol, locale)}</span>
        </div>
      </div>

      {/* Stacked progress bar */}
      <div className="h-2 rounded-full overflow-hidden flex mb-3 bg-gray-100">
        <div className="bg-indigo-500 transition-all duration-300" style={{ width: `${stayPct}%` }} />
        <div className="bg-cyan-500 transition-all duration-300" style={{ width: `${mealPct}%` }} />
        <div className="bg-amber-400 transition-all duration-300" style={{ width: `${otherPct}%` }} />
      </div>

      {/* Bar legend */}
      <div className="flex gap-4 mb-4 text-xs text-gray-400">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />Stay ({stayPct}%)</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0" />Food ({mealPct}%)</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />Activities ({otherPct}%)</span>
      </div>

      {/* Total */}
      <div className={`flex items-center justify-between ${meta.bg} rounded-xl px-4 py-3`}>
        <span className="text-sm font-bold text-[#0F172A]">Total Estimate</span>
        <span className={`text-xl font-bold ${meta.color}`}>{range(...grandTotal, symbol, locale)}</span>
      </div>

      <p className="text-xs text-gray-400 mt-2 text-center">
        * Average {meta.label.toLowerCase()} costs for {travelers} traveler{travelers !== 1 ? 's' : ''} ({rooms} room{rooms !== 1 ? 's' : ''}) in {currency}. Actual prices may vary by season and availability.
      </p>
    </div>
  );
}
