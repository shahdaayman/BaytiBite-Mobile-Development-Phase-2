import {api} from './api';
import type {AdminPaymentsResponse} from './admin';
import {query} from './pagination';
export const adminPaymentService={list:(filters:{status?:string;search?:string}={},cursor?:string)=>api<AdminPaymentsResponse>(`/admin/payments${query({...filters,cursor})}`),confirmCash:(id:string)=>api(`/admin/payments/${id}/confirm-cash`,'POST')};
