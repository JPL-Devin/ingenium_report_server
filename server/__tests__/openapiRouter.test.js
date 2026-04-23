jest.mock('../logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
  warning: jest.fn(),
  trace: jest.fn(),
}));

jest.mock('../controllers', () => ({
  TestController: class TestController {
    constructor(Service) {
      this.service = Service;
    }
    async testOperation(req, res, next) {
      res.status(200).json({ result: 'ok' });
    }
  },
}));

jest.mock('../services', () => ({
  TestService: { name: 'TestService' },
}));

const openApiRouter = require('../utils/openapiRouter');

describe('openapiRouter', () => {
  let middleware;
  let req;
  let res;
  let next;

  beforeEach(() => {
    middleware = openApiRouter();
    req = {};
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      end: jest.fn(),
    };
    next = jest.fn();
  });

  test('passes to next() when req.openapi is undefined', async () => {
    req.openapi = undefined;
    await middleware(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  test('passes to next() when req.openapi.schema is undefined', async () => {
    req.openapi = { schema: undefined };
    await middleware(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  test('routes to correct controller and service', async () => {
    req.openapi = {
      schema: {
        'x-openapi-router-controller': 'TestController',
        'x-openapi-router-service': 'TestService',
        operationId: 'testOperation',
        parameters: [],
      },
      pathParams: {},
    };
    req.headers = {};

    await middleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ result: 'ok' });
  });

  test('calls handleError for unknown controller', async () => {
    req.openapi = {
      schema: {
        'x-openapi-router-controller': 'NonExistentController',
        'x-openapi-router-service': 'TestService',
        operationId: 'testOperation',
        parameters: [],
      },
    };

    await middleware(req, res, next);
    expect(next).toHaveBeenCalled();
    const nextArg = next.mock.calls[0][0];
    expect(nextArg).toContain('NonExistentController');
  });

  test('catches controller errors and returns 500', async () => {
    jest.resetModules();

    jest.doMock('../controllers', () => ({
      ErrorController: class ErrorController {
        constructor() {}
        async failOp() {
          throw new Error('controller broke');
        }
      },
    }));
    jest.doMock('../services', () => ({
      ErrorService: {},
    }));

    const openApiRouter2 = require('../utils/openapiRouter');
    const mw = openApiRouter2();

    req.openapi = {
      schema: {
        'x-openapi-router-controller': 'ErrorController',
        'x-openapi-router-service': 'ErrorService',
        operationId: 'failOp',
        parameters: [],
      },
    };

    await mw(req, res, next);
    expect(next).toHaveBeenCalled();
    const errJson = JSON.parse(next.mock.calls[0][0]);
    expect(errJson.code).toBe(500);
  });
});
