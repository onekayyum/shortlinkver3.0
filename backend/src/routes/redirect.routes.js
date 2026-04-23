const express = require('express');
const crypto = require('crypto');
const { Links, ClickLogs } = require('../db/db');
const {
  getComputedStatus,
  isActiveLink,
  isClickCountExpired,
  isDateExpired,
  normalizeOutgoingUrl
} = require('../utils/link.utils');
const {
  evaluateSmartRules,
  getRequestContext,
  isBotUserAgent,
  isCrawlerRequest
} = require('../utils/redirect.utils');

const router = express.Router();
const ID_PATTERN = /^[A-Za-z0-9]{6,8}$/;
const RESERVED_SEGMENTS = new Set(['api', 'login', 'signup', 'dashboard', 'settings', 'admin', 'protected', 'expired', 'bio', 'u']);
const BIO_PREFIXES = ['/bio', '/u'];
const recentClicks = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, timestamp] of recentClicks.entries()) {
    if (now - timestamp > 5000) {
      recentClicks.delete(key);
    }
  }
}, 10000);

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const buildPreviewHtml = (link, targetUrl) => {
  const preview = link.settings?.preview || {};
  const title = preview.title || link.slug || 'Shared Link';
  const description = preview.description || 'Open this shortened link.';
  const image = preview.imageUrl || '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(targetUrl)}" />
    ${image ? `<meta property="og:image" content="${escapeHtml(image)}" />` : ''}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    ${image ? `<meta name="twitter:image" content="${escapeHtml(image)}" />` : ''}
    <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />
  </head>
  <body>
    <p>Redirecting to <a href="${escapeHtml(targetUrl)}">${escapeHtml(targetUrl)}</a>.</p>
  </body>
</html>`;
};

const findLinkByUniqueId = async (uniqueId) => {
  const link = (await Links.findOne({ uniqueId })) || (await Links.findOne({ shortCode: uniqueId }));
  return isActiveLink(link) ? link : null;
};

const resolveRedirectUrl = (link, context) => {
  let targetUrl = normalizeOutgoingUrl(link.originalUrl);

  const smartRuleTarget = evaluateSmartRules(link, context);
  if (smartRuleTarget) return smartRuleTarget;

  if (Array.isArray(link.settings?.geoTargeting) && link.settings.geoTargeting.length > 0) {
    const countryRule = link.settings.geoTargeting.find((entry) => entry.country === context.geo.countryCode);
    if (countryRule?.url) {
      return normalizeOutgoingUrl(countryRule.url);
    }
  }

  const deviceTargeting = link.settings?.deviceTargeting || {};
  if (context.device === 'mobile' && deviceTargeting.mobile) return normalizeOutgoingUrl(deviceTargeting.mobile);
  if (context.device === 'tablet' && deviceTargeting.tablet) return normalizeOutgoingUrl(deviceTargeting.tablet);
  if (context.device === 'desktop' && deviceTargeting.desktop) return normalizeOutgoingUrl(deviceTargeting.desktop);

  return targetUrl;
};

const trackClick = async (link, context) => {
  const clickId = `${context.ip}-${link.uniqueId || link.shortCode}`;
  const lastClickTime = recentClicks.get(clickId);
  const now = Date.now();
  if (lastClickTime && now - lastClickTime <= 2000) return;

  recentClicks.set(clickId, now);

  const visitorAlreadySeen = (await ClickLogs.find({ linkId: link.id })).some((entry) => entry.visitorIdHash === context.visitorIdHash);
  await ClickLogs.create({
    linkId: link.id,
    timestamp: context.timestamp.toISOString(),
    visitorIdHash: context.visitorIdHash,
    country: context.geo.country,
    countryCode: context.geo.countryCode,
    city: context.geo.city,
    device: context.device,
    os: context.os,
    browser: context.browser,
    referrer: context.referrer,
    hourOfDay: context.hourOfDay,
    dayOfWeek: context.dayOfWeek,
    isRepeatVisitor: visitorAlreadySeen,
    isBot: false
  });

  await Links.updateOne(
    { id: link.id },
    {
      clicks: Number(link.clicks || 0) + 1,
      lastActivityAt: context.timestamp.toISOString(),
      lastKnownCountry: context.geo.country,
      lastKnownCity: context.geo.city
    }
  );
};

const handleLinkRedirect = async (req, res, link, isPost = false) => {
  if (!link) {
    return isPost ? res.status(404).json({ error: 'Link not found' }) : res.status(404).send('Link not found');
  }

  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const context = getRequestContext(req);

  if (isDateExpired(link) || isClickCountExpired(link)) {
    return isPost
      ? res.status(410).json({ error: 'Link has expired', status: getComputedStatus(link) })
      : res.redirect(302, `${frontendUrl}/expired`);
  }

  if (link.settings?.hasPassword && !isPost) {
    return res.redirect(302, `${frontendUrl}/protected/${link.uniqueId || link.shortCode}`);
  }

  const targetUrl = resolveRedirectUrl(link, context);
  if (!targetUrl) {
    return isPost ? res.status(400).json({ error: 'Link target is invalid' }) : res.status(400).send('Invalid link target');
  }

  if (!isBotUserAgent(context.userAgent)) {
    await trackClick(link, context);
  }

  if (isCrawlerRequest(context.userAgent) && !isPost) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(buildPreviewHtml(link, targetUrl));
  }

  if (isPost) {
    return res.json({ targetUrl });
  }

  return res.redirect(302, targetUrl);
};

const resolveAndHandleRedirect = async (req, res, uniqueId, isPost = false) => {
  if (!ID_PATTERN.test(uniqueId)) {
    return isPost ? res.status(404).json({ error: 'Link not found' }) : res.status(404).send('Link not found');
  }

  const link = await findLinkByUniqueId(uniqueId);
  return handleLinkRedirect(req, res, link, isPost);
};

const shouldBypassRedirect = (pathValue = '') =>
  BIO_PREFIXES.some((prefix) => pathValue === prefix || pathValue.startsWith(`${prefix}/`));

router.use((req, res, next) => {
  if (shouldBypassRedirect(req.path)) return next('router');
  return next();
});

router.get('/:slug/-/:uniqueId', async (req, res) => resolveAndHandleRedirect(req, res, req.params.uniqueId));

router.get('/:slug/:uniqueId', async (req, res, next) => {
  const { slug, uniqueId } = req.params;
  if (slug === '-' || RESERVED_SEGMENTS.has(String(slug).toLowerCase()) || !ID_PATTERN.test(uniqueId)) return next();
  return resolveAndHandleRedirect(req, res, uniqueId);
});

router.get('/:uniqueId', async (req, res, next) => {
  const candidate = String(req.params.uniqueId || '');
  if (RESERVED_SEGMENTS.has(candidate.toLowerCase()) || !ID_PATTERN.test(candidate)) return next();
  return resolveAndHandleRedirect(req, res, candidate);
});

router.get('/:legacyShortCode', async (req, res, next) => {
  const shortCode = String(req.params.legacyShortCode || '');
  if (RESERVED_SEGMENTS.has(shortCode.toLowerCase())) return next();
  const link = await Links.findOne({ shortCode });
  if (!isActiveLink(link)) return next();
  return handleLinkRedirect(req, res, link);
});

const verifyPassword = async (req, res, next) => {
  const { uniqueId } = req.params;
  const link = (uniqueId && ID_PATTERN.test(uniqueId))
    ? await findLinkByUniqueId(uniqueId)
    : await Links.findOne({ shortCode: req.params.legacyShortCode });
  if (!link) return res.status(404).json({ error: 'Link not found' });

  const { password } = req.body;
  if (link.settings?.hasPassword) {
    const hashedPassword = crypto.createHash('sha256').update(password || '').digest('hex');
    if (hashedPassword !== link.settings.password) {
      return res.status(403).json({ error: 'Incorrect password' });
    }
  }

  req.linkRecord = link;
  return next();
};

function handlePostVerify(req, res) {
  const link = req.linkRecord;
  return handleLinkRedirect(req, res, link, true);
}

router.post('/:slug/-/:uniqueId/verify', verifyPassword, handlePostVerify);
router.post('/:slug/:uniqueId/verify', verifyPassword, handlePostVerify);
router.post('/:uniqueId/verify', async (req, res, next) => {
  const uniqueId = String(req.params.uniqueId || '');
  if (!ID_PATTERN.test(uniqueId)) return next();
  return verifyPassword(req, res, () => handlePostVerify(req, res));
});
router.post('/:legacyShortCode/verify', verifyPassword, handlePostVerify);

module.exports = router;
