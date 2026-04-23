const createEmptyHeatmap = () => {
  const heatmap = [];
  for (let day = 0; day < 7; day += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      heatmap.push({ dayOfWeek: day, hourOfDay: hour, clicks: 0 });
    }
  }
  return heatmap;
};

const incrementMap = (map, key) => {
  map[key] = (map[key] || 0) + 1;
};

const formatMap = (map, total) =>
  Object.entries(map)
    .map(([name, value]) => ({
      name,
      value,
      percent: total ? Math.round((value / total) * 100) : 0
    }))
    .sort((a, b) => b.value - a.value);

const buildDailyGraph = (clicks, days = 7, step = 1) => {
  const now = new Date();
  const graph = [];
  for (let i = days - 1; i >= 0; i -= step) {
    const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateString = date.toISOString().split('T')[0];
    graph.push({
      name: dateString,
      clicks: clicks.filter((click) => String(click.timestamp).startsWith(dateString)).length
    });
  }
  return graph;
};

const aggregateAnalytics = (clicks) => {
  const sortedClicks = clicks.slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const uniqueVisitors = new Set(clicks.map((click) => click.visitorIdHash).filter(Boolean));
  const uniqueClicks = uniqueVisitors.size;
  const totalClicks = clicks.length;
  const repeatClicks = Math.max(totalClicks - uniqueClicks, 0);
  const lastActivity = sortedClicks.length ? sortedClicks[sortedClicks.length - 1].timestamp : null;

  const deviceMap = {};
  const countryMap = {};
  const cityMap = {};
  const referrerMap = {};
  const heatmapLookup = {};

  clicks.forEach((click) => {
    incrementMap(deviceMap, click.device || 'Unknown');
    incrementMap(countryMap, click.country || 'Unknown');
    incrementMap(cityMap, click.city || 'Unknown');
    incrementMap(referrerMap, click.referrer || 'Direct');
    const heatmapKey = `${click.dayOfWeek}-${click.hourOfDay}`;
    heatmapLookup[heatmapKey] = (heatmapLookup[heatmapKey] || 0) + 1;
  });

  const heatmap = createEmptyHeatmap().map((cell) => ({
    ...cell,
    clicks: heatmapLookup[`${cell.dayOfWeek}-${cell.hourOfDay}`] || 0
  }));

  const locationMap = {};
  clicks.forEach((click) => {
    const label = click.city && click.city !== 'Unknown' ? `${click.country || 'Unknown'} · ${click.city}` : click.country || 'Unknown';
    incrementMap(locationMap, label);
  });

  return {
    totalClicks,
    uniqueClicks,
    repeatClicks,
    lastActivity,
    devices: formatMap(deviceMap, totalClicks),
    countries: formatMap(countryMap, totalClicks),
    cities: formatMap(cityMap, totalClicks),
    locations: formatMap(locationMap, totalClicks),
    referrers: formatMap(referrerMap, totalClicks),
    topCountries: formatMap(countryMap, totalClicks).slice(0, 10),
    topReferrers: formatMap(referrerMap, totalClicks).slice(0, 10),
    heatmap
  };
};

module.exports = {
  aggregateAnalytics,
  buildDailyGraph,
  createEmptyHeatmap
};
