const express = require('express');
const { body, validationResult } = require('express-validator');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { Links } = require('../db/db');
const { requireAuth } = require('../middleware/auth.middleware');
const {
  isActiveLink,
  isDomainBlocked,
  getShortPath,
  normalizeUrl,
  sanitizeLinkForResponse
} = require('../utils/link.utils');
const { appendSystemLog } = require('../utils/system-log.utils');

const router = express.Router();

const generateShortId = (length = 6) => {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const linkMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { error: 'Too many link update requests, please try again later.' }
});

const ensureValidUrl = async (value) => {
  const normalized = normalizeUrl(value);
  let parsedUrl;
  try {
    parsedUrl = new URL(normalized);
  } catch (err) {
    return { error: 'Valid URL is required' };
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return { error: 'Valid URL is required' };
  }

  if (await isDomainBlocked(parsedUrl.hostname)) {
    return { error: 'This domain cannot be shortened' };
  }

  return { normalized, parsedUrl };
};

const normalizeArray = (value) => (Array.isArray(value) ? value : []);

const buildSmartRules = (smartRules = []) =>
  normalizeArray(smartRules)
    .map((rule, index) => ({
      id: rule.id || crypto.randomUUID(),
      type: rule.type,
      priority: Number(rule.priority ?? index),
      enabled: rule.enabled !== false,
      destinationUrl: rule.destinationUrl ? normalizeUrl(rule.destinationUrl) : '',
      conditions: {
        countries: normalizeArray(rule.conditions?.countries).map((item) => String(item).toUpperCase()),
        devices: normalizeArray(rule.conditions?.devices).map((item) => String(item)),
        startDate: rule.conditions?.startDate || null,
        endDate: rule.conditions?.endDate || null,
        startHour: Number(rule.conditions?.startHour ?? 0),
        startMinute: Number(rule.conditions?.startMinute ?? 0),
        endHour: Number(rule.conditions?.endHour ?? 23),
        endMinute: Number(rule.conditions?.endMinute ?? 59),
        daysOfWeek: normalizeArray(rule.conditions?.daysOfWeek).map((item) => Number(item))
      }
    }))
    .filter((rule) => rule.type && rule.destinationUrl);

const buildLinkSettings = ({
  currentSettings = {},
  password,
  expiry,
  geoTargeting,
  deviceTargeting,
  smartRules,
  preview,
  maxClicks
}) => {
  const nextSettings = {
    password: currentSettings.password || null,
    hasPassword: !!currentSettings.hasPassword,
    expiry: currentSettings.expiry || null,
    geoTargeting: normalizeArray(currentSettings.geoTargeting),
    deviceTargeting: currentSettings.deviceTargeting || {},
    smartRules: normalizeArray(currentSettings.smartRules),
    preview: currentSettings.preview || { title: '', description: '', imageUrl: '' },
    maxClicks: Number(currentSettings.maxClicks || 0) || null
  };

  if (password !== undefined) {
    if (password) {
      nextSettings.password = crypto.createHash('sha256').update(password).digest('hex');
      nextSettings.hasPassword = true;
    } else {
      nextSettings.password = null;
      nextSettings.hasPassword = false;
    }
  }

  if (expiry !== undefined) {
    if (expiry) {
      const expiryDate = new Date(expiry);
      if (Number.isNaN(expiryDate.getTime())) return { error: 'Expiry must be a valid date' };
      nextSettings.expiry = expiry;
    } else {
      nextSettings.expiry = null;
    }
  }

  if (geoTargeting !== undefined) {
    nextSettings.geoTargeting = normalizeArray(geoTargeting)
      .map((entry) => ({
        country: String(entry.country || '').toUpperCase(),
        url: entry.url ? normalizeUrl(entry.url) : ''
      }))
      .filter((entry) => entry.country && entry.url);
  }

  if (deviceTargeting !== undefined) {
    nextSettings.deviceTargeting = typeof deviceTargeting === 'object' && deviceTargeting !== null
      ? {
          mobile: deviceTargeting.mobile ? normalizeUrl(deviceTargeting.mobile) : '',
          desktop: deviceTargeting.desktop ? normalizeUrl(deviceTargeting.desktop) : '',
          tablet: deviceTargeting.tablet ? normalizeUrl(deviceTargeting.tablet) : ''
        }
      : {};
  }

  if (smartRules !== undefined) {
    nextSettings.smartRules = buildSmartRules(smartRules);
  }

  if (preview !== undefined) {
    nextSettings.preview = {
      title: String(preview?.title || '').trim(),
      description: String(preview?.description || '').trim(),
      imageUrl: preview?.imageUrl ? normalizeUrl(preview.imageUrl) : ''
    };
  }

  if (maxClicks !== undefined) {
    const parsedMaxClicks = Number(maxClicks || 0);
    if (Number.isNaN(parsedMaxClicks) || parsedMaxClicks < 0) {
      return { error: 'Expire after clicks must be a non-negative number' };
    }
    nextSettings.maxClicks = parsedMaxClicks > 0 ? parsedMaxClicks : null;
  }

  return { settings: nextSettings };
};

router.get('/', requireAuth, async (req, res) => {
  const { q = '', sortBy = 'time', order = 'desc', page = '1', limit = '50' } = req.query;
  const searchQuery = String(q).trim().toLowerCase();
  const pageNum = Math.max(parseInt(String(page), 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(String(limit), 10) || 50, 1), 100);

  let userLinks = (await Links.find({ userId: req.user.id })).filter(isActiveLink);

  if (searchQuery) {
    userLinks = userLinks.filter((link) => {
      const slug = (link.slug || '').toLowerCase();
      const originalUrl = (link.originalUrl || '').toLowerCase();
      const shortCode = (link.shortCode || '').toLowerCase();
      return slug.includes(searchQuery) || originalUrl.includes(searchQuery) || shortCode.includes(searchQuery);
    });
  }

  const direction = String(order).toLowerCase() === 'asc' ? 1 : -1;
  userLinks.sort((a, b) => {
    if (sortBy === 'views') return ((a.clicks || 0) - (b.clicks || 0)) * direction;
    return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * direction;
  });

  const total = userLinks.length;
  const start = (pageNum - 1) * limitNum;
  const paginated = userLinks.slice(start, start + limitNum).map(sanitizeLinkForResponse);

  res.json({
    links: paginated,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(Math.ceil(total / limitNum), 1)
    }
  });
});

router.get('/:id', requireAuth, async (req, res) => {
  const link = await Links.findOne({ id: req.params.id, userId: req.user.id });
  if (!link || !isActiveLink(link)) return res.status(404).json({ error: 'Link not found' });
  res.json({ link: sanitizeLinkForResponse(link) });
});

router.post('/', requireAuth, [body('originalUrl').trim().notEmpty().withMessage('Valid URL is required')], linkMutationLimiter, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const {
    originalUrl,
    customSlug,
    password,
    expiry,
    geoTargeting,
    deviceTargeting,
    smartRules,
    preview,
    maxClicks
  } = req.body;

  const validatedUrl = await ensureValidUrl(originalUrl);
  if (validatedUrl.error) return res.status(400).json({ error: validatedUrl.error });

  const slug = typeof customSlug === 'string' ? customSlug.trim() : '';
  if (slug && !/^[a-zA-Z0-9-]{2,50}$/.test(slug)) {
    return res.status(400).json({ error: 'Custom slug can only include letters, numbers, and hyphens' });
  }
  if (slug) {
    const existing = (await Links.find({ userId: req.user.id })).find((entry) => isActiveLink(entry) && (entry.slug || '') === slug);
    if (existing) {
      return res.status(400).json({ error: 'Custom slug already exists for your account' });
    }
  }

  let uniqueId = '';
  let isUnique = false;
  while (!isUnique) {
    uniqueId = generateShortId(7);
    if (!(await Links.findOne({ uniqueId })) && !(await Links.findOne({ shortCode: uniqueId }))) {
      isUnique = true;
    }
  }

  const settingsResult = buildLinkSettings({
    password,
    expiry,
    geoTargeting,
    deviceTargeting,
    smartRules,
    preview,
    maxClicks
  });
  if (settingsResult.error) return res.status(400).json({ error: settingsResult.error });

  const shortCode = slug ? `${slug}/-/${uniqueId}` : uniqueId;
  const newLink = await Links.create({
    userId: req.user.id,
    originalUrl: validatedUrl.normalized,
    slug: slug || null,
    uniqueId,
    shortCode,
    settings: settingsResult.settings,
    clicks: 0,
    status: 'active',
    deletedAt: null
  });

  await appendSystemLog({
    type: 'link_creation',
    level: 'info',
    message: 'Link created',
    userId: req.user.id,
    linkId: newLink.id,
    shortCode
  });

  res.status(201).json({ link: sanitizeLinkForResponse(newLink) });
});

router.put('/:id', requireAuth, [
  body('originalUrl').optional({ checkFalsy: true }).trim().notEmpty().withMessage('Valid URL is required'),
  body('customSlug').optional({ nullable: true })
], linkMutationLimiter, async (req, res) => {
  const link = await Links.findOne({ id: req.params.id, userId: req.user.id });
  if (!link || !isActiveLink(link)) {
    return res.status(404).json({ error: 'Link not found' });
  }

  const {
    originalUrl,
    customSlug,
    password,
    expiry,
    geoTargeting,
    deviceTargeting,
    smartRules,
    preview,
    maxClicks
  } = req.body;

  const update = {};

  if (typeof originalUrl === 'string' && originalUrl.trim()) {
    const validatedUrl = await ensureValidUrl(originalUrl);
    if (validatedUrl.error) return res.status(400).json({ error: validatedUrl.error });
    update.originalUrl = validatedUrl.normalized;
  }

  if (customSlug !== undefined) {
    const slug = customSlug ? String(customSlug).trim() : '';
    if (slug && !/^[a-zA-Z0-9-]{2,50}$/.test(slug)) {
      return res.status(400).json({ error: 'Custom slug can only include letters, numbers, and hyphens' });
    }
    const existing = (await Links.find({ userId: req.user.id })).find((entry) => entry.id !== link.id && isActiveLink(entry) && (entry.slug || '') === slug);
    if (existing) {
      return res.status(400).json({ error: 'Custom slug already exists for your account' });
    }

    const hasSlugChanged = (link.slug || '') !== slug;
    if (hasSlugChanged) {
      let uniqueId = '';
      let isUnique = false;
      while (!isUnique) {
        uniqueId = generateShortId(7);
        if (!(await Links.findOne({ uniqueId })) && !(await Links.findOne({ shortCode: uniqueId }))) {
          isUnique = true;
        }
      }
      update.slug = slug || null;
      update.uniqueId = uniqueId;
      update.shortCode = getShortPath({ slug, uniqueId });
    }
  }

  const settingsResult = buildLinkSettings({
    currentSettings: link.settings || {},
    password,
    expiry,
    geoTargeting,
    deviceTargeting,
    smartRules,
    preview,
    maxClicks
  });
  if (settingsResult.error) return res.status(400).json({ error: settingsResult.error });
  update.settings = settingsResult.settings;

  const updated = await Links.updateOne({ id: link.id, userId: req.user.id }, update);
  await appendSystemLog({
    type: 'link_creation',
    level: 'info',
    message: 'Link updated',
    userId: req.user.id,
    linkId: link.id
  });
  res.json({ link: sanitizeLinkForResponse(updated) });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const link = await Links.findOne({ id: req.params.id, userId: req.user.id });

  if (!link || !isActiveLink(link)) {
    return res.status(404).json({ error: 'Link not found' });
  }

  await Links.updateOne({ id: req.params.id, userId: req.user.id }, {
    status: 'deleted',
    deletedAt: new Date().toISOString()
  });
  await appendSystemLog({
    type: 'link_creation',
    level: 'warn',
    message: 'Link deleted',
    userId: req.user.id,
    linkId: req.params.id
  });
  res.json({ message: 'Link deleted successfully' });
});

module.exports = router;
