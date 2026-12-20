> 有关中文版本，请参阅 [简体中文](README_CN.md)

# Glass Weather Card

[![Release](https://img.shields.io/github/v/release/PraxiGEN/ha-glass-weather-card)](https://github.com/PraxiGEN/ha-glass-weather-card/releases)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/PraxiGEN/ha-glass-weather-card/blob/main/LICENSE)
[![HACS](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://www.hacs.xyz/docs/faq/custom_repositories/)

## A Liquid Glass weather card for Home Assistant Lovelace.

Works with any Home Assistant `weather` entity; with QWeather Pro (`qweather_pro`) it also reads alerts, precipitation briefings, lifestyle indices and air quality, and can switch between its locations. A standalone TypeScript + Lit reimplementation with no third-party chart libraries.

<table align="center">
  <tr>
    <td colspan="2" align="center">
      <a href="img/Glass-宽版-深色.jpeg"><img src="img/Glass-宽版-深色.jpeg" width="600" alt="Glass Weather Card, wide dark"></a>
      <br>QWeather (wide, dark)
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="img/通用-窄版-天气.jpeg"><img src="img/通用-窄版-天气.jpeg" width="240" alt="Glass Weather Card, generic weather entity narrow"></a>
      <br>Generic (narrow)
    </td>
    <td align="center">
      <a href="img/Glass-窄版-和风.jpeg"><img src="img/Glass-窄版-和风.jpeg" width="240" alt="Glass Weather Card, QWeather narrow"></a>
      <br>QWeather (narrow)
    </td>
  </tr>
</table>

## ✨ Core Features

- 🥂 **Liquid Glass look**: frosted glass styling that follows the HA theme by default (light / dark can be forced), with an optional Flatwhite page backdrop.
- 📐 **Wide / narrow adaptive**: the wide layout spreads out lifestyle indices and details; narrow viewports collapse into a compact layout.
- 🕐 **Hourly strip**: current plus the next 10 hours by default; when QWeather Pro provides more than 24 hours of data, switch between 10 / 24 / 48 / 72 / 168 hours. Rain is shown only from 0.2 mm.
- 📊 **Daily temperature-range bars**: 6 days by default with a 6 / 10-day switch when 10 days of data is available; the 10-day list scrolls within a six-row viewport with faded edges. Highs and lows share one scale, with a "Now" marker.
- ⚠️ **Alert & precipitation briefings**: two-character pills for active alerts and the next two hours of precipitation, hidden when empty; tap to open the full details popup.
- 🌤️ **Lifestyle index strip**: four indices on one row in the wide footer; tap to open a popup with all indices.
- 🎛️ **Controls beside the temperature**: QWeather Pro with multiple locations gets a place chip that switches locations without rebuilding the card; hour / day count chips remember the choice per entity. Hidden for generic weather entities.
- 🛠️ **Visual editor**: pick the weather entity, details style, appearance mode, backdrop and effects when adding the card.

## 📦 Installation

### Via Marketplace (Recommended)

> Since Home Assistant **2026.11**, HACS is built in as the system **Marketplace** at **Settings > Marketplace**; on earlier versions, install [HACS](https://www.hacs.xyz/) separately first.

The card is **not yet listed in the default HACS marketplace**; add it as a custom repository via the repository link first, after which it can be searched and installed like any other card:

1. Open Home Assistant and go to **Settings > Marketplace** (the HACS panel on earlier versions).
2. Click **⋮ > Custom repositories** in the top right corner.
3. Enter the repository URL `https://github.com/PraxiGEN/ha-glass-weather-card`, choose **Dashboard** as the type, and click **Add**.
4. Search for **Glass Weather Card**, open the detail page and click **Install**.

> Once listed in the default marketplace, it can be searched and installed directly without adding the repository manually.

### Manual Installation

1. Download `glass-weather-card.js` from [Releases](https://github.com/PraxiGEN/ha-glass-weather-card/releases).
2. Copy the file into the `www/` folder under your Home Assistant configuration directory (`<config>`); create it first if it does not exist.
3. Open [Resources](https://my.home-assistant.io/redirect/lovelace_resources/): go to **Settings > Dashboards > ⋮ > Resources** and click **+ Add resource**.
4. Set the resource URL to `/local/glass-weather-card.js?v=1.1.0`, choose **JavaScript Module** as the resource type, and click **Save**.

### Add the Card

On a Lovelace dashboard, add a card, choose **Glass Weather Card** (`custom:glass-weather-card`), and select a weather entity.

> Reload the frontend or restart Home Assistant only if prompted after installation or update.

## ⚙️ Configuration

Selecting a weather entity in the visual editor is enough to get started; the options below can also be set directly in YAML:

```yaml
type: custom:glass-weather-card
entity: weather.forecast_home   # replace with your weather entity
appearance: auto                # auto / light / dark
effects: full                   # full / reduced
backdrop: weather               # stone / coffee / sky / weather
# air_quality_entity: sensor.forecast_home_air_quality  # optional fallback, only used when the service has no AQI
```

| Option | Values | Description |
| --- | --- | --- |
| `entity` | `weather.*` (required) | Weather entity to display |
| `appearance` | `auto` (default), `light`, `dark` | Follows the Home Assistant theme, or forces light / dark |
| `effects` | `full` (default), `reduced` | `reduced` drops backdrop blur and layered shadows, for weaker devices |
| `backdrop` | `stone`, `coffee`, `sky`, `weather` | Optional page backdrop behind the glass; omitted means none, `weather` adapts to condition and time of day |
| `air_quality_entity` | `sensor.*` | Optional sensor used only as a fallback when the QWeather Pro service returns no usable AQI; YAML-only — not offered in the editor, and companion sensors are not guessed automatically |
| `details_style` | `auto` (default), `tiles`, `capsules` | `auto` uses capsules at container widths ≤640 px and 2×2 tiles on wider cards; either can be forced |
| `name` | string | Kept for backward config compatibility; the card shows no title |

Forecasts are read via `weather.get_forecasts`; with QWeather Pro entities, alerts, precipitation briefings, lifestyle indices and air quality come from the `qweather_pro.get_weather` service (AQI prefers the service data), and blocks are hidden automatically when another integration lacks the data. Only when the service returns no usable AQI and `air_quality_entity` is explicitly set in YAML does the card fall back to that sensor; the editor does not offer this option and companion sensors are never guessed.

## 🔗 More

- **Credits:** [flatwhite-ha](https://github.com/flatwhiteflow/flatwhite-ha) (MIT, Fabio Petriccione — basis of the original card design and implementation).
- **Contributing:** Issues and Pull Requests are welcome.
- **AI Assistance:** Developed with the help of AI coding agents.
- **License:** [MIT](LICENSE).

## ⭐ Support

If it helps you, a Star is welcome — and so is sharing it with someone who needs it.
