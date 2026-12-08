import {useEffect,useState} from 'react';
import {resendVerificationOtp,verifyEmailOtp} from '../services/api';
import {AppError,FriendlyError,logError,mapError} from '../utils/errors';

export function useOtpVerificationViewModel(email:string,codeWasSent:boolean){
 const [otp,setOtpValue]=useState('');const [busy,setBusy]=useState(false);const [resending,setResending]=useState(false);const [error,setError]=useState<FriendlyError|null>(null);const [fieldError,setFieldError]=useState('');const [countdown,setCountdown]=useState(codeWasSent?60:0);
 useEffect(()=>{if(countdown<=0)return;const timer=setInterval(()=>setCountdown(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer)},[countdown>0]);
 const setOtp=(value:string)=>{setOtpValue(value.replace(/\D/g,'').slice(0,6));setFieldError('');setError(null)};
 async function verify(){if(busy||resending)return false;if(!/^\d{6}$/.test(otp)){setFieldError('Enter the complete six-digit code.');return false}setBusy(true);setError(null);try{await verifyEmailOtp(email,otp);return true}catch(cause){logError('verify email OTP',cause);setError(mapError(cause));return false}finally{setBusy(false)}}
 async function resend(){if(busy||resending||countdown>0)return;setResending(true);setError(null);try{await resendVerificationOtp(email);setOtpValue('');setCountdown(60)}catch(cause){logError('resend email OTP',cause);if(cause instanceof AppError&&cause.retryAfter)setCountdown(cause.retryAfter);setError(mapError(cause))}finally{setResending(false)}}
 return {email,otp,setOtp,busy,resending,error,fieldError,countdown,verify,resend};
}
