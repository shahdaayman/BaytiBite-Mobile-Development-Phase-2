import {useEffect,useState} from 'react';
// Delays search text so typing does not send a request for every keystroke.
export function useDebouncedValue<T>(value:T,delayMs=350){const [debounced,setDebounced]=useState(value);useEffect(()=>{const timer=setTimeout(()=>setDebounced(value),delayMs);return()=>clearTimeout(timer)},[value,delayMs]);return debounced}
