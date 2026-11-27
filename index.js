// -----------------------------------------------------------------------------
// Entry point of the Yale Smart Living integration for Gladys Assistant.
//
// The Gladys supervisor injects GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR: the SDK reads them, `new GladysIntegration()`
// is enough. The handlers live in src/integration.js.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { wireIntegration } from './src/integration.js';

const gladys = new GladysIntegration();
const { hub } = wireIntegration(gladys);

// SIGTERM/SIGINT from the supervisor: stop the refresh loop, disconnect, exit 0.
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  hub.stop();
});

logger.info('Starting the Yale Smart Living integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
