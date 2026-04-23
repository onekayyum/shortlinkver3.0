const express = require('express');
const rateLimit = require('express-rate-limit');
const { BioPages, Users } = require('../db/db');
const { requireAuth } = require('../middleware/auth.middleware');
const { normalizeUrl } = require('../utils/link.utils');

const router = express.Router();

const bioMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: { error: 'Too many bio page updates, please try again later.' }
});

const sanitizeBioPage = (page) => ({
  ...page,
  links: Array.isArray(page.links) ? page.links : []
});

router.get('/me', requireAuth, async (req, res) => {
  const page = await BioPages.findOne({ userId: req.user.id });
  res.json({ bioPage: page ? sanitizeBioPage(page) : null });
});

router.put('/me', requireAuth, bioMutationLimiter, async (req, res) => {
  const user = await Users.findOne({ id: req.user.id });
  const {
    title = '',
    description = '',
    profileImage = '',
    theme = {},
    links = []
  } = req.body || {};

  const normalizedLinks = (Array.isArray(links) ? links : [])
    .map((entry, index) => ({
      id: entry.id || `${Date.now()}-${index}`,
      title: String(entry.title || '').trim(),
      url: entry.url ? normalizeUrl(entry.url) : '',
      icon: String(entry.icon || '').trim(),
      order: Number(entry.order ?? index)
    }))
    .filter((entry) => entry.title && entry.url)
    .sort((a, b) => a.order - b.order);

  const payload = {
    userId: req.user.id,
    username: user?.username || req.user.username,
    title: String(title).trim() || `${user?.username || 'Creator'} Links`,
    description: String(description).trim(),
    profileImage: profileImage ? normalizeUrl(profileImage) : '',
    theme: {
      accentLabel: String(theme?.accentLabel || '').trim()
    },
    links: normalizedLinks,
    isPublished: true
  };

  const existing = await BioPages.findOne({ userId: req.user.id });
  const page = existing
    ? await BioPages.updateOne({ userId: req.user.id }, payload)
    : await BioPages.create(payload);

  res.json({ bioPage: sanitizeBioPage(page) });
});

router.get('/public/:username', async (req, res) => {
  const page = await BioPages.findOne({ username: req.params.username });
  if (!page || page.isPublished === false) {
    return res.status(404).json({ error: 'Bio page not found' });
  }

  res.json({ bioPage: sanitizeBioPage(page) });
});

module.exports = router;
