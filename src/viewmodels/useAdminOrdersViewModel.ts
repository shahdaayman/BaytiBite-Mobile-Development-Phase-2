import {useEffect,useState} from 'react';
import {adminService,AdminOrder,Rider} from '../services/admin';
import {mapError,FriendlyError} from '../utils/errors';
const next:Record<string,string|undefined>={Confirmed:'Preparing',Preparing:'Out for delivery','Out for delivery':'Delivered'};
export function useAdminOrdersViewModel(){
 const [all,setAll]=useState<AdminOrder[]>([]),[riders,setRiders]=useState<Rider[]>([]),[query,setQuery]=useState(''),[filter,setFilter]=useState('All'),[selected,setSelected]=useState<string>(),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState<FriendlyError|null>(null);
 async function refresh(){setLoading(true);try{const [orders,riderList]=await Promise.all([adminService.orders(),adminService.riders()]);setAll(orders);setRiders(riderList);setError(null)}catch(e){setError(mapError(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 const orders=all.filter(o=>(filter==='All'||o.status===filter)&&(`${o.id} ${o.user.name}`.toLowerCase().includes(query.toLowerCase())));
 async function assign(orderId:string,riderId:string){try{await adminService.assign(orderId,riderId);await refresh()}catch(e){setError(mapError(e))}}
 async function advance(order:AdminOrder){const status=next[order.status];if(!status||busy)return;setBusy(true);try{await adminService.status(order.id,status);await refresh()}catch(e){setError(mapError(e))}finally{setBusy(false)}}
 return {orders,riders:riders.filter(r=>r.available),query,setQuery,filter,setFilter,selected,setSelected,loading,busy,error,nextStatus:(s:string)=>next[s],refresh,assign,advance};
}
