import {useEffect,useState} from 'react';
import {adminService,Rider,AdminOrder} from '../services/admin';
import {mapError,FriendlyError} from '../utils/errors';
export function useAdminRidersViewModel(){
 const [riders,setRiders]=useState<Rider[]>([]),[orders,setOrders]=useState<AdminOrder[]>([]),[name,setName]=useState(''),[phone,setPhone]=useState(''),[editing,setEditing]=useState<Rider>(),[formVisible,setFormVisible]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState<FriendlyError|null>(null);
 async function refresh(){setLoading(true);try{const [r,o]=await Promise.all([adminService.riders(),adminService.orders()]);setRiders(r);setOrders(o.filter(x=>!x.deliveryAssignment&&x.status!=='Delivered'));setError(null)}catch(e){setError(mapError(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 function startAdd(){setEditing(undefined);setName('');setPhone('');setError(null);setFormVisible(true)}
 function edit(r:Rider){setEditing(r);setName(r.name);setPhone(r.phone);setError(null);setFormVisible(true)}
 function cancel(){if(busy)return;setFormVisible(false);setEditing(undefined);setName('');setPhone('');setError(null)}
 async function save(){if(busy)return;setBusy(true);setError(null);try{if(editing)await adminService.updateRider(editing.id,{name,phone,available:editing.available});else await adminService.createRider(name,phone);setFormVisible(false);setEditing(undefined);setName('');setPhone('');await refresh()}catch(e){setError(mapError(e))}finally{setBusy(false)}}
 async function toggle(r:Rider){try{await adminService.updateRider(r.id,{name:r.name,phone:r.phone,available:!r.available});await refresh()}catch(e){setError(mapError(e))}}
 async function assign(orderId:string,riderId:string){try{await adminService.assign(orderId,riderId);await refresh()}catch(e){setError(mapError(e))}}
 return {riders,orders,name,phone,editing,formVisible,loading,busy,error,setName:(v:string)=>{setName(v);setError(null)},setPhone:(v:string)=>{setPhone(v);setError(null)},startAdd,edit,cancel,refresh,save,toggle,assign};
}
