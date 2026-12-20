import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

// A minimal DOM for this file; the built bundle is imported after it exists.
GlobalRegistrator.register({ url: 'http://localhost/' });
// happy-dom's registrator leaves a few animation-frame globals undefined; the card's lighting uses them.
if (typeof globalThis.requestAnimationFrame !== 'function') globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
if (typeof globalThis.cancelAnimationFrame !== 'function') {
  const fn = (id) => clearTimeout(id);
  globalThis.cancelAnimationFrame = fn;
  window.cancelAnimationFrame = fn;
}
after(() => GlobalRegistrator.unregister());
// Removing the cards clears their intervals and observers.
afterEach(() => document.body.replaceChildren());

const bundleUrl = new URL(process.env.CARD_BUNDLE ?? '../../../www/glass-weather-card.js', import.meta.url);
const { GlassWeatherCard } = await import(bundleUrl.href);

const HOUR = 3600000;
const now = new Date();
const iso = (ms) => new Date(ms).toISOString();

/** Hourly: now, +1h … +11h. Condition + precipitation vary by index. */
function makeHourly() {
  const conds = ['sunny', 'partlycloudy', 'rainy', 'cloudy', 'clear-night', 'rainy', 'fog', 'snowy', 'windy', 'pouring', 'lightning', 'hail'];
  return Array.from({ length: 12 }, (_, i) => ({
    datetime: iso(now.getTime() + i * HOUR),
    condition: conds[i],
    temperature: 10 + i,
    precipitation: i === 2 ? 2.34 : i === 5 ? 0.15 : 0,
  }));
}

/** Daily: today + 1 … + 7. Lows 9 8 8 9 9 10 …, highs 12 10 12 11 11 11 … */
function makeDaily() {
  const lows = [9, 8, 8, 9, 9, 10, 11, 12];
  const highs = [12, 10, 12, 11, 11, 11, 13, 14];
  const conds = ['sunny', 'rainy', 'cloudy', 'partlycloudy', 'sunny', 'fog', 'windy', 'snowy'];
  return lows.map((templow, i) => ({
    datetime: iso(now.getTime() + i * 24 * HOUR),
    condition: conds[i],
    templow,
    temperature: highs[i],
    precipitation: i === 0 ? 2.4 : i === 1 ? 0.4 : 0,
  }));
}

function makeHass(overrides = {}) {
  const { service, ...hassOverrides } = overrides;
  const calls = [];
  const daily = makeDaily();
  const hourly = makeHourly();
  const hass = {
    states: {
      'weather.home': {
        entity_id: 'weather.home',
        state: 'partlycloudy',
        last_changed: '2026-12-18T05:00:00.000Z',
        attributes: {
          temperature: 10.4,
          temperature_unit: '°C',
          wind_speed: 18.2,
          wind_bearing: 200,
          wind_speed_unit: 'km/h',
          humidity: 94.2,
          uv_index: 0,
        },
      },
    },
    themes: { darkMode: false },
    locale: { language: 'en-GB' },
    callWS: async (msg) => {
      calls.push(msg);
      if (msg.domain === 'qweather_pro') {
        // Without a service fixture this is a generic weather entity.
        if (!service) throw new Error('Service qweather_pro.get_weather not found');
        const payload = {};
        for (const key of msg.service_data?.keys ?? []) if (key in service) payload[key] = service[key];
        return { response: payload };
      }
      const type = msg.service_data.type;
      return { response: { [msg.target.entity_id]: { forecast: type === 'daily' ? daily : hourly } } };
    },
    ...hassOverrides,
  };
  return { hass, calls };
}

/** Wait until the card's pending update and forecast promises have settled. */
async function settle(card) {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await card.updateComplete;
  }
}

async function mount(config = { entity: 'weather.home' }, hassOverrides = {}) {
  const { hass, calls } = makeHass(hassOverrides);
  const card = document.createElement('glass-weather-card');
  card.setConfig({ entity: 'weather.home', ...config });
  document.body.append(card);
  card.hass = hass;
  await settle(card);
  return { card, hass, calls, root: card.shadowRoot };
}

const q = (root, sel) => root.querySelector(sel);
const qa = (root, sel) => [...root.querySelectorAll(sel)];

test('registers the custom element and the card picker entry', () => {
  assert.ok(customElements.get('glass-weather-card'));
  assert.ok(customElements.get('glass-weather-card-editor'));
  const entry = window.customCards.find((c) => c.type === 'glass-weather-card');
  assert.deepEqual(entry, {
    type: 'glass-weather-card',
    name: 'Glass Weather',
    description: 'Liquid Glass weather: now, the next hours and the week as temperature-range bars.',
    preview: true,
  });
});

test('setConfig only accepts a weather entity', () => {
  const card = document.createElement('glass-weather-card');
  assert.throws(() => card.setConfig({ entity: 'light.kitchen' }), /Select a weather entity/);
  assert.throws(() => card.setConfig({}), /Select a weather entity/);
  assert.doesNotThrow(() => card.setConfig({ entity: 'weather.home' }));
});

test('renders now: temperature, condition, today range and facts', async () => {
  const { root, card } = await mount();
  assert.equal(q(root, '.temp').textContent, '10°');
  assert.equal(q(root, '.cond').textContent, 'Partly cloudy');
  assert.equal(q(root, '.range').textContent, 'H 12°  L 9°');
  // The current-condition icon depends on the wall clock (day icon 07–19, night otherwise).
  const h = new Date().getHours();
  assert.equal(q(root, '.glyph ha-icon').getAttribute('icon'),
    h < 7 || h >= 19 ? 'mdi:weather-night-partly-cloudy' : 'mdi:weather-partly-cloudy');
  assert.match(q(root, '.glyph').getAttribute('style'), /--tint:\s*#ffb340/);
  assert.equal(q(root, 'article').getAttribute('aria-label'), 'Weather: 10°C, Partly cloudy');

  const facts = qa(root, '.fact');
  assert.equal(facts.length, 3);
  assert.equal(facts[0].getAttribute('title'), 'Wind');
  assert.equal(facts[0].textContent.trim(), '18 km/h · Bft 3');
  assert.equal(facts[0].querySelector('ha-icon').getAttribute('icon'), 'mdi:navigation');
  assert.match(facts[0].querySelector('ha-icon').getAttribute('style'), /transform:\s*rotate\(380deg\)/);
  assert.equal(facts[1].getAttribute('title'), 'Humidity');
  assert.equal(facts[1].textContent.trim(), '94%');
  assert.equal(facts[2].getAttribute('title'), 'UV index');
  assert.equal(facts[2].textContent.trim(), 'UV 0');
});

test('omits facts whose attribute is missing and falls back cleanly', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    states: {
      'weather.home': { entity_id: 'weather.home', state: 'rainy', attributes: { temperature: 4.6 } },
    },
  });
  assert.equal(qa(root, '.fact').length, 0);
  assert.equal(q(root, '.temp').textContent, '5°');
  assert.equal(q(root, '.cond').textContent, 'Rain');
  assert.equal(q(root, '.range').textContent, 'H 12°  L 9°');
});

test('renders an empty shell when the entity does not exist yet', async () => {
  const { root } = await mount({ entity: 'weather.home' }, { states: {} });
  assert.equal(q(root, '.temp').textContent, '–');
  assert.equal(q(root, '.range'), null);
  assert.equal(q(root, '.cond'), null);
  assert.equal(q(root, '.glyph'), null);
  assert.equal(q(root, '.facts'), null);
  assert.equal(q(root, '.details'), null);
  assert.equal(q(root, '.hours'), null);
  assert.equal(q(root, '.days'), null);
  assert.equal(q(root, '.side'), null);
  const cls = q(root, 'article').getAttribute('class');
  for (const name of ['no-facts', 'no-details', 'no-hours', 'no-side']) assert.ok(cls.includes(name), name);
});

test('hourly strip: ten cells, "Now" first, rain only from 0.2 mm', async () => {
  const { root } = await mount();
  const hours = qa(root, '.hour');
  assert.equal(hours.length, 10);
  assert.ok(q(root, '.hours'));

  const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit' });
  assert.equal(hours[0].querySelector('.htime').textContent, 'Now');
  assert.equal(hours[1].querySelector('.htime').textContent, fmt.format(new Date(now.getTime() + HOUR)));
  assert.equal(hours[0].querySelector('.htemp').textContent, '10°');
  assert.equal(hours[9].querySelector('.htemp').textContent, '19°');

  // hour 2: 2.34 mm -> "2.3"; hour 5: 0.15 mm -> hidden; others -> empty
  assert.equal(hours[2].querySelector('.rain').textContent, '2.3');
  assert.equal(hours[5].querySelector('.rain').textContent, '');
  assert.equal(hours[1].querySelector('.rain').textContent, '');

  // glyph + tint follow the condition (hour 2 is rainy -> blue, daytime icon)
  assert.equal(hours[2].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-rainy');
  assert.match(hours[2].querySelector('.hglyph').getAttribute('style'), /--tint:\s*#3d9bff/);
  // hour 4 is clear-night -> at any hour the night icon is the same
  assert.equal(hours[4].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-night');
});

test('hourly strip is omitted when there is no hourly forecast', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? makeDaily() : [] } } }),
  });
  assert.equal(q(root, '.hours'), null);
  assert.ok(q(root, 'article').getAttribute('class').includes('no-hours'));
  assert.ok(q(root, '.days'));
});

test('daily rows: shared scale, fill geometry, colours, rain and the now dot', async () => {
  const { root } = await mount();
  const rows = qa(root, '.day');
  assert.equal(rows.length, 6);

  assert.equal(rows[0].querySelector('.dname').textContent, 'Today');
  const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  assert.equal(rows[1].querySelector('.dname').textContent, dayFmt.format(new Date(now.getTime() + 24 * HOUR)));

  // lo = 8, hi = 12, span = 4
  // Today: low 9 -> left 25%, high 12 -> right 0%
  const fill0 = rows[0].querySelector('.fill');
  assert.match(fill0.getAttribute('style'), /left:\s*25%/);
  assert.match(fill0.getAttribute('style'), /right:\s*0%/);
  // tempColor(9) = rgb(57,199,112), tempColor(12) = rgb(120,204,63)
  assert.match(fill0.getAttribute('style'), /linear-gradient\(90deg, rgb\(57,\s?199,\s?112\), rgb\(120,\s?204,\s?63\)\)/);

  // Day 1 (Sat): low 8 -> left 0%, high 10 -> right 50%
  const fill1 = rows[1].querySelector('.fill');
  assert.match(fill1.getAttribute('style'), /left:\s*0%/);
  assert.match(fill1.getAttribute('style'), /right:\s*50%/);

  // Rain: today 2.4 mm -> "2 mm"; day 1 0.4 mm -> hidden
  assert.equal(rows[0].querySelector('.drain').textContent, '2 mm');
  assert.equal(rows[1].querySelector('.drain').textContent, '');

  // Now dot: only on today, current 10.4 with lo 8 / span 4 -> 60%
  assert.equal(qa(root, '.dot').length, 1);
  const dot = rows[0].querySelector('.dot');
  assert.match(dot.getAttribute('style'), /left:\s*60[0-9.]*%/);
  assert.equal(dot.getAttribute('title'), 'Now 10°');
  assert.equal(rows[1].querySelector('.dot'), null);

  // Temps as rounded integers, low first then high
  assert.equal(rows[0].querySelector('.dlow').textContent, '9°');
  assert.equal(rows[0].querySelector('.dhigh').textContent, '12°');
});

test('daily rows are omitted when there is no daily forecast', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? [] : makeHourly() } } }),
  });
  assert.equal(q(root, '.days'), null);
  assert.equal(q(root, '.side'), null);
  assert.equal(qa(root, '.day').length, 0);
  assert.equal(q(root, '.dot'), null);
  const cls = q(root, 'article').getAttribute('class');
  assert.ok(cls.includes('no-side'));
});

test('forecasts come from weather.get_forecasts and are refetched on entity change', async () => {
  const { card, hass, calls, root } = await mount();
  const weatherCalls = () => calls.filter((c) => c.domain === 'weather');
  assert.equal(weatherCalls().length, 2);
  for (const type of ['daily', 'hourly']) {
    const msg = weatherCalls().find((c) => c.service_data.type === type);
    assert.deepEqual(msg, {
      type: 'call_service',
      domain: 'weather',
      service: 'get_forecasts',
      service_data: { type },
      target: { entity_id: 'weather.home' },
      return_response: true,
    });
  }

  // Same last_changed: no refetch, even on a fresh hass object.
  card.hass = { ...hass };
  await settle(card);
  assert.equal(weatherCalls().length, 2);

  // Entity updates (new last_changed): refetch and re-render.
  const hourly = makeHourly();
  hourly[0].temperature = 21;
  const daily = makeDaily();
  daily[0].temperature = 30;
  const next = {
    ...hass,
    states: {
      'weather.home': {
        ...hass.states['weather.home'],
        state: 'sunny',
        last_changed: '2026-12-18T05:30:00.000Z',
        attributes: { ...hass.states['weather.home'].attributes, temperature: 21.4 },
      },
    },
    callWS: async (msg) => {
      calls.push(msg);
      return { response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? daily : hourly } } };
    },
  };
  card.hass = next;
  await settle(card);
  assert.equal(weatherCalls().length, 4);
  assert.equal(q(root, '.temp').textContent, '21°');
  assert.equal(q(root, '.cond').textContent, 'Sunny');
  assert.equal(q(root, '.range').textContent, 'H 30°  L 9°');
  assert.equal(q(root, '.day .dot').getAttribute('title'), 'Now 21°');
});

test('a failed forecast call leaves the card usable', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    callWS: async () => { throw new Error('boom'); },
  });
  assert.equal(q(root, '.temp').textContent, '10°');
  assert.equal(q(root, '.range'), null);
  assert.equal(q(root, '.hours'), null);
  assert.equal(q(root, '.days'), null);
  assert.equal(q(root, '.side'), null);
  const cls = q(root, 'article').getAttribute('class');
  assert.ok(cls.includes('no-hours'));
  assert.ok(cls.includes('no-side'));
});

test('clicking now fires hass-more-info for the entity', async () => {
  const { card, root } = await mount();
  let seen;
  card.addEventListener('hass-more-info', (e) => { seen = e; });
  q(root, '.now').click();
  assert.ok(seen);
  assert.equal(seen.detail.entityId, 'weather.home');
  assert.equal(seen.bubbles, true);
  assert.equal(seen.composed, true);
});

test('appearance: follows the HA theme, can be forced', async () => {
  const { card, hass, root } = await mount();
  const cls = () => q(root, 'article').getAttribute('class');
  assert.equal(cls(), 'weather light auto no-details');

  card.hass = { ...hass, themes: { darkMode: true } };
  await settle(card);
  assert.equal(cls(), 'weather dark auto no-details');

  card.setConfig({ entity: 'weather.home', appearance: 'light' });
  await settle(card);
  assert.equal(cls(), 'weather light auto no-details');

  card.setConfig({ entity: 'weather.home', appearance: 'dark' });
  await settle(card);
  assert.equal(cls(), 'weather dark auto no-details');
});

test('backdrop is opt-in and picks the matching Flatwhite backdrop layer', async () => {
  const { root, card, hass } = await mount();
  assert.equal(q(root, '.card-backdrop'), null);

  card.setConfig({ entity: 'weather.home', backdrop: 'stone' });
  await settle(card);
  assert.equal(q(root, '.card-backdrop').getAttribute('class'), 'card-backdrop stone light');

  card.setConfig({ entity: 'weather.home', backdrop: 'sky' });
  await settle(card);
  const sky = q(root, '.card-backdrop');
  assert.match(sky.getAttribute('class'), /card-backdrop sky light/);
  assert.match(sky.getAttribute('style'), /--c0:/);
  assert.match(sky.getAttribute('style'), /--c4:/);

  // Weather backdrop adapts its palette to the entity's condition.
  card.setConfig({ entity: 'weather.home', backdrop: 'weather', appearance: 'light' });
  await settle(card);
  const weather = q(root, '.card-backdrop');
  assert.match(weather.getAttribute('class'), /card-backdrop weather light/);
  assert.match(weather.getAttribute('style'), /--c0:/);
  const partlyCloudyStyle = weather.getAttribute('style');
  card.hass = { ...hass, states: { ...hass.states, 'weather.home': { ...hass.states['weather.home'], state: 'rainy' } } };
  await settle(card);
  assert.notEqual(q(root, '.card-backdrop').getAttribute('style'), partlyCloudyStyle);

  // Unknown values are ignored.
  card.setConfig({ entity: 'weather.home', backdrop: 'marble' });
  await settle(card);
  assert.equal(q(root, '.card-backdrop'), null);
});

test('effects reflect on the host so glass.css reduced rules apply', async () => {
  const { card, root } = await mount();
  assert.equal(card.getAttribute('effects'), 'full');

  card.setConfig({ entity: 'weather.home', effects: 'reduced' });
  await settle(card);
  assert.equal(card.getAttribute('effects'), 'reduced');

  card.setConfig({ entity: 'weather.home', effects: 'full' });
  await settle(card);
  assert.equal(card.getAttribute('effects'), 'full');
  assert.ok(q(root, 'article.weather'));
});

test('night icons switch after dark', async () => {
  const { root } = await mount({
    entity: 'weather.home',
    appearance: 'dark',
  }, {
    states: {
      'weather.home': {
        entity_id: 'weather.home',
        state: 'sunny',
        attributes: { temperature: 10, temperature_unit: '°C' },
      },
    },
  });
  // The current-condition icon depends on the wall clock (day icon 07–19, night otherwise).
  const h = new Date().getHours();
  const expect = h < 7 || h >= 19 ? 'mdi:weather-night' : 'mdi:weather-sunny';
  assert.equal(q(root, '.glyph ha-icon').getAttribute('icon'), expect);
});

test('getStubConfig picks the first weather entity', () => {
  const hass = { states: { 'light.a': { entity_id: 'light.a', state: 'on', attributes: {} }, 'weather.forecast_home': { entity_id: 'weather.forecast_home', state: 'sunny', attributes: {} } } };
  assert.deepEqual(GlassWeatherCard.getStubConfig(hass), { entity: 'weather.forecast_home' });
  assert.deepEqual(GlassWeatherCard.getStubConfig({ states: {} }), { entity: 'weather.forecast_home' });
});

test('editor keeps the card type and other keys when a field changes', async () => {
  const editor = document.createElement('glass-weather-card-editor');
  editor.setConfig({ type: 'custom:glass-weather-card', entity: 'weather.home', grid_options: { columns: 12 } });
  document.body.append(editor);
  const seen = [];
  editor.addEventListener('config-changed', (ev) => seen.push(ev.detail.config));
  editor.valueChanged({ stopPropagation() {}, detail: { value: { backdrop: 'weather' } } });
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], {
    type: 'custom:glass-weather-card',
    entity: 'weather.home',
    grid_options: { columns: 12 },
    backdrop: 'weather',
  });
});

test('details: extra condition tiles and service AQI', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    apparent_temperature: 8.6,
    pressure: 1017.5,
    pressure_unit: 'hPa',
    visibility: 12,
    visibility_unit: 'km',
  };
  const { root } = await mount({ entity: 'weather.home' }, {
    states: hass.states,
    service: { aqi: { aqi: 48, level: '1', pm2p5: '23.0 μg/m³' } },
  });
  const tiles = qa(root, '.detail');
  assert.equal(tiles.length, 4);
  assert.ok(tiles[0].classList.contains('aqi'));
  assert.equal(q(tiles[0], '.aqi-level').textContent, 'Good');
  assert.match(q(tiles[0], '.dval').textContent, /48/);
  assert.match(tiles[0].getAttribute('style'), /--aqi:\s*#32b857/);
  assert.match(q(tiles[0], '.aqi-dot').getAttribute('style'), /left:\s*16/);
  assert.equal(q(tiles[0], '.aqi-bar').getAttribute('aria-hidden'), 'true');
  assert.match(tiles[0].getAttribute('title'), /AQI 48 · Good · PM2\.5 23/);
  assert.equal(q(tiles[1], '.dlabel').textContent.trim(), 'Feels like');
  assert.equal(q(tiles[1], '.dval').textContent.trim(), '9°');
  assert.equal(q(tiles[2], '.dlabel').textContent.trim(), 'Pressure');
  assert.equal(q(tiles[2], '.dval').textContent.trim(), '1018hPa');
  assert.equal(q(tiles[3], '.dlabel').textContent.trim(), 'Visibility');
  assert.equal(q(tiles[3], '.dval').textContent.trim(), '12km');
  assert.equal(qa(root, '.fact').length, 3, 'extra conditions live in the details block, not the facts row');
});

test('details: labels follow the HA UI language', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    feels_like: 8.6,
    pressure: 1017.5,
    visibility: 12,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, locale: { language: 'zh-Hans' } });
  const tiles = qa(root, '.detail');
  assert.equal(tiles.length, 3);
  assert.equal(q(tiles[0], '.dlabel').textContent.trim(), '体感温度');
  assert.equal(tiles[0].getAttribute('title'), '体感温度');
  assert.equal(q(tiles[0], '.dval').textContent.trim(), '9°');
  assert.equal(q(tiles[1], '.dlabel').textContent.trim(), '气压');
  assert.equal(q(tiles[2], '.dlabel').textContent.trim(), '能见度');
});

test('generic entity: sunrise/sunset live in the facts row; the sidebar footer stays empty', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    sunrise: '06:57',
    sunset: '17:42',
    moon_phase: 'waxing-gibbous',
    wind_gust: 27.1,
    precip_probability: 43,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, locale: { language: 'zh-Hans' } });
  assert.equal(q(root, '.aside'), null, 'no lifestyle indices means no footer at all');
  assert.equal(q(root, '.sun'), null);
  assert.equal(q(root, '.count-picker'), null, 'the count pickers are qweather_pro only');

  // Gust, precipitation probability, sun pills and the moon phase follow in the facts row.
  const facts = qa(root, '.fact');
  assert.equal(facts.length, 8);
  assert.equal(facts[3].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-windy');
  assert.equal(facts[3].getAttribute('title'), '阵风');
  assert.equal(facts[3].textContent.replace(/\s+/g, ' ').trim(), '27 km/h');
  assert.equal(facts[4].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-rainy');
  assert.equal(facts[4].getAttribute('title'), '降水概率');
  assert.equal(facts[4].textContent.trim(), '43%');
  for (const [i, icon, title, value] of [[5, 'mdi:weather-sunset-up', '日出', '06:57'], [6, 'mdi:weather-sunset-down', '日落', '17:42']]) {
    assert.equal(facts[i].classList.contains('fact-sun'), true);
    assert.equal(facts[i].querySelector('ha-icon').getAttribute('icon'), icon);
    assert.equal(facts[i].getAttribute('title'), title);
    assert.equal(facts[i].textContent.trim(), value);
  }
  assert.equal(facts[7].querySelector('ha-icon').getAttribute('icon'), 'mdi:moon-waxing-gibbous');
  assert.equal(facts[7].getAttribute('title'), '月相');
  assert.equal(facts[7].textContent.trim(), '盈凸月');
  assert.equal(qa(root, '.extra').length, 0);
});

test('aside is omitted when the entity has no sun data', async () => {
  const { root } = await mount();
  assert.equal(q(root, '.aside'), null);
});

test('AQI ignores sensors and an air_quality_entity config without service data', async () => {
  const { hass } = makeHass();
  hass.states['sensor.living_room_aqi'] = {
    entity_id: 'sensor.living_room_aqi',
    state: '75',
    attributes: { aqi_value: 75 },
  };
  const { root } = await mount({ entity: 'weather.home', air_quality_entity: 'sensor.living_room_aqi' }, { states: hass.states });
  assert.equal(q(root, '.detail.aqi'), null);
  assert.equal(q(root, '.details'), null);

  const invalid = await mount({ entity: 'weather.home', air_quality_entity: 'sensor.living_room_aqi' }, {
    states: hass.states,
    service: { aqi: { aqi: 'n/a' } },
  });
  assert.equal(q(invalid.root, '.detail.aqi'), null, 'an unusable service AQI does not fall back to the sensor');
});

test('details are omitted when the entity has no extra attributes', async () => {
  const { root } = await mount();
  assert.equal(q(root, '.details'), null);
});

test('editor no longer exposes the air quality sensor picker', async () => {
  const editor = document.createElement('glass-weather-card-editor');
  editor.setConfig({ type: 'custom:glass-weather-card', entity: 'weather.home' });
  document.body.append(editor);
  assert.equal(editor.schema().some((f) => f.name === 'air_quality_entity'), false, 'no air quality field in the editor schema');
  assert.equal('air_quality_entity' in editor.data(), false, 'no air quality value sent to the form');
  const seen = [];
  editor.addEventListener('config-changed', (ev) => seen.push(ev.detail.config));
  editor.valueChanged({ stopPropagation() {}, detail: { value: { backdrop: 'weather' } } });
  assert.equal(seen[0].backdrop, 'weather');
  assert.equal('air_quality_entity' in seen[0], false);
  editor.remove();
});

test('details_style: auto is the default (narrow capsules, wide tiles), capsules/tiles force a style', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    feels_like: 8.6,
    pressure: 1017.5,
  };
  const autoCard = await mount({ entity: 'weather.home' }, { states: hass.states });
  assert.equal(q(autoCard.root, '.weather').classList.contains('auto'), true);
  assert.equal(q(autoCard.root, '.weather').classList.contains('capsules'), false);
  assert.equal(q(autoCard.root, '.details').classList.contains('capsules'), false);
  assert.equal(qa(autoCard.root, '.detail').length, 2);
  const tileCard = await mount({ entity: 'weather.home', details_style: 'tiles' }, { states: hass.states });
  assert.equal(q(tileCard.root, '.weather').classList.contains('auto'), false);
  assert.equal(q(tileCard.root, '.weather').classList.contains('capsules'), false);
  assert.equal(q(tileCard.root, '.details').classList.contains('capsules'), false);
  const capsuleCard = await mount({ entity: 'weather.home', details_style: 'capsules' }, { states: hass.states });
  assert.equal(q(capsuleCard.root, '.details').classList.contains('capsules'), true);
  assert.equal(q(capsuleCard.root, '.weather').classList.contains('capsules'), true);
  assert.equal(q(capsuleCard.root, '.weather').classList.contains('auto'), false);
  // Legacy configs that stored the old `badges` value keep rendering capsules.
  const legacyCard = await mount({ entity: 'weather.home', details_style: 'badges' }, { states: hass.states });
  assert.equal(q(legacyCard.root, '.details').classList.contains('capsules'), true);
  assert.equal(q(legacyCard.root, '.weather').classList.contains('capsules'), true);
  assert.equal(qa(legacyCard.root, '.detail').length, 2);
});

test('editor exposes details_style with auto default and drops it when back to auto', async () => {
  const editor = document.createElement('glass-weather-card-editor');
  editor.setConfig({ type: 'custom:glass-weather-card', entity: 'weather.home' });
  assert.equal(editor.data().details_style, 'auto');
  const legacy = document.createElement('glass-weather-card-editor');
  legacy.setConfig({ type: 'custom:glass-weather-card', entity: 'weather.home', details_style: 'badges' });
  assert.equal(legacy.data().details_style, 'capsules');
  document.body.append(editor);
  const seen = [];
  editor.addEventListener('config-changed', (ev) => seen.push(ev.detail.config));
  editor.valueChanged({ stopPropagation() {}, detail: { value: { details_style: 'capsules' } } });
  assert.equal(seen[0].details_style, 'capsules');
  editor.valueChanged({ stopPropagation() {}, detail: { value: { details_style: 'tiles' } } });
  assert.equal(seen[1].details_style, 'tiles');
  editor.valueChanged({ stopPropagation() {}, detail: { value: { details_style: 'auto' } } });
  assert.equal('details_style' in seen[2], false);
});

test('facts: warning, precipitation amount, wind scale, sunrise/sunset and minutely briefing', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    wind_speed: 18.2,
    wind_scale: 4,
    precip: 1.64,
    precipitation_unit: 'mm',
    sunrise: '06:57',
    sunset: '17:42',
    moon_phase: 'full-moon',
  };
  const service = {
    warning: [{ title: '海上大风防御提醒', color: 'red', level: 'severe', text: '受强冷空气影响，阵风9级。' }],
    minutely_summary: '10分钟后开始下小雨，50分钟后就停了',
    minutely_detail: [
      { fxTime: '2026-12-20T15:55:00+08:00', precip: '0.0' },
      { fxTime: '2026-12-20T16:00:00+08:00', precip: '0.2' },
    ],
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, service });
  const facts = qa(root, '.fact');
  // Warning then its precipitation briefing lead the row; wind and the rest follow.
  assert.deepEqual(facts.map((f) => f.getAttribute('title')), ['海上大风防御提醒 — 受强冷空气影响，阵风9级。', '10分钟后开始下小雨，50分钟后就停了', 'Wind', 'Humidity', 'UV index', 'Precipitation', 'Sunrise', 'Sunset', 'Moon phase']);
  // Warning chip: first, tinted by colour, compact label with the full text as tooltip.
  assert.ok(facts[0].classList.contains('warn'));
  assert.match(facts[0].getAttribute('style'), /--warn:\s*#e5483c/);
  assert.equal(facts[0].querySelector('ha-icon').getAttribute('icon'), 'mdi:alert-decagram');
  assert.equal(facts[0].textContent.trim(), 'Alert');
  assert.equal(facts[0].getAttribute('title'), '海上大风防御提醒 — 受强冷空气影响，阵风9级。');
  // Long briefing chip: a button directly after the warning, with a chevron affordance.
  assert.ok(facts[1].classList.contains('brief'));
  assert.equal(facts[1].tagName, 'BUTTON');
  assert.equal(facts[1].querySelector('ha-icon').getAttribute('icon'), 'mdi:message-text-clock');
  assert.equal(facts[1].textContent.trim(), 'Brief');
  assert.equal(facts[1].getAttribute('title'), '10分钟后开始下小雨，50分钟后就停了');
  assert.equal(facts[1].querySelector('.fact-more').getAttribute('icon'), 'mdi:chevron-right');
  // Explicit wind_scale beats the derived Beaufort number.
  assert.equal(facts[2].textContent.replace(/\s+/g, ' ').trim(), '18 km/h · Bft 4');
  assert.equal(facts[2].querySelector('small').textContent.trim(), '· Bft 4');
  // Current precipitation amount.
  assert.equal(facts[5].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-pouring');
  assert.equal(facts[5].textContent.trim(), '1.6 mm');
  // Moon phase full-moon.
  assert.equal(facts[8].querySelector('ha-icon').getAttribute('icon'), 'mdi:moon-full');
  assert.equal(facts[8].textContent.trim(), 'Full moon');
});

test('facts: warning and briefing hide when inactive; wind scale derives from speed or unit', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    wind_speed: 10,
    wind_speed_unit: 'm/s',
    sunrise: 'bad',
    sunset: '17:42',
    moon_phase: 'not-a-phase',
    precip: 0,
  };
  hass.states['sensor.home_weather_warnings'] = {
    entity_id: 'sensor.home_weather_warnings',
    state: 'without_warning',
    attributes: { title: 'without_warning' },
  };
  hass.states['sensor.home_precipitation_forecast'] = {
    entity_id: 'sensor.home_precipitation_forecast',
    state: 'unknown',
    attributes: {},
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  const facts = qa(root, '.fact');
  assert.deepEqual(facts.map((f) => f.getAttribute('title')), ['Wind', 'Humidity', 'UV index', 'Sunset']);
  // 10 m/s = 36 km/h -> Beaufort 5.
  assert.equal(facts[0].textContent.replace(/\s+/g, ' ').trim(), '10 m/s · Bft 5');
  assert.equal(facts.some((f) => f.classList.contains('warn') || f.classList.contains('brief')), false);
  // Invalid sunrise and unknown moon phase are omitted; valid sunset survives.
  assert.equal(facts[3].classList.contains('fact-sun'), true);
});

test('facts: service data works for qweather_pro entity ids; hourly precipitation seeds the amount', async () => {
  const { hass } = makeHass();
  // A qweather_pro base entity with an arbitrary entity_id: no name guessing is involved.
  const entity = 'weather.qweather_pro_shen_zhen_weather';
  hass.states[entity] = {
    entity_id: entity,
    state: 'rainy',
    last_changed: '2026-12-18T05:00:00.000Z',
    attributes: {
      temperature: 19.5,
      temperature_unit: '°C',
      wind_speed: 6,
      wind_speed_unit: 'km/h',
      humidity: 91,
      uv_index: 0,
      sunrise: '06:57',
      sunset: '17:42',
      moon_phase: 'waxing-gibbous',
    },
  };
  const service = {
    warning: [{ title: '海上大风防御提醒', color: 'gray', level: 'unknown' }],
    minutely_summary: '10分钟后开始下小雨，50分钟后就停了',
    minutely_detail: [{ fxTime: '2026-12-20T16:00:00+08:00', precip: '0.2' }],
  };
  const { root } = await mount({ entity }, { states: hass.states, service });
  const facts = qa(root, '.fact');
  assert.deepEqual(facts.map((f) => f.getAttribute('title')), ['海上大风防御提醒', '10分钟后开始下小雨，50分钟后就停了', 'Wind', 'Humidity', 'UV index', 'Sunrise', 'Sunset', 'Moon phase']);
  assert.match(facts[0].getAttribute('style'), /--warn:\s*#8a94a0/);
  assert.ok(facts[1].classList.contains('brief'));
  // makeHourly()[0].precipitation is 0, so no amount chip without an attribute or forecast rain.
  assert.equal(facts.some((f) => f.getAttribute('title') === 'Precipitation'), false);

  // A current-hour forecast amount seeds the amount chip when the entity has no precip attribute.
  const withRain = makeHass();
  const baseCall = withRain.hass.callWS;
  withRain.hass.callWS = async (msg) => {
    const res = await baseCall(msg);
    if (msg.service_data.type === 'hourly') res.response[msg.target.entity_id].forecast[0].precipitation = 0.8;
    return res;
  };
  const rainMount = await mount({ entity: 'weather.home' }, { states: withRain.hass.states, callWS: withRain.hass.callWS });
  const amount = qa(rainMount.root, '.fact').find((f) => f.getAttribute('title') === 'Precipitation');
  assert.ok(amount);
  assert.equal(amount.querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-pouring');
  assert.equal(amount.textContent.trim(), '0.8 mm');
});

test('facts: moon phase covers all eight phases and warning colour falls back to the level', async () => {
  const phases = [
    ['new-moon', 'mdi:moon-new', 'New moon'],
    ['waxing-crescent', 'mdi:moon-waxing-crescent', 'Waxing crescent'],
    ['first-quarter', 'mdi:moon-first-quarter', 'First quarter'],
    ['waxing-gibbous', 'mdi:moon-waxing-gibbous', 'Waxing gibbous'],
    ['full-moon', 'mdi:moon-full', 'Full moon'],
    ['waning-gibbous', 'mdi:moon-waning-gibbous', 'Waning gibbous'],
    ['last-quarter', 'mdi:moon-last-quarter', 'Last quarter'],
    ['waning-crescent', 'mdi:moon-waning-crescent', 'Waning crescent'],
  ];
  for (const [phase, icon, label] of phases) {
    const { hass } = makeHass();
    hass.states['weather.home'].attributes = { ...hass.states['weather.home'].attributes, moon_phase: phase };
    const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
    const moon = qa(root, '.fact').find((f) => f.getAttribute('title') === 'Moon phase');
    assert.ok(moon, phase);
    assert.equal(moon.querySelector('ha-icon').getAttribute('icon'), icon);
    assert.equal(moon.textContent.trim(), label);
  }
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = { ...hass.states['weather.home'].attributes, moon_phase: 'Waxing_Gibbous' };
  const service = { warning: [{ title: '暴雪预警', level: 'extreme' }] };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, service });
  const warn = qa(root, '.fact').find((f) => f.classList.contains('warn'));
  assert.match(warn.getAttribute('style'), /--warn:\s*#e5483c/);
  const moon = qa(root, '.fact').find((f) => f.getAttribute('title') === 'Moon phase');
  assert.equal(moon.querySelector('ha-icon').getAttribute('icon'), 'mdi:moon-waxing-gibbous');
});

test('facts: warning and briefing pills open a detail popup; backdrop/close dismiss it', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    sunrise: '06:57',
    sunset: '17:42',
  };
  const service = {
    warning: [{
      title: '陕西省气象台发布暴雪蓝色预警',
      color: 'blue',
      level: 'minor',
      sender: '陕西省气象台',
      issued: '2026-12-17T11:02+08:00',
      type_name: '暴雪',
      text: '预计12月17日20时至18日20时，全省大部分地方有小到中雪。',
      instruction: '1. 政府及有关部门按照职责做好防雪灾和防冻害准备工作。\n2. 行人注意防寒防滑。',
    }],
    minutely_summary: '10分钟后开始下小雨，50分钟后就停了',
    minutely_detail: [
      { fxTime: '2026-12-20T15:55:00+08:00', precip: 0 },
      { fxTime: '2026-12-20T16:00:00+08:00', precip: 0.12 },
      { fxTime: '2026-12-20T16:05:00+08:00', precip: 0.24 },
      { fxTime: '2026-12-20T16:10:00+08:00', precip: 0.06 },
    ],
  };
  const { card, root } = await mount({ entity: 'weather.home' }, { states: hass.states, service });

  // Warning pill -> warning detail: full description and safety instructions.
  q(root, '.fact.warn').click();
  await settle(card);
  let dialog = q(root, 'dialog.fact-dialog');
  assert.ok(dialog);
  assert.equal(dialog.open, true);
  assert.equal(dialog.getAttribute('aria-label'), 'Weather warning');
  assert.equal(q(dialog, '.sheet-title').textContent, '陕西省气象台发布暴雪蓝色预警');
  assert.equal(q(dialog, '.sheet-sub').textContent, '暴雪');
  assert.match(q(dialog, '.sheet-glyph').getAttribute('style'), /--accent:\s*#3b82f6/);
  const meta = qa(dialog, '.sheet-meta-item');
  assert.equal(meta.length, 2);
  assert.equal(meta[0].textContent, 'Issued by陕西省气象台');
  assert.equal(meta[1].querySelector('.k').textContent, 'Issued');
  const issuedText = new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date('2026-12-17T11:02+08:00'));
  assert.equal(meta[1].querySelector('.v').textContent, issuedText);
  assert.deepEqual(qa(dialog, '.sheet-text').map((e) => e.textContent), [
    '预计12月17日20时至18日20时，全省大部分地方有小到中雪。',
    '1. 政府及有关部门按照职责做好防雪灾和防冻害准备工作。\n2. 行人注意防寒防滑。',
  ]);
  assert.equal(q(dialog, '.sheet-section h4').textContent, 'Safety instructions');

  // The close button removes the dialog.
  q(dialog, '.sheet-close').click();
  await settle(card);
  assert.equal(q(root, 'dialog.fact-dialog'), null);

  // Clicking the backdrop (the dialog itself) closes it; clicking its content does not.
  q(root, '.fact.warn').click();
  await settle(card);
  dialog = q(root, 'dialog.fact-dialog');
  q(dialog, '.sheet-title').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await settle(card);
  assert.ok(q(root, 'dialog.fact-dialog'), 'content clicks keep the popup open');
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await settle(card);
  assert.equal(q(root, 'dialog.fact-dialog'), null);

  // Briefing pill -> briefing detail with the state summary and 5-minute bars.
  q(root, '.fact.brief').click();
  await settle(card);
  dialog = q(root, 'dialog.fact-dialog');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute('aria-label'), 'Precipitation briefing');
  assert.equal(q(dialog, '.sheet-title').textContent, 'Precipitation briefing');
  assert.equal(q(dialog, '.sheet-sub').textContent, 'Next 2 hours');
  assert.equal(q(dialog, '.sheet-summary').textContent, '10分钟后开始下小雨，50分钟后就停了');
  const bars = qa(dialog, '.sheet-bar');
  assert.equal(bars.length, 4, 'only "HH:MM" reading attributes become bars');
  const localTime = (iso) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const times = service.minutely_detail.map((item) => localTime(item.fxTime));
  assert.deepEqual(qa(dialog, '.sheet-bar-col').map((e) => e.getAttribute('title')), [
    `${times[0]} · 0.0 mm`,
    `${times[1]} · 0.1 mm`,
    `${times[2]} · 0.2 mm`,
    `${times[3]} · 0.1 mm`,
  ]);
  assert.equal(bars[0].classList.contains('zero'), true);
  assert.equal(bars[1].classList.contains('zero'), false);
  assert.match(bars[2].getAttribute('style'), /height:\s*100%/);
  assert.deepEqual(qa(dialog, '.sheet-axis span').map((e) => e.textContent), [times[0], times[2], times[3]]);
  assert.equal(q(dialog, '.sheet-note').textContent, `Peak 0.2 mm · ${times[2]}`);
  // A native close event (Escape) also resets the popup state.
  dialog.dispatchEvent(new Event('close'));
  await settle(card);
  assert.equal(q(root, 'dialog.fact-dialog'), null);

  // Dragging the facts row across a pill must not open its popup.
  const facts = q(root, '.facts');
  Object.defineProperty(facts, 'scrollWidth', { configurable: true, get: () => 430 });
  Object.defineProperty(facts, 'clientWidth', { configurable: true, get: () => 300 });
  const warn = q(root, '.fact.warn');
  warn.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 100, bubbles: true, cancelable: true }));
  facts.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, bubbles: true, cancelable: true }));
  facts.dispatchEvent(new MouseEvent('pointerup', { clientX: 60, bubbles: true }));
  warn.click();
  await settle(card);
  assert.equal(q(root, 'dialog.fact-dialog'), null, 'click that ends a drag is swallowed');
  await new Promise((r) => setTimeout(r, 5));
  warn.click();
  await settle(card);
  assert.ok(q(root, 'dialog.fact-dialog'), 'a real click afterwards opens it again');
});

test('i18n: zh-Hans localises every card string', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    sunrise: '06:57',
    sunset: '17:42',
    wind_gust: 27.1,
    precip_probability: 43,
    feels_like: 8.6,
    pressure: 1017.5,
    visibility: 12,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, locale: { language: 'zh-Hans' } });
  assert.equal(q(root, '.cond').textContent, '晴间多云');
  assert.equal(q(root, '.range').textContent, '高 12°  低 9°');
  assert.equal(q(root, 'article').getAttribute('aria-label'), '天气：10°C，晴间多云');
  assert.equal(q(root, '.now').getAttribute('aria-label'), '打开天气详情');
  assert.equal(q(root, '.hours').getAttribute('aria-label'), '逐小时预报');
  assert.equal(q(root, '.hours .htime').textContent, '现在');
  assert.equal(q(root, '.days').getAttribute('aria-label'), '逐日预报');
  assert.equal(q(root, '.days .dname').textContent, '今天');
  assert.equal(q(root, '.days .dot').getAttribute('title'), '当前 10°');
  assert.deepEqual(qa(root, '.fact').map((f) => f.getAttribute('title')), ['风', '湿度', '紫外线指数', '阵风', '降水概率', '日出', '日落']);
  assert.equal(q(root, '.details').getAttribute('aria-label'), '更多天气数据');
  assert.deepEqual(qa(root, '.detail .dlabel').map((e) => e.textContent.trim()), ['体感温度', '气压', '能见度']);
});

test('i18n: locale fallback — zh-Hant falls back to Simplified Chinese, others to English', async () => {
  const zh = await mount({ entity: 'weather.home' }, { locale: { language: 'zh-Hant-TW' } });
  assert.equal(q(zh.root, '.cond').textContent, '晴间多云');
  assert.equal(q(zh.root, '.hours .htime').textContent, '现在');
  const fr = await mount({ entity: 'weather.home' }, { locale: { language: 'fr-FR' } });
  assert.equal(q(fr.root, '.cond').textContent, 'Partly cloudy');
  assert.equal(q(fr.root, '.hours .htime').textContent, 'Now');
});

test('i18n: unknown condition states fall back to the raw state text', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    states: { 'weather.home': { entity_id: 'weather.home', state: 'volcanic-ash', attributes: { temperature: 10 } } },
  });
  assert.equal(q(root, '.cond').textContent, 'volcanic ash');
});

test('i18n: numeric AQI levels are localised', async () => {
  const { root } = await mount({ entity: 'weather.home' }, {
    service: { aqi: { aqi: 75 } },
    locale: { language: 'zh-Hans' },
  });
  const tile = q(root, '.detail.aqi');
  assert.equal(q(tile, '.dlabel').textContent.trim(), '空气质量');
  assert.equal(q(tile, '.aqi-level').textContent, '良');
  assert.equal(tile.getAttribute('title'), 'AQI 75 · 良');
});

test('i18n: derived AQI bands follow the card language', async () => {
  const zh = await mount({ entity: 'weather.home' }, {
    service: { aqi: { aqi: 48, pm2p5: '23.0 μg/m³' } },
    locale: { language: 'zh-Hans' },
  });
  assert.equal(q(zh.root, '.detail.aqi .aqi-level').textContent, '优');
  const en = await mount({ entity: 'weather.home' }, {
    service: { aqi: { aqi: 48, pm2p5: '23.0 μg/m³' } },
    locale: { language: 'en' },
  });
  assert.equal(q(en.root, '.detail.aqi .aqi-level').textContent, 'Good');
  assert.equal(q(en.root, '.detail.aqi').getAttribute('title'), 'AQI 48 · Good · PM2.5 23');
});

test('editor: labels, select options and fallback text follow the HA UI language', async () => {
  const editor = document.createElement('glass-weather-card-editor');
  editor.setConfig({ type: 'custom:glass-weather-card', entity: 'weather.home' });
  editor.hass = { states: {}, locale: { language: 'zh-Hans' } };
  document.body.append(editor);
  await editor.updateComplete;
  assert.equal(editor.computeLabel({ name: 'entity' }), '天气实体');
  assert.equal(editor.computeLabel({ name: 'backdrop' }), '背景');
  assert.equal(editor.computeLabel({ name: 'unknown_field' }), 'unknown_field');
  const backdrop = editor.schema().find((s) => s.name === 'backdrop');
  assert.deepEqual(backdrop.selector.select.options.map((o) => o.label), [
    '无 — 玻璃悬浮于仪表盘之上',
    '石头',
    '咖啡',
    '天空',
    '天气 — 随天气状况与时间自适应',
  ]);
  assert.equal(editor.shadowRoot.querySelector('p').textContent, '此编辑器需要 Home Assistant 前端环境。');

  editor.hass = { states: {}, locale: { language: 'en' } };
  await editor.updateComplete;
  assert.equal(editor.computeLabel({ name: 'entity' }), 'Weather entity');
  assert.equal(editor.shadowRoot.querySelector('p').textContent, 'This editor needs the Home Assistant frontend.');
});

test('facts row: mouse wheel and drag scroll it sideways; page keeps the wheel at the ends', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    wind_gust: 27,
    precip_probability: 43,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  const facts = q(root, '.facts');
  assert.equal(qa(root, '.fact').length, 5);
  Object.defineProperty(facts, 'scrollWidth', { configurable: true, get: () => 430 });
  Object.defineProperty(facts, 'clientWidth', { configurable: true, get: () => 300 });
  facts.scrollLeft = 0;

  const wheel = new WheelEvent('wheel', { deltaY: 50, cancelable: true, bubbles: true });
  facts.dispatchEvent(wheel);
  assert.equal(facts.scrollLeft, 50);
  assert.equal(wheel.defaultPrevented, true);

  facts.scrollLeft = 130;
  const edge = new WheelEvent('wheel', { deltaY: 50, cancelable: true, bubbles: true });
  facts.dispatchEvent(edge);
  assert.equal(facts.scrollLeft, 130, 'does not trap the page scroll at the end');
  assert.equal(edge.defaultPrevented, false);

  facts.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 100, bubbles: true, cancelable: true }));
  facts.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, bubbles: true, cancelable: true }));
  assert.equal(facts.scrollLeft, 170);
  assert.equal(facts.classList.contains('dragging'), true);
  facts.dispatchEvent(new MouseEvent('pointerup', { clientX: 60, bubbles: true }));
  assert.equal(facts.classList.contains('dragging'), false);
});

test('hours strip: mouse wheel and drag also scroll it sideways', async () => {
  const { hass } = makeHass();
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  const hours = q(root, '.hours');
  assert.ok(qa(root, '.hour').length > 0);
  Object.defineProperty(hours, 'scrollWidth', { configurable: true, get: () => 480 });
  Object.defineProperty(hours, 'clientWidth', { configurable: true, get: () => 300 });
  hours.scrollLeft = 0;

  const wheel = new WheelEvent('wheel', { deltaY: 60, cancelable: true, bubbles: true });
  hours.dispatchEvent(wheel);
  assert.equal(hours.scrollLeft, 60);
  assert.equal(wheel.defaultPrevented, true);

  hours.scrollLeft = 180;
  const edge = new WheelEvent('wheel', { deltaY: 60, cancelable: true, bubbles: true });
  hours.dispatchEvent(edge);
  assert.equal(hours.scrollLeft, 180, 'does not trap the page scroll at the end');
  assert.equal(edge.defaultPrevented, false);

  hours.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 120, bubbles: true, cancelable: true }));
  hours.dispatchEvent(new MouseEvent('pointermove', { clientX: 70, bubbles: true, cancelable: true }));
  assert.equal(hours.scrollLeft, 230);
  assert.equal(hours.classList.contains('dragging'), true);
  hours.dispatchEvent(new MouseEvent('pointerup', { clientX: 70, bubbles: true }));
  assert.equal(hours.classList.contains('dragging'), false);
});

test('zero readings are shown; null and non-numeric attributes are hidden', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    temperature: 0,
    temperature_unit: '°C',
    wind_speed: 0,
    wind_speed_unit: 'km/h',
    wind_bearing: null,
    humidity: 0,
    uv_index: 0,
    wind_gust: null,
    precip_probability: null,
    apparent_temperature: null,
    pressure: null,
    visibility: null,
    dew_point: null,
    cloud_coverage: null,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  assert.equal(q(root, '.temp').textContent, '0°');
  const facts = qa(root, '.fact');
  assert.equal(facts.length, 3);
  // No wind bearing -> a plain wind icon instead of an arrow pointing nowhere.
  assert.equal(facts[0].querySelector('ha-icon').getAttribute('icon'), 'mdi:weather-windy');
  assert.equal(facts[0].textContent.trim(), '0 km/h');
  assert.equal(facts[1].textContent.trim(), '0%');
  assert.equal(facts[2].textContent.trim(), 'UV 0');
  assert.equal(q(root, '.details'), null, 'null detail attributes are missing, not zero');
});

test('an entity with no optional readings omits the facts and details blocks entirely', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    temperature: 10.4,
    temperature_unit: '°C',
    wind_speed: null,
    humidity: 'unknown',
    uv_index: undefined,
    wind_gust: '',
    precip_probability: null,
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  assert.equal(q(root, '.facts'), null);
  assert.equal(q(root, '.details'), null);
  assert.equal(qa(root, '.fact').length, 0);
  const cls = q(root, 'article').getAttribute('class');
  assert.ok(cls.includes('no-facts'));
  assert.ok(cls.includes('no-details'));
  assert.equal(q(root, '.temp').textContent, '10°');
});

test('unavailable and unknown entity states hide the condition and icon, keeping usable readings', async () => {
  for (const state of ['unavailable', 'unknown']) {
    const { root } = await mount(
      { entity: 'weather.home' },
      {
        states: {
          'weather.home': {
            entity_id: 'weather.home',
            state,
            attributes: { temperature: 4.6, wind_speed: 5, wind_speed_unit: 'km/h' },
          },
        },
      },
    );
    assert.equal(q(root, '.cond'), null, state);
    assert.equal(q(root, '.glyph'), null, state);
    assert.equal(q(root, '.temp').textContent, '5°', state);
    assert.equal(qa(root, '.fact').length, 1);
  }
});

test('AQI sensor registrations are never read, even when unavailable with stale attributes', async () => {
  const { hass } = makeHass();
  hass.states['sensor.home_air_quality'] = {
    entity_id: 'sensor.home_air_quality',
    state: 'unavailable',
    attributes: { aqi_value: 48, aqi_level: '1' },
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  assert.equal(q(root, '.detail.aqi'), null);
  assert.equal(q(root, '.details'), null);
});

test('now range keeps whichever of high/low is reported and hides the missing half', async () => {
  const daily = makeDaily();
  const highOnly = daily.map((d, i) => (i === 0 ? { datetime: d.datetime, condition: d.condition, temperature: 12 } : d));
  const high = await mount(
    { entity: 'weather.home' },
    { callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? highOnly : makeHourly() } } }) },
  );
  assert.equal(q(high.root, '.range').textContent, 'H 12°');

  const lowOnly = daily.map((d, i) => (i === 0 ? { datetime: d.datetime, condition: d.condition, templow: 9 } : d));
  const low = await mount(
    { entity: 'weather.home' },
    { callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? lowOnly : makeHourly() } } }) },
  );
  assert.equal(q(low.root, '.range').textContent, 'L 9°');

  const zh = await mount(
    { entity: 'weather.home' },
    {
      locale: { language: 'zh-Hans' },
      callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? lowOnly : makeHourly() } } }),
    },
  );
  assert.equal(q(zh.root, '.range').textContent, '低 9°');

  const neither = daily.map((d, i) => (i === 0 ? { datetime: d.datetime, condition: d.condition } : d));
  const none = await mount(
    { entity: 'weather.home' },
    { callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? neither : makeHourly() } } }) },
  );
  assert.equal(q(none.root, '.range'), null);
});

test('hourly cells hide missing icons and show a dash for missing temperatures', async () => {
  const hourly = makeHourly();
  hourly[0] = { datetime: hourly[0].datetime };
  hourly[1] = { datetime: hourly[1].datetime, temperature: 5 };
  hourly.push({ datetime: 'not-a-date', condition: 'sunny', temperature: 9 });
  const { root } = await mount(
    { entity: 'weather.home' },
    { callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? makeDaily() : hourly } } }) },
  );
  const cells = qa(root, '.hour');
  assert.equal(cells.length, 10);
  assert.equal(cells[0].querySelector('.htemp').textContent, '–');
  assert.equal(cells[0].querySelector('.hglyph').children.length, 0);
  assert.equal(cells[0].querySelector('.rain').textContent, '');
  assert.equal(cells[1].querySelector('.htemp').textContent, '5°');
  assert.equal(cells[1].querySelector('.hglyph').children.length, 0);
  assert.equal(root.textContent.includes('NaN'), false);
  assert.equal(root.textContent.includes('undefined'), false);
});

test('daily rows hide missing temperatures and drop them from the shared scale', async () => {
  const daily = makeDaily();
  daily[0] = { datetime: daily[0].datetime, condition: 'sunny', precipitation: 2.4 };
  daily[1] = { datetime: daily[1].datetime, condition: null, templow: 8 };
  daily.push({ datetime: 'not-a-date', condition: 'rainy', temperature: 50, templow: 40 });
  const { root } = await mount(
    { entity: 'weather.home' },
    { callWS: async (msg) => ({ response: { [msg.target.entity_id]: { forecast: msg.service_data.type === 'daily' ? daily : makeHourly() } } }) },
  );
  const rows = qa(root, '.day');
  assert.equal(rows.length, 6);
  assert.equal(rows[0].querySelector('.dlow').textContent, '–');
  assert.equal(rows[0].querySelector('.dhigh').textContent, '–');
  assert.equal(rows[0].querySelector('.fill'), null);
  assert.equal(rows[0].querySelector('.dot'), null);
  assert.equal(rows[0].querySelector('.drain').textContent, '2 mm');
  assert.ok(rows[0].querySelector('.dglyph ha-icon'));
  assert.equal(rows[1].querySelector('.dlow').textContent, '8°');
  assert.equal(rows[1].querySelector('.dhigh').textContent, '–');
  assert.equal(rows[1].querySelector('.fill'), null);
  assert.equal(rows[1].querySelector('.dglyph ha-icon'), null);
  // Remaining days: lows 8/9/9/10, highs 12/11/11/11 -> lo 8, hi 12, span 4.
  // The invalid 40/50 row must not stretch the scale.
  assert.match(rows[2].querySelector('.fill').getAttribute('style'), /left:\s*0%/);
  assert.match(rows[2].querySelector('.fill').getAttribute('style'), /right:\s*0%/);
  assert.match(rows[3].querySelector('.fill').getAttribute('style'), /left:\s*25%/);
  assert.equal(root.textContent.includes('NaN'), false);
});

test('generic entity: unparseable sunrise is skipped; no sidebar footer is rendered', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    sunrise: 'soon',
    sunset: '17:42',
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states });
  const facts = qa(root, '.fact');
  assert.equal(facts.filter((f) => f.classList.contains('fact-sun')).length, 1);
  assert.equal(q(root, '.aside'), null);
});


const LIFE_INDICES = [
  { type: 'drsg', title: '穿衣指数', title_cn: '穿衣指数', brf: '较舒适', level: '4', txt: '建议着薄外套、开衫牛仔衫裤等服装。' },
  { type: 'sport', title: '运动指数', title_cn: '运动指数', brf: '较不宜', level: '3', txt: '有降水，推荐您在室内进行健身休闲运动。' },
  { type: 'comf', title: '舒适度指数', title_cn: '舒适度指数', brf: '舒适', level: '1' },
  { type: 'gls', title: '太阳镜指数', title_cn: '太阳镜指数', brf: '不需要', level: '1', txt: '不需要佩戴太阳镜。' },
  { bogus: true },
];

test('life: qweather_pro indices fill the wide footer strip and open the detail popup', async () => {
  const base = makeHass();
  const calls = [];
  const { root, card } = await mount(
    { entity: 'weather.home' },
    {
      states: base.hass.states,
      callWS: async (msg) => {
        calls.push(msg);
        if (msg.domain === 'qweather_pro') return { response: { indices: LIFE_INDICES } };
        return base.hass.callWS(msg);
      },
    },
  );
  const lifeCall = calls.find((c) => c.domain === 'qweather_pro' && c.service_data.keys.includes('indices'));
  assert.deepEqual(lifeCall, {
    type: 'call_service',
    domain: 'qweather_pro',
    service: 'get_weather',
    service_data: { keys: ['indices', 'aqi'] },
    target: { entity_id: 'weather.home' },
    return_response: true,
  });
  assert.ok(calls.some((c) => c.domain === 'qweather_pro' && c.service_data.keys.includes('warning')), 'warnings use the fast call');
  const pills = qa(root, '.now-controls .count-chip');
  assert.equal(pills.length, 2, 'qweather_pro keeps the count pills even when no alternative exists');
  assert.deepEqual(pills.map((p) => p.textContent.trim()), ['10h', '6d']);
  assert.ok(pills.every((p) => p.tagName === 'BUTTON'), 'count pills stay clickable controls');
  assert.equal(q(root, '.count-menu'), null);
  assert.equal(q(root, '.weather').classList.contains('has-life'), true);
  assert.ok(q(root, '.aside .life'));
  assert.equal(q(root, '.aside .life').getAttribute('aria-label'), 'Life indices');
  assert.equal(q(root, '.sun'), null, 'the life strip replaces the sun strip');
  const chips = qa(root, '.life-chip');
  assert.equal(chips.length, 4, 'four common indices fill the single-row strip');
  assert.deepEqual(
    chips.map((c) => q(c, '.life-chip-title').textContent),
    ['穿衣', '运动', '舒适度', '太阳镜'],
    'the strip prefers common indices',
  );
  assert.equal(chips[0].tagName, 'BUTTON');
  assert.equal(chips[0].querySelector('ha-icon').getAttribute('icon'), 'mdi:tshirt-crew-outline');
  assert.equal(q(chips[0], '.life-chip-title').textContent, '穿衣');
  assert.equal(q(chips[0], '.life-chip-brf').textContent, '较舒适');
  assert.equal(chips[0].getAttribute('title'), '穿衣指数 · 较舒适');
  assert.equal(chips[1].querySelector('ha-icon').getAttribute('icon'), 'mdi:run');

  chips[2].click();
  await settle(card);
  const dialog = q(root, 'dialog.fact-dialog');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute('aria-label'), 'Life indices');
  assert.equal(q(dialog, '.sheet-title').textContent, 'Life indices');
  const rows = qa(dialog, '.life-row');
  assert.equal(rows.length, 4, 'the popup still lists every index');
  assert.equal(q(rows[0], '.life-name').textContent, '穿衣指数');
  assert.equal(q(rows[0], '.life-badge').textContent, '较舒适');
  assert.equal(q(rows[0], '.life-desc').textContent, '建议着薄外套、开衫牛仔衫裤等服装。');
  assert.equal(rows[0].classList.contains('active'), false);
  assert.equal(rows[2].classList.contains('active'), true, 'the clicked index is highlighted');
  assert.equal(q(rows[2], '.life-desc'), null);
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await settle(card);
  assert.equal(q(root, 'dialog.fact-dialog'), null);

  // Chinese labels: short chip titles and popup copy.
  const zhBase = makeHass();
  const zh = await mount(
    { entity: 'weather.home' },
    {
      states: zhBase.hass.states,
      locale: { language: 'zh-Hans' },
      callWS: async (msg) => {
        if (msg.domain === 'qweather_pro') return { response: { indices: LIFE_INDICES } };
        return zhBase.hass.callWS(msg);
      },
    },
  );
  assert.equal(q(zh.root, '.life-chip-title').textContent, '穿衣');
  q(zh.root, '.life-chip').click();
  await settle(zh.card);
  assert.equal(q(zh.root, 'dialog.fact-dialog').getAttribute('aria-label'), '生活指数');
});

test('life: integrations without the service render no footer or pickers and skip repeated requests', async () => {
  const base = makeHass();
  base.hass.states['weather.home'].attributes = {
    ...base.hass.states['weather.home'].attributes,
    sunrise: '06:57',
    sunset: '17:42',
  };
  const calls = [];
  const { root, card, hass } = await mount(
    { entity: 'weather.home' },
    {
      states: base.hass.states,
      callWS: async (msg) => {
        calls.push(msg);
        if (msg.domain === 'qweather_pro') throw new Error('Service qweather_pro.get_weather not found');
        return base.hass.callWS(msg);
      },
    },
  );
  const indexCalls = () => calls.filter((c) => c.domain === 'qweather_pro').length;
  assert.equal(q(root, '.weather').classList.contains('has-life'), false);
  assert.equal(q(root, '.life'), null);
  assert.equal(q(root, '.aside'), null, 'no indices means the whole footer is gone');
  assert.equal(qa(root, '.sunit').length, 0);
  assert.equal(q(root, '.count-picker'), null, 'generic entities cannot change the forecast counts');
  assert.equal(indexCalls(), 2, 'one fast and one slow service call');
  card.hass = { ...hass, states: { ...hass.states, 'sensor.other': { entity_id: 'sensor.other', state: '1', attributes: {} } } };
  await settle(card);
  assert.equal(indexCalls(), 2, 'failed lookups are cached instead of retried on every hass update');
});

test('facts: warning and briefing pills use two-character labels; inactive ones stay hidden', async () => {
  const { hass } = makeHass();
  hass.states['weather.home'].attributes = {
    ...hass.states['weather.home'].attributes,
    wind_gust: 27.1,
    precip_probability: 43,
  };
  const service = {
    warning: [{ title: '海上大风防御提醒', text: '受强冷空气影响，阵风9级。', color: 'red' }],
    minutely_summary: '10分钟后开始下小雨，50分钟后就停了',
    minutely_detail: [
      { fxTime: '2026-12-20T15:55:00+08:00', precip: 0 },
      { fxTime: '2026-12-20T16:00:00+08:00', precip: 0.2 },
    ],
  };
  const { root } = await mount({ entity: 'weather.home' }, { states: hass.states, service, locale: { language: 'zh-Hans' } });
  const warn = q(root, '.fact.warn');
  const brief = q(root, '.fact.brief');
  assert.ok(warn);
  assert.ok(brief);
  assert.equal(warn.textContent.trim(), '预警');
  assert.equal(warn.getAttribute('aria-label'), '气象预警: 海上大风防御提醒');
  assert.equal(warn.getAttribute('title'), '海上大风防御提醒 — 受强冷空气影响，阵风9级。');
  assert.equal(brief.textContent.trim(), '简报');
  assert.equal(brief.getAttribute('aria-label'), '降水简报: 10分钟后开始下小雨，50分钟后就停了');
  assert.equal(brief.getAttribute('title'), '10分钟后开始下小雨，50分钟后就停了');

  // An empty warning array: the pill is simply absent.
  const noWarn = makeHass();
  const onlyBrief = await mount({ entity: 'weather.home' }, {
    states: noWarn.hass.states,
    service: { warning: [], minutely_summary: '10分钟后开始下小雨', minutely_detail: [{ fxTime: '2026-12-20T16:00:00+08:00', precip: 0.2 }] },
  });
  assert.equal(q(onlyBrief.root, '.fact.warn'), null);
  assert.ok(q(onlyBrief.root, '.fact.brief'));
});

test('facts: precipitation briefing is decided by numeric readings, not summary text', async () => {
  const base = makeHass();
  // All-zero detail: hidden even though the summary announces rain.
  const zero = await mount({ entity: 'weather.home' }, {
    states: base.hass.states,
    service: {
      minutely_summary: '10分钟后开始下小雨',
      minutely_detail: [
        { fxTime: '2026-12-20T15:55:00+08:00', precip: 0 },
        { fxTime: '2026-12-20T16:00:00+08:00', precip: 0 },
      ],
    },
  });
  assert.equal(qa(zero.root, '.fact.brief').length, 0, 'an all-zero series means no rain to brief');

  // No detail at all: hidden regardless of the summary language.
  const noDetail = await mount({ entity: 'weather.home' }, {
    states: base.hass.states,
    service: { minutely_summary: '未来两小时没有降水' },
    locale: { language: 'zh-Hans' },
  });
  assert.equal(qa(noDetail.root, '.fact.brief').length, 0);

  // Any positive reading wins; the summary is only shown as text.
  const rainy = await mount({ entity: 'weather.home' }, {
    states: base.hass.states,
    service: {
      minutely_summary: '未来两小时没有降水',
      minutely_detail: [{ fxTime: '2026-12-20T16:00:00+08:00', precip: 0.2 }],
    },
    locale: { language: 'zh-Hans' },
  });
  const brief = q(rainy.root, '.fact.brief');
  assert.ok(brief, 'readings that show rain win over a stale summary');
  assert.equal(brief.textContent.trim(), '简报');
  assert.equal(brief.getAttribute('title'), '未来两小时没有降水');
});

// ---------------------------------------------------------------- service-backed extras & pickers

/** 48 hourly / 10 daily rows by default — enough for the 48h picker choice. */
function longForecastCalls(hours = 48, days = 10) {
  const hourly = Array.from({ length: hours }, (_, i) => ({
    datetime: iso(now.getTime() + i * HOUR),
    condition: 'sunny',
    temperature: 10 + i,
    precipitation: i === 3 ? 0.6 : 0,
  }));
  const daily = Array.from({ length: days }, (_, i) => ({
    datetime: iso(now.getTime() + i * 24 * HOUR),
    condition: 'sunny',
    templow: 5 + i,
    temperature: 16 + i,
  }));
  return async (msg) => {
    if (msg.domain === 'qweather_pro') return { response: {} };
    const type = msg.service_data.type;
    return { response: { [msg.target.entity_id]: { forecast: type === 'daily' ? daily : hourly } } };
  };
}

test('pickers: qweather_pro only, options filtered by real data, counts persist in localStorage', async () => {
  globalThis.localStorage.clear();
  const callWS = longForecastCalls();
  const { root, card } = await mount({ entity: 'weather.home' }, { callWS });
  assert.equal(qa(root, '.hour').length, 10, 'default 10 hours');
  assert.equal(qa(root, '.day').length, 6, 'default 6 days');
  assert.equal(qa(root, '.count-picker').length, 2);

  q(root, '.hours-picker .count-chip').click();
  await settle(card);
  assert.deepEqual(qa(root, '.hours-picker .count-menu button').map((b) => b.textContent.trim()), ['10h', '24h', '48h'], 'choices follow the rows actually available');
  qa(root, '.hours-picker .count-menu button')[2].click();
  await settle(card);
  assert.equal(qa(root, '.hour').length, 48);
  assert.equal(q(root, '.hours-picker .count-chip').textContent.trim(), '48h');
  assert.equal(globalThis.localStorage.getItem('glass-weather-card:hours:weather.home'), '48');

  q(root, '.days-picker .count-chip').click();
  await settle(card);
  assert.deepEqual(qa(root, '.days-picker .count-menu button').map((b) => b.textContent.trim()), ['6d', '10d'], 'days start at 6');
  qa(root, '.days-picker .count-menu button')[1].click();
  await settle(card);
  assert.equal(qa(root, '.day').length, 10);
  assert.equal(globalThis.localStorage.getItem('glass-weather-card:days:weather.home'), '10');

  const again = await mount({ entity: 'weather.home' }, { callWS: longForecastCalls() });
  assert.equal(qa(again.root, '.hour').length, 48, 'count comes back from localStorage');
  assert.equal(qa(again.root, '.day').length, 10);

  const generic = await mount();
  assert.equal(q(generic.root, '.count-picker'), null, 'generic weather entities never see the pickers');
  globalThis.localStorage.clear();
});

test('pickers: hourly pill stays with only 24 hourly rows and offers just 10h and 24h', async () => {
  globalThis.localStorage.clear();
  const { root, card } = await mount({ entity: 'weather.home' }, { callWS: longForecastCalls(24) });
  assert.ok(q(root, '.hours-picker'), 'the hourly pill never disappears for qweather_pro');
  assert.equal(qa(root, '.hour').length, 10, 'default 10 hours still shown');
  assert.ok(q(root, '.days-picker'), 'day picker remains when ten days exist');
  assert.equal(q(root, '.count-menu'), null, 'menus stay closed until a pill is clicked');
  q(root, '.hours-picker .count-chip').click();
  await settle(card);
  assert.deepEqual(qa(root, '.hours-picker .count-menu button').map((b) => b.textContent.trim()), ['10h', '24h'], 'choices follow the rows actually available');
  globalThis.localStorage.clear();
});

test('pickers: days follow the data — 3 rows show 3d, 7 rows cap to the only 6d choice', async () => {
  globalThis.localStorage.clear();
  const three = await mount({ entity: 'weather.home' }, { callWS: longForecastCalls(48, 3) });
  assert.equal(qa(three.root, '.day').length, 3, 'three available days are all shown');
  const days3 = q(three.root, '.days-picker .count-chip');
  assert.equal(days3.textContent.trim(), '3d');
  assert.equal(days3.tagName, 'SPAN');
  assert.equal(days3.classList.contains('static'), true);
  assert.equal(q(three.root, '.days-picker button'), null, 'no supported choice means no menu');
  assert.equal(q(three.root, '.days').style.maxHeight, '', 'three rows never need a scroll viewport');

  const seven = await mount({ entity: 'weather.home' }, { callWS: longForecastCalls(48, 7) });
  assert.equal(qa(seven.root, '.day').length, 6, 'seven available days still show six');
  assert.equal(q(seven.root, '.days').style.maxHeight, '', 'six rows fit the viewport without scrolling');
  const days7 = q(seven.root, '.days-picker .count-chip');
  assert.equal(days7.tagName, 'BUTTON');
  assert.equal(days7.textContent.trim(), '6d');
  days7.click();
  await settle(seven.card);
  assert.deepEqual(qa(seven.root, '.days-picker .count-menu button').map((b) => b.textContent.trim()), ['6d'], 'only 6d is offered when seven days are the maximum');
  globalThis.localStorage.clear();
});

test('pickers: a stored 10d falls back to 6d when the data only has seven days', async () => {
  globalThis.localStorage.clear();
  globalThis.localStorage.setItem('glass-weather-card:days:weather.home', '10');
  const { root } = await mount({ entity: 'weather.home' }, { callWS: longForecastCalls(48, 7) });
  assert.equal(qa(root, '.day').length, 6);
  assert.equal(q(root, '.days-picker .count-chip').textContent.trim(), '6d');
  globalThis.localStorage.clear();
});

test('pickers: ten days scroll inside a six-row viewport with faded edges', async () => {
  globalThis.localStorage.clear();
  const callWS = longForecastCalls();
  const { root, card } = await mount({ entity: 'weather.home' }, { callWS });
  q(root, '.days-picker .count-chip').click();
  await settle(card);
  qa(root, '.days-picker .count-menu button')[1].click();
  await settle(card);
  const days = q(root, '.days');
  Object.defineProperty(days, 'scrollHeight', { configurable: true, get: () => 410 });
  Object.defineProperty(days, 'clientHeight', { configurable: true, get: () => 252 });
  days.dispatchEvent(new Event('scroll'));
  await settle(card);
  assert.match(days.getAttribute('data-more'), /bottom/);
  days.scrollTop = 120;
  days.dispatchEvent(new Event('scroll'));
  await settle(card);
  assert.match(days.getAttribute('data-more'), /top/);
  assert.match(days.getAttribute('data-more'), /bottom/);
  days.scrollTop = 158;
  days.dispatchEvent(new Event('scroll'));
  await settle(card);
  assert.equal(days.getAttribute('data-more'), 'top');

  const rows = qa(days, '.day');
  assert.equal(rows.length, 10);
  for (const row of rows) row.getBoundingClientRect = () => ({ height: 40 });
  days.style.rowGap = '4px';
  card.syncDayViewport();
  assert.equal(days.style.maxHeight, '260px', 'the six-row viewport follows the rendered row height, not a fixed pixel cap');
  q(root, '.days-picker .count-chip').click();
  await settle(card);
  qa(root, '.days-picker .count-menu button')[0].click();
  await settle(card);
  assert.equal(q(root, '.days').style.maxHeight, '', 'six days fit without a clipped viewport');
  globalThis.localStorage.clear();
});

test('place picker: qweather_pro locations switch the entity shown and persist per card', async () => {
  globalThis.localStorage.clear();
  const SZ = 'weather.qweather_pro_shen_zhen_weather';
  const XA = 'weather.qweather_pro_xi_an_weather';
  const states = {
    [SZ]: {
      entity_id: SZ, state: 'sunny', last_changed: '2026-12-18T05:00:00.000Z',
      attributes: { temperature: 21.4, temperature_unit: '°C', city: '深圳', humidity: 60 },
    },
    [XA]: {
      entity_id: XA, state: 'cloudy', last_changed: '2026-12-18T05:00:00.000Z',
      attributes: { temperature: 8.6, temperature_unit: '°C', city: '西安', humidity: 40 },
    },
  };
  const entities = {
    [SZ]: { platform: 'qweather_pro', device_id: 'dev-sz' },
    [XA]: { platform: 'qweather_pro', device_id: 'dev-xa' },
  };
  const requests = [];
  const makeCallWS = () => async (msg) => {
    requests.push(msg);
    if (msg.domain === 'qweather_pro') return { response: {} };
    const id = msg.target.entity_id;
    const base = id === XA ? 5 : 20;
    if (msg.service_data.type === 'daily') {
      return { response: { [id]: { forecast: Array.from({ length: 10 }, (_, i) => ({ datetime: iso(now.getTime() + i * 24 * HOUR), condition: 'sunny', templow: base + i, temperature: base + 5 + i })) } } };
    }
    return { response: { [id]: { forecast: Array.from({ length: 48 }, (_, i) => ({ datetime: iso(now.getTime() + i * HOUR), condition: 'sunny', temperature: base + i })) } } };
  };
  const overrides = () => ({ states, entities, callWS: makeCallWS(), locale: { language: 'zh-Hans' } });
  const { root, card } = await mount({ entity: SZ }, overrides());
  assert.equal(q(root, '.temp').textContent.trim(), '21°');
  const pickers = qa(root, '.now-controls .count-picker');
  assert.equal(pickers.length, 3);
  assert.deepEqual(pickers.map((p) => p.classList.contains('place-picker') ? 'place' : p.classList.contains('days-picker') ? 'days' : 'hours'), ['place', 'hours', 'days'], 'top to bottom: place, hours, days');
  assert.equal(q(root, '.place-picker .count-chip').textContent.trim(), '深圳');
  assert.equal(q(root, '.place-picker .count-chip').getAttribute('title'), '切换和风天气位置');
  assert.equal(q(root, '.hours-picker .count-chip').getAttribute('title'), '选择显示的小时数', 'count chips expose a hover hint');
  assert.equal(q(root, '.days-picker .count-chip').getAttribute('title'), '选择显示的天数');

  q(root, '.place-picker .count-chip').click();
  await settle(card);
  assert.deepEqual(qa(root, '.place-picker .count-menu button').map((b) => b.textContent.trim()), ['深圳', '西安']);
  qa(root, '.place-picker .count-menu button')[1].click();
  await settle(card);
  assert.equal(q(root, '.temp').textContent.trim(), '9°', 'switching shows the picked location');
  assert.equal(q(root, '.place-picker .count-chip').textContent.trim(), '西安');
  assert.equal(globalThis.localStorage.getItem(`glass-weather-card:place:${SZ}`), XA);
  assert.ok(requests.some((r) => r.domain === 'qweather_pro' && r.target.entity_id === XA), 'service calls follow the picked location');
  assert.ok(requests.some((r) => r.domain === 'weather' && r.target.entity_id === XA), 'forecasts follow the picked location');

  const again = await mount({ entity: SZ }, overrides());
  assert.equal(q(again.root, '.temp').textContent.trim(), '9°', 'the picked location persists');
  assert.equal(q(again.root, '.place-picker .count-chip').textContent.trim(), '西安');

  // A separate card config keeps its own place.
  const first = await mount({ entity: SZ }, overrides());
  q(first.root, '.place-picker .count-chip').click();
  await settle(first.card);
  qa(first.root, '.place-picker .count-menu button')[0].click();
  await settle(first.card);
  assert.equal(globalThis.localStorage.getItem(`glass-weather-card:place:${SZ}`), null, 'picking the configured entity clears the override');
  assert.equal(q(first.root, '.temp').textContent.trim(), '21°');
  globalThis.localStorage.clear();
});

test('place switch: the card stays in place and only its content is refreshed', async () => {
  globalThis.localStorage.clear();
  const SZ = 'weather.qweather_pro_shen_zhen_weather';
  const XA = 'weather.qweather_pro_xi_an_weather';
  const states = {
    [SZ]: {
      entity_id: SZ, state: 'sunny', last_changed: '2026-12-18T05:00:00.000Z',
      attributes: { temperature: 21.4, temperature_unit: '°C', city: '深圳', humidity: 60 },
    },
    [XA]: {
      entity_id: XA, state: 'cloudy', last_changed: '2026-12-18T05:00:00.000Z',
      attributes: { temperature: 8.6, temperature_unit: '°C', city: '西安', humidity: 40 },
    },
  };
  const entities = {
    [SZ]: { platform: 'qweather_pro', device_id: 'dev-sz' },
    [XA]: { platform: 'qweather_pro', device_id: 'dev-xa' },
  };
  const pending = [];
  const makeCallWS = () => (msg) => {
    const id = msg.target.entity_id;
    const answer = () => {
      if (msg.domain === 'qweather_pro') return { response: { warning: [], minutely_summary: '', minutely_detail: [], indices: [], aqi: null } };
      const base = id === XA ? 5 : 20;
      if (msg.service_data.type === 'daily') {
        return { response: { [id]: { forecast: Array.from({ length: 10 }, (_, i) => ({ datetime: iso(now.getTime() + i * 24 * HOUR), condition: 'sunny', templow: base + i, temperature: base + 5 + i })) } } };
      }
      return { response: { [id]: { forecast: Array.from({ length: 48 }, (_, i) => ({ datetime: iso(now.getTime() + i * HOUR), condition: 'sunny', temperature: base + i })) } } };
    };
    if (id !== XA) return Promise.resolve(answer());
    return new Promise((resolve) => pending.push(() => resolve(answer())));
  };
  const { root, card } = await mount({ entity: SZ }, { states, entities, callWS: makeCallWS(), locale: { language: 'zh-Hans' } });
  const before = { hours: qa(root, '.hour'), days: qa(root, '.day'), daysBox: q(root, '.days'), hoursBox: q(root, '.hours'), weather: q(root, '.weather') };
  assert.equal(before.hours.length, 10);
  assert.equal(before.days.length, 6);
  assert.equal(q(root, '.temp').textContent.trim(), '21°');
  assert.equal(q(root, '.hour .htemp').textContent.trim(), '20°');

  q(root, '.place-picker .count-chip').click();
  await settle(card);
  qa(root, '.place-picker .count-menu button')[1].click();
  await card.updateComplete;
  await new Promise((r) => setTimeout(r, 0));

  // Before the new location's responses arrive: live values follow the picked
  // entity, but the old forecast content and its DOM stay untouched (no collapse).
  assert.equal(q(root, '.temp').textContent.trim(), '9°');
  assert.equal(q(root, '.place-picker .count-chip').textContent.trim(), '西安');
  assert.equal(q(root, '.days'), before.daysBox, 'daily list container is not rebuilt');
  assert.equal(q(root, '.hours'), before.hoursBox, 'hourly strip container is not rebuilt');
  assert.equal(q(root, '.weather'), before.weather, 'card frame is not rebuilt');
  assert.deepEqual(qa(root, '.hour'), before.hours, 'old hours stay on screen while loading');
  assert.deepEqual(qa(root, '.day'), before.days, 'old days stay on screen while loading');
  assert.ok(q(root, '.days-picker'), 'pickers stay visible during the switch');
  assert.equal(q(root, '.hour .htemp').textContent.trim(), '20°', 'old hourly values stay until the new ones land');
  assert.equal(pending.length, 4, 'four requests are in flight for the picked location');

  pending.splice(0).forEach((fn) => fn());
  await settle(card);
  assert.equal(qa(root, '.hour').length, 10);
  assert.equal(qa(root, '.day').length, 6);
  assert.equal(q(root, '.hour .htemp').textContent.trim(), '5°', 'hourly values come from the picked location');
  assert.equal(q(root, '.day .dhigh').textContent.trim(), '10°', 'daily values come from the picked location');
  assert.deepEqual(qa(root, '.hour'), before.hours, 'hourly items are updated in place, not re-created');
  assert.deepEqual(qa(root, '.day'), before.days, 'daily rows are updated in place, not re-created');
  assert.equal(q(root, '.days'), before.daysBox, 'daily list container is reused after the data lands');
  assert.equal(q(root, '.weather'), before.weather, 'card frame is reused after the data lands');
  globalThis.localStorage.clear();
});

test('pickers: stay visible for a single qweather location; generic weather entities render none', async () => {
  globalThis.localStorage.clear();
  const SZ = 'weather.qweather_pro_shen_zhen_weather';
  const one = {
    states: { [SZ]: { entity_id: SZ, state: 'sunny', last_changed: '2026-12-18T05:00:00.000Z', attributes: { temperature: 21, temperature_unit: '°C', city: '深圳' } } },
    entities: { [SZ]: { platform: 'qweather_pro', device_id: 'dev-sz' } },
  };
  const { root } = await mount({ entity: SZ }, one);
  const placeChip = q(root, '.place-picker .count-chip');
  assert.ok(placeChip, 'the place pill stays for a single qweather location');
  assert.equal(placeChip.tagName, 'SPAN');
  assert.equal(placeChip.classList.contains('static'), true);
  assert.equal(placeChip.textContent.trim(), '深圳');
  assert.equal(q(root, '.place-picker button'), null, 'no place options means no switcher button');
  assert.equal(qa(root, '.now-controls .count-picker').length, 3, 'place, hours and days pills are always present for qweather_pro');
  assert.equal(q(root, '.hours-picker .count-chip').textContent.trim(), '10h');
  assert.equal(q(root, '.days-picker .count-chip').textContent.trim(), '6d');
  assert.equal(q(root, '.hours-picker .count-chip').tagName, 'BUTTON', 'hour pill stays a picker button');
  assert.equal(q(root, '.days-picker .count-chip').tagName, 'BUTTON', 'day pill stays a picker button');

  const generic = await mount({ entity: 'weather.home' }, { entities: { 'weather.home': { platform: 'met', device_id: 'dev-met' } } });
  assert.equal(q(generic.root, '.now-controls'), null, 'generic entities render no controls column');
  assert.equal(q(generic.root, '.place-picker'), null);
  assert.equal(q(generic.root, '.count-picker'), null);
});

test('service calls: fast extras and slow indices/AQI have independent TTLs', async () => {
  const base = makeHass();
  const calls = [];
  const service = { warning: [], indices: [], aqi: { aqi: 42, level: 1 } };
  const { card, hass } = await mount({ entity: 'weather.home' }, {
    states: base.hass.states,
    service,
    callWS: async (msg) => {
      calls.push(msg);
      if (msg.domain === 'qweather_pro') {
        const payload = {};
        for (const key of msg.service_data.keys) if (key in service) payload[key] = service[key];
        return { response: payload };
      }
      return base.hass.callWS(msg);
    },
  });
  const fast = () => calls.filter((c) => c.domain === 'qweather_pro' && c.service_data.keys.includes('warning')).length;
  const slow = () => calls.filter((c) => c.domain === 'qweather_pro' && c.service_data.keys.includes('indices')).length;
  assert.equal(fast(), 1);
  assert.equal(slow(), 1);
  card.hass = { ...hass };
  await settle(card);
  assert.equal(fast(), 1, 'the 1-minute cache holds on a plain hass update');
  assert.equal(slow(), 1);
  card.extrasAt = 0;
  card.indicesAt = Date.now();
  card.hass = { ...hass };
  await settle(card);
  assert.equal(fast(), 2, 'only the fast block refreshes');
  assert.equal(slow(), 1, 'the 30-minute block stays cached');
});

test('service AQI renders in the card language without needing a sensor', async () => {
  const base = makeHass();
  const { root } = await mount({ entity: 'weather.home' }, {
    states: base.hass.states,
    service: { aqi: { aqi: 75, level: '2', pm2p5: '23 μg/m³' } },
    locale: { language: 'zh-Hans' },
  });
  const tile = q(root, '.detail.aqi');
  assert.ok(tile);
  assert.equal(q(tile, '.aqi-level').textContent, '良', 'AQI level 2 maps to the card language, not the raw text');
  assert.match(tile.getAttribute('title'), /AQI 75/);
  assert.match(tile.getAttribute('title'), /PM2\.5 23/);
});
