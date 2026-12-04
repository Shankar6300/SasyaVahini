async function sendEmailVerificationCode(email, code, expirySeconds) {
  const apiKey = process.env.SENDGRID_API_KEY;
  const from = process.env.SENDGRID_FROM_EMAIL;
  if (!apiKey || !from) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Email OTP delivery is not configured. Set SENDGRID_API_KEY and SENDGRID_FROM_EMAIL.');
    }
    return false;
  }

  const expiryMinutes = Math.ceil(expirySeconds / 60);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email }] }],
        from: { email: from },
        subject: 'Verify your SasyaVahini logistics account',
        content: [
          {
            type: 'text/plain',
            value: `Your SasyaVahini email verification code is ${code}. It expires in ${expiryMinutes} minutes.`,
          },
          {
            type: 'text/html',
            value: `<p>Your SasyaVahini email verification code is <strong>${code}</strong>.</p><p>It expires in ${expiryMinutes} minutes.</p>`,
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Email OTP delivery failed with SendGrid status ${response.status}.`);
    }
  } finally {
    clearTimeout(timer);
  }
  return true;
}

module.exports = { sendEmailVerificationCode };
