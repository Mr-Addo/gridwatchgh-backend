const { gridwatchConfig } = require('./config/gridwatch-env');
const app = require('./gridwatch-app');

const server = app.listen(gridwatchConfig.port, '0.0.0.0', () => {
  console.log(`GridWatch GH backend listening on 0.0.0.0:${gridwatchConfig.port}`);
});

module.exports = server;
