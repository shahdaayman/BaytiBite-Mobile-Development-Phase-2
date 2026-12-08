export type ErrorCode =
  | 'CONFIGURATION'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'INVALID_CREDENTIALS'
  | 'DUPLICATE_REGISTRATION'
  | 'EMAIL_UNVERIFIED'
  | 'OTP_INVALID'
  | 'OTP_RATE_LIMIT'
  | 'RATE_LIMIT'
  | 'RESET_AUTH_INVALID'
  | 'EMAIL_DELIVERY'
  | 'SESSION_EXPIRED'
  | 'VALIDATION'
  | 'SERVER'
  | 'LOCATION_PERMISSION'
  | 'GPS_UNAVAILABLE'
  | 'GEOCODING'
  | 'PAYMENT'
  | 'UNKNOWN';

declare const __DEV__: boolean;

export type FriendlyError = {title:string; message:string};

export class AppError extends Error {
  constructor(public code:ErrorCode, message:string, public status?:number,public retryAfter?:number) {
    super(message);
    this.name='AppError';
  }
}

const friendly:Record<ErrorCode,FriendlyError>={
  CONFIGURATION:{title:'Service unavailable',message:'BaytiBite is not ready to connect right now. Please try again later.'},
  NETWORK:{title:'Connection problem',message:'Check your internet connection and try again.'},
  TIMEOUT:{title:'Request timed out',message:'The request took too long. Please try again.'},
  INVALID_CREDENTIALS:{title:'Unable to log in',message:'The email or password you entered is incorrect.'},
  DUPLICATE_REGISTRATION:{title:'Account already exists',message:'An account with this email already exists. Try logging in instead.'},
  EMAIL_UNVERIFIED:{title:'Email verification needed',message:'Verify your email before logging in.'},
  OTP_INVALID:{title:'Code not accepted',message:'The code is incorrect, expired, or has already been used. Request a new code if needed.'},
  OTP_RATE_LIMIT:{title:'Please wait',message:'Please wait before requesting or trying another code.'},
  RATE_LIMIT:{title:'Please wait',message:'Too many requests. Please wait before trying again.'},
  RESET_AUTH_INVALID:{title:'Reset authorization expired',message:'Verify a new reset code and try again.'},
  EMAIL_DELIVERY:{title:'Email could not be sent',message:'We could not send the verification email. Please try again shortly.'},
  SESSION_EXPIRED:{title:'Session expired',message:'Please log in again to continue.'},
  VALIDATION:{title:'Check your details',message:'Please review the highlighted information and try again.'},
  SERVER:{title:'Something went wrong',message:'We could not complete your request. Please try again shortly.'},
  LOCATION_PERMISSION:{title:'Location permission needed',message:'Allow location access in Settings, or enter your address manually.'},
  GPS_UNAVAILABLE:{title:'Location unavailable',message:'Turn on location services, or enter your address manually.'},
  GEOCODING:{title:'Address lookup unavailable',message:'We could not find your address right now. Please enter it manually or try again.'},
  PAYMENT:{title:'Payment could not be completed',message:'Your payment was not confirmed. Please try again or choose Cash on Delivery.'},
  UNKNOWN:{title:'Something went wrong',message:'Please try again. If the problem continues, come back later.'},
};

export function mapError(error:unknown):FriendlyError {
  return friendly[error instanceof AppError?error.code:'UNKNOWN'];
}

function safeDetail(error:unknown) {
  if(!(error instanceof Error))return {type:typeof error};
  const message=error.message
    .replace(/(password|token|authorization|api[-_ ]?key|secret)\s*[:=]\s*\S+/gi,'$1=[redacted]')
    .replace(/Bearer\s+\S+/gi,'Bearer [redacted]');
  return {name:error.name,code:error instanceof AppError?error.code:undefined,status:error instanceof AppError?error.status:undefined,message};
}

export function logError(context:string,error:unknown) {
  if(__DEV__)console.warn(`[BaytiBite] ${context}`,safeDetail(error));
}
