/**
 * TiDB & Concurrency Compatibility Unit Tests
 * Verifies production TLS/collation config and 1213/9007 conflict mapping.
 */

const path = require('path');

process.chdir(path.resolve(__dirname, '..'));

describe('TiDB Cloud Compatibility Configuration & Conflict Handling', () => {
  test('1. Production database config enforces TLS >= 1.2, cert verification, and utf8mb4_unicode_ci', () => {
    const prevCa = process.env.DB_SSL_CA;
    process.env.DB_SSL_CA = '-----BEGIN CERTIFICATE-----\\nMOCK_CA\\n-----END CERTIFICATE-----';

    jest.resetModules();
    const dbConfig = require('../src/config/database');

    expect(dbConfig.production.dialectOptions.ssl.minVersion).toBe('TLSv1.2');
    expect(dbConfig.production.dialectOptions.ssl.rejectUnauthorized).toBe(true);
    expect(dbConfig.production.dialectOptions.ssl.ca).toContain('MOCK_CA');
    expect(dbConfig.production.dialectOptions.ssl.ca).toContain('\n');
    expect(dbConfig.production.define.collate).toBe('utf8mb4_unicode_ci');
    expect(dbConfig.development.dialectOptions.charset).toBe('utf8mb4');

    if (prevCa === undefined) delete process.env.DB_SSL_CA;
    else process.env.DB_SSL_CA = prevCa;
  });

  test.each([1213, 9007])(
    '2. BookingController.createBooking rolls back and returns 409 on errno %i',
    async (errno) => {
      jest.resetModules();
      const BookingController = require('../src/controllers/BookingController');
      const { sequelize, Show } = require('../src/models');

      const rollbackMock = jest.fn().mockResolvedValue(undefined);
      const commitMock = jest.fn().mockResolvedValue(undefined);
      const txSpy = jest.spyOn(sequelize, 'transaction').mockResolvedValue({
        rollback: rollbackMock,
        commit: commitMock,
      });
      const showSpy = jest.spyOn(Show, 'findOne').mockRejectedValue({
        parent: { errno },
      });

      const req = {
        user: { user_id: 1 },
        body: { show_id: 1, seat_ids: [1] },
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const next = jest.fn();

      await BookingController.createBooking(req, res, next);

      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false })
      );
      expect(next).not.toHaveBeenCalled();

      txSpy.mockRestore();
      showSpy.mockRestore();
    }
  );
});
