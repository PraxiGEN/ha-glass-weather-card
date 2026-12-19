# Glass Weather Card

Glass Weather Card（TypeScript + Lit）源码，独立的 Home Assistant Lovelace 天气卡片。

## 构建与单测

```bash
npm ci
npm run check   # tsc 类型检查
npm run build   # 输出 dist/glass-weather-card.js
npm test        # happy-dom 单测
```

- `dist/glass-weather-card.js` 为发版构建产物，不提交到 main，由 CI 构建并输出到 Release 附件。
- 卡片源自 flatwhite-ha（MIT），详见产物头部版权注记。
