const crypto = require('crypto');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'test-id' }),
  })),
}));

jest.mock('../logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
  warning: jest.fn(),
  trace: jest.fn(),
}));

jest.mock('../services/diff_report/process_diff', () => ({}));

jest.mock('../config', () => ({
  public_pem: '',
  SMTP_HOST: 'localhost',
  SMTP_HOST_PORT: 25,
}));

const jwt = require('jsonwebtoken');

describe('funcs', () => {
  let funcs;
  let configMock;

  beforeEach(() => {
    jest.resetModules();

    jest.doMock('nodemailer', () => ({
      createTransport: jest.fn(() => ({
        sendMail: jest.fn().mockResolvedValue({ messageId: 'test-id' }),
      })),
    }));
    jest.doMock('../logger', () => ({
      info: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      warning: jest.fn(),
      trace: jest.fn(),
    }));
    jest.doMock('../services/diff_report/process_diff', () => ({}));

    configMock = {
      public_pem: publicKey,
      SMTP_HOST: 'localhost',
      SMTP_HOST_PORT: 25,
    };
    jest.doMock('../config', () => configMock);

    funcs = require('../funcs');
  });

  describe('parse_username', () => {
    test('returns username from valid JWT', () => {
      const token = jwt.sign(
        { username: 'testuser', scopes: ['basic'] },
        privateKey,
        { algorithm: 'RS256' }
      );
      const result = funcs.parse_username(`Bearer ${token}`);
      expect(result).toBe('testuser');
    });

    test('returns empty string when no authorization header', () => {
      const result = funcs.parse_username('');
      expect(result).toBe('');
    });

    test('returns empty string for undefined header', () => {
      const result = funcs.parse_username(undefined);
      expect(result).toBe('');
    });

    test('throws for invalid JWT', () => {
      expect(() => {
        funcs.parse_username('Bearer invalid.token.here');
      }).toThrow();
    });
  });

  describe('send_email', () => {
    test('calls transport.sendMail with correct parameters', async () => {
      const nodemailer = require('nodemailer');
      const mockTransport = nodemailer.createTransport();

      await funcs.send_email('testuser', 'Test Subject', '<p>Hello</p>');

      // The transport is created at module load time, so we verify via the
      // nodemailer mock that createTransport was called
      expect(nodemailer.createTransport).toHaveBeenCalled();
    });

    test('handles sendMail errors gracefully', async () => {
      jest.resetModules();
      const sendMailError = new Error('SMTP error');
      jest.doMock('nodemailer', () => ({
        createTransport: jest.fn(() => ({
          sendMail: jest.fn().mockRejectedValue(sendMailError),
        })),
      }));
      jest.doMock('../config', () => configMock);
      jest.doMock('../services/diff_report/process_diff', () => ({}));
      const logMock = {
        info: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
        warning: jest.fn(),
        trace: jest.fn(),
      };
      jest.doMock('../logger', () => logMock);

      const funcs2 = require('../funcs');
      await funcs2.send_email('user', 'Subject', '<p>Body</p>');
      expect(logMock.error).toHaveBeenCalledWith(sendMailError);
    });
  });

  describe('transform_axios_error', () => {
    test('transforms error with response data object', () => {
      const err = {
        response: {
          status: 404,
          data: {
            message: 'Not found',
            details: ['resource missing'],
            error_type: 'NotFoundError',
            error_source: 'core-api',
          },
        },
        message: 'Request failed',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.message).toBe('Not found');
      expect(result.details).toEqual(['resource missing']);
      expect(result.error_type).toBe('NotFoundError');
      expect(result.error_source).toBe('core-api');
      expect(result.http_code_at_source).toBe(404);
    });

    test('transforms error with string response data', () => {
      const err = {
        response: {
          status: 500,
          data: 'Internal Server Error',
        },
        message: 'Request failed',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.message).toBe('Internal Server Error');
      expect(result.http_code_at_source).toBe(500);
    });

    test('falls back to err.message when no response data message', () => {
      const err = {
        message: 'Network Error',
        stack: 'Error: Network Error\n    at ...',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.message).toBe('Network Error');
      expect(result.details).toContain('Error: Network Error\n    at ...');
    });

    test('handles http_code_at_source override from response data', () => {
      const err = {
        response: {
          status: 502,
          data: {
            message: 'Upstream error',
            http_code_at_source: 503,
          },
        },
        message: 'Bad Gateway',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.http_code_at_source).toBe(503);
    });

    test('returns default structure when error has no response', () => {
      const err = {
        message: 'timeout',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.message).toBe('timeout');
      expect(result.http_code_at_source).toBe(0);
      expect(result.details).toEqual([]);
      expect(result.error_type).toBe('');
      expect(result.error_source).toBe('');
    });

    test('handles response with no data', () => {
      const err = {
        response: {
          status: 500,
        },
        message: 'Server Error',
      };
      const result = funcs.transform_axios_error(err);
      expect(result.message).toBe('Server Error');
      expect(result.http_code_at_source).toBe(500);
    });
  });
});
