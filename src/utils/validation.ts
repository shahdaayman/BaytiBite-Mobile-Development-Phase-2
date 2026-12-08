export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
export type PasswordChecks={minLength:boolean;maxBytes:boolean;uppercase:boolean;lowercase:boolean;number:boolean;special:boolean};
export function utf8ByteLength(value:string):number{let bytes=0;for(const character of value){const point=character.codePointAt(0)??0;bytes+=point<=0x7f?1:point<=0x7ff?2:point<=0xffff?3:4}return bytes}
export function passwordChecks(password:string):PasswordChecks{return {minLength:[...password].length>=8,maxBytes:password.length>0&&utf8ByteLength(password)<=72,uppercase:/[A-Z]/.test(password),lowercase:/[a-z]/.test(password),number:/[0-9]/.test(password),special:/[^A-Za-z0-9]/.test(password)}}
export function validPassword(password:string):boolean{return Object.values(passwordChecks(password)).every(Boolean)}
export function passwordStrength(password:string):{score:number;label:'Weak'|'Fair'|'Strong'}{const checks=passwordChecks(password);const score=[checks.minLength,checks.uppercase,checks.lowercase,checks.number,checks.special].filter(Boolean).length;return {score,label:score>=5&&checks.maxBytes?'Strong':score>=3&&checks.maxBytes?'Fair':'Weak'}}
export function signupError(name: string, email: string, phone: string, password: string, confirmation: string, agreed: boolean): string | null {
  if (!name.trim()) return 'Enter your full name.';
  if (!validEmail(email)) return 'Enter a valid email address.';
  if (!/^\+?[\d\s-]{8,18}$/.test(phone.trim())) return 'Enter a valid phone number.';
  if (!validPassword(password)) return 'Create a password that meets all requirements.';
  if (password !== confirmation) return 'Passwords do not match.';
  if (!agreed) return 'Accept the terms and conditions.';
  return null;
}
export function cartTotal(items: {mealId: string; quantity: number}[], meals: {id: string; price: number}[]): number {
  return items.reduce((sum, item) => sum + (meals.find(meal => meal.id === item.mealId)?.price ?? 0) * item.quantity, 0);
}

// Client-side hint for administrator image addresses. The backend performs the
// authoritative check (private networks, approved hosts); this only catches obvious
// mistakes before a request is sent.
export function imageUrlProblem(value:string,label='Image URL'):string|null{
  const raw=value.trim();
  if(!raw)return `${label} is required.`;
  if(raw.length>1000)return `${label} must be 1000 characters or fewer.`;
  let url:URL;
  try{url=new URL(raw)}catch{return `${label} is not a valid web address.`}
  if(url.protocol!=='https:')return `${label} must start with https://.`;
  if(url.username||url.password)return `${label} must not contain a username or password.`;
  const host=url.hostname.toLowerCase();
  if(host==='localhost'||host.endsWith('.local')||!host.includes('.'))return `${label} must point to a public image host.`;
  return null;
}
