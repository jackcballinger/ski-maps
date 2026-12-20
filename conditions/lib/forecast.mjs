// The snow and weather forecast for each area's top and bottom lift stations, from Open-Meteo (open-meteo.com),
// whose data is CC BY 4.0: "Weather data by Open-Meteo.com". One request for many points at once.

export const API = 'https://api.open-meteo.com/v1/forecast';
export const DAILY = ['snowfall_sum', 'temperature_2m_max', 'temperature_2m_min', 'wind_speed_10m_max', 'wind_gusts_10m_max', 'sunrise', 'sunset'];
export const HOURLY = ['freezing_level_height'];

/** The request for [points] ({ lat, lon, ele }), three days from today in each point's own time zone. */
export function forecastUrl(points, days = 3) {
  const f = (k, d) => points.map(p => Number(p[k]).toFixed(d)).join(',');
  const q = new URLSearchParams({
    latitude: f('lat', 4), longitude: f('lon', 4), elevation: f('ele', 0),
    daily: DAILY.join(','), hourly: HOURLY.join(','),
    timezone: 'auto', forecast_days: String(days), wind_speed_unit: 'kmh',
  });
  return `${API}?${q}`;
}

const round = (v, step = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v / step) * step : null);
const clock = s => (typeof s === 'string' && /T\d{2}:\d{2}/.test(s) ? s.slice(11, 16) : null);

/**
 * The day-by-day forecast for one area from the answers for its top and bottom points: snowfall (cm), the freezing
 * level in the skiing day (the average of 09:00–16:00, m), temperatures at the top and bottom, the wind at the top,
 * and today's sunrise and sunset. null when the answers aren't usable.
 */
export function areaForecast(top, bottom, ele) {
  const td = top?.daily, bd = bottom?.daily;
  if (!td?.time?.length || !bd?.time?.length) return null;
  const hours = top.hourly ?? {};
  const days = td.time.map((date, i) => {
    const j = bd.time.indexOf(date);
    const day = (hours.time ?? []).map((t, k) => [t, hours.freezing_level_height?.[k]])
      .filter(([t, v]) => t.startsWith(date) && +t.slice(11, 13) >= 9 && +t.slice(11, 13) <= 16 && typeof v === 'number');
    return {
      date,
      snow_top_cm: round(td.snowfall_sum?.[i], 0.5),
      snow_bottom_cm: j < 0 ? null : round(bd.snowfall_sum?.[j], 0.5),
      freezing_m: day.length ? round(day.reduce((s, [, v]) => s + v, 0) / day.length, 50) : null,
      top: { min: round(td.temperature_2m_min?.[i]), max: round(td.temperature_2m_max?.[i]), wind_kmh: round(td.wind_speed_10m_max?.[i]), gust_kmh: round(td.wind_gusts_10m_max?.[i]) },
      bottom: j < 0 ? null : { min: round(bd.temperature_2m_min?.[j]), max: round(bd.temperature_2m_max?.[j]) },
    };
  });
  return {
    timezone: top.timezone ?? null,
    top_m: ele.top, bottom_m: ele.bottom,
    sunrise: clock(bd.sunrise?.[0]), sunset: clock(bd.sunset?.[0]),
    days,
  };
}
