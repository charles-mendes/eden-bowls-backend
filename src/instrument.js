require('dotenv').config();

const Sentry = require('@sentry/node');

const dsn = String(process.env.SENTRY_DSN || '').trim();
const nodeEnv = process.env.NODE_ENV || 'development';
const isLocalDevelopment = nodeEnv === 'development' || nodeEnv === 'test';

if (dsn && !isLocalDevelopment) {
  Sentry.init({
    dsn,
    environment: nodeEnv,
    // No includeLocalVariables: it opens the Node inspector (inspector.open) in every API and cron process, and it
    // would send local variable values, which can hold customer data or tokens, to Sentry.
    tracesSampler({ name, inheritOrSampleWith }) {
      if (
        name.includes('/health')
        || name.includes('/readiness')
        || name.includes('/metrics')
      ) {
        return 0;
      }

      return inheritOrSampleWith(0.1);
    }
  });
}
