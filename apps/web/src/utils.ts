import {format,formatDistanceToNowStrict,isValid,parseISO} from 'date-fns';
import type {Stage,Priority} from './types';
export function dateDisplay(input?:string|null,style:'short'|'long'|'time'='short'){
 if(!input)return '—';const date=parseISO(input);if(!isValid(date))return input;
 return style==='time'?format(date,'dd MMM yyyy, h:mm a'):style==='long'?format(date,'EEEE, d MMMM yyyy'):format(date,'dd MMM yyyy');
}
export function ago(input?:string|null){if(!input)return '—';const date=parseISO(input);return isValid(date)?formatDistanceToNowStrict(date,{addSuffix:true}):'—';}
export function initials(name?:string){return (name||'EO').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
export const stageClass=(status:Stage|string)=>({Received:'received','In Progress':'progress',Reviewed:'reviewed',Completed:'completed',Rejected:'rejected'} as Record<string,string>)[status]||'received';
export const priorityClass=(priority:Priority|string)=>(priority||'Normal').toLowerCase();
export const canWrite=(role?:string)=>['ADMIN','OFFICER','STAFF','PA','SECTION_OFFICER','DEPARTMENT_OFFICER'].includes(role||'');
export const canManage=(role?:string)=>role==='ADMIN';
export const canChangeStage=(role?:string)=>['ADMIN','OFFICER','PA','SECTION_OFFICER','DEPARTMENT_OFFICER'].includes(role||'');
export const rup=(x:number)=>new Intl.NumberFormat('en-IN').format(x);
export function formatBytes(bytes:number){return bytes<1024*1024?`${Math.ceil(bytes/1024)} KB`:`${(bytes/(1024*1024)).toFixed(1)} MB`;}
