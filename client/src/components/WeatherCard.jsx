import { useEffect, useState } from 'react';
import { isValidCoords } from '../utils/geoUtils';

function mapWmoCode(code) {
  if (code === 0) return { emoji: '☀️', label: 'Clear' };
  if (code === 1 || code === 2) return { emoji: '⛅', label: 'Partly Cloudy' };
  if (code === 3) return { emoji: '☁️', label: 'Overcast' };
  if (code === 45 || code === 48) return { emoji: '🌫️', label: 'Fog' };
  if (code >= 51 && code <= 57) return { emoji: '🌦️', label: 'Drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { emoji: '🌧️', label: 'Rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { emoji: '❄️', label: 'Snow' };
  if (code >= 95 && code <= 99) return { emoji: '⛈️', label: 'Thunderstorm' };
  return { emoji: '🌤️', label: 'Fair' };
}

function formatDayLabel(dateStr, index) {
  if (index === 0) return 'Today';
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

export default function WeatherCard({ lat, lng, name }) {
  const hasCoords = Boolean(lat && lng) && isValidCoords({ lat, lng });
  const coordKey = hasCoords ? `${Number(lat)},${Number(lng)}` : '';

  const [weatherState, setWeatherState] = useState({ key: '', data: null, error: false });

  useEffect(() => {
    if (!hasCoords) return;

    const controller = new AbortController();
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
      `&longitude=${encodeURIComponent(lng)}` +
      `&current=temperature_2m,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
      `&timezone=auto&forecast_days=5`;

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Weather unavailable');
        return res.json();
      })
      .then((json) => {
        setWeatherState({ key: coordKey, data: json, error: false });
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setWeatherState({ key: coordKey, data: null, error: true });
      });

    return () => controller.abort();
  }, [hasCoords, coordKey, lat, lng]);

  if (!hasCoords) return null;

  // Loading skeleton while fetching for current coordinates
  if (weatherState.key !== coordKey) {
    return (
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 mb-8 animate-pulse">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-36 bg-gray-200 rounded" />
            <div className="h-7 w-28 bg-gray-200 rounded" />
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="w-14 h-16 bg-gray-100 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Fail silently / hide cleanly on network error
  if (weatherState.error || !weatherState.data?.current) {
    return null;
  }

  const { current, daily } = weatherState.data;
  const currentCondition = mapWmoCode(current.weather_code);
  const days = (daily?.time || []).map((dateStr, i) => ({
    dateStr,
    label: formatDayLabel(dateStr, i),
    condition: mapWmoCode(daily.weather_code?.[i]),
    max: Math.round(daily.temperature_2m_max?.[i]),
    min: Math.round(daily.temperature_2m_min?.[i]),
  }));

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 mb-8">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Current weather */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-2xl shrink-0">
            {currentCondition.emoji}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Live Weather{name ? ` · ${name}` : ''}
            </p>
            <div className="flex items-baseline gap-2.5 mt-0.5 flex-wrap">
              <span className="text-2xl font-bold text-[#0F172A]">
                {Math.round(current.temperature_2m)}°C
              </span>
              <span className="text-sm font-medium text-gray-700">
                {currentCondition.label}
              </span>
              {Number.isFinite(current.wind_speed_10m) && (
                <span className="text-xs text-gray-500">
                  💨 {Math.round(current.wind_speed_10m)} km/h
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 5-day forecast strip */}
        {days.length > 0 && (
          <div className="grid grid-cols-5 gap-2">
            {days.map((d) => (
              <div
                key={d.dateStr}
                className="bg-[#F8FAFC] border border-gray-100 rounded-xl px-2.5 py-2 text-center"
              >
                <p className="text-[11px] font-semibold text-gray-500">{d.label}</p>
                <p className="text-lg my-0.5" title={d.condition.label}>
                  {d.condition.emoji}
                </p>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {d.max}° <span className="text-gray-400 font-normal">/ {d.min}°</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
