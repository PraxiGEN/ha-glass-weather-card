> For English version, see [English](README.md)

# Glass Weather Card

[![Release](https://img.shields.io/github/v/release/PraxiGEN/ha-glass-weather-card)](https://github.com/PraxiGEN/ha-glass-weather-card/releases)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/PraxiGEN/ha-glass-weather-card/blob/main/LICENSE)
[![HACS](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://www.hacs.xyz/docs/faq/custom_repositories/)

## 一款液态玻璃（Liquid Glass）风格的 Home Assistant Lovelace 天气卡片。

适用于任意 Home Assistant `weather` 实体；搭配 QWeather Pro（`qweather_pro`）时还可读取预警、降水简报、生活指数与空气质量，并支持多地点一键切换。以独立 TypeScript + Lit 包重新实现，无第三方图表库依赖。

<table align="center">
  <tr>
    <td colspan="2" align="center">
      <a href="img/Glass-宽版-深色.jpeg"><img src="img/Glass-宽版-深色.jpeg" width="600" alt="Glass Weather Card，宽版深色"></a>
      <br>和风（宽版 · 深色）
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="img/通用-窄版-天气.jpeg"><img src="img/通用-窄版-天气.jpeg" width="240" alt="Glass Weather Card，通用天气实体窄版"></a>
      <br>通用（窄版）
    </td>
    <td align="center">
      <a href="img/Glass-窄版-和风.jpeg"><img src="img/Glass-窄版-和风.jpeg" width="240" alt="Glass Weather Card，窄版和风天气"></a>
      <br>和风（窄版）
    </td>
  </tr>
</table>

## ✨ 核心特性

- 🥂 **液态玻璃风格**：磨砂玻璃质感，外观默认跟随 HA 主题（可强制浅色 / 深色），可选开启 Flatwhite 页面背景。
- 📐 **宽 / 窄自适应**：宽版铺展生活指数与详情区，窄版自动收拢为紧凑布局。
- 🕐 **逐小时条**：默认展示当前及未来 10 小时；QWeather Pro 提供超过 24 小时数据时可按 10 / 24 / 48 / 72 / 168 小时切换。降水量达到 0.2 mm 才显示雨量。
- 📊 **每日温度区间条**：默认 6 天，集成提供 10 天数据时可按 6 / 10 天切换；10 天列表在前 6 行高度内滚动并渐隐。高低温共用同一刻度横排对比，并标记「当前」。
- ⚠️ **预警与降水简报**：生效预警、未来两小时降水简报以两字胶囊呈现，无数据时自动隐藏；点击弹出完整详情。
- 🌤️ **生活指数条**：宽版底部单行展示 4 项生活指数，点击弹窗查看全部指数。
- 🎛️ **温度右侧控件**：QWeather Pro 多地点时提供地点胶囊，一键切换地点且不重建卡片；小时 / 每日数量胶囊按实体记忆选择。通用天气实体自动隐藏。
- 🛠️ **可视化编辑器**：添加卡片时可选择天气实体、详情样式、外观模式、页面背景与效果。

## 📦 安装

### 通过市场安装（推荐）

> 自 Home Assistant **2026.11** 起，HACS 已内置为系统自带的 **市场（Marketplace）**，位于 **设置 > 市场**；更早版本请先独立安装 [HACS](https://www.hacs.xyz/)。

卡片目前**尚未收录进 HACS 默认市场**，需先通过仓库链接添加为自定义仓库，之后即可像常规卡片一样搜索安装：

1. 打开 Home Assistant，进入**设置 > 市场**（更早版本为 HACS 面板）。
2. 点击右上角 **⋮ > 添加自定义仓库**（Custom repositories）。
3. 填入仓库链接 `https://github.com/PraxiGEN/ha-glass-weather-card`，类型选 **Dashboard**，点击**添加**。
4. 搜索 **Glass Weather Card**，进入详情页点击**安装**。

> 收录进默认市场后可直接搜索安装，无需手动添加仓库。

### 手动安装

1. 从 [Release](https://github.com/PraxiGEN/ha-glass-weather-card/releases) 下载 `glass-weather-card.js`。
2. 将文件复制到 Home Assistant 配置目录（`<config>`）下的 `www/` 文件夹；若不存在请先创建。
3. 打开 [资源管理](https://my.home-assistant.io/redirect/lovelace_resources/)：进入 **设置 > 仪表盘 > ⋮ > 资源**，点击 **+ 添加资源**。
4. 填入资源 URL `/local/glass-weather-card.js?v=1.1.0`，资源类型选 **JavaScript Module**，点击**保存**。

### 添加卡片

在 Lovelace 仪表盘添加卡片，选择 **Glass Weather Card**（`custom:glass-weather-card`），并指定天气实体。

> 安装或更新后仅在 Home Assistant 提示时重载前端或重启。

## ⚙️ 配置

在可视化编辑器中选择天气实体即可使用；以下配置项也可直接在 YAML 中填写：

```yaml
type: custom:glass-weather-card
entity: weather.forecast_home   # 替换为你的天气实体
appearance: auto                # auto / light / dark
effects: full                   # full / reduced
backdrop: weather               # stone / coffee / sky / weather
# air_quality_entity: sensor.forecast_home_air_quality  # 可选回退，仅服务无 AQI 时生效
```

| 配置项 | 取值 | 说明 |
| --- | --- | --- |
| `entity` | `weather.*`（必填） | 要显示的天气实体 |
| `appearance` | `auto`（默认）、`light`、`dark` | 跟随 Home Assistant 主题，或强制浅色 / 深色 |
| `effects` | `full`（默认）、`reduced` | `reduced` 关闭模糊与多层阴影，适合性能较弱的设备 |
| `backdrop` | `stone`、`coffee`、`sky`、`weather` | 可选的页面背景（玻璃后方）；不填则无背景，`weather` 随天气状况与时间变化 |
| `air_quality_entity` | `sensor.*` | 可选传感器；仅当 QWeather Pro 服务未返回可用 AQI 时作为回退；仅支持 YAML，编辑器不提供，也不自动识别配套传感器 |
| `details_style` | `auto`（默认）、`tiles`、`capsules` | `auto` 在容器宽度 ≤640 px 时用胶囊，宽版用 2×2 磁贴；可强制其一 |
| `name` | 字符串 | 兼容旧配置保留，卡片不显示标题 |

天气预报通过 `weather.get_forecasts` 读取；使用 QWeather Pro 实体时，气象预警、降水简报、生活指数与空气质量通过 `qweather_pro.get_weather` 服务读取（AQI 优先使用服务返回的数据），其他集成缺少相应数据时自动隐藏这些区块。仅当服务未返回可用 AQI 且 YAML 中显式配置了 `air_quality_entity` 时，才回退读取该传感器；编辑器不提供此项，也不会自动识别配套传感器。

## 🔗 更多

- **感谢：** [flatwhite-ha](https://github.com/flatwhiteflow/flatwhite-ha)（MIT，Fabio Petriccione，原版卡片设计与实现基础）。
- **贡献：** 欢迎提交 Issues 或 Pull Requests。
- **AI 协作：** 在 AI 编码助手协助下完成开发。
- **许可：** [MIT](LICENSE)。

## ⭐ 支持

如果它帮到了您，欢迎点个 Star，也欢迎分享给需要的朋友。
