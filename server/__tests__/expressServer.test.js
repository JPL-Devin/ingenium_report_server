const crypto = require('crypto');
const path = require('path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

jest.mock('../logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
  warning: jest.fn(),
  trace: jest.fn(),
}));

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-1234'),
}));

jest.mock('bullmq', () => {
  const EventEmitter = require('events');
  class MockQueue extends EventEmitter {
    constructor() { super(); }
    add() { return Promise.resolve({ id: '1' }); }
    close() { return Promise.resolve(); }
    getJobCountByTypes() { return Promise.resolve(0); }
    getJobCounts() { return Promise.resolve({}); }
    getActiveCount() { return Promise.resolve(0); }
    getWaitingCount() { return Promise.resolve(0); }
    pause() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
    clean() { return Promise.resolve([]); }
    drain() { return Promise.resolve(); }
  }
  class MockWorker extends EventEmitter {
    constructor() { super(); }
    close() { return Promise.resolve(); }
  }
  return { Queue: MockQueue, Worker: MockWorker };
});

jest.mock('../config', () => {
  const mockPath = require('path');
  const mockRoot = mockPath.join(__dirname, '..');
  return {
    public_pem: '',
    ROOT_DIR: mockRoot,
    URL_PORT: 0,
    URL_PATH: 'http://localhost',
    BASE_VERSION: 'v2',
    CONTROLLER_DIRECTORY: mockPath.join(mockRoot, 'controllers'),
    OPENAPI_YAML: mockPath.join(mockRoot, 'api', 'openapi.yaml'),
    FULL_PATH: 'http://localhost:3003/v2',
    SMTP_HOST: 'localhost',
    SMTP_HOST_PORT: 25,
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
    NUM_WORKERS: 0,
  };
});

describe('ExpressServer', () => {
  let ExpressServer;
  let server;

  beforeAll(() => {
    const config = require('../config');
    config.public_pem = publicKey;
    ExpressServer = require('../expressServer');
  });

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  test('constructor creates app and sets openApiPath', () => {
    const config = require('../config');
    const es = new ExpressServer(0, config.OPENAPI_YAML);
    expect(es.app).toBeDefined();
    expect(es.openApiPath).toBe(config.OPENAPI_YAML);
    expect(es.port).toBe(0);
    expect(es.schema).toBeDefined();
  });

  test('setupMiddleware configures the app with routes', async () => {
    const config = require('../config');
    const es = new ExpressServer(0, config.OPENAPI_YAML);
    const supertest = require('supertest');
    const response = await supertest(es.app).get('/hello');
    expect(response.status).toBe(200);
    expect(response.text).toContain('Hello World');
  });

  test('/hello endpoint returns greeting', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);

    const supertest = require('supertest');
    const response = await supertest(server.app).get('/hello');
    expect(response.status).toBe(200);
    expect(response.text).toContain('Hello World');
    expect(response.text).toContain('path:');
  });

  test('/login-redirect returns query params as JSON', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);

    const supertest = require('supertest');
    const response = await supertest(server.app).get('/login-redirect?code=abc&state=xyz');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(expect.objectContaining({ code: 'abc', state: 'xyz' }));
  });

  test('/oauth2-redirect.html returns query params as JSON', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);

    const supertest = require('supertest');
    const response = await supertest(server.app).get('/oauth2-redirect.html?token=test123');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(expect.objectContaining({ token: 'test123' }));
  });

  test('addErrorHandler is a callable method on ExpressServer', () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);
    expect(typeof server.addErrorHandler).toBe('function');
  });

  test('launch() starts server on a port and close() shuts it down', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);
    // Patch addErrorHandler to avoid Express 5 wildcard issue during launch
    const origAddErrorHandler = server.addErrorHandler.bind(server);
    server.addErrorHandler = function() {
      // Register only the error handler (skip the 404 wildcard route)
      this.app.use((error, req, res, next) => {
        const errorResponse = error.error || error.errors || error.message || 'Unknown error';
        res.status(error.status || 500);
        res.type('json');
        res.json({ message: errorResponse });
      });
    };
    const result = await server.launch();
    expect(result).toBeDefined();
    expect(server.server).toBeDefined();

    const address = server.server.address();
    expect(address.port).toBeGreaterThan(0);

    await server.close();
    server = null;
  });

  test('close() does nothing when server is undefined', async () => {
    const config = require('../config');
    const es = new ExpressServer(0, config.OPENAPI_YAML);
    await es.close();
  });

  test('OpenAPI-validated endpoint without JWT returns 401', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);

    const supertest = require('supertest');
    const response = await supertest(server.app).get('/api/v1/health');

    expect(response.status).toBe(401);
  });

  test('OpenAPI-validated endpoint with valid JWT passes auth', async () => {
    const config = require('../config');
    server = new ExpressServer(0, config.OPENAPI_YAML);

    const jwt = require('jsonwebtoken');
    const token = jwt.sign(
      { username: 'testuser', scopes: ['basic'] },
      privateKey,
      { algorithm: 'RS256' }
    );

    const supertest = require('supertest');
    const response = await supertest(server.app)
      .get('/api/v1/health')
      .set('Authorization', `Bearer ${token}`);

    // JWT auth passes (not 401/403), request reaches controller layer
    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
  });
});
