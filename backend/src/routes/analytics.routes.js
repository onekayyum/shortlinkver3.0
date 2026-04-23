const express = require('express');
const rateLimit = require('express-rate-limit');
const { Links, ClickLogs } = require('../db/db');
const { requireAuth } = require('../middleware/auth.middleware');
const { aggregateAnalytics, buildDailyGraph } = require('../utils/analytics.utils');

const router = express.Router();

const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: { error: 'Too many analytics requests, please try again later.' }
});

router.use(analyticsLimiter);

const getRangeConfig = (range) => {
  const rangeMap = {
    '7d': { days: 7, step: 1 },
    '30d': { days: 30, step: 1 },
    '90d': { days: 90, step: 3 },
    '1y': { days: 365, step: 7 }
  };
  return rangeMap[range] || rangeMap['7d'];
};

router.get('/overview', requireAuth, async (req, res) => {
  const userLinks = await Links.find({ userId: req.user.id });
  const linkIds = userLinks.map((entry) => entry.id);
  const allClicks = (await ClickLogs.find()).filter((entry) => linkIds.includes(entry.linkId) && !entry.isBot);
  const aggregate = aggregateAnalytics(allClicks);

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const clicksLast7Days = allClicks.filter((click) => new Date(click.timestamp) >= sevenDaysAgo).length;
  const clicksPrev7Days = allClicks.filter((click) => {
    const timestamp = new Date(click.timestamp);
    return timestamp >= fourteenDaysAgo && timestamp < sevenDaysAgo;
  }).length;

  let growth = 0;
  if (clicksPrev7Days > 0) {
    growth = ((clicksLast7Days - clicksPrev7Days) / clicksPrev7Days) * 100;
  } else if (clicksLast7Days > 0) {
    growth = 100;
  }

  res.json({
    totalLinks: userLinks.length,
    growth: Math.round(growth),
    dailyGraph: buildDailyGraph(allClicks, 30, 1),
    ...aggregate
  });
});

router.get('/:linkId', requireAuth, async (req, res) => {
  const { linkId } = req.params;
  const range = String(req.query.range || '7d');
  const link = await Links.findOne({ id: linkId, userId: req.user.id });

  if (!link) {
    return res.status(404).json({ error: 'Link not found' });
  }

  const rangeConfig = getRangeConfig(range);
  const now = new Date();
  const fromDate = new Date(now.getTime() - rangeConfig.days * 24 * 60 * 60 * 1000);
  const clicks = (await ClickLogs.find({ linkId })).filter((entry) => !entry.isBot);
  const rangedClicks = clicks.filter((entry) => new Date(entry.timestamp) >= fromDate);
  const aggregate = aggregateAnalytics(rangedClicks);

  res.json({
    range,
    dailyGraph: buildDailyGraph(rangedClicks, rangeConfig.days, rangeConfig.step),
    ...aggregate
  });
});

module.exports = router;
