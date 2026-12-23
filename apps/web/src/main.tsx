import React,{lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Navigate,Route,Routes,useLocation} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Toaster} from 'sonner';
import {AuthProvider,useAuth} from './auth';
import {LanguageProvider} from './i18n';
import {Shell} from './components/Shell';
import {PageLoader} from './components/UI';
import './styles.css';
const Login=lazy(()=>import('./pages/Login'));
const Dashboard=lazy(()=>import('./pages/Dashboard'));
const Applications=lazy(()=>import('./pages/Applications'));
const ApplicationForm=lazy(()=>import('./pages/ApplicationForm'));
const ApplicationDetail=lazy(()=>import('./pages/ApplicationDetail'));
const Applicants=lazy(()=>import('./pages/Applicants'));
const Team=lazy(()=>import('./pages/Team'));
const MasterData=lazy(()=>import('./pages/MasterData'));
const AuditTrail=lazy(()=>import('./pages/AuditTrail'));
const Notifications=lazy(()=>import('./pages/Notifications'));
const More=lazy(()=>import('./pages/More'));
const CitizenPortal=lazy(()=>import('./pages/CitizenPortal'));
const References=lazy(()=>import('./pages/GuardianModules').then(m=>({default:m.References})));
const Movements=lazy(()=>import('./pages/GuardianModules').then(m=>({default:m.Movements})));
const Dispatches=lazy(()=>import('./pages/GuardianModules').then(m=>({default:m.Dispatches})));
const Reports=lazy(()=>import('./pages/GuardianModules').then(m=>({default:m.Reports})));
function Guard({children,admin=false,manager=false}:{children:React.ReactNode;admin?:boolean;manager?:boolean}){const {user,loading}=useAuth();const location=useLocation();if(loading)return <PageLoader/>;if(!user)return <Navigate to="/login" replace state={{from:location.pathname}}/>;if(admin&&user.role!=='ADMIN'||manager&&!['ADMIN','OFFICER','PA','SECTION_OFFICER'].includes(user.role))return <Navigate to="/dashboard" replace/>;return <>{children}</>}
function EditGuard({children}:{children:React.ReactNode}){const {user}=useAuth();return ['MINISTER','VIEWER'].includes(user?.role||'')?<Navigate to="/dashboard" replace/>:<>{children}</>;}
const cache=new QueryClient({defaultOptions:{queries:{staleTime:30_000,retry:1,refetchOnWindowFocus:false},mutations:{retry:false}}});
function App(){const {user,loading}=useAuth();return <Suspense fallback={<PageLoader/>}><Routes><Route path="/" element={<CitizenPortal/>}/><Route path="/citizen" element={<CitizenPortal/>}/><Route path="/setup-admin" element={<Navigate to="/login" replace/>}/><Route path="/login" element={loading?<PageLoader/>:user?<Navigate to="/dashboard" replace/>:<Login/>}/><Route element={<Guard><Shell/></Guard>}><Route path="/dashboard" element={<Dashboard/>}/><Route path="/applications" element={<Applications/>}/><Route path="/applications/new" element={<Guard><EditGuard><ApplicationForm direction="INWARD"/></EditGuard></Guard>}/><Route path="/applications/outward" element={<Guard><EditGuard><ApplicationForm direction="OUTWARD"/></EditGuard></Guard>}/><Route path="/applications/:id" element={<ApplicationDetail/>}/><Route path="/applicants" element={<Applicants/>}/><Route path="/applicants/:id" element={<Applicants detail/>}/><Route path="/team" element={<Guard admin><Team/></Guard>}/><Route path="/master-data" element={<Guard admin><MasterData/></Guard>}/><Route path="/audit" element={<Guard manager><AuditTrail/></Guard>}/><Route path="/notifications" element={<Guard manager><Notifications/></Guard>}/><Route path="/references" element={<References/>}/><Route path="/movements" element={<Movements/>}/><Route path="/dispatches" element={<Dispatches/>}/><Route path="/reports" element={<Reports/>}/><Route path="/more" element={<More/>}/></Route><Route path="*" element={<Navigate to="/dashboard" replace/>}/></Routes></Suspense>}
createRoot(document.getElementById('root')!).render(<React.StrictMode><QueryClientProvider client={cache}><BrowserRouter><LanguageProvider><AuthProvider><App/><Toaster richColors closeButton position="top-right" duration={4200}/></AuthProvider></LanguageProvider></BrowserRouter></QueryClientProvider></React.StrictMode>);
