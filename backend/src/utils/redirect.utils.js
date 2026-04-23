const crypto = require('crypto');
const UAParser = require('ua-parser-js');
const geoip = require('geoip-lite');
const { normalizeOutgoingUrl } = require('./link.utils');

const BOT_PATTERNS = [
  /bot/i,
  /crawl/i,
  /spider/i,
  /preview/i,
  /slackbot/i,
  /facebookexternalhit/i,
  /whatsapp/i,
  /discordbot/i,
  /telegrambot/i,
  /linkedinbot/i,
  /curl/i,
  /wget/i
];

const CRAWLER_PATTERNS = [
  /facebookexternalhit/i,
  /twitterbot/i,
  /slackbot/i,
  /discordbot/i,
  /linkedinbot/i,
  /whatsapp/i,
  /telegrambot/i,
  /skypeuripreview/i,
  /googlebot/i,
  /bingbot/i,
  /preview/i
];

const DEFAULT_GEO = {
  country: 'Unknown',
  city: 'Unknown',
  countryCode: 'ZZ'
};

const getClientIp = (req) => {
  const rawValue = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress || '';
  const first = String(rawValue).split(',')[0].trim();
  return first.replace(/^::ffff:/, '') || '0.0.0.0';
};

const getGeoDetails = (req, ipAddress) => {
  const headerCountry =
    req.headers['x-vercel-ip-country'] ||
    req.headers['cf-ipcountry'] ||
    req.headers['x-country-code'];
  const headerCity = req.headers['x-vercel-ip-city'] || req.headers['x-city'];

  if (headerCountry || headerCity) {
    return {
      country: headerCountry ? String(headerCountry) : DEFAULT_GEO.country,
      city: headerCity ? String(headerCity) : DEFAULT_GEO.city,
      countryCode: headerCountry ? String(headerCountry).toUpperCase() : DEFAULT_GEO.countryCode
    };
  }

  if (ipAddress === '::1' || ipAddress === '127.0.0.1' || ipAddress === '0.0.0.0') {
    return {
      country: 'Local',
      city: 'Development',
      countryCode: 'LOCAL'
    };
  }

  const geo = geoip.lookup(ipAddress);
  if (!geo) return DEFAULT_GEO;

  return {
    country: geo.country || DEFAULT_GEO.country,
    city: geo.city || geo.region || DEFAULT_GEO.city,
    countryCode: geo.country || DEFAULT_GEO.countryCode
  };
};

const getVisitorHash = (ipAddress, userAgent) =>
  crypto
    .createHash('sha256')
    .update(`${ipAddress}|${userAgent}|${process.env.VISITOR_HASH_SALT || 'linksaas-visitor-salt'}`)
    .digest('hex');

const getRequestContext = (req) => {
  const ip = getClientIp(req);
  const userAgent = req.headers['user-agent'] || '';
  const referrer = req.headers.referer || req.headers.referrer || 'Direct';
  const parser = new UAParser(userAgent);
  const result = parser.getResult();
  const device = result.device.type || 'desktop';
  const os = result.os.name || 'Unknown';
  const browser = result.browser.name || 'Unknown';
  const geo = getGeoDetails(req, ip);
  const timestamp = new Date();

  return {
    ip,
    userAgent,
    referrer,
    device,
    os,
    browser,
    timestamp,
    hourOfDay: timestamp.getUTCHours(),
    dayOfWeek: timestamp.getUTCDay(),
    visitorIdHash: getVisitorHash(ip, userAgent),
    geo
  };
};

const isBotUserAgent = (userAgent = '') => BOT_PATTERNS.some((pattern) => pattern.test(userAgent));

const isCrawlerRequest = (userAgent = '') => CRAWLER_PATTERNS.some((pattern) => pattern.test(userAgent));

const evaluateSmartRules = (link, context) => {
  const rules = Array.isArray(link?.settings?.smartRules) ? [...link.settings.smartRules] : [];
  const orderedRules = rules
    .filter((rule) => rule && rule.enabled !== false && rule.destinationUrl)
    .sort((a, b) => Number(a.priority || 0) - Number(b.priority || 0));

  const currentMinutes = context.timestamp.getUTCHours() * 60 + context.timestamp.getUTCMinutes();

  for (const rule of orderedRules) {
    const conditions = rule.conditions || {};
    const destinationUrl = normalizeOutgoingUrl(rule.destinationUrl);
    if (!destinationUrl) continue;

    if (rule.type === 'country') {
      const countries = Array.isArray(conditions.countries) ? conditions.countries.map((item) => String(item).toUpperCase()) : [];
      if (countries.includes(String(context.geo.countryCode).toUpperCase())) {
        return destinationUrl;
      }
    }

    if (rule.type === 'device') {
      const devices = Array.isArray(conditions.devices) ? conditions.devices : [];
      if (devices.includes(context.device)) {
        return destinationUrl;
      }
    }

    if (rule.type === 'time') {
      const startDate = conditions.startDate ? new Date(conditions.startDate) : null;
      const endDate = conditions.endDate ? new Date(conditions.endDate) : null;
      const startMinutes = Number(conditions.startHour || 0) * 60 + Number(conditions.startMinute || 0);
      const endMinutes = Number(conditions.endHour || 23) * 60 + Number(conditions.endMinute || 59);
      const allowedDays = Array.isArray(conditions.daysOfWeek) ? conditions.daysOfWeek.map((value) => Number(value)) : [];

      const dateMatches =
        (!startDate || context.timestamp >= startDate) &&
        (!endDate || context.timestamp <= endDate);
      const dayMatches = !allowedDays.length || allowedDays.includes(context.dayOfWeek);
      const timeMatches =
        startMinutes <= endMinutes
          ? currentMinutes >= startMinutes && currentMinutes <= endMinutes
          : currentMinutes >= startMinutes || currentMinutes <= endMinutes;

      if (dateMatches && dayMatches && timeMatches) {
        return destinationUrl;
      }
    }
  }

  return null;
};

module.exports = {
  BOT_PATTERNS,
  getClientIp,
  getGeoDetails,
  getRequestContext,
  getVisitorHash,
  isBotUserAgent,
  isCrawlerRequest,
  evaluateSmartRules
};
