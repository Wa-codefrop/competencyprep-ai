import { scheduleLibraryMaintenance } from './library/maintenance.js';
import pino from 'pino';
import { loadConfig } from './config.js';
import { firebaseServices } from './firebase.js';
import { createApp } from './app.js';

const logger = pino();
try {
  const config = loadConfig();
  const services = firebaseServices(config);
  const server = createApp({ config, ...services, logger }).listen(
    config.PORT,
    config.local ? '127.0.0.1' : '0.0.0.0',
    (error?: Error) => {
      if (error) {
        logger.fatal({
          event: 'server_start_failed',
          code:
            (error as NodeJS.ErrnoException).code === 'EADDRINUSE'
              ? 'PORT_IN_USE'
              : 'LISTEN_FAILED',
          port: config.PORT,
          message: 'The API could not bind its configured local port.',
        });
        process.exitCode = 1;
        return;
      }
      if (config.APP_ENV === 'development' && services.sweepLibrary) {
        const stop = scheduleLibraryMaintenance(services.sweepLibrary, () =>
          logger.warn({ event: 'library_cleanup_deferred' }),
        );
        server.once('close', stop);
      }
      logger.info({ event: 'server_started', port: config.PORT, environment: config.APP_ENV });
    },
  );
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => server.close(() => process.exit(0)));
} catch {
  logger.fatal({
    event: 'configuration_error',
    message: 'Invalid server configuration. Review environment requirements.',
  });
  process.exitCode = 1;
}
