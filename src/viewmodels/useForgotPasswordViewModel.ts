import {useState} from 'react';
import {requestPasswordReset} from '../services/api';
import {FriendlyError,logError,mapError} from '../utils/errors';
import {validEmail} from '../utils/validation';
export function useForgotPasswordViewModel(){const[email,setEmailValue]=useState('');const[busy,setBusy]=useState(false);const[error,setError]=useState<FriendlyError|null>(null);const[fieldError,setFieldError]=useState('');const setEmail=(value:string)=>{setEmailValue(value);setFieldError('');setError(null)};const submit=async()=>{if(!validEmail(email)){setFieldError('Enter a valid email address.');return false}setBusy(true);setError(null);try{await requestPasswordReset(email.trim());return true}catch(cause){logError('request password reset',cause);setError(mapError(cause));return false}finally{setBusy(false)}};return{email,setEmail,busy,error,fieldError,submit}}
