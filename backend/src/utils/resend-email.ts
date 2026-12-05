export interface ResendEmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendResendEmail(
  message: ResendEmailMessage,
  apiKey: string,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...message,
      to: [message.to],
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Resend email API request failed with HTTP ${response.status}.`);
  }
}
