// Response shape of every paginated BaytiBite endpoint.
export type Page<T>={items:T[];nextCursor:string|null};
// Builds a query string from defined values only.
export function query(params:Record<string,string|number|null|undefined>){const parts=Object.entries(params).filter(([,value])=>value!==undefined&&value!==null&&value!=='').map(([key,value])=>`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);return parts.length?`?${parts.join('&')}`:''}
