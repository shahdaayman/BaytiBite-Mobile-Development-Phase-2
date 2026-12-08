import {useState} from 'react';
import {adminService,AdminCustomer} from '../services/admin';
import {useDebouncedValue} from './useDebouncedValue';
import {usePaginatedList} from './usePaginatedList';
export function useAdminCustomersViewModel(){
 const [query,setQuery]=useState('');const search=useDebouncedValue(query.trim());
 const list=usePaginatedList<AdminCustomer>(cursor=>adminService.customers(search,cursor),[search]);
 return {items:list.items,query,setQuery,searching:!!search,error:list.error,loading:list.loading,refresh:list.refresh,hasMore:list.hasMore,loadingMore:list.loadingMore,loadMoreError:list.loadMoreError,loadMore:list.loadMore,
  joinedLabel:(customer:AdminCustomer)=>`${customer.emailVerified?'Verified':'Unverified'} · ${customer._count.orders} orders · Joined ${new Date(customer.createdAt).toLocaleDateString()}`};
}
