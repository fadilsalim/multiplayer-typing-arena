import 'dotenv/config';
import { createAppServer } from './server.js';

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

const { httpServer, allowedOrigins, close } = createAppServer({
  clientUrl: CLIENT_URL,
});

httpServer.listen(PORT, () => {
  console.log(`Typing Arena server listening on http://localhost:${PORT}`);
  console.log(`Allowed CORS origins: ${Array.isArray(allowedOrigins) ? allowedOrigins.join(', ') : allowedOrigins}`);
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  try {
    await close();
    process.exit(0);
  } catch (err) {
    console.error('Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
