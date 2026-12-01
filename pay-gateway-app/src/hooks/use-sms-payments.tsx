import React, { createContext, useContext, useMemo, useState } from 'react';
import type { SmsPaymentAlert } from '../../modules/pay-gateway-sms';

type SmsPaymentsContextValue = {
  alerts: SmsPaymentAlert[];
  addAlerts: (alerts: SmsPaymentAlert[]) => void;
  clearAlerts: () => void;
};

const SmsPaymentsContext = createContext<SmsPaymentsContextValue | null>(null);

export function SmsPaymentsProvider({ children }: { children: React.ReactNode }) {
  const [alerts, setAlerts] = useState<SmsPaymentAlert[]>([]);
  const value = useMemo<SmsPaymentsContextValue>(() => ({
    alerts,
    addAlerts: (incoming) => setAlerts((current) => {
      const byId = new Map(current.map((alert) => [alert.id, alert]));
      incoming.forEach((alert) => byId.set(alert.id, alert));
      return [...byId.values()].sort((first, second) => second.timestamp - first.timestamp).slice(0, 300);
    }),
    clearAlerts: () => setAlerts([]),
  }), [alerts]);

  return <SmsPaymentsContext.Provider value={value}>{children}</SmsPaymentsContext.Provider>;
}

export function useSmsPayments() {
  const context = useContext(SmsPaymentsContext);
  if (!context) throw new Error('useSmsPayments must be used inside SmsPaymentsProvider.');
  return context;
}
