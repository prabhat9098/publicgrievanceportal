import {extraTerms} from './translations-extra';
import {additionalTerms} from './translations-added';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
export type Language='en'|'hi'|'mr';

// All system-owned copy is translated through one registry. User-provided text and
// scanned official documents intentionally remain unchanged and legally original.
const terms:Record<string,[string,string]>={...extraTerms,...additionalTerms,
 'Overview':['डैशबोर्ड','डॅशबोर्ड'], 'Applications':['आवेदन','अर्ज'], 'New inward':['नया आवक','नवीन आवक'], 'New outward':['नया जावक','नवीन जावक'],
 'Applicants':['आवेदक','अर्जदार'],'Team members':['कर्मचारी सदस्य','कर्मचारी सदस्य'],'Master data':['मास्टर डेटा','मास्टर डेटा'],'Audit history':['ऑडिट इतिहास','लेखापरीक्षण इतिहास'],
 'SMS center':['एसएमएस केंद्र','एसएमएस केंद्र'],'Workspace':['कार्यक्षेत्र','कार्यक्षेत्र'],'Management':['प्रबंधन','व्यवस्थापन'],'Search':['खोजें','शोधा'],
 'New application':['नया आवेदन','नवीन अर्ज'],'More':['अधिक','अधिक'],'Home':['होम','मुख्यपृष्ठ'],'Profile':['प्रोफ़ाइल','प्रोफाइल'],
 'Sign out':['साइन आउट','बाहेर पडा'],'Notifications':['सूचनाएँ','सूचना'],'Welcome back':['वापसी पर स्वागत है','पुन्हा स्वागत आहे'],
 'Recent applications':['हाल के आवेदन','अलीकडील अर्ज'],'View all':['सभी देखें','सर्व पहा'],'All':['सभी','सर्व'],'Received':['प्राप्त','प्राप्त'],
 'Completed':['निपटाया गया','निकाली काढले'],'In progress':['प्रगति पर','प्रगतीत'],'Today':['आज','आज'],'Language':['भाषा','भाषा'],
 'Public Grievance Portal':['जन शिकायत पोर्टल','जन तक्रार पोर्टल'],
 'Citizen portal':['नागरिक पोर्टल','नागरिक पोर्टल'],'Office portal':['कार्यालय पोर्टल','कार्यालय पोर्टल'],
 'Submit application':['आवेदन जमा करें','अर्ज सादर करा'],'Track application':['आवेदन की स्थिति देखें','अर्जाची स्थिती पहा'],
 'Submit a grievance or request securely.':['शिकायत या अनुरोध सुरक्षित रूप से जमा करें।','तक्रार किंवा विनंती सुरक्षितपणे नोंदवा.'],
 'Track your application securely using your receipt.':['अपनी रसीद से आवेदन की स्थिति सुरक्षित रूप से देखें।','पावती वापरून अर्जाची स्थिती सुरक्षितपणे पाहा.'],
 'Reference number':['संदर्भ क्रमांक','संदर्भ क्रमांक'],'Application ID':['आवेदन आईडी','अर्ज आयडी'], 'Tracking token':['ट्रैकिंग टोकन','ट्रॅकिंग टोकन'],
 'Receipt':['रसीद','पावती'],'Copy receipt':['रसीद कॉपी करें','पावती कॉपी करा'],'Keep this token private.':['इस टोकन को गोपनीय रखें।','हा टोकन गोपनीय ठेवा.'],
 'Full name':['पूरा नाम','पूर्ण नाव'],'Mobile number':['मोबाइल नंबर','मोबाइल क्रमांक'],'Email address':['ईमेल पता','ईमेल पत्ता'],
 'Subject':['विषय','विषय'],'Description':['विवरण','तपशील'],'Department':['विभाग','विभाग'],'Category':['श्रेणी','श्रेणी'],
 'Applicant type':['आवेदक प्रकार','अर्जदार प्रकार'],'Address':['पता','पत्ता'],'City':['शहर','शहर'],'PIN code':['पिन कोड','पिन कोड'],
 'Supporting documents':['सहायक दस्तावेज','समर्थन कागदपत्रे'],'Choose file':['फ़ाइल चुनें','फाइल निवडा'],'Upload document':['दस्तावेज अपलोड करें','कागदपत्र अपलोड करा'],
 'Documents':['दस्तावेज','कागदपत्रे'],'Accepted: PDF, PNG, JPEG or WebP (up to 8 MB).':['स्वीकृत: PDF, PNG, JPEG या WebP (8 MB तक)।','स्वीकारलेले: PDF, PNG, JPEG किंवा WebP (8 MB पर्यंत).'],
 'Status':['स्थिति','स्थिती'],'Priority':['प्राथमिकता','प्राधान्य'],'Due date':['अंतिम तिथि','अंतिम तारीख'],'Created at':['बनाने की तारीख','तयार केलेली तारीख'],
 'Updated at':['अपडेट की तारीख','अद्ययावत तारीख'],'In Progress':['प्रक्रिया में','प्रक्रियेत'],
 'Reviewed':['समीक्षा की गई','पुनरावलोकन झाले'],'Rejected':['अस्वीकृत','नाकारलेले'],'Normal':['सामान्य','सामान्य'],'High':['उच्च','उच्च'],'Urgent':['अत्यावश्यक','तातडीचे'],
 'References':['संदर्भ','संदर्भ'],'Reference tracking':['संदर्भ ट्रैकिंग','संदर्भ मागोवा'],'New reference':['नया संदर्भ','नवीन संदर्भ'],
 'Reference type':['संदर्भ प्रकार','संदर्भ प्रकार'],'Reference letter':['संदर्भ पत्र','संदर्भ पत्र'],
 'No letter selected':['कोई पत्र चयनित नहीं','कोणतेही पत्र निवडलेले नाही'],
 'Upload reference letter in application documents':['अर्ज के दस्तावेजों में संदर्भ पत्र अपलोड करें','अर्जाच्या कागदपत्रांमध्ये संदर्भ पत्र अपलोड करा'],
 'Download letter':['पत्र डाउनलोड करें','पत्र डाउनलोड करा'],
 'Entry source':['प्रविष्टि स्रोत','नोंदीचा स्रोत'],
 'Office entry':['कार्यालय प्रविष्टि','कार्यालयीन नोंद'],
 'Physical letter / scan':['भौतिक पत्र / स्कैन','प्रत्यक्ष पत्र / स्कॅन'],
 'Online correspondence':['ऑनलाइन पत्राचार','ऑनलाइन पत्रव्यवहार'],
'Person / dignitary':['व्यक्ति / गणमान्य','व्यक्ती / मान्यवर'],
 'Designation':['पदनाम','पदनाम'],'Reference date':['संदर्भ तिथि','संदर्भ तारीख'],'Reference details':['संदर्भ विवरण','संदर्भ तपशील'],
 'File movements':['फ़ाइल संचलन','फाइल हालचाली'],'Transfer file':['फ़ाइल स्थानांतरित करें','फाइल हस्तांतरित करा'],
 'To officer':['अधिकारी को','अधिकाऱ्याकडे'],'From officer':['किस अधिकारी से','कोणत्या अधिकाऱ्याकडून'],
 'Movement history':['फ़ाइल संचलन इतिहास','फाइल हालचालीचा इतिहास'],'Acknowledge':['प्राप्ति स्वीकार करें','प्राप्ती मान्य करा'],
 'Pending acknowledgement':['स्वीकृति लंबित','स्वीकृती प्रलंबित'],'Acknowledged':['स्वीकृत','स्वीकारले'],'For action':['कार्रवाई हेतु','कारवाईसाठी'],
 'For approval':['अनुमोदन हेतु','मंजुरीसाठी'],'For information':['जानकारी हेतु','माहितीसाठी'],'Internal remarks':['आंतरिक टिप्पणियाँ','अंतर्गत शेरा'],
 'Dispatch register':['प्रेषण रजिस्टर','जावक नोंदवही'],'New dispatch':['नया प्रेषण','नवीन जावक'],'Send':['भेजें','पाठवा'],
 'Printed':['मुद्रित','मुद्रित'],'Mark printed':['मुद्रित चिह्नित करें','मुद्रित म्हणून नोंदवा'],'Recipient':['प्राप्तकर्ता','प्राप्तकर्ता'],
 'Delivery method':['प्रेषण माध्यम','पाठवण्याची पद्धत'],'SMS':['एसएमएस','एसएमएस'],'Email':['ईमेल','ईमेल'],'Print':['प्रिंट','प्रिंट'],'Message':['संदेश','संदेश'],
 'MIS reports':['एमआईएस रिपोर्ट','एमआयएस अहवाल'],'Daily inward / outward':['दैनिक आवक / जावक','दैनिक आवक / जावक'],
 'Department-wise pendency':['विभागवार लंबित मामले','विभागनिहाय प्रलंबित प्रकरणे'],
 'Reference-wise monitoring':['संदर्भवार निगरानी','संदर्भनिहाय देखरेख'],
 'Applications received':['प्राप्त आवेदन','प्राप्त अर्ज'],'Disposed':['निपटाए गए','निकाली काढलेले'],'Pending':['लंबित','प्रलंबित'],
 'Overdue':['समय सीमा पार','मुदत संपलेली'],'Total applications':['कुल आवेदन','एकूण अर्ज'],
 'From date':['आरंभ तिथि','सुरुवातीची तारीख'],'To date':['अंतिम तिथि','शेवटची तारीख'],
 'Apply filters':['फ़िल्टर लागू करें','फिल्टर लागू करा'],'Export Excel':['एक्सेल डाउनलोड करें','एक्सेल डाउनलोड करा'],
 'Export CSV':['सीएसवी डाउनलोड करें','सीएसव्ही डाउनलोड करा'],'Print / Save PDF':['प्रिंट / पीडीएफ सहेजें','प्रिंट / पीडीएफ जतन करा'],
 'Choose application':['आवेदन चुनें','अर्ज निवडा'],'Choose department':['विभाग चुनें','विभाग निवडा'],'Choose officer':['अधिकारी चुनें','अधिकारी निवडा'],
 'Choose reference type':['संदर्भ प्रकार चुनें','संदर्भ प्रकार निवडा'],'Save':['सहेजें','जतन करा'],'Cancel':['रद्द करें','रद्द करा'],
 'Create':['बनाएँ','तयार करा'],'Update':['अपडेट करें','अद्ययावत करा'],'Confirm':['पुष्टि करें','पुष्टी करा'],
 'Actions':['कार्रवाइयाँ','कृती'],'Search records':['रिकॉर्ड खोजें','नोंदी शोधा'],'Search by application number':['आवेदन संख्या से खोजें','अर्ज क्रमांकाने शोधा'],
 'No records found':['कोई रिकॉर्ड नहीं मिला','नोंदी सापडल्या नाहीत'],'Loading...':['लोड हो रहा है...','लोड होत आहे...'],
 'Try again':['पुनः प्रयास करें','पुन्हा प्रयत्न करा'],'View details':['विवरण देखें','तपशील पहा'],'Open application':['आवेदन खोलें','अर्ज उघडा'],
 'All departments':['सभी विभाग','सर्व विभाग'],'All statuses':['सभी स्थितियाँ','सर्व स्थिती'],'All directions':['दोनों प्रकार','दोन्ही प्रकार'],
 'INWARD':['आवक','आवक'],'OUTWARD':['जावक','जावक'],'ONLINE':['ऑनलाइन','ऑनलाइन'],'PHYSICAL':['भौतिक पत्र','प्रत्यक्ष पत्र'],'OFFICE':['कार्यालय','कार्यालय'],
 'MINISTER':['पालकमंत्री (केवल देखें)','पालकमंत्री (फक्त पाहणे)'],'PA':['निजी सहायक','स्वीय सहाय्यक'],
 'SECTION_OFFICER':['अनुभाग अधिकारी','विभाग अधिकारी'],'DEPARTMENT_OFFICER':['विभाग अधिकारी','खाते अधिकारी'],
 'ADMIN':['प्रशासक','प्रशासक'],'OFFICER':['अधिकारी','अधिकारी'],'STAFF':['कर्मचारी','कर्मचारी'],'VIEWER':['दर्शक','दर्शक'],
 'MLA':['विधायक','आमदार'],'MP':['सांसद','खासदार'],'EX_MLA':['पूर्व विधायक','माजी आमदार'],'EX_MP':['पूर्व सांसद','माजी खासदार'],
 'CORPORATOR':['नगरसेवक','नगरसेवक'],'PARTY_OFFICE':['पार्टी कार्यालय','पक्ष कार्यालय'],'DIGNITARY':['अन्य गणमान्य','इतर मान्यवर'],
 'FOR_ACTION':['कार्रवाई हेतु','कारवाईसाठी'],'FOR_APPROVAL':['अनुमोदन हेतु','मंजुरीसाठी'],'FOR_INFORMATION':['जानकारी हेतु','माहितीसाठी'],
 'PENDING':['लंबित','प्रलंबित'],'ACKNOWLEDGED':['स्वीकृत','स्वीकारले'],'PRINT_READY':['प्रिंट के लिए तैयार','छपाईसाठी तयार'],
 'DRAFT':['प्रारूप','मसुदा'],'SENT':['भेजा गया','पाठवले'],'FAILED':['विफल','अयशस्वी'],'SIMULATED':['परीक्षण संदेश','चाचणी संदेश'],
 'Welcome to the Public Grievance Portal':['जन शिकायत पोर्टल में स्वागत है','जन तक्रार पोर्टलमध्ये आपले स्वागत आहे'],
 'A better way to serve every citizen.':['प्रत्येक नागरिक की बेहतर सेवा।','प्रत्येक नागरिकासाठी उत्तम सेवा.'],
 'Your request, always traceable.':['आपका आवेदन, हर चरण पर ट्रैक करें।','तुमच्या अर्जाचा प्रत्येक टप्प्यावर मागोवा.'],
 'Enter the application ID and private tracking token from your receipt.':['अपनी रसीद से आवेदन आईडी और निजी ट्रैकिंग टोकन भरें।','पावतीवरील अर्ज आयडी आणि खाजगी ट्रॅकिंग टोकन भरा.'],
 'Application submitted successfully.':['आवेदन सफलतापूर्वक जमा हुआ।','अर्ज यशस्वीरीत्या सादर झाला.'],
 'This is a demonstration system. Do not submit real personal information.':['यह प्रदर्शन प्रणाली है। वास्तविक निजी जानकारी दर्ज न करें।','ही प्रात्यक्षिक प्रणाली आहे. खरी वैयक्तिक माहिती भरू नका.'],
 'Government of Maharashtra':['महाराष्ट्र शासन','महाराष्ट्र शासन'],
 'English':['अंग्रेज़ी','इंग्रजी'],'Hindi':['हिन्दी','हिंदी'],'Marathi':['मराठी','मराठी'],
 'Report generated from recorded case data.':['रिपोर्ट दर्ज मामलों के आधार पर तैयार की गई है।','अहवाल नोंदवलेल्या प्रकरणांवर आधारित आहे.'],
 'No data for selected dates.':['चयनित तिथियों का डेटा उपलब्ध नहीं है।','निवडलेल्या तारखांसाठी माहिती उपलब्ध नाही.'],
 'Download':['डाउनलोड','डाउनलोड'],'Application number':['आवेदन संख्या','अर्ज क्रमांक'],
 'Copy':['कॉपी करें','कॉपी करा'],'Details':['विवरण','तपशील'],'Saved':['सहेजा गया','जतन झाले'],
 'Privacy notice':['गोपनीयता सूचना','गोपनीयता सूचना'],
 'For your security, keep the tracking token accessible only to you.':['सुरक्षा के लिए ट्रैकिंग टोकन केवल अपने पास रखें।','सुरक्षेसाठी ट्रॅकिंग टोकन फक्त तुमच्याजवळ ठेवा.'],
};
const nav={overview:'Overview',applications:'Applications',inward:'New inward',outward:'New outward',applicants:'Applicants',team:'Team members',settings:'Master data',audit:'Audit history',sms:'SMS center',workspace:'Workspace',management:'Management',search:'Search',newApplication:'New application',more:'More',home:'Home',profile:'Profile',signOut:'Sign out',notifications:'Notifications',welcome:'Welcome back',recent:'Recent applications',viewAll:'View all',all:'All',received:'Received',completed:'Completed',pending:'In progress',today:'Today',language:'Language',references:'References',movements:'File movements',dispatch:'Dispatch register',reports:'MIS reports',citizen:'Citizen portal'} as const;
export type TranslationKey=keyof typeof nav;
const Context=createContext<{lang:Language;setLang:(l:Language)=>void;t:(k:TranslationKey)=>string;tr:(text:string)=>string}>({lang:'en',setLang:()=>{},t:k=>nav[k],tr:x=>x});
export function LanguageProvider({children}:{children:ReactNode}){
 const [lang,setLang]=useState<Language>(()=>{try{const old=localStorage.getItem('grievance-language');return old==='mr'||old==='hi'?old:'en'}catch{return 'en'}});
 useEffect(()=>{try{localStorage.setItem('grievance-language',lang)}catch{};document.documentElement.lang=lang;document.documentElement.dataset.locale=lang;},[lang]);
 currentLanguage=lang;
 const value=useMemo(()=>({lang,setLang,t:(key:TranslationKey)=>translate(nav[key],lang),tr:(copy:string)=>translate(copy,lang)}),[lang]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
let currentLanguage:Language='en';
export const trStatic=(s:string)=>translate(s,currentLanguage);
function translate(s:string,lang:Language){const pair=terms[s];return lang==='en'||!pair?s:pair[lang==='hi'?0:1];}
export function useLanguage(){return useContext(Context);}
export function T({children}:{children:string}){const {tr}=useLanguage();const leading=children.match(/^\s*/)?.[0]||'';const trailing=children.match(/\s*$/)?.[0]||'';return <>{leading+tr(children.trim())+trailing}</>;}
export function localizeStatus(value:string,lang:Language){return translate(value,lang);}
export const hasTranslation=(copy:string)=>!!terms[copy];
