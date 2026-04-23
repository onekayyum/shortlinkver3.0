const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

export const normalizeApiBaseUrl = (rawUrl?: string) => {
  const fallback = 'http://localhost:4000/api';
  if (!rawUrl) return fallback;
  const trimmed = trimTrailingSlash(rawUrl);
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

export const getPublicBaseUrl = () => {
  const explicit = process.env.NEXT_PUBLIC_BASE_URL;
  if (explicit) return trimTrailingSlash(explicit);

  const apiBase = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
  return trimTrailingSlash(apiBase.replace(/\/api$/, ''));
};

export const getLinkPath = (link: any) => {
  if (typeof link?.shortPath === 'string' && link.shortPath) return link.shortPath;
  if (typeof link?.shortCode === 'string' && link.shortCode) return link.shortCode;
  if (link?.slug && link?.uniqueId) return `${link.slug}/-/${link.uniqueId}`;
  return link?.uniqueId || '';
};

export const getShortUrl = (link: any) => {
  if (typeof link?.shortUrl === 'string' && link.shortUrl) return link.shortUrl;
  const shortPath = getLinkPath(link);
  return `${getPublicBaseUrl()}/${shortPath}`;
};
