import {useEffect,useMemo,useState} from 'react';
import {adminPaymentService} from '../services/adminPayments';
import type {AdminPaymentsResponse} from '../services/admin';
import {FriendlyError,mapError} from '../utils/errors';

export type PaymentFilter='ALL'|'PENDING'|'PAID'|'FAILED'|'CANCELLED';

export function useAdminPaymentsViewModel(){
 const [data,setData]=useState<AdminPaymentsResponse|null>(null);
 const [loading,setLoading]=useState(true);
 const [busyId,setBusyId]=useState<string|null>(null);
 const [error,setError]=useState<FriendlyError|null>(null);
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<PaymentFilter>('ALL');
 async function refresh(){setLoading(true);try{setData(await adminPaymentService.list());setError(null)}catch(e){setError(mapError(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 const payments=useMemo(()=>{const needle=query.trim().toLowerCase();return (data?.payments??[]).filter(payment=>(filter==='ALL'||payment.status===filter)&&(!needle||payment.orderId.toLowerCase().includes(needle)||payment.order.user.name.toLowerCase().includes(needle)))},[data,filter,query]);
 async function confirm(id:string){if(busyId)return;setBusyId(id);setError(null);try{await adminPaymentService.confirmCash(id);await refresh()}catch(e){setError(mapError(e))}finally{setBusyId(null)}}
 return {data,payments,loading,busyId,error,query,setQuery,filter,setFilter,refresh,confirm};
}
