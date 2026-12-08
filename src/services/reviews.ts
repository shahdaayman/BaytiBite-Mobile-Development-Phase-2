import type {Review} from '../models/types';
import {api} from './api';
import {Page,query} from './pagination';
export const reviewService={
 forMeal:(mealId:string,cursor?:string)=>api<Page<Review>>(`/meals/${encodeURIComponent(mealId)}/reviews${query({cursor})}`),
 create:(orderId:string,mealId:string,rating:number,comment:string)=>api<Review>('/reviews','POST',{orderId,mealId,rating,comment}),
 update:(id:string,rating:number,comment:string)=>api<Review>(`/reviews/${encodeURIComponent(id)}`,'PATCH',{rating,comment}),
 remove:(id:string)=>api<{ok:true}>(`/reviews/${encodeURIComponent(id)}`,'DELETE'),
};
