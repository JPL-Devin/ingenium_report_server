const path = require('path');

describe('config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('has correct default values when env vars are not set', () => {
    delete process.env.SEARCH_API_URL;
    delete process.env.CORE_API_URL;
    delete process.env.FILE_SERVER_API_HOST;
    delete process.env.ING_SERVER;
    delete process.env.PUBLIC_PEM;
    delete process.env.OUTPUT_DIR;
    delete process.env.REPORT_TIMEOUT;
    delete process.env.HTML_TIMEOUT;
    delete process.env.NUM_WORKERS;
    delete process.env.BROWSER_DEBUG;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_HOST_PORT;

    const config = require('../config');

    expect(config.URL_PORT).toBe(3003);
    expect(config.URL_PATH).toBe('http://localhost');
    expect(config.BASE_VERSION).toBe('v2');
    expect(config.SEARCH_API_URL).toBe('http://127.0.0.1:3025/api/v1/');
    expect(config.CORE_API_URL).toBe('http://127.0.0.1:8080/api/v5/');
    expect(config.FILE_SERVER_API_HOST).toBe('http://127.0.0.1:9000');
    expect(config.ING_SERVER).toBe('http://localhost');
    expect(config.public_pem).toBe('');
    expect(config.OUTPUT_DIR).toBe('output');
    expect(config.REPORT_TIMEOUT).toBe(600000);
    expect(config.HTML_TIMEOUT).toBe(300000);
    expect(config.NUM_WORKERS).toBe(4);
    expect(config.BROWSER_DEBUG).toBe(false);
    expect(config.REDIS_HOST).toBe('127.0.0.1');
    expect(config.REDIS_PORT).toBe(6379);
    expect(config.SMTP_HOST).toBe('smtp.ingenium-open.com');
    expect(config.SMTP_HOST_PORT).toBe(25);
  });

  test('env vars override defaults', () => {
    process.env.SEARCH_API_URL = 'http://custom-search:3000/';
    process.env.CORE_API_URL = 'http://custom-core:8080/';
    process.env.FILE_SERVER_API_HOST = 'http://custom-fs:9000';
    process.env.ING_SERVER = 'https://custom.server.com';
    process.env.PUBLIC_PEM = 'test-pem-content';
    process.env.OUTPUT_DIR = '/tmp/reports';
    process.env.REPORT_TIMEOUT = '120000';
    process.env.HTML_TIMEOUT = '60000';
    process.env.NUM_WORKERS = '8';
    process.env.BROWSER_DEBUG = 'true';
    process.env.REDIS_HOST = 'redis-server';
    process.env.REDIS_PORT = '6380';
    process.env.SMTP_HOST = 'mail.example.com';
    process.env.SMTP_HOST_PORT = '587';

    const config = require('../config');

    expect(config.SEARCH_API_URL).toBe('http://custom-search:3000/');
    expect(config.CORE_API_URL).toBe('http://custom-core:8080/');
    expect(config.FILE_SERVER_API_HOST).toBe('http://custom-fs:9000');
    expect(config.ING_SERVER).toBe('https://custom.server.com');
    expect(config.public_pem).toBe('test-pem-content');
    expect(config.OUTPUT_DIR).toBe('/tmp/reports');
    expect(config.REPORT_TIMEOUT).toBe(120000);
    expect(config.HTML_TIMEOUT).toBe(60000);
    expect(config.NUM_WORKERS).toBe(8);
    expect(config.BROWSER_DEBUG).toBe(true);
    expect(config.REDIS_HOST).toBe('redis-server');
    expect(config.REDIS_PORT).toBe('6380');
    expect(config.SMTP_HOST).toBe('mail.example.com');
    expect(config.SMTP_HOST_PORT).toBe('587');
  });

  test('OPENAPI_YAML points to correct file', () => {
    const config = require('../config');
    expect(config.OPENAPI_YAML).toBe(path.join(config.ROOT_DIR, 'api', 'openapi.yaml'));
  });

  test('FULL_PATH is composed correctly', () => {
    const config = require('../config');
    expect(config.FULL_PATH).toBe('http://localhost:3003/v2');
  });

  test('CONTROLLER_DIRECTORY points to controllers', () => {
    const config = require('../config');
    expect(config.CONTROLLER_DIRECTORY).toBe(path.join(config.ROOT_DIR, 'controllers'));
  });

  test('BROWSER_DEBUG is false for non-true strings', () => {
    process.env.BROWSER_DEBUG = 'false';
    const config = require('../config');
    expect(config.BROWSER_DEBUG).toBe(false);
  });
});
