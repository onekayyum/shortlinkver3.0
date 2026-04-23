const { Settings } = require('../db/db');

const LOG_SETTINGS_ID = 'system_logs';

const appendSystemLog = async (entry) => {
  const record = (await Settings.findOne({ id: LOG_SETTINGS_ID }))
    || (await Settings.create({ id: LOG_SETTINGS_ID, entries: [] }));
  const entries = Array.isArray(record.entries) ? record.entries : [];
  entries.unshift({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    timestamp: new Date().toISOString(),
    ...entry
  });
  await Settings.updateOne({ id: LOG_SETTINGS_ID }, { entries: entries.slice(0, 1000) });
};

const listSystemLogs = async () => {
  const record = await Settings.findOne({ id: LOG_SETTINGS_ID });
  return Array.isArray(record?.entries) ? record.entries : [];
};

module.exports = {
  appendSystemLog,
  listSystemLogs
};
