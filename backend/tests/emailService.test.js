const emailService = require('../src/services/email.service');

describe('email verification delivery', () => {
  const originalFetch = global.fetch;
  const originalEnv = {
    NODE_ENV: process.env.NODE_ENV,
    SENDGRID_API_KEY: process.env.SENDGRID_API_KEY,
    SENDGRID_FROM_EMAIL: process.env.SENDGRID_FROM_EMAIL,
  };

  afterEach(() => {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    jest.restoreAllMocks();
  });

  it('sends verification email through SendGrid when configured', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SENDGRID_API_KEY = 'test-api-key';
    process.env.SENDGRID_FROM_EMAIL = 'verify@example.com';
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 202 });

    await expect(emailService.sendEmailVerificationCode('driver@example.com', '123456', 300))
      .resolves.toBe(true);

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.sendgrid.com/v3/mail/send',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-api-key' }),
      }),
    );
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).personalizations[0].to[0].email)
      .toBe('driver@example.com');
  });

  it('fails explicitly in production when email delivery is not configured', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.SENDGRID_API_KEY;
    delete process.env.SENDGRID_FROM_EMAIL;

    await expect(emailService.sendEmailVerificationCode('driver@example.com', '123456', 300))
      .rejects.toThrow(/SENDGRID_API_KEY and SENDGRID_FROM_EMAIL/);
  });
});
