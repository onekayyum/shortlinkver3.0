const express = require('express');
const { Users, Links, ClickLogs, Settings } = require('../db/db');
const { requireAuth, requireAdmin } = require('../middleware/auth.middleware');
const { sanitizeLinkForResponse } = require('../utils/link.utils');
const { buildDailyGraph } = require('../utils/analytics.utils');
const { appendSystemLog, listSystemLogs } = require('../utils/system-log.utils');

const router = express.Router();

const SETTINGS_ID = 'global_settings';
const sanitizeUser = (user = {}) => {
  const userObj = { ...user };
  delete userObj.password;
  return userObj;
};

const ensureGlobalSettings = async () => {
  let settings = await Settings.findOne({ id: SETTINGS_ID });
  if (!settings) {
    settings = await Settings.create({
      id: SETTINGS_ID,
      smtp: {
        enabled: false,
        host: '',
        port: 587,
        email: '',
        password: ''
      },
      domainBlacklist: [],
      rateLimits: {
        generalPer15Min: 100,
        authPer15Min: 10
      },
      features: {
        publicRegistration: true,
        smartRules: true,
        geoTargeting: true,
        bioPages: true
      }
    });
  }
  return settings;
};

router.use(requireAuth);
router.use(requireAdmin);

router.get('/stats', async (req, res) => {
  const users = await Users.find();
  const links = await Links.find();
  const clicks = await ClickLogs.find();

  const activeLinks = links.filter((link) => link.status !== 'deleted');
  const activeClickLogs = clicks.filter((entry) => !entry.isBot);
  const allLinkIds = new Set(activeLinks.map((link) => link.id));

  const topLinks = activeLinks
    .map((link) => ({ ...sanitizeLinkForResponse(link), clicks: Number(link.clicks || 0) }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 10);

  const clickByUser = {};
  activeClickLogs.forEach((entry) => {
    const link = activeLinks.find((item) => item.id === entry.linkId);
    if (!link) return;
    clickByUser[link.userId] = (clickByUser[link.userId] || 0) + 1;
  });

  const topUsers = users
    .map((user) => {
      const userLinks = activeLinks.filter((link) => link.userId === user.id);
      const totalClicksGenerated = userLinks.reduce((acc, link) => acc + Number(link.clicks || 0), 0);
      return {
        id: user.id,
        username: user.username,
        role: user.role,
        status: user.status,
        linksCreated: userLinks.length,
        totalClicksGenerated: totalClicksGenerated || clickByUser[user.id] || 0
      };
    })
    .sort((a, b) => b.totalClicksGenerated - a.totalClicksGenerated)
    .slice(0, 10);

  const deviceMap = {};
  const countryMap = {};
  const referrerMap = {};
  activeClickLogs.forEach((entry) => {
    deviceMap[entry.device || 'Unknown'] = (deviceMap[entry.device || 'Unknown'] || 0) + 1;
    countryMap[entry.country || 'Unknown'] = (countryMap[entry.country || 'Unknown'] || 0) + 1;
    referrerMap[entry.referrer || 'Direct'] = (referrerMap[entry.referrer || 'Direct'] || 0) + 1;
  });

  const asDistribution = (map) => Object.entries(map)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  res.json({
    totalUsers: users.length,
    totalLinks: activeLinks.length,
    totalClicks: activeClickLogs.length,
    growthTrends: buildDailyGraph(activeClickLogs, 30, 1),
    topLinks,
    topUsers,
    trafficSources: asDistribution(referrerMap).slice(0, 12),
    deviceDistribution: asDistribution(deviceMap),
    countryDistribution: asDistribution(countryMap),
    indexedLinkCount: allLinkIds.size
  });
});

router.get('/users', async (req, res) => {
  const users = await Users.find();
  const links = await Links.find();
  const activeLinks = links.filter((link) => link.status !== 'deleted');

  const enriched = users.map((user) => {
    const owned = activeLinks.filter((link) => link.userId === user.id);
    const totalClicksGenerated = owned.reduce((acc, item) => acc + Number(item.clicks || 0), 0);
    return {
      ...sanitizeUser(user),
      linksCreated: owned.length,
      totalClicksGenerated
    };
  });

  res.json({ users: enriched });
});

router.get('/users/:id/details', async (req, res) => {
  const user = await Users.findOne({ id: req.params.id });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const links = (await Links.find({ userId: user.id }))
    .filter((link) => link.status !== 'deleted')
    .map(sanitizeLinkForResponse);
  const linkIds = links.map((link) => link.id);
  const clicks = (await ClickLogs.find()).filter((entry) => linkIds.includes(entry.linkId) && !entry.isBot);

  res.json({
    user: sanitizeUser(user),
    links,
    totalClicksGenerated: clicks.length
  });
});

router.post('/users/:id/ban', async (req, res) => {
  const user = await Users.updateOne({ id: req.params.id }, { status: 'banned' });
  if (!user) return res.status(404).json({ error: 'User not found' });
  await appendSystemLog({ type: 'login', level: 'warn', message: 'User banned', actor: req.user.username, targetUserId: req.params.id });
  res.json({ message: 'User banned successfully', user: sanitizeUser(user) });
});

router.post('/users/:id/unban', async (req, res) => {
  const user = await Users.updateOne({ id: req.params.id }, { status: 'active' });
  if (!user) return res.status(404).json({ error: 'User not found' });
  await appendSystemLog({ type: 'login', level: 'info', message: 'User unbanned', actor: req.user.username, targetUserId: req.params.id });
  res.json({ message: 'User unbanned successfully', user: sanitizeUser(user) });
});

router.delete('/users/:id', async (req, res) => {
  const userLinks = await Links.find({ userId: req.params.id });
  for (const link of userLinks) {
    await ClickLogs.deleteMany({ linkId: link.id });
  }
  await Links.deleteMany({ userId: req.params.id });
  const removed = await Users.deleteOne({ id: req.params.id });
  if (!removed) return res.status(404).json({ error: 'User not found' });

  await appendSystemLog({ type: 'error', level: 'warn', message: 'User deleted', actor: req.user.username, targetUserId: req.params.id });
  res.json({ message: 'User and associated data deleted successfully' });
});

router.get('/links', async (req, res) => {
  const { sortBy = 'newest', order = 'desc' } = req.query;
  const links = (await Links.find())
    .filter((link) => link.status !== 'deleted')
    .sort((a, b) => {
      const direction = String(order).toLowerCase() === 'asc' ? 1 : -1;
      if (sortBy === 'clicks') return (Number(a.clicks || 0) - Number(b.clicks || 0)) * direction;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * direction;
    })
    .map(sanitizeLinkForResponse);
  res.json({ links });
});

router.post('/links/:id/disable', async (req, res) => {
  const link = await Links.updateOne({ id: req.params.id }, { status: 'disabled' });
  if (!link) return res.status(404).json({ error: 'Link not found' });
  await appendSystemLog({ type: 'link_creation', level: 'warn', message: 'Link disabled', actor: req.user.username, targetLinkId: req.params.id });
  res.json({ message: 'Link disabled successfully', link: sanitizeLinkForResponse(link) });
});

router.post('/links/:id/enable', async (req, res) => {
  const link = await Links.updateOne({ id: req.params.id }, { status: 'active' });
  if (!link) return res.status(404).json({ error: 'Link not found' });
  await appendSystemLog({ type: 'link_creation', level: 'info', message: 'Link enabled', actor: req.user.username, targetLinkId: req.params.id });
  res.json({ message: 'Link enabled successfully', link: sanitizeLinkForResponse(link) });
});

router.delete('/links/:id', async (req, res) => {
  await ClickLogs.deleteMany({ linkId: req.params.id });
  const removed = await Links.deleteOne({ id: req.params.id });
  if (!removed) return res.status(404).json({ error: 'Link not found' });
  await appendSystemLog({ type: 'link_creation', level: 'warn', message: 'Link deleted', actor: req.user.username, targetLinkId: req.params.id });
  res.json({ message: 'Link deleted successfully' });
});

router.get('/settings', async (req, res) => {
  const settings = await ensureGlobalSettings();
  res.json({ settings });
});

router.put('/settings', async (req, res) => {
  const { smtp, features, domainBlacklist, rateLimits } = req.body || {};

  if (!smtp || !features || typeof smtp !== 'object' || typeof features !== 'object') {
    return res.status(400).json({ error: 'Invalid settings format' });
  }

  const payload = {
    smtp,
    features,
    domainBlacklist: Array.isArray(domainBlacklist)
      ? domainBlacklist.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
      : [],
    rateLimits: {
      generalPer15Min: Number(rateLimits?.generalPer15Min || 100),
      authPer15Min: Number(rateLimits?.authPer15Min || 10)
    }
  };

  await ensureGlobalSettings();
  const settings = await Settings.updateOne({ id: SETTINGS_ID }, payload);
  await appendSystemLog({ type: 'error', level: 'info', message: 'Global settings updated', actor: req.user.username });
  res.json({ settings });
});

router.get('/logs', async (req, res) => {
  const logs = await listSystemLogs();
  const typeFilter = String(req.query.type || '').trim().toLowerCase();
  const filtered = typeFilter ? logs.filter((entry) => String(entry.type || '').toLowerCase() === typeFilter) : logs;
  res.json({ logs: filtered.slice(0, 200) });
});

module.exports = router;
