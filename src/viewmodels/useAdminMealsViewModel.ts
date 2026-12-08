import {useEffect,useState} from 'react';
import {adminService,AdminMeal,AdminCategory,KitchenOption} from '../services/admin';
import {FriendlyError,mapError} from '../utils/errors';
import {imageUrlProblem} from '../utils/validation';
import {useDebouncedValue} from './useDebouncedValue';
import {usePaginatedList} from './usePaginatedList';
const blank={name:'',price:'',description:'',image:'',ingredients:'',kitchenId:'',categoryName:'',featuredRank:''};
export type MealForm=typeof blank;
export function useAdminMealsViewModel(){
 const [query,setQuery]=useState('');const search=useDebouncedValue(query.trim());
 const list=usePaginatedList<AdminMeal>(cursor=>adminService.meals(search,cursor),[search]);
 const [kitchens,setKitchens]=useState<KitchenOption[]>([]),[kitchensTruncated,setKitchensTruncated]=useState(false),[categories,setCategories]=useState<AdminCategory[]>([]),[optionsError,setOptionsError]=useState<FriendlyError|null>(null);
 const [form,setForm]=useState<MealForm>(blank),[editing,setEditing]=useState<AdminMeal>(),[formError,setFormError]=useState<FriendlyError|null>(null),[busy,setBusy]=useState(false);
 async function loadOptions(){try{const [k,c]=await Promise.all([adminService.kitchenOptions(),adminService.categories()]);setKitchens(k.items);setKitchensTruncated(k.truncated);setCategories(c);setOptionsError(null)}catch(e){setOptionsError(mapError(e))}}
 useEffect(()=>{void loadOptions()},[]);
 function select(x:AdminMeal){setEditing(x);setFormError(null);setForm({name:x.name,price:String(x.price),description:x.details?.description??'',image:x.details?.image??'',ingredients:(x.details?.ingredients??[]).join(', '),kitchenId:x.kitchenId,categoryName:x.categoryName,featuredRank:x.featuredRank==null?'':String(x.featuredRank)})}
 function update(key:keyof MealForm,value:string){setForm(current=>({...current,[key]:value}));setFormError(null)}
 async function save(){
  if(busy)return false;
  const problem=imageUrlProblem(form.image);if(problem){setFormError({title:'Check the image address',message:problem});return false}
  setBusy(true);
  try{const data={name:form.name,price:Number(form.price),description:form.description,image:form.image,ingredients:form.ingredients.split(',').map(x=>x.trim()).filter(Boolean),tags:editing?.details?.tags??[],kitchenId:form.kitchenId,categoryName:form.categoryName,featuredRank:form.featuredRank?Number(form.featuredRank):null};editing?await adminService.updateMeal(editing.id,data):await adminService.createMeal(data);setEditing(undefined);setForm(blank);setFormError(null);await list.refresh();return true}
  catch(e){setFormError(mapError(e));return false}finally{setBusy(false)}
 }
 async function act(action:()=>Promise<unknown>){try{await action();await list.refresh()}catch(e){setFormError(mapError(e))}}
 return {items:list.items,kitchens,kitchensTruncated,categories,query,setQuery,searching:!!search,error:list.error??optionsError,loading:list.loading,refresh:async()=>{await Promise.all([list.refresh(),loadOptions()])},hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,
  form,update,editing,select,save,busy,formError,
  statusLabel:(x:AdminMeal)=>x.archived?'Archived':x.available?'Available':'Unavailable',
  toggle:(x:AdminMeal)=>act(()=>adminService.updateMeal(x.id,{available:!x.available})),archive:(x:AdminMeal)=>act(()=>adminService.archiveMeal(x.id))};
}
