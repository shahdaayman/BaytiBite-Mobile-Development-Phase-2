import {useState} from 'react';
import {adminService,AdminKitchen} from '../services/admin';
import {FriendlyError,mapError} from '../utils/errors';
import {imageUrlProblem} from '../utils/validation';
import {usePaginatedList} from './usePaginatedList';
const blank={name:'',description:'',avatar:'',banner:''};
export function useAdminKitchensViewModel(){
 const list=usePaginatedList<AdminKitchen>(cursor=>adminService.kitchens('',cursor),[]);
 const [form,setForm]=useState(blank),[editing,setEditing]=useState<AdminKitchen>(),[formError,setFormError]=useState<FriendlyError|null>(null),[busy,setBusy]=useState(false);
 function select(x:AdminKitchen){setEditing(x);setForm({name:x.name,description:x.details?.description??'',avatar:x.details?.avatar??'',banner:x.details?.banner??''});setFormError(null)}
 function update(key:keyof typeof blank,value:string){setForm(current=>({...current,[key]:value}));setFormError(null)}
 async function save(){if(busy)return false;const problem=imageUrlProblem(form.avatar,'Avatar URL')??imageUrlProblem(form.banner,'Banner URL');if(problem){setFormError({title:'Check the image address',message:problem});return false}setBusy(true);try{editing?await adminService.updateKitchen(editing.id,form):await adminService.createKitchen(form);setEditing(undefined);setForm(blank);setFormError(null);await list.refresh();return true}catch(e){setFormError(mapError(e));return false}finally{setBusy(false)}}
 return {items:list.items,loading:list.loading,error:list.error,refresh:list.refresh,hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,form,update,editing,select,save,busy,formError};
}
