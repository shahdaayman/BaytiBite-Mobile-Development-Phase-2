import React,{createContext,useContext,useState,useRef,PropsWithChildren,SetStateAction} from 'react';
import {Alert} from 'react-native';
import {AppState,Meal,Kitchen,Order} from '../models/types';
import {api} from '../services/api';
import {catalogStatusFor,CatalogStatus,mapCatalogResponse} from '../utils/catalog';
import {FriendlyError,logError,mapError} from '../utils/errors';
export const initialAppState:AppState={cart:[],favorites:[],orders:[],userName:'',address:'',payment:'Cash on delivery'};
type Repo={state:AppState;hydrated:boolean;meals:Meal[];kitchens:Kitchen[];categories:string[];featuredMeal?:Meal;popularMeals:Meal[];catalogStatus:CatalogStatus;catalogError:FriendlyError|null;load():Promise<void>;loadCatalog():Promise<void>;setState(action:SetStateAction<AppState>):Promise<boolean>;reset():Promise<void>;checkout():Promise<Order>;refresh():Promise<void>};
const Context=createContext<Repo|null>(null);
export function AppStateRepositoryProvider({children}:PropsWithChildren){
 const emptyCatalog={meals:[] as Meal[],kitchens:[] as Kitchen[],categories:[] as string[],featuredMeal:undefined as Meal|undefined,popularMeals:[] as Meal[]};const [state,render]=useState(initialAppState);const current=useRef(state);const [hydrated,setHydrated]=useState(false);const [catalog,setCatalog]=useState(emptyCatalog);const [catalogStatus,setCatalogStatus]=useState<CatalogStatus>('idle');const [catalogError,setCatalogError]=useState<FriendlyError|null>(null);const queue=useRef<Promise<unknown>>(Promise.resolve());const generation=useRef(0);
 function apply(value:AppState){current.current=value;render(value)}
 async function refresh(){
  const currentGeneration=generation.current;
  await queue.current;
  const snapshot=current.current;
  const value=await api<AppState>('/state');
  // A response started before a local edit must not replace that edit.
  if(currentGeneration!==generation.current)return;
  if(current.current===snapshot)apply(value);
  setHydrated(true);
 }
 async function loadCatalog(){setCatalogStatus('loading');setCatalogError(null);try{const value=mapCatalogResponse(await api<unknown>('/catalog'));setCatalog(value);setCatalogStatus(catalogStatusFor(value))}catch(cause){logError('load catalog',cause);setCatalog(emptyCatalog);setCatalogError(mapError(cause));setCatalogStatus('error');throw cause}}
 async function load(){await loadCatalog();await refresh()}
 function setState(action:SetStateAction<AppState>):Promise<boolean>{
  const next=typeof action==='function'?action(current.current):action;
  apply(next);
  const currentGeneration=generation.current;
  const saved=queue.current.then(async()=>{
   if(currentGeneration!==generation.current)return false;
   try{
    await api('/state','PUT',{cart:next.cart,favorites:next.favorites,address:next.address,payment:next.payment});
    return true;
   }catch(cause){
    if(currentGeneration===generation.current){
     logError('save application state',cause);
     const error=mapError(cause);
     Alert.alert(error.title,error.message);
     if(current.current===next){
      try{
       const value=await api<AppState>('/state');
       if(currentGeneration===generation.current&&current.current===next)apply(value);
      }catch(refreshCause){logError('refresh application state',refreshCause)}
     }
    }
    return false;
   }
  });
  queue.current=saved;
  return saved;
 }
 async function checkout(){await queue.current;const order=await api<Order>('/orders','POST');await refresh();return order}
 async function reset(){generation.current++;await queue.current;apply(initialAppState);setHydrated(false);setCatalog(emptyCatalog);setCatalogStatus('idle');setCatalogError(null)}
 return <Context.Provider value={{state,hydrated,...catalog,catalogStatus,catalogError,load,loadCatalog,setState,reset,checkout,refresh}}>{children}</Context.Provider>
}
export function useAppStateRepository(){const repository=useContext(Context);if(!repository)throw Error('Missing repository');return repository}
