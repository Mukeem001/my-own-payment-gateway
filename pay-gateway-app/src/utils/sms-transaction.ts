import type { SmsPaymentAlert } from '../../modules/pay-gateway-sms';
import type { Transaction } from '@/types/payment';

export function toSmsTransaction(alert: SmsPaymentAlert): Transaction {
  const eventDate = new Date(alert.timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (first: Date, second: Date) =>
    first.getFullYear() === second.getFullYear()
      && first.getMonth() === second.getMonth()
      && first.getDate() === second.getDate();
  const time = eventDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const date = sameDay(eventDate, today)
    ? `Today, ${time}`
    : sameDay(eventDate, yesterday)
      ? `Yesterday, ${time}`
      : eventDate.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  return {
    id: `sms-${alert.id}`,
    sourceId: alert.id,
    origin: 'sms',
    reference: alert.reference ?? 'Not provided by sender',
    amount: alert.amount,
    direction: alert.direction,
    status: 'unverified',
    source: `SMS · ${alert.senderId}`,
    name: 'Payment SMS',
    date,
    occurredAt: eventDate.toISOString(),
    note: 'Detected on this device. Not independently verified.',
  };
}
