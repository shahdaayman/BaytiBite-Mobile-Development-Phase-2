import {useState} from 'react';
import {adminService,AdminReview} from '../services/admin';
import {FriendlyError,mapError} from '../utils/errors';
import {usePaginatedList} from './usePaginatedList';
export function useAdminReviewsViewModel(){
 const list=usePaginatedList<AdminReview>(cursor=>adminService.reviews(cursor),[]);
 const [actionError,setActionError]=useState<FriendlyError|null>(null);
 return {items:list.items,loading:list.loading,error:list.error??actionError,refresh:list.refresh,hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,
  moderate:async(id:string,reason:string)=>{try{await adminService.moderateReview(id,reason);setActionError(null);await list.refresh()}catch(e){setActionError(mapError(e))}}};
}
