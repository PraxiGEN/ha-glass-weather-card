import { GlassWeatherCard } from './glass-weather-card';
import { GlassWeatherCardEditor } from './editor';

export { GlassWeatherCard, GlassWeatherCardEditor };
export type { WeatherConfig } from './glass-weather-card';

if (!customElements.get('glass-weather-card')) customElements.define('glass-weather-card', GlassWeatherCard);
if (!customElements.get('glass-weather-card-editor')) customElements.define('glass-weather-card-editor', GlassWeatherCardEditor);

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean }[];
  }
}

const registry = window.customCards || (window.customCards = []);
if (!registry.some((c) => c.type === 'glass-weather-card')) {
  registry.push({
    type: 'glass-weather-card',
    name: 'Glass Weather',
    description: 'Liquid Glass weather: now, the next hours and the week as temperature-range bars.',
    preview: true,
  });
}
