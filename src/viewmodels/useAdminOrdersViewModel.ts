import {useEffect,useState} from 'react';
import {adminService,AdminOrder,Rider} from '../services/admin';
import {mapError,FriendlyError} from '../utils/errors';
import {useDebouncedValue} from './useDebouncedValue';
import {usePaginatedList} from './usePaginatedList';
export const ORDER_FILTERS=['All','Confirmed','Preparing','Out for delivery','Delivered'] as const;
export function useAdminOrdersViewModel(){
 const [riders,setRiders]=useState<Rider[]>([]),[query,setQuery]=useState(''),[filter,setFilter]=useState<string>('All'),[selected,setSelected]=useState<string>(),[busy,setBusy]=useState(false),[actionError,setActionError]=useState<FriendlyError|null>(null);
 const search=useDebouncedValue(query.trim());
 // Search and status filtering run on the server so they cover every order.
 const list=usePaginatedList<AdminOrder>(cursor=>adminService.orders({status:filter==='All'?undefined:filter,search},cursor),[filter,search]);
 async function loadRiders(){try{setRiders(await adminService.riders())}catch(e){setActionError(mapError(e))}}
 useEffect(()=>{void loadRiders()},[]);
 async function refresh(){setActionError(null);await Promise.all([list.refresh(),loadRiders()])}
 async function assign(orderId:string,riderId:string){try{await adminService.assign(orderId,riderId);await refresh()}catch(e){setActionError(mapError(e))}}
 async function advance(order:AdminOrder){const status=order.actions?.nextStatus;if(!status||busy)return;setBusy(true);try{await adminService.status(order.id,status);await refresh()}catch(e){setActionError(mapError(e))}finally{setBusy(false)}}
 return {orders:list.items,riders:riders.filter(r=>r.available),filters:ORDER_FILTERS,query,setQuery,filter,setFilter,selected,setSelected,loading:list.loading,busy,error:list.error??actionError,hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,nextStatus:(order:AdminOrder)=>order.actions?.nextStatus??undefined,canAssign:(order:AdminOrder)=>!!order.actions?.canAssignRider,awaitingPayment:(order:AdminOrder)=>!!order.actions?.awaitingPayment,refresh,assign,advance};
}
