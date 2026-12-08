import {useCallback,useEffect,useRef,useState} from 'react';
import type {Page} from '../services/pagination';
import {FriendlyError,mapError} from '../utils/errors';

// Building block for feature ViewModels that show a server-paginated list. It keeps
// already-loaded records visible when a later page fails, ignores responses from a
// superseded query (for example after the search text changes), and exposes the
// latest full response so summaries and statistics sent alongside a page stay usable.
export function usePaginatedList<T,R extends Page<T>=Page<T>>(fetchPage:(cursor?:string)=>Promise<R>,deps:readonly unknown[]){
 const [items,setItems]=useState<T[]>([]);
 const [response,setResponse]=useState<R|null>(null);
 const [nextCursor,setNextCursor]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false);
 const [error,setError]=useState<FriendlyError|null>(null);
 const [loadMoreError,setLoadMoreError]=useState<FriendlyError|null>(null);
 const generation=useRef(0);
 const fetchRef=useRef(fetchPage);
 fetchRef.current=fetchPage;
 const refresh=useCallback(async()=>{
  const current=++generation.current;
  setLoading(true);setError(null);setLoadMoreError(null);
  try{const page=await fetchRef.current();if(current!==generation.current)return;setItems(page.items);setNextCursor(page.nextCursor);setResponse(page)}
  catch(cause){if(current===generation.current)setError(mapError(cause))}
  finally{if(current===generation.current)setLoading(false)}
 },[]);
 const loadMore=useCallback(async()=>{
  if(!nextCursor||loadingMore||loading)return;
  const current=generation.current;
  setLoadingMore(true);setLoadMoreError(null);
  try{const page=await fetchRef.current(nextCursor);if(current!==generation.current)return;setItems(existing=>{const seen=new Set(existing.map(item=>(item as {id?:string}).id));return [...existing,...page.items.filter(item=>!seen.has((item as {id?:string}).id))]});setNextCursor(page.nextCursor);setResponse(page)}
  catch(cause){if(current===generation.current)setLoadMoreError(mapError(cause))}
  finally{if(current===generation.current)setLoadingMore(false)}
 },[nextCursor,loadingMore,loading]);
 useEffect(()=>{void refresh()},deps);
 return {items,setItems,response,loading,loadingMore,error,loadMoreError,hasMore:!!nextCursor,refresh,loadMore};
}
