import * as SecureStore from 'expo-secure-store';
import {Platform} from 'react-native';
import {useSyncExternalStore} from 'react';
import {AppError} from '../utils/errors';
const base = process.env.EXPO_PUBLIC_API_URL;
export type Session = {token:string; user:{id:string;name:string;email:string;phone:string;role?:'CUSTOMER'|'ADMIN'}};
let session: Session | null = null;
const listeners=new Set<()=>void>();
const emitSession=()=>listeners.forEach(listener=>listener());
export function getSession() { return session; }
export function useSession(){return useSyncExternalStore(callback=>{listeners.add(callback);return()=>listeners.delete(callback)},getSession,getSession)}
export async function clearSession() { session = null;emitSession();if(Platform.OS!=='web') await SecureStore.deleteItemAsync('baytibite-token'); }
export async function logout(){try{if(session)await api<{ok:true}>('/auth/logout','POST')}finally{await clearSession()}}
export async function logoutAll(){try{if(session)await api<{ok:true}>('/auth/logout-all','POST')}finally{await clearSession()}}
export function updateSessionUser(user:Session['user']){if(session){session={...session,user};emitSession()}}
export async function api<T>(path:string, method='GET', body?:unknown):Promise<T> {
  if (!base) throw new AppError('CONFIGURATION','API URL is missing.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let response:Response;
    try {response=await fetch(base.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(session?{Authorization:`Bearer ${session.token}`}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal});}
    catch(error){if(error instanceof Error&&error.name==='AbortError')throw new AppError('TIMEOUT','Request aborted after 15 seconds.');throw new AppError('NETWORK','Network request failed.');}
    let data:any={};
    try{data=await response.json()}catch{if(response.ok)throw new AppError('SERVER','Server returned an invalid response.',response.status)}
    if(!response.ok){
      const detail=typeof data?.error==='string'?data.error:'Request failed.';
      if(data?.code==='EMAIL_UNVERIFIED')throw new AppError('EMAIL_UNVERIFIED',detail,response.status);
      if(path==='/auth/verify-otp'&&response.status===400)throw new AppError('OTP_INVALID',detail,400);
      if(path==='/auth/verify-reset-otp'&&response.status===400)throw new AppError('OTP_INVALID',detail,400);
      if(path==='/auth/reset-password'&&response.status===400)throw new AppError('RESET_AUTH_INVALID',detail,400);
      if((path==='/auth/verify-otp'||path==='/auth/resend-otp'||path==='/auth/verify-reset-otp'||path==='/auth/resend-reset-otp'||path==='/auth/forgot-password')&&response.status===429)throw new AppError('OTP_RATE_LIMIT',detail,429,Number(data?.retryAfter)||undefined);
      if(response.status===429)throw new AppError('RATE_LIMIT',detail,429,Number(data?.retryAfter)||undefined);
      if((path==='/auth/signup'||path==='/auth/resend-otp')&&response.status===503)throw new AppError('EMAIL_DELIVERY',detail,503);
      if(path==='/geocode')throw new AppError('GEOCODING',detail,response.status);
      if(response.status===401){if(path==='/auth/login')throw new AppError('INVALID_CREDENTIALS',detail,401);await clearSession();throw new AppError('SESSION_EXPIRED',detail,401)}
      if(response.status===409&&path==='/auth/signup')throw new AppError('DUPLICATE_REGISTRATION',detail,409);
      if(path.startsWith('/payments/')||path.startsWith('/admin/payments'))throw new AppError('PAYMENT',detail,response.status);
      if(response.status===400||response.status===422)throw new AppError('VALIDATION',detail,response.status);
      if(response.status>=500)throw new AppError('SERVER',detail,response.status);
      throw new AppError('UNKNOWN',detail,response.status);
    }
    return data as T;
  } finally { clearTimeout(timeout); }
}
export type Registration={verificationRequired:true};
export async function register(data:unknown){return api<Registration>('/auth/signup','POST',data)}
export async function verifyEmailOtp(email:string,otp:string){return api<{verified:true}>('/auth/verify-otp','POST',{email,otp})}
export async function resendVerificationOtp(email:string){return api<{ok:true}>('/auth/resend-otp','POST',{email})}
let passwordResetAuthorization:string|null=null;
export async function requestPasswordReset(email:string){return api<{ok:true;message:string}>('/auth/forgot-password','POST',{email})}
export async function verifyPasswordResetOtp(email:string,otp:string){const result=await api<{resetToken:string;expiresInSeconds:number}>('/auth/verify-reset-otp','POST',{email,otp});passwordResetAuthorization=result.resetToken;return result}
export async function resendPasswordResetOtp(email:string){return api<{ok:true;message:string}>('/auth/resend-reset-otp','POST',{email})}
export async function resetPassword(password:string,passwordConfirmation:string){if(!passwordResetAuthorization)throw new AppError('RESET_AUTH_INVALID','Verify a reset code before choosing a new password.');try{return await api<{ok:true}>('/auth/reset-password','POST',{resetToken:passwordResetAuthorization,password,passwordConfirmation})}finally{passwordResetAuthorization=null}}
export async function authenticate(data:unknown) { const authenticated=await api<Session>('/auth/login','POST',data);if(!authenticated.token)throw new AppError('SERVER','Login response did not include a session.');session=authenticated;emitSession();if(Platform.OS!=='web')await SecureStore.setItemAsync('baytibite-token',session.token);return session; }

export async function restoreSession(){if(Platform.OS==='web')return false;const token=await SecureStore.getItemAsync('baytibite-token');if(!token)return false;session={token,user:{id:'',name:'',email:'',phone:''}};try{session.user=await api<Session['user']>('/me');emitSession();return true}catch(cause){await clearSession();throw cause}}
