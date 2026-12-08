import {api} from './api';
import {Page,query} from './pagination';
export type SupportedPaymentMethod={id:'CASH_ON_DELIVERY'|'ONLINE_CARD';label:string;enabled:boolean;message:string};export type PaymentRecord={id:string;orderId:string;method:'CASH_ON_DELIVERY'|'ONLINE_CARD';amount:number;currency:string;status:'PENDING'|'PAID'|'FAILED'|'CANCELLED';confirmedAt:string|null;createdAt:string;order?:{id:string;placedAt:string;user?:{name:string}}};
export const paymentService={methods:()=>api<SupportedPaymentMethod[]>('/payment-methods'),history:(cursor?:string)=>api<Page<PaymentRecord>>(`/payments/history${query({cursor})}`),initiate:(orderId:string)=>api<{paymentId:string;checkoutUrl:string;status:'PENDING'}>(`/payments/orders/${orderId}/initiate`,'POST')};
