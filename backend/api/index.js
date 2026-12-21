'use strict';
const { loadConfig } = require('../lib/config');
const { createApp } = require('../lib/app');
const { createPool } = require('../lib/db');

let ready;
function init() {
  if (!ready) {
    const config = loadConfig();
    const pool = createPool(config);
    const { server } = createApp(config, pool);
    ready = Promise.resolve(server);
  }
  return ready;
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api' || url.pathname === '/api/') {
    const route = url.searchParams.get('__drusa_path');
    if (route && /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(route)) {
      url.searchParams.delete('__drusa_path');
      req.url = '/api/' + route + url.search;
    }
  }
  const server = await init();
  server.emit('request', req, res);
};
