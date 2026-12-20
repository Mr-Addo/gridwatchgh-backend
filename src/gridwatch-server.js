const { gridwatchConfig } = require('./config/gridwatch-env');
const app = require('./gridwatch-app');
const { closeGridwatchDatabase } = require('./config/gridwatch-db');

const server = app.listen(gridwatchConfig.port, '0.0.0.0', () => {
  console.log(`GridWatch GH backend listening on 0.0.0.0:${gridwatchConfig.port}`);
});

let shutdownStarted = false;

async function shutdownGridwatchServer(signal) {
  if (shutdownStarted) {
    return;
  }

  shutdownStarted = true;

  try {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          return reject(error);
        }

        return resolve();
      });
    });
  } catch {
    console.error(`GridWatch GH server shutdown failed after ${signal}.`);
    process.exitCode = 1;
  } finally {
    try {
      await closeGridwatchDatabase();
    } catch {
      console.error('GridWatch GH database pool shutdown failed.');
      process.exitCode = 1;
    }
  }
}

process.on('SIGINT', () => {
  shutdownGridwatchServer('SIGINT');
});

process.on('SIGTERM', () => {
  shutdownGridwatchServer('SIGTERM');
});

module.exports = server;
module.exports.shutdownGridwatchServer = shutdownGridwatchServer;
