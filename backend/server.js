const http = require('http');
const env = require('./config/env');
const connectDatabase = require('./config/db');
const createApp = require('./app');
const { attachSocketServer } = require('./socket');

async function start() {
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  attachSocketServer(server);

  server.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
