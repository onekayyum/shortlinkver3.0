const assert = require('assert');
const { aggregateAnalytics } = require('../src/utils/analytics.utils');
const { evaluateSmartRules, isBotUserAgent } = require('../src/utils/redirect.utils');
const { getComputedStatus } = require('../src/utils/link.utils');

const link = {
  originalUrl: 'https://default.example.com',
  settings: {
    smartRules: [
      {
        type: 'country',
        priority: 0,
        destinationUrl: 'https://us.example.com',
        conditions: { countries: ['US'] }
      },
      {
        type: 'device',
        priority: 1,
        destinationUrl: 'https://mobile.example.com',
        conditions: { devices: ['mobile'] }
      },
      {
        type: 'time',
        priority: 2,
        destinationUrl: 'https://night.example.com',
        conditions: { startHour: 20, endHour: 23, daysOfWeek: [4] }
      }
    ],
    maxClicks: 3
  },
  clicks: 3
};

const usRedirect = evaluateSmartRules(link, {
  geo: { countryCode: 'US' },
  device: 'desktop',
  dayOfWeek: 2,
  timestamp: new Date('2026-04-22T10:00:00.000Z')
});
assert.strictEqual(usRedirect, 'https://us.example.com');

const mobileRedirect = evaluateSmartRules(link, {
  geo: { countryCode: 'IN' },
  device: 'mobile',
  dayOfWeek: 2,
  timestamp: new Date('2026-04-22T10:00:00.000Z')
});
assert.strictEqual(mobileRedirect, 'https://mobile.example.com');

const timeRedirect = evaluateSmartRules(link, {
  geo: { countryCode: 'IN' },
  device: 'desktop',
  dayOfWeek: 4,
  timestamp: new Date('2026-04-23T22:00:00.000Z')
});
assert.strictEqual(timeRedirect, 'https://night.example.com');

assert.strictEqual(isBotUserAgent('Slackbot-LinkExpanding 1.0'), true);
assert.strictEqual(isBotUserAgent('Mozilla/5.0 Chrome/125'), false);

const aggregate = aggregateAnalytics([
  {
    timestamp: '2026-04-22T10:00:00.000Z',
    visitorIdHash: 'one',
    country: 'US',
    city: 'Austin',
    device: 'desktop',
    referrer: 'Direct',
    hourOfDay: 10,
    dayOfWeek: 2
  },
  {
    timestamp: '2026-04-22T12:00:00.000Z',
    visitorIdHash: 'one',
    country: 'US',
    city: 'Austin',
    device: 'desktop',
    referrer: 'Direct',
    hourOfDay: 12,
    dayOfWeek: 2
  },
  {
    timestamp: '2026-04-23T09:00:00.000Z',
    visitorIdHash: 'two',
    country: 'IN',
    city: 'Mumbai',
    device: 'mobile',
    referrer: 'Google',
    hourOfDay: 9,
    dayOfWeek: 3
  }
]);

assert.strictEqual(aggregate.totalClicks, 3);
assert.strictEqual(aggregate.uniqueClicks, 2);
assert.strictEqual(aggregate.repeatClicks, 1);
assert.strictEqual(aggregate.topCountries[0].name, 'US');
assert.ok(aggregate.heatmap.some((cell) => cell.dayOfWeek === 2 && cell.hourOfDay === 10 && cell.clicks === 1));

assert.strictEqual(getComputedStatus(link), 'expired');

console.log('Feature tests passed');
