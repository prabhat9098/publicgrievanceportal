import {createContext,useContext,useEffect,type ReactNode} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {api,post} from './api';
import type {User} from './types';
interface Session{user:User;officeName:string;}
const AuthContext=createContext<{user:User|null;officeName:string;loading:boolean;refresh:()=>Promise<void>;logout:()=>Promise<void>}>({user:null,officeName:'Public Grievance Portal',loading:true,refresh:async()=>{},logout:async()=>{}});
export function AuthProvider({children}:{children:ReactNode}){
 const cache=useQueryClient(),navigate=useNavigate();const query=useQuery({queryKey:['session'],queryFn:()=>api<Session>('/api/auth/me'),retry:false,staleTime:60_000});
 useEffect(()=>{const expired=()=>{cache.clear();navigate('/login',{replace:true});};window.addEventListener('grievance:expired',expired);return()=>window.removeEventListener('grievance:expired',expired);},[cache,navigate]);
 async function refresh(){await cache.invalidateQueries({queryKey:['session']});}
 async function logout(){try{await post('/api/auth/logout',{});}finally{cache.clear();navigate('/login',{replace:true});}}
 return <AuthContext.Provider value={{user:query.data?.user||null,officeName:query.data?.officeName||'Public Grievance Portal',loading:query.isPending,refresh,logout}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
