import {useState} from 'react';
import {authenticate,register} from '../services/api';
import {passwordChecks,passwordStrength,validEmail,validPassword} from '../utils/validation';
import {AppError,FriendlyError,logError,mapError} from '../utils/errors';
import {useAppStateRepository} from '../repositories/AppStateRepository';
function useSubmit() {
  const [busy,setBusy]=useState(false);const [error,setError]=useState<FriendlyError|null>(null);
  const {load}=useAppStateRepository();
  async function submit(data:{email:string;password:string}) {
    if(busy)return false;
    setBusy(true);setError(null);
    try {const session=await authenticate(data);if(session.user.role==='CUSTOMER')await load();return 'authenticated' as const;}
    catch(cause){logError('authentication request',cause);setError(mapError(cause));return cause instanceof AppError&&cause.code==='EMAIL_UNVERIFIED'?'verification' as const:false;}finally{setBusy(false);}
  }
  return {busy,error,setError,submit};
}
function useRegistration(){const [busy,setBusy]=useState(false);const [error,setError]=useState<FriendlyError|null>(null);async function submit(data:unknown){if(busy)return false;setBusy(true);setError(null);try{await register(data);return true}catch(cause){logError('registration request',cause);setError(mapError(cause));return false}finally{setBusy(false)}}return {busy,error,setError,submit}}
export function useLoginViewModel() {
  const [email,setEmailValue]=useState('');const [password,setPasswordValue]=useState('');const [showPassword,setShowPassword]=useState(false);const [fieldErrors,setFieldErrors]=useState<{email?:string;password?:string}>({});const request=useSubmit();
  const clear=(field:'email'|'password')=>{setFieldErrors(current=>({...current,[field]:undefined}));request.setError(null)};
  return {email,password,showPassword,fieldErrors,...request,togglePasswordVisibility:()=>setShowPassword(value=>!value),setEmail:(value:string)=>{setEmailValue(value);clear('email')},setPassword:(value:string)=>{setPasswordValue(value);clear('password')},login:async()=>{
    const next:{email?:string;password?:string}={};if(!validEmail(email))next.email='Enter a valid email address.';if(!password)next.password='Enter your password.';setFieldErrors(next);if(Object.keys(next).length)return false;
    return request.submit({email:email.trim(),password});
  }};
}
export function useSignupViewModel() {
  const [agreed,setAgreed]=useState(false);const [name,setNameValue]=useState('');const [email,setEmailValue]=useState('');const [phone,setPhoneValue]=useState('');const [password,setPasswordValue]=useState('');const [confirmation,setConfirmationValue]=useState('');const [showPassword,setShowPassword]=useState(false);const [showConfirmation,setShowConfirmation]=useState(false);const [fieldErrors,setFieldErrors]=useState<Record<string,string|undefined>>({});const request=useRegistration();
  const change=(field:string,setter:(value:string)=>void)=>(value:string)=>{setter(value);setFieldErrors(current=>({...current,[field]:undefined}));request.setError(null)};
  const checks=passwordChecks(password);const strength=passwordStrength(password);const missing=[!checks.minLength?'8+ characters':null,!checks.uppercase?'uppercase':null,!checks.lowercase?'lowercase':null,!checks.number?'a number':null,!checks.special?'a symbol':null].filter(Boolean);const passwordMessage=!password?'Use 8+ characters with uppercase, lowercase, a number and a symbol.':!checks.maxBytes?'This password is too long. Please use a shorter one.':strength.label==='Strong'?null:`Still needed: ${missing.join(', ')}.`;
  return {agreed,name,email,phone,password,confirmation,showPassword,showConfirmation,passwordStarted:password.length>0,passwordChecks:checks,passwordStrength:strength,passwordMessage,fieldErrors,...request,togglePasswordVisibility:()=>setShowPassword(value=>!value),toggleConfirmationVisibility:()=>setShowConfirmation(value=>!value),toggleAgreement:()=>{setAgreed(value=>!value);setFieldErrors(current=>({...current,agreement:undefined}));request.setError(null)},setName:change('name',setNameValue),setEmail:change('email',setEmailValue),setPhone:change('phone',setPhoneValue),setPassword:change('password',setPasswordValue),setConfirmation:change('confirmation',setConfirmationValue),signup:async()=>{
    const next:Record<string,string|undefined>={};if(!name.trim())next.name='Enter your full name.';if(!validEmail(email))next.email='Enter a valid email address.';if(!/^\+?[\d\s-]{8,18}$/.test(phone.trim()))next.phone='Enter a valid phone number.';if(!validPassword(password))next.password='Create a password that meets all requirements.';if(password!==confirmation)next.confirmation='Passwords do not match.';if(!agreed)next.agreement='Accept the terms and conditions.';setFieldErrors(next);if(Object.keys(next).length)return false;return request.submit({name:name.trim(),email:email.trim(),phone:phone.trim(),password});
  }};
}
