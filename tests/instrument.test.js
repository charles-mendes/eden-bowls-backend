describe('Sentry instrument', () => {
  const env = process.env;

  afterEach(() => {
    process.env = env;
    jest.resetModules();
  });

  function loadWith(vars) {
    process.env = { ...env, ...vars };
    const init = jest.fn();
    jest.doMock('@sentry/node', () => ({ init }));
    jest.doMock('dotenv', () => ({ config: jest.fn() }));
    jest.isolateModules(() => require('../src/instrument'));
    return init;
  }

  test('production: Sentry starts without local variables, so no inspector is opened', () => {
    const init = loadWith({ SENTRY_DSN: 'https://key@example.ingest.sentry.io/1', NODE_ENV: 'production' });

    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0][0]).toMatchObject({ environment: 'production' });
    expect(init.mock.calls[0][0]).not.toHaveProperty('includeLocalVariables');
  });

  test('no DSN or local development: Sentry is not started', () => {
    expect(loadWith({ SENTRY_DSN: '', NODE_ENV: 'production' })).not.toHaveBeenCalled();
    expect(loadWith({ SENTRY_DSN: 'https://key@example.ingest.sentry.io/1', NODE_ENV: 'development' })).not.toHaveBeenCalled();
  });
});
