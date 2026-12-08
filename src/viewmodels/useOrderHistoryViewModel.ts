import { useEffect,useState } from 'react';

import { useAppStateRepository } from '../repositories/AppStateRepository';
import type {EligibleReviewItem} from '../models/types';
import {reviewService} from '../services/reviews';
import {logError} from '../utils/errors';

export function useOrderHistoryViewModel() {
  const {meals,hydrated}=useAppStateRepository();
  const { state, setState } = useAppStateRepository();
  const [filter, setFilter] = useState('All');
  const [eligibleReviews,setEligibleReviews]=useState<EligibleReviewItem[]>([]);
  async function refreshReviewEligibility(){try{setEligibleReviews(await reviewService.eligible())}catch(cause){logError('load review eligibility',cause)}}
  useEffect(()=>{void refreshReviewEligibility()},[state.orders]);
  const orders = state.orders.filter(
    (order) =>
      filter === 'All' ||
      (filter === 'Ongoing'
        ? !['Delivered', 'Cancelled'].includes(order.status)
        : order.status === 'Delivered'),
  );
  return {
    filter,
    setFilter,
    orders,
    hydrated,
    mealFor: (mealId?: string) => meals.find((meal) => meal.id === mealId),
    reviewFor:(orderId:string,mealId:string)=>eligibleReviews.find(item=>item.orderId===orderId&&item.mealId===mealId),
    refreshReviewEligibility,
    isComplete: (status: string) => ['Delivered', 'Cancelled'].includes(status),
    reorder(orderId: string) {
      setState((current) => {
        const order = current.orders.find((item) => item.id === orderId);
        return order
          ? { ...current, cart: order.items.map((item) => ({ ...item })) }
          : current;
      });
    },
  };
}
