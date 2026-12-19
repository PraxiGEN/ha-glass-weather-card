<div align="right">
  <strong>English</strong> | <a href="./README_CN.md">中文版</a>
</div>

# <img src="img/icon.png" width="64"> Glass Weather Card

[![Release](https://img.shields.io/github/v/release/PraxiGEN/ha-glass-weather-card)](https://github.com/PraxiGEN/ha-glass-weather-card/releases)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/PraxiGEN/ha-glass-weather-card/blob/main/LICENSE)
[![Marketplace](https://img.shields.io/badge/Marketplace-Available-blue.svg)](https://www.hacs.xyz/docs/marketplace/)
[![Home Assistant 2026.9.0 or newer](https://img.shields.io/badge/Home%20Assistant-2026.9.0%2B-41bdf5.svg)](https://spook.boo/installation)

<img src="img/Glass-宽版-深色.jpeg" alt="Glass Weather Card on a Home Assistant dashboard (wide, dark)" width="100%">

## A Liquid Glass weather card for Home Assistant Lovelace.

Works with any Home Assistant `weather` entity; a standalone TypeScript + Lit reimplementation with no third-party chart libraries.

## ✨ Core Features

- 🥂 **Liquid Glass look**: frosted glass styling that follows the HA theme by default (light / dark can be forced), with an optional Flatwhite page backdrop.
- 📐 **Wide / narrow adaptive**: the wide layout spreads out lifestyle indices and details; narrow viewports collapse into a compact layout.
- 🕐 **Hourly strip**: current plus the next 10 hours of temperature and condition icons; rain is shown only from 0.2 mm.
- 📊 **6-day temperature-range bars**: a shared scale for the week's highs and lows so warm and cold days compare at a glance, with a "Now" marker.
- ⚠️ **Alert & precipitation briefings**: two-character pills for active alerts and the next two hours of precipitation, hidden when empty; tap to open the full details popup.
- 🌤️ **Lifestyle index strip**: three indices pinned in the wide footer; tap to open a popup with all indices.
- 🛠️ **Visual editor**: pick the weather entity, appearance mode, backdrop and companion air-quality sensor when adding the card.
- 🌍 **Full-chain internationalization**: Simplified Chinese / English follow the HA UI language; `weather.get_forecasts` forecasts refresh every 30 minutes or on entity updates.

## 📦 Installation

You need **Home Assistant 2026.9.0** or newer.

### Via Marketplace (Recommended)

> Since Home Assistant **2026.11**, HACS is built in as the system **Marketplace** at **Settings > Marketplace**; on earlier versions, install [HACS](https://www.hacs.xyz/) separately first.

[![Open Glass Weather Card in Home Assistant Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=PraxiGEN&repository=ha-glass-weather-card&category=plugin)

Or manually:

1. Open Home Assistant and go to **Settings > Marketplace**.
2. Search for **Glass Weather Card**.
3. Open the detail page and click **Install**.
4. Add the card to a Lovelace dashboard, choose **Glass Weather Card** (`custom:glass-weather-card`), and select a weather entity.

> Reload the frontend or restart Home Assistant only if prompted after installation or update.

## 🔗 More

- **More screenshots:** <a href="img/Glass-窄版-白背景.jpeg"><img src="img/Glass-窄版-白背景.jpeg" alt="Glass Weather Card, narrow light" width="160"></a> <a href="img/Glass-窄版-背景.jpeg"><img src="img/Glass-窄版-背景.jpeg" alt="Glass Weather Card, narrow weather backdrop" width="160"></a> (click to enlarge)
- **Credits:** [flatwhite-ha](https://github.com/flatwhiteflow/flatwhite-ha) (MIT, Fabio Petriccione — basis of the original card design and implementation).
- **Contributing:** Issues and Pull Requests are welcome.
- **AI Assistance:** Developed with the help of AI coding agents.
- **License:** [MIT](LICENSE).

## ⭐ Support

If it helps you, a Star is welcome — and so is sharing it with someone who needs it.
