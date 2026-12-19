// Live weather for the TV behind Ashley's desk, from Open-Meteo (free, no key or account).
// The TV is built in: it always shows the weather where Room 439 is. To move it, change
// OFFICE_WEATHER below (latitude and longitude, and F or C).
import { state } from './state.js';

export const OFFICE_WEATHER ={ name: 'Madison, WI', lat: 43.0731, lon: -89.4012, unit: 'F' };

let current = null;
let timer = null;

// WMO weather codes, grouped into the pictures the TV can draw.
function kindOf(code) {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

/**
 * The weather right now. Testing: Settings → Testing → Weather can pretend it's another kind
 * (state.settings.weatherOverride); the temperature and forecast stay the real ones.
 */
export const weatherNow = () => {
  const fake = state.settings && state.settings.weatherOverride;
  return fake && current ? { ...current, kind: fake } : current;
};

export const KIND_LABEL = {
  clear: ['☀️', 'Clear'], partly: ['⛅', 'Partly cloudy'], cloudy: ['☁️', 'Cloudy'], fog: ['🌫️', 'Foggy'],
  drizzle: ['🌦️', 'Drizzle'], rain: ['🌧️', 'Rain'], snow: ['🌨️', 'Snow'], storm: ['⛈️', 'Thunderstorms'],
};

async function load(loc) {
  const metric = loc.unit === 'C';
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${loc.lat}&longitude=${loc.lon}&timezone=auto&forecast_days=4`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day'
    + '&hourly=temperature_2m,weather_code,precipitation_probability'
    + '&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max'
    + `&temperature_unit=${metric ? 'celsius' : 'fahrenheit'}&wind_speed_unit=${metric ? 'kmh' : 'mph'}`;
  const res = await fetch(url);
  if (!res.ok) return;
  const data = await res.json();
  const c = data.current;
  if (!c) return;
  // the next 6 hours, starting from the current hour at the city
  const hourly = data.hourly || { time: [] };
  const start = Math.max(0, hourly.time.findIndex((t) => t >= c.time.slice(0, 13)));
  const hours = hourly.time.slice(start, start + 6).map((t, i) => ({
    time: t, temp: hourly.temperature_2m[start + i], kind: kindOf(hourly.weather_code[start + i]), rain: hourly.precipitation_probability ? hourly.precipitation_probability[start + i] : null,
  }));
  const daily = data.daily || { time: [] };
  const days = daily.time.map((t, i) => ({
    date: t, hi: daily.temperature_2m_max[i], lo: daily.temperature_2m_min[i], kind: kindOf(daily.weather_code[i]), rain: daily.precipitation_probability_max ? daily.precipitation_probability_max[i] : null,
  }));
  current = {
    temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m,
    windUnit: metric ? 'km/h' : 'mph', unit: metric ? 'C' : 'F', kind: kindOf(c.weather_code), isDay: !!c.is_day,
    place: loc.name, hours, days, at: Date.now(),
  };
}

/** Start (or restart) checking the weather every 15 minutes. */
export function watchWeather(loc = OFFICE_WEATHER) {
  if (timer) clearInterval(timer);
  timer = null;
  current = null;
  if (!loc) return;
  const tick = () => load(loc).catch(() => { /* keep the last reading if a check fails */ });
  tick();
  timer = setInterval(tick, 15 * 60 * 1000);
}
