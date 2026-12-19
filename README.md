> 有关中文版本，请参阅 [简体中文](README_CN.md)

# Glass Weather Card

[![Release](https://img.shields.io/github/v/release/PraxiGEN/ha-glass-weather-card)](https://github.com/PraxiGEN/ha-glass-weather-card/releases)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/PraxiGEN/ha-glass-weather-card/blob/main/LICENSE)
[![HACS](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://www.hacs.xyz/docs/faq/custom_repositories/)

## A Liquid Glass weather card for Home Assistant Lovelace.

Works with any Home Assistant `weather` entity; a standalone TypeScript + Lit reimplementation with no third-party chart libraries.

<a href="img/Glass-窄版-白背景.jpeg"><img src="img/Glass-窄版-白背景.jpeg" alt="Glass Weather Card, narrow light" width="240"></a> <a href="img/Glass-窄版-背景.jpeg"><img src="img/Glass-窄版-背景.jpeg" alt="Glass Weather Card, narrow weather backdrop" width="240"></a> <a href="img/Glass-宽版-深色.jpeg"><img src="img/Glass-宽版-深色.jpeg" alt="Glass Weather Card, wide dark" width="480"></a>

## ✨ Core Features

- 🥂 **Liquid Glass look**: frosted glass styling that follows the HA theme by default (light / dark can be forced), with an optional Flatwhite page backdrop.
- 📐 **Wide / narrow adaptive**: the wide layout spreads out lifestyle indices and details; narrow viewports collapse into a compact layout.
- 🕐 **Hourly strip**: current plus the next 10 hours of temperature and condition icons; rain is shown only from 0.2 mm.
- 📊 **6-day temperature-range bars**: a shared scale for the week's highs and lows so warm and cold days compare at a glance, with a "Now" marker.
- ⚠️ **Alert & precipitation briefings**: two-character pills for active alerts and the next two hours of precipitation, hidden when empty; tap to open the full details popup.
- 🌤️ **Lifestyle index strip**: three indices pinned in the wide footer; tap to open a popup with all indices.
- 🛠️ **Visual editor**: pick the weather entity, appearance mode, backdrop and companion air-quality sensor when adding the card.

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
3. [Add the resource](https://my.home-assistant.io/redirect/lovelace_resources/): go to **Settings > Dashboards > ⋮ > Resources**, click **+ Add resource**, set the URL to `/local/glass-weather-card.js?v=1.0.0` and the resource type to **JavaScript Module**.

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
air_quality_entity: sensor.forecast_home_air_quality  # optional
```

| Option | Values | Description |
| --- | --- | --- |
| `entity` | `weather.*` (required) | Weather entity to display |
| `appearance` | `auto` (default), `light`, `dark` | Follows the Home Assistant theme, or forces light / dark |
| `effects` | `full` (default), `reduced` | `reduced` drops backdrop blur and layered shadows, for weaker devices |
| `backdrop` | `stone`, `coffee`, `sky`, `weather` | Optional page backdrop behind the glass; omitted means none, `weather` adapts to condition and time of day |
| `air_quality_entity` | `sensor.*` | Optional air-quality sensor; when omitted, the companion sensors `sensor.<base>_air_quality` / `sensor.<base>_aqi` are picked up automatically |
| `details_style` | `auto` (default), `tiles`, `capsules` | `auto` uses capsules at container widths ≤640 px and 2×2 tiles on wider cards; either can be forced |
| `name` | string | Kept for backward config compatibility; the card shows no title |

Forecasts are read via `weather.get_forecasts`; weather alerts, precipitation briefings and lifestyle indices come from companion sensors (e.g. QWeather Pro), and those blocks are hidden automatically when another integration lacks the data.

## 🔗 More

- **Credits:** [flatwhite-ha](https://github.com/flatwhiteflow/flatwhite-ha) (MIT, Fabio Petriccione — basis of the original card design and implementation).
- **Contributing:** Issues and Pull Requests are welcome.
- **AI Assistance:** Developed with the help of AI coding agents.
- **License:** [MIT](LICENSE).

## ⭐ Support

If it helps you, a Star is welcome — and so is sharing it with someone who needs it.
