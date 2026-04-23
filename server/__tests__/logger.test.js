describe('logger', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('exports a winston logger instance', () => {
    const log = require('../logger');
    expect(log).toBeDefined();
    expect(typeof log.info).toBe('function');
    expect(typeof log.error).toBe('function');
    expect(typeof log.debug).toBe('function');
    expect(typeof log.warning).toBe('function');
  });

  test('has Console transport', () => {
    const log = require('../logger');
    const consoleTransport = log.transports.find(
      (t) => t.constructor.name === 'Console'
    );
    expect(consoleTransport).toBeDefined();
  });

  test('has custom log levels including trace', () => {
    const log = require('../logger');
    expect(log.levels).toEqual({
      critical: 0,
      error: 1,
      warning: 2,
      info: 3,
      debug: 4,
      trace: 5,
    });
  });

  test('defaults to debug log level', () => {
    delete process.env.LOG_LEVEL;
    const log = require('../logger');
    expect(log.level).toBe('debug');
  });

  test('respects LOG_LEVEL env var', () => {
    process.env.LOG_LEVEL = 'INFO';
    const log = require('../logger');
    expect(log.level).toBe('info');
  });
});
