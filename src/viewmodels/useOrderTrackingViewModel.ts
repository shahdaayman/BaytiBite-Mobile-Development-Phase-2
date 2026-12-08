import {useEffect,useRef,useState} from 'react';
import type {Order} from '../models/types';
import {orderService} from '../services/orders';
import {FriendlyError,logError,mapError} from '../utils/errors';

export const trackingSteps = [
  'Confirmed',
  'Preparing',
  'Out for delivery',
  'Delivered',
] as const;

// Polls the single order being tracked instead of reloading the whole application
// state, so it also works for older orders that are not embedded in /state.
export function useOrderTrackingViewModel(orderId?: string) {
  const [order,setOrder]=useState<Order|undefined>();
  const [hydrated,setHydrated]=useState(false);
  const [error,setError]=useState<FriendlyError|null>(null);
  const mounted=useRef(true);
  async function poll(){if(!orderId)return;try{const value=await orderService.detail(orderId);if(mounted.current){setOrder(value);setError(null)}}catch(cause){logError('refresh order tracking',cause);if(mounted.current)setError(mapError(cause))}finally{if(mounted.current)setHydrated(true)}}
  useEffect(()=>{mounted.current=true;void poll();const timer=setInterval(()=>{void poll()},15000);return ()=>{mounted.current=false;clearInterval(timer)}},[orderId]);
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
