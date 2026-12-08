import {useEffect,useState} from 'react';
import type {Review} from '../models/types';
import {useAppStateRepository} from '../repositories/AppStateRepository';
import {reviewService} from '../services/reviews';
import type {FriendlyError} from '../utils/errors';
import {logError,mapError} from '../utils/errors';

export function useReviewViewModel(params:{mealId?:string;orderId?:string;reviewId?:string;initialRating?:number;initialComment?:string;loadReviews?:boolean}){
 const {loadCatalog}=useAppStateRepository();const [rating,setRating]=useState(params.initialRating??0);const [comment,setCommentValue]=useState(params.initialComment??'');const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(!!params.loadReviews);const [error,setError]=useState<FriendlyError|null>(null);const [success,setSuccess]=useState('');const [reviews,setReviews]=useState<Review[]>([]);
 const setComment=(value:string)=>{setCommentValue(value.slice(0,500));setError(null);setSuccess('')};
 async function refreshReviews(){if(!params.mealId)return;setLoading(true);try{setReviews(await reviewService.forMeal(params.mealId))}catch(cause){logError('load meal reviews',cause);setError(mapError(cause))}finally{setLoading(false)}}
 useEffect(()=>{if(params.loadReviews)void refreshReviews()},[params.mealId,params.loadReviews]);
 async function submit(){if(busy)return false;setError(null);setSuccess('');if(!Number.isInteger(rating)||rating<1||rating>5){setError({title:'Choose a rating',message:'Tap a star from 1 to 5 before submitting.'});return false}if(comment.length>500){setError({title:'Review is too long',message:'Keep your review to 500 characters or fewer.'});return false}if(!params.mealId||(!params.reviewId&&!params.orderId)){setError({title:'Review unavailable',message:'This order item cannot be reviewed.'});return false}setBusy(true);try{if(params.reviewId)await reviewService.update(params.reviewId,rating,comment);else await reviewService.create(params.orderId!,params.mealId,rating,comment);await loadCatalog();setSuccess(params.reviewId?'Your review was updated.':'Thanks! Your review was published.');return true}catch(cause){logError('save review',cause);setError(mapError(cause));return false}finally{setBusy(false)}}
 async function remove(){if(busy||!params.reviewId)return false;setBusy(true);setError(null);try{await reviewService.remove(params.reviewId);await loadCatalog();setSuccess('Your review was deleted.');return true}catch(cause){logError('delete review',cause);setError(mapError(cause));return false}finally{setBusy(false)}}
 return {rating,setRating:(value:number)=>{setRating(value);setError(null);setSuccess('')},comment,setComment,busy,loading,error,success,reviews,submit,remove,refreshReviews};
}
