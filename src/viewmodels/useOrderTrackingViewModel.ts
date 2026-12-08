import {useEffect,useState} from 'react';
import { useAppStateRepository } from '../repositories/AppStateRepository';
import {FriendlyError,logError,mapError} from '../utils/errors';

export const trackingSteps = [
  'Confirmed',
  'Preparing',
  'Out for delivery',
  'Delivered',
] as const;

export function useOrderTrackingViewModel(orderId?: string) {
  const {state,refresh,hydrated}=useAppStateRepository();
  const [error,setError]=useState<FriendlyError|null>(null);
  async function poll(){try{await refresh();setError(null)}catch(cause){logError('refresh order tracking',cause);setError(mapError(cause))}}
  useEffect(()=>{let mounted=true;const timer=setInterval(()=>{void refresh().then(()=>{if(mounted)setError(null)}).catch(cause=>{logError('refresh order tracking',cause);if(mounted)setError(mapError(cause))})},15000);return ()=>{mounted=false;clearInterval(timer)}},[]);
  const order = state.orders.find((item) => item.id === orderId);
  return {
    order,
    hydrated,error,retry:()=>{void poll()},
    steps: trackingSteps,
    currentStep: Math.max(
      0,
      trackingSteps.indexOf(order?.status as (typeof trackingSteps)[number]),
    ),
  };
}
