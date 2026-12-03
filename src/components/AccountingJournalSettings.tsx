import { PageSearchInput } from './PageSearch';
import {useEffect,useRef,useState} from 'react';
import {useApp} from '../context/AppContext';
import {usePermissions} from '../lib/permissions';
import {useAccountingMobile,useAccountingWindowId,mayCloseAccountingWindow,useAccountingWork} from '../context/AccountingWindowContext';
import {supabase} from '../lib/supabase';
import {useAccountingJournals,type AccountingJournal} from '../lib/accountingJournals';
import {AccountingTable,AccountingPagination,useAccountingPagination} from './AccountingWorkspace';
import {Plus,Pencil,RefreshCw,Save,Loader2} from './Icons';
import {AccountingMobileActions} from './AccountingMobileControls';
type Form={code:string;name:string;active:boolean;system:boolean;revision:number;existing:boolean};
const blank=():Form=>({code:'',name:'',active:true,system:false,revision:0,existing:false});
export function AccountingJournalSettings(){
 const mobile=useAccountingMobile();
 const {tenant}=useApp();const {can}=usePermissions();const work=useAccountingWork();const windowId=useAccountingWindowId();
 const [rev,setRev]=useState(0),[search,setSearch]=useState(''),[form,setForm]=useState<Form|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');const lock=useRef(false);
 const list=useAccountingJournals(tenant?.id,rev+(work?.revision??0));
 const paging=useAccountingPagination(list.rows.filter(r=>(r.code+' '+r.name).toLowerCase().includes(search.toLowerCase())),search);
 const canManage=can('manage_accounting');
 const create=()=>{if(!form||window.confirm('Abandonner le formulaire en cours ?')){setForm(blank());setError('');}};
 const change=(r:AccountingJournal)=>{setForm({code:r.code,name:r.name,active:r.is_active,system:r.is_system,revision:r.revision,existing:true});setNotice('');setError('');};
 useEffect(()=>{const guard=(e:Event)=>{if(!mayCloseAccountingWindow(e,windowId)||e.defaultPrevented)return;if(lock.current||form&&!window.confirm('Fermer sans enregistrer le journal ?'))e.preventDefault();};window.addEventListener('waarwi:accounting-before-navigate',guard);return()=>window.removeEventListener('waarwi:accounting-before-navigate',guard);},[windowId,form]);
 const save=async()=>{if(!tenant||!form||!can('manage_accounting')||lock.current)return;if(!/^[A-Z]{2,3}$/.test(form.code)||!form.name.trim()||form.name.trim().length>100){setError('Code de 2 à 3 lettres et intitulé obligatoire.');return;}if(!form.existing&&list.rows.some(r=>r.code===form.code)){setError('Ce code est déjà utilisé.');return;}lock.current=true;setBusy(true);setError('');try{const {data,error:e}=await supabase.rpc('save_accounting_journal',{p_tenant_id:tenant.id,p_code:form.code,p_name:form.name,p_active:form.active,p_revision:form.revision});if(e)throw e;if(!data?.success)throw Error('Enregistrement non confirmé.');setForm(null);setNotice('Journal enregistré.');if(work)work.refresh();else setRev(v=>v+1);}catch(e){setError(e&&typeof e==='object'&&'message' in e?String(e.message):'Enregistrement impossible.');}finally{lock.current=false;setBusy(false);}};
 return <section className="acc-fill space-y-2">
 {(!mobile||!form)&&<><div className={mobile?'acc-mobile-command-bar acc-mobile-right-action':'acc-toolbar acc-fixed'}>
 <PageSearchInput data-desktop-search type="search" className={mobile?'input acc-mobile-command-wide acc-mobile-search-input':'input flex-1 min-w-0 max-w-sm'} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Code ou intitulé" aria-label="Rechercher un journal"/>
 {!mobile&&<><span className="acc-spacer"/><button type="button" className="btn-secondary" disabled={busy} onClick={()=>setRev(v=>v+1)}><RefreshCw size={15}/>Actualiser</button></>}
 {canManage&&<button type="button" className="btn-primary" disabled={busy||list.loading||!!list.error} onClick={create}><Plus size={15}/>Nouveau journal</button>}
 {mobile&&<AccountingMobileActions title="Actions des codes journaux" actions={[{label:'Actualiser',icon:<RefreshCw size={15}/>,run:()=>setRev(v=>v+1),disabled:busy}]}/>}</div>
 {!mobile&&
 <p className="text-xs text-neutral-500">Les journaux système alimentent les opérations automatiques. Les journaux personnalisés sont réservés à la saisie manuelle. Un journal désactivé reste consultable.</p>}</>}
 {form&&<form className="acc-section-head acc-catalog-editor space-y-2" onSubmit={e=>{e.preventDefault();void save();}}>
 {mobile&&<h2 className="text-sm font-semibold">{form.existing?'Modifier le journal':'Nouveau journal'}</h2>}
 <div className="acc-fields acc-fields-with-action"><label className="text-xs">Code<input className="input w-full" maxLength={3} autoCapitalize="characters" value={form.code} disabled={form.existing||busy} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></label><label className="text-xs">Intitulé<input className="input w-full" maxLength={100} value={form.name} disabled={busy} onChange={e=>setForm({...form,name:e.target.value})}/></label><label className="text-xs flex items-center gap-2 py-2"><input type="checkbox" checked={form.active} disabled={form.system||busy} onChange={e=>setForm({...form,active:e.target.checked})}/>Actif</label></div><div className="acc-editor-actions flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={()=>{setForm(null);setError('');}}>Annuler</button><button className="btn-primary" disabled={busy}>{busy?<Loader2 size={15} className="animate-spin"/>:<Save size={15}/>}Enregistrer</button></div></form>}
 {(list.error||error)&&<p role="alert" className="text-xs text-red-700">{error||list.error}</p>}{notice&&<p role="status" className="text-xs">{notice}</p>}
 {(!mobile||!form)&&<AccountingTable fill footer={<AccountingPagination {...paging} disabled={list.loading}/>}><table><thead><tr><th className="text-left">Code</th><th className="text-left">Intitulé</th><th className="text-left">Type</th><th className="text-left">État</th><th className="text-right">Actions</th></tr></thead><tbody>{paging.rows.map(r=><tr key={r.code}><td className="font-semibold">{r.code}</td><td>{r.name}</td><td>{r.is_system?'Système':'Manuel'}</td><td>{r.is_active?'Actif':'Désactivé'}</td><td className="text-right">{can('manage_accounting')&&<button type="button" aria-label={'Modifier '+r.code} className="acc-icon" disabled={busy} onClick={()=>{if(!form||window.confirm('Abandonner le formulaire en cours ?'))change(r);}}><Pencil size={15}/></button>}</td></tr>)}{!paging.total&&<tr><td colSpan={5}>{list.loading?'Chargement…':'Aucun journal.'}</td></tr>}</tbody></table></AccountingTable>}
 </section>;
}
