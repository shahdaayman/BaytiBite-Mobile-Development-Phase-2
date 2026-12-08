import type {Order} from '../models/types';
import {api} from './api';
import {Page,query} from './pagination';
export type OrderReview={id:string;mealId:string;rating:number;comment:string|null};
export type HistoryOrder=Order&{reviews:OrderReview[]};
export type OrderHistoryFilter='All'|'Ongoing'|'Delivered';
const filterParam:Record<OrderHistoryFilter,string|undefined>={All:undefined,Ongoing:'ONGOING',Delivered:'DELIVERED'};
export const orderService={
 history:(filter:OrderHistoryFilter,cursor?:string)=>api<Page<HistoryOrder>>(`/orders${query({filter:filterParam[filter],cursor})}`),
 detail:(id:string)=>api<Order>(`/orders/${encodeURIComponent(id)}`),
};
