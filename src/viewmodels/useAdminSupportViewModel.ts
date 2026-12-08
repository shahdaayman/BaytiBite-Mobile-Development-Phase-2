import {useEffect,useState} from 'react';
import {adminReply,AdminTicket,getAdminTicket,getAdminTicketMessages,getAdminTickets,SupportStatus,SupportTicket,TicketSummary,updateTicketStatus} from '../services/support';
import type {Page} from '../services/pagination';
import {AppError,FriendlyError,mapError} from '../utils/errors';
import {usePaginatedList} from './usePaginatedList';
export const SUPPORT_STATUS_FILTERS=['','OPEN','IN_PROGRESS','RESOLVED','CLOSED'] as const;
export const statusLabel=(status:string)=>status.replace('_',' ')||'ALL';
export function useAdminSupportViewModel(){
 const [search,setSearch]=useState(''),[appliedSearch,setAppliedSearch]=useState(''),[status,setStatus]=useState('');
 const list=usePaginatedList<SupportTicket,Page<SupportTicket>&{summary:TicketSummary}>(cursor=>getAdminTickets(appliedSearch,status,cursor),[status,appliedSearch]);
 return {summary:list.response?.summary??null,tickets:list.items,search,setSearch,status,setStatus,filters:SUPPORT_STATUS_FILTERS,statusLabel,loading:list.loading,error:list.error,retry:list.refresh,
  searchNow:()=>{if(search.trim()===appliedSearch)void list.refresh();else setAppliedSearch(search.trim())},
  hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore};
}
// Conversation screen. Available replies and status transitions come from the
// backend (`actions`) instead of being re-implemented here.
export function useAdminSupportTicketViewModel(id:string){
 const [ticket,setTicket]=useState<AdminTicket|null>(null),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[loadingOlder,setLoadingOlder]=useState(false),[error,setError]=useState<FriendlyError|null>(null),[notice,setNotice]=useState<string|null>(null);
 const load=async()=>{setLoading(true);setError(null);try{setTicket(await getAdminTicket(id))}catch(cause){setError(mapError(cause))}finally{setLoading(false)}};
 useEffect(()=>{void load()},[id]);
 const conflict=async(cause:unknown)=>{if(cause instanceof AppError&&cause.status===409){setNotice(cause.message);await load();return true}return false};
 const reply=async()=>{if(message.trim().length<2||busy)return;setBusy(true);setNotice(null);try{setTicket(await adminReply(id,message.trim()));setMessage('')}catch(cause){if(!(await conflict(cause)))setError(mapError(cause))}finally{setBusy(false)}};
 const changeStatus=async(status:SupportStatus)=>{if(!ticket||busy)return;setBusy(true);setNotice(null);try{setTicket(await updateTicketStatus(id,status,ticket.status))}catch(cause){if(!(await conflict(cause)))setError(mapError(cause))}finally{setBusy(false)}};
 const loadOlder=async()=>{if(!ticket?.olderMessagesCursor||loadingOlder)return;setLoadingOlder(true);try{const page=await getAdminTicketMessages(id,ticket.olderMessagesCursor);setTicket(current=>current?{...current,messages:[...page.items,...(current.messages??[])],olderMessagesCursor:page.nextCursor}:current)}catch(cause){setError(mapError(cause))}finally{setLoadingOlder(false)}};
 return {ticket,message,setMessage,loading,busy,error,notice,retry:load,reply,changeStatus,statusLabel,
  transitions:ticket?.actions.statusTransitions??[],canReply:!!ticket?.actions.canReply,
  hasOlderMessages:!!ticket?.olderMessagesCursor,loadingOlder,loadOlder};
}
