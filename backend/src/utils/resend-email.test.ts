import assert from 'node:assert/strict';
import test from 'node:test';
import { sendResendEmail, type ResendEmailMessage } from './resend-email';

const message: ResendEmailMessage = {
  from: 'Pay Gateway <auth@example.com>',
  to: 'user@example.com',
  subject: 'Verify your Pay Gateway email',
  text: 'Your verification code is 123456.',
  html: '<p>Your verification code is 123456.</p>',
};

test('sends email through the Resend HTTPS API with the configured sender and recipient', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const fetchMock: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(null, { status: 200 });
  };

  await sendResendEmail(message, 'test-api-key', fetchMock);

  assert.equal(requestUrl, 'https://api.resend.com/emails');
  assert.equal(requestInit?.method, 'POST');
  assert.equal(new Headers(requestInit?.headers).get('authorization'), 'Bearer test-api-key');
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    ...message,
    to: [message.to],
  });
});

test('surfaces Resend API rejection status', async () => {
  const fetchMock: typeof fetch = async () => new Response(null, { status: 401 });

  await assert.rejects(
    sendResendEmail(message, 'test-api-key', fetchMock),
    /Resend email API request failed with HTTP 401/,
  );
});
