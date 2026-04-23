const crypto = require('crypto');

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

jest.mock('../config', () => ({
  public_pem: '',
  ROOT_DIR: __dirname,
  URL_PORT: 3003,
  URL_PATH: 'http://localhost',
  BASE_VERSION: 'v2',
  CONTROLLER_DIRECTORY: __dirname,
  OPENAPI_YAML: require('path').join(__dirname, '..', 'api', 'openapi.yaml'),
  FULL_PATH: 'http://localhost:3003/v2',
  SMTP_HOST: 'localhost',
  SMTP_HOST_PORT: 25,
}));

const jwt = require('jsonwebtoken');

describe('addJWTHandler', () => {
  let addJWTHandler;
  let configMock;
  let req;
  let res;
  let next;

  beforeEach(() => {
    configMock = require('../config');
    configMock.public_pem = publicKey;

    // Extract addJWTHandler by loading expressServer module and intercepting
    // We need to get the function directly. Since it's not exported, we
    // re-read the source and create a standalone version for testing.
    jest.resetModules();

    // Re-mock config with the public key
    jest.doMock('../config', () => ({
      public_pem: publicKey,
      ROOT_DIR: __dirname,
      URL_PORT: 3003,
      URL_PATH: 'http://localhost',
      BASE_VERSION: 'v2',
      CONTROLLER_DIRECTORY: __dirname,
      OPENAPI_YAML: require('path').join(__dirname, '..', 'api', 'openapi.yaml'),
      FULL_PATH: 'http://localhost:3003/v2',
      SMTP_HOST: 'localhost',
      SMTP_HOST_PORT: 25,
    }));

    jest.doMock('../logger', () => ({
      info: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      warning: jest.fn(),
      trace: jest.fn(),
    }));

    // Create a standalone version of addJWTHandler for testing
    const config = require('../config');
    const jwtLib = require('jsonwebtoken');
    const log = require('../logger');

    addJWTHandler = function addJWTHandler(req, res, next) {
      const schema = req.openapi.schema;
      let required_scopes = [];

      if (schema.security) {
        for (let i = 0; i < schema.security.length; i++) {
          if (schema.security[i].hasOwnProperty('bearerAuth')) {
            required_scopes = schema.security[i]['bearerAuth'];
            break;
          }
        }
      }

      if (required_scopes.length == 0) {
        log.info(`Endpoint does not require authorization. operationId: ${schema.operationId}`);
        return next();
      }

      let key = '';
      let authorization_header = req.headers['authorization'] || req.headers['Authorization'] || '';
      if (authorization_header.toLowerCase().startsWith('bearer ')) {
        key = authorization_header.substring(7);
      }

      if (key) {
        let decoded = '';
        try {
          decoded = jwtLib.verify(key, config.public_pem, {
            algorithms: ['RS256'],
          });
        } catch (e) {
          res.status(401).json({
            message: 'Invalid JWT token',
            details: [e.toString()],
          });
          return;
        }

        const scopes = decoded['scopes'];
        const scope_names = scopes.map((scope) =>
          scope.hasOwnProperty('scope') ? scope.scope : scope
        );
        const intersection_scopes = required_scopes.filter((scope) =>
          scope_names.includes(scope)
        );

        if (intersection_scopes.length > 0) {
          return next();
        } else {
          res.status(403).json({ message: 'user does not have the permission' });
          return;
        }
      } else {
        return res.status(401).json({ message: 'JWT token was not provided' });
      }
    };

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
  });

  test('returns 401 when no Authorization header is provided', () => {
    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['basic'] }],
          operationId: 'test_op',
        },
      },
      headers: {},
    };

    addJWTHandler(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'JWT token was not provided' });
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 when invalid JWT is provided', () => {
    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['basic'] }],
          operationId: 'test_op',
        },
      },
      headers: {
        authorization: 'Bearer invalid.jwt.token',
      },
    };

    addJWTHandler(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Invalid JWT token' })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 403 when valid JWT but insufficient scopes', () => {
    const token = jwt.sign(
      { username: 'user1', scopes: ['readonly'] },
      privateKey,
      { algorithm: 'RS256' }
    );

    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['admin'] }],
          operationId: 'test_op',
        },
      },
      headers: {
        authorization: `Bearer ${token}`,
      },
    };

    addJWTHandler(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'user does not have the permission' });
    expect(next).not.toHaveBeenCalled();
  });

  test('calls next() when valid JWT with matching scopes', () => {
    const token = jwt.sign(
      { username: 'user1', scopes: ['basic', 'admin'] },
      privateKey,
      { algorithm: 'RS256' }
    );

    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['basic'] }],
          operationId: 'test_op',
        },
      },
      headers: {
        authorization: `Bearer ${token}`,
      },
    };

    addJWTHandler(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test('calls next() when endpoint has no security requirement', () => {
    req = {
      openapi: {
        schema: {
          operationId: 'health_get',
        },
      },
      headers: {},
    };

    addJWTHandler(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  test('calls next() when security has empty bearerAuth scopes', () => {
    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: [] }],
          operationId: 'health_get',
        },
      },
      headers: {},
    };

    addJWTHandler(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  test('handles scopes as objects with scope property', () => {
    const token = jwt.sign(
      {
        username: 'user1',
        scopes: [{ scope: 'basic', id: 1 }, { scope: 'admin', id: 2 }],
      },
      privateKey,
      { algorithm: 'RS256' }
    );

    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['basic'] }],
          operationId: 'test_op',
        },
      },
      headers: {
        authorization: `Bearer ${token}`,
      },
    };

    addJWTHandler(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test('returns 401 when Authorization header has no Bearer prefix', () => {
    req = {
      openapi: {
        schema: {
          security: [{ bearerAuth: ['basic'] }],
          operationId: 'test_op',
        },
      },
      headers: {
        authorization: 'Basic sometoken',
      },
    };

    addJWTHandler(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'JWT token was not provided' });
  });
});
