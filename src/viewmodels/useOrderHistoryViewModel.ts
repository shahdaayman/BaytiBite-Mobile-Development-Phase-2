import {useState} from 'react';
import {useAppStateRepository} from '../repositories/AppStateRepository';
import {HistoryOrder,OrderHistoryFilter,orderService} from '../services/orders';
import {usePaginatedList} from './usePaginatedList';

export const ORDER_HISTORY_FILTERS:OrderHistoryFilter[]=['All','Ongoing','Delivered'];
// Order history is loaded page by page from the server with the selected filter, so
// older orders remain reachable however many the customer has placed.
export function useOrderHistoryViewModel(){
  const {meals,hydrated,state,setState}=useAppStateRepository();
  const [filter,setFilter]=useState<OrderHistoryFilter>('All');
  const list=usePaginatedList<HistoryOrder>(cursor=>orderService.history(filter,cursor),[filter,state.orders]);
  return {
    filter,setFilter,filters:ORDER_HISTORY_FILTERS,
    orders:list.items,
    hydrated:hydrated&&!list.loading,
    loading:list.loading,error:list.error,refresh:list.refresh,
    hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,
    mealFor:(mealId?:string)=>meals.find(meal=>meal.id===mealId),
    reviewFor:(orderId:string,mealId:string)=>{const order=list.items.find(item=>item.id===orderId);if(!order||order.status!=='Delivered')return undefined;return {orderId,mealId,review:order.reviews.find(review=>review.mealId===mealId)??null}},
    refreshReviewEligibility:list.refresh,
    isComplete:(status:string)=>['Delivered','Cancelled'].includes(status),
    reorder(orderId:string){const order=list.items.find(item=>item.id===orderId);if(order)setState(current=>({...current,cart:order.items.map(item=>({mealId:item.mealId,quantity:item.quantity}))}))},
  };
}
