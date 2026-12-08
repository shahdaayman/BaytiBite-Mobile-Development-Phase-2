import type {EligibleReviewItem,Review} from '../models/types';
import {api} from './api';
export const reviewService={
 eligible:()=>api<EligibleReviewItem[]>('/reviews/eligible'),
 forMeal:(mealId:string)=>api<Review[]>(`/meals/${encodeURIComponent(mealId)}/reviews`),
 create:(orderId:string,mealId:string,rating:number,comment:string)=>api<Review>('/reviews','POST',{orderId,mealId,rating,comment}),
 update:(id:string,rating:number,comment:string)=>api<Review>(`/reviews/${encodeURIComponent(id)}`,'PATCH',{rating,comment}),
 remove:(id:string)=>api<{ok:true}>(`/reviews/${encodeURIComponent(id)}`,'DELETE'),
};
