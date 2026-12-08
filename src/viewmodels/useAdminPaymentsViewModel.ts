import {useState} from 'react';
import {adminPaymentService} from '../services/adminPayments';
import type {AdminPayment,AdminPaymentsResponse} from '../services/admin';
import {FriendlyError,mapError} from '../utils/errors';
import {useDebouncedValue} from './useDebouncedValue';
import {usePaginatedList} from './usePaginatedList';

export type PaymentFilter='ALL'|'PENDING'|'PAID'|'FAILED'|'CANCELLED';
export const PAYMENT_FILTERS:PaymentFilter[]=['ALL','PENDING','PAID','FAILED','CANCELLED'];

export function useAdminPaymentsViewModel(){
 const [busyId,setBusyId]=useState<string|null>(null);
 const [actionError,setActionError]=useState<FriendlyError|null>(null);
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<PaymentFilter>('ALL');
 const search=useDebouncedValue(query.trim());
 // Filtering and search are applied by the server across every payment; the
 // statistics in the response always describe all payments.
 const list=usePaginatedList<AdminPayment,AdminPaymentsResponse>(cursor=>adminPaymentService.list({status:filter==='ALL'?undefined:filter,search},cursor),[filter,search]);
 async function confirm(id:string){if(busyId)return;setBusyId(id);setActionError(null);try{await adminPaymentService.confirmCash(id);await list.refresh()}catch(e){setActionError(mapError(e))}finally{setBusyId(null)}}
 return {statistics:list.response?.statistics??null,payments:list.items,loading:list.loading,busyId,error:list.error,actionError,query,setQuery,filter,setFilter,filters:PAYMENT_FILTERS,
  filterLabel:(f:PaymentFilter)=>f==='ALL'?'All':f[0]+f.slice(1).toLowerCase(),
  methodLabel:(p:AdminPayment)=>p.method==='CASH_ON_DELIVERY'?'Cash on Delivery':'Online Card',
  canConfirmCash:(p:AdminPayment)=>p.method==='CASH_ON_DELIVERY'&&p.status==='PENDING',
  refresh:list.refresh,confirm,hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore};
}
