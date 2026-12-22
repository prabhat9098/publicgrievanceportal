import type {ApiError} from './types';
export async function api<T>(url:string,options:RequestInit={}):Promise<T>{
 const isForm=options.body instanceof FormData;
 let response:Response;
 try{response=await fetch(url,{credentials:'same-origin',...options,headers:{'X-Grievance-Client':'web',...(options.body&&!isForm?{'Content-Type':'application/json'}:{}),...options.headers}});}catch{throw new Error('Unable to connect. Check your internet connection and try again.');}
 const payload=await response.json().catch(()=>({message:'Unexpected server response.'}));
 if(!response.ok){if(response.status===401&&!url.startsWith('/api/auth/')&&!url.startsWith('/api/public/'))window.dispatchEvent(new Event('grievance:expired'));const error=Object.assign(new Error(payload.message||'Request failed.'),{status:response.status,details:payload.details}) as ApiError;throw error;}
 return payload as T;
}
export function params(values:Record<string,string|number|undefined|null>){const q=new URLSearchParams();Object.entries(values).forEach(([key,value])=>{if(value!==undefined&&value!==null&&value!=='')q.set(key,String(value));});return '?'+q.toString();}
export const post=<T>(url:string,body:unknown)=>api<T>(url,{method:'POST',body:JSON.stringify(body)});
export const patch=<T>(url:string,body:unknown)=>api<T>(url,{method:'PATCH',body:JSON.stringify(body)});
export const del=<T>(url:string)=>api<T>(url,{method:'DELETE'});
export function friendlyError(error:unknown){return error instanceof Error?error.message:'Something went wrong. Please try again.';}
