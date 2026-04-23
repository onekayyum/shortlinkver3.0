const { Settings } = require('../db/db');

const DEFAULT_BLACKLIST = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '169.254.169.254',
  'malware.test',
  'phishing.test',
  'evil.test'
];

const normalizeUrl = (value = '') => {
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const normalizeOutgoingUrl = normalizeUrl;

const getGlobalSettings = async () => (await Settings.findOne({ id: 'global_settings' })) || {};

const getDomainBlacklist = async () => {
  const settings = await getGlobalSettings();
  const customList = Array.isArray(settings.domainBlacklist) ? settings.domainBlacklist : [];
  return [...new Set([...DEFAULT_BLACKLIST, ...customList].map((item) => String(item).toLowerCase()))];
};

const isDomainBlocked = async (hostname = '') => {
  const normalizedHost = String(hostname).toLowerCase();
  const blacklist = await getDomainBlacklist();
  return blacklist.some((blocked) => normalizedHost === blocked || normalizedHost.endsWith(`.${blocked}`));
};

const isClickCountExpired = (link) => {
  const maxClicks = Number(link?.settings?.maxClicks || 0);
  if (!maxClicks) return false;
  return Number(link?.clicks || 0) >= maxClicks;
};

const isDateExpired = (link, now = new Date()) => {
  if (!link?.settings?.expiry) return false;
  const expiryDate = new Date(link.settings.expiry);
  return !Number.isNaN(expiryDate.getTime()) && now > expiryDate;
};

const getComputedStatus = (link, now = new Date()) => {
  if (!link || link.deletedAt || link.status === 'deleted') return 'deleted';
  if (link.status === 'disabled') return 'disabled';
  if (isDateExpired(link, now) || isClickCountExpired(link)) return 'expired';
  if (link.settings?.hasPassword) return 'protected';
  return 'active';
};

const isActiveLink = (link, now = new Date()) => {
  const status = getComputedStatus(link, now);
  return status !== 'deleted' && status !== 'disabled';
};

const getShortPath = (link = {}) => (link.slug ? `${link.slug}/-/${link.uniqueId}` : link.uniqueId);

const getBaseUrl = () => (process.env.BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');

const sanitizeLinkForResponse = (link) => {
  const shortPath = getShortPath(link);
  return {
    ...link,
    shortCode: shortPath,
    shortPath,
    shortUrl: `${getBaseUrl()}/${shortPath}`,
    status: getComputedStatus(link)
  };
};

module.exports = {
  DEFAULT_BLACKLIST,
  getComputedStatus,
  getDomainBlacklist,
  isActiveLink,
  isClickCountExpired,
  isDateExpired,
  isDomainBlocked,
  getShortPath,
  normalizeOutgoingUrl,
  normalizeUrl,
  sanitizeLinkForResponse
};
