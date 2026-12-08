import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import type { CheckoutQuote } from '../models/types';
import { useAppStateRepository } from '../repositories/AppStateRepository';
import { api } from '../services/api';
import { paymentService } from '../services/payments';
import { FriendlyError, logError, mapError } from '../utils/errors';
import { useCartViewModel } from './useCartViewModel';
import { usePaymentViewModel } from './usePaymentViewModel';
export function useCheckoutViewModel() {
  const { state, checkout } = useAppStateRepository();
  const cart = useCartViewModel(),
    payment = usePaymentViewModel();
  const [busy, setBusy] = useState(false),
    [quoteLoading, setQuoteLoading] = useState(true),
    [quote, setQuote] = useState<CheckoutQuote | null>(null),
    [error, setError] = useState<FriendlyError | null>(null);
  async function loadQuote() {
    setQuoteLoading(true);
    setError(null);
    try {
      setQuote(await api<CheckoutQuote>('/checkout/quote'));
    } catch (cause) {
      logError('load checkout quote', cause);
      setError(mapError(cause));
    } finally {
      setQuoteLoading(false);
    }
  }
  useEffect(() => {
    void loadQuote();
  }, [state.cart]);
  useEffect(() => { setError(null); }, [state.address]);
  const card = payment.methods.find((x) => x.id === 'ONLINE_CARD');
  return {
    address: state.address,
    payment: payment.payment,
    methods: payment.methods,
    paymentLoading: payment.loading,
    paymentError: payment.error,
    cardEnabled: card?.enabled === true,
    cardMessage: card?.message ?? '',
    selectPayment: (value: 'Cash on delivery' | 'Card') => {
      setError(null);
      payment.selectPayment(value);
    },
    quote,
    quoteLoading,
    busy,
    error,
    retryQuote: () => {
      void loadQuote();
    },
    async placeOrder() {
      if (busy || !quote) return null;
      setError(null);
      if (cart.hasUnavailableItems) {
        setError({
          title: 'Meal unavailable',
          message: 'Remove unavailable meals from your cart before continuing.',
        });
        return null;
      }
      if (!state.address || !state.cart.length) {
        setError({
          title: 'Order not ready',
          message:
            'Add meals and select a saved delivery address before continuing.',
        });
        return null;
      }
      if (payment.payment === 'Card' && !card?.enabled) {
        setError({
          title: 'Card payment unavailable',
          message: 'Choose Cash on Delivery to continue.',
        });
        return null;
      }
      setBusy(true);
      try {
        const order = await checkout();
        if (payment.payment === 'Card') {
          const initiated = await paymentService.initiate(order.id);
          await Linking.openURL(initiated.checkoutUrl);
        }
        return order;
      } catch (cause) {
        logError('place order', cause);
        setError(mapError(cause));
        return null;
      } finally {
        setBusy(false);
      }
    },
  };
}
