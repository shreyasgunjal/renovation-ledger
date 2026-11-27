import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, Receipt, Users, Download, Plus, IndianRupee, Trash2, Camera, Wallet, ArrowUpRight, LogOut, Search, Bell, CalendarDays, ChevronRight, Eye, X, Pencil, Building2, Hammer, Droplets, Zap, Paintbrush, CookingPot, Armchair, Bath, Lightbulb, PencilRuler, House, Wrench, Package } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '/api';
const BUDGET_DEFAULT = 1600000;
const categories = ['Civil work','Demolition & debris','Plumbing','Electrical','Flooring & tiles','False ceiling','Painting','Modular kitchen','Wardrobes & furniture','Bathroom fittings','Lighting','Designer fees','Rent','Architect (Neel)','Miscellaneous'];
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Number(n||0));
const localDateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const compactMoney = n => {
  const amount=Number(n||0);
  if(amount>=10000000)return `₹${(amount/10000000).toFixed(1)}Cr`;
  if(amount>=100000)return `₹${(amount/100000).toFixed(1)}L`;
  if(amount>=1000)return `₹${(amount/1000).toFixed(1)}k`;
  return `₹${Math.round(amount)}`;
};

export default function App(){
  const [tab,setTab] = useState('Overview');
  const [budget,setBudget] = useState(()=>Number(localStorage.getItem('rl-budget')||BUDGET_DEFAULT));
  const [expenses,setExpenses] = useState([]);
  const [contractors,setContractors] = useState([]);
  const [workdays,setWorkdays] = useState([]);
  const [calendarDate,setCalendarDate] = useState(()=>new Date());
  const [selectedWorkDate,setSelectedWorkDate] = useState(()=>localDateKey(new Date()));
  const [calendarError,setCalendarError] = useState('');
  const [savingWorkday,setSavingWorkday] = useState(false);
  const [error,setError] = useState('');
  const [showExpense,setShowExpense] = useState(false);
  const [showContractor,setShowContractor] = useState(false);
  const [mobileNav,setMobileNav] = useState(false);
  const [search,setSearch] = useState('');
  const [selectedCategory,setSelectedCategory] = useState('');
  const [categorySearch,setCategorySearch] = useState('');
  const [categoryPaymentMethod,setCategoryPaymentMethod] = useState('');
  const [categorySort,setCategorySort] = useState('date-desc');
  const [notifications,setNotifications] = useState([]);
  const [notificationAlert,setNotificationAlert] = useState(null);
  const observedNotificationIds=useRef(null);
  const [showNotifications,setShowNotifications] = useState(false);
  const [editingExpense,setEditingExpense] = useState(null);
  const [removeReceipt,setRemoveReceipt] = useState(false);
  const [form,setForm] = useState({date:new Date().toISOString().slice(0,10),description:'',category:categories[0],amount:'',paymentMethod:'UPI',paidTo:'',receiptFile:''});
  const [contractorForm,setContractorForm] = useState({name:'',workType:'Civil work',phone:'',agreedAmount:'',paidAmount:'0'});
  const [receipt,setReceipt] = useState(null);
  const [auth,setAuth] = useState(()=>sessionStorage.getItem('rl-auth')||'');
  const [role,setRole] = useState(()=>sessionStorage.getItem('rl-role')||'');
  const [loginForm,setLoginForm] = useState({username:'',password:''});
  const [loginError,setLoginError] = useState('');
  const isAdmin = role === 'ADMIN';
  const calendarYear=calendarDate.getFullYear();
  const calendarMonth=calendarDate.getMonth();

  const authHeaders = (extra={}) => ({...extra,...(auth?{Authorization:'Basic '+auth}:{})});

  async function login(event){
    event.preventDefault();
    const encoded=btoa(`${loginForm.username}:${loginForm.password}`);
    try{
      const response=await fetch(API+'/me',{headers:{Authorization:'Basic '+encoded}});
      if(!response.ok) throw new Error('Invalid username or password');
      const me=await response.json();
      observedNotificationIds.current=null;setNotificationAlert(null);
      sessionStorage.setItem('rl-auth',encoded);sessionStorage.setItem('rl-role',me.role);
      setAuth(encoded);setRole(me.role);setLoginError('');
    }catch(error){setLoginError(error.message)}
  }

  function logout(){sessionStorage.removeItem('rl-auth');sessionStorage.removeItem('rl-role');observedNotificationIds.current=null;setNotificationAlert(null);setAuth('');setRole('');setLoginForm({username:'',password:''});}

  async function load(){
    if(!auth) return;
    try{
      const [e,c]=await Promise.all([fetch(API+'/expenses',{headers:authHeaders()}),fetch(API+'/contractors',{headers:authHeaders()})]);
      if(e.status===401||c.status===401){logout();throw new Error('Session expired');}
      if(!e.ok||!c.ok) throw new Error('Backend unavailable');
      setExpenses(await e.json());setContractors(await c.json());setError('');
    }catch(error){setError(error.message==='Session expired'?'Your session expired. Please sign in again.':'Cannot reach the backend. Please try again.');}
  }

  useEffect(()=>{if(auth) load()},[auth]);

  useEffect(()=>{
    if(!auth)return;
    const from=localDateKey(new Date(calendarYear,calendarMonth,1));
    const to=localDateKey(new Date(calendarYear,calendarMonth+1,0));
    let active=true;
    async function loadWorkdays(){
      setCalendarError('');
      try{
        const response=await fetch(`${API}/workdays?from=${from}&to=${to}`,{headers:authHeaders()});
        if(!response.ok)throw new Error('Could not load work calendar');
        const incoming=await response.json();
        if(!Array.isArray(incoming))throw new Error('Invalid work calendar response');
        if(active)setWorkdays(incoming);
      }catch(error){
        if(active)setCalendarError(error.message||'Could not load work calendar');
      }
    }
    loadWorkdays();
    return()=>{active=false};
  },[auth,calendarYear,calendarMonth]);

  async function loadNotifications(){
    if(!auth) return;
    try{
      const response=await fetch(API+'/notifications',{headers:authHeaders()});
      if(response.ok){
        const incoming=await response.json();
        const knownIds=observedNotificationIds.current;
        const newNotification=role==='VIEWER'
          ? incoming.find(notification=>knownIds===null?!notification.readByViewer:!knownIds.has(notification.id))
          : null;
        if(newNotification)setNotificationAlert(newNotification);
        observedNotificationIds.current=new Set(incoming.map(notification=>notification.id));
        setNotifications(incoming);
      }
    }catch{}
  }

  async function openNotifications(){
    setShowNotifications(value=>!value);
    if(!showNotifications){
      await fetch(API+'/notifications/read',{method:'PUT',headers:authHeaders()});
      await loadNotifications();
    }
  }

  useEffect(()=>{
    if(!auth) return;
    loadNotifications();
    const timer=setInterval(loadNotifications,15000);
    return()=>clearInterval(timer);
  },[auth,role]);

  useEffect(()=>{
    if(!notificationAlert)return;
    const timer=setTimeout(()=>setNotificationAlert(null),8000);
    return()=>clearTimeout(timer);
  },[notificationAlert]);

  useEffect(()=>{localStorage.setItem('rl-budget',String(budget))},[budget]);

  const spent=expenses.reduce((sum,e)=>sum+Number(e.amount||0),0);
  const pending=contractors.reduce((sum,c)=>sum+Math.max(0,Number(c.agreedAmount||0)-Number(c.paidAmount||0)),0);
  const remaining=budget-spent;
  const pct=budget>0?Math.min(100,spent/budget*100):0;
  const budgetGuardrail=budget>0&&spent>=budget
    ?{level:'critical',title:remaining<0?'Budget exceeded':'Budget fully used',message:remaining<0?`${money(Math.abs(remaining))} over budget. Review upcoming costs.`:'No budget remains. Review upcoming costs before adding more expenses.'}
    :budget>0&&spent>=budget*0.8
      ?{level:'warning',title:'Budget nearly used',message:`${pct.toFixed(1)}% used; ${money(remaining)} remains.`}
      :null;
  const grouped=useMemo(()=>categories.map(name=>({name,total:expenses.filter(e=>e.category===name).reduce((sum,e)=>sum+Number(e.amount||0),0)})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total),[expenses]);
  const monthlySpending=useMemo(()=>{
    const totals=expenses.reduce((months,expense)=>{
      const date=new Date(`${expense.date||''}T00:00:00`);
      const amount=Number(expense.amount||0);
      if(Number.isNaN(date.getTime())||!Number.isFinite(amount))return months;
      const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
      months.set(key,(months.get(key)||0)+amount);
      return months;
    },new Map());
    const now=new Date();
    return Array.from({length:6},(_,index)=>{
      const date=new Date(now.getFullYear(),now.getMonth()-5+index,1);
      const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
      return {key,label:date.toLocaleDateString('en-IN',{month:'short',year:'2-digit'}),total:totals.get(key)||0};
    });
  },[expenses]);
  const monthlySpendMax=Math.max(0,...monthlySpending.map(month=>month.total));
  const chartPoints=monthlySpending.map((month,index)=>({
    ...month,
    x:64+index*119.2,
    y:188-(monthlySpendMax?Math.max(0,month.total)/monthlySpendMax*150:0)
  }));
  const chartPath=chartPoints.map((point,index)=>`${index?'L':'M'} ${point.x} ${point.y}`).join(' ');
  const chartAreaPath=chartPoints.length?`${chartPath} L ${chartPoints[chartPoints.length-1].x} 188 L ${chartPoints[0].x} 188 Z`:'';
  const firstWeekday=(new Date(calendarYear,calendarMonth,1).getDay()+6)%7;
  const calendarDaysInMonth=new Date(calendarYear,calendarMonth+1,0).getDate();
  const calendarCellCount=Math.ceil((firstWeekday+calendarDaysInMonth)/7)*7;
  const calendarCells=Array.from({length:calendarCellCount},(_,index)=>{
    const day=index-firstWeekday+1;
    return day<1||day>calendarDaysInMonth?null:day;
  });
  const workdayStatuses=new Map(workdays.map(workday=>[workday.date,workday.workDone]));
  const selectedWorkdayStatus=workdayStatuses.get(selectedWorkDate);
  const selectedWorkdayDate=new Date(`${selectedWorkDate}T00:00:00`);
  const categoryExpenses=selectedCategory?expenses.filter(e=>e.category===selectedCategory):[];
  const categoryTotal=categoryExpenses.reduce((sum,e)=>sum+Number(e.amount||0),0);
  const categoryPaymentMethods=[...new Set(categoryExpenses.map(e=>e.paymentMethod).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const categoryQuery=categorySearch.trim().toLowerCase();
  const visibleCategoryExpenses=categoryExpenses
    .filter(e=>(!categoryQuery||`${e.description||''} ${e.paidTo||''}`.toLowerCase().includes(categoryQuery))
      &&(!categoryPaymentMethod||e.paymentMethod===categoryPaymentMethod))
    .slice()
    .sort((a,b)=>{
      if(categorySort==='amount-asc')return Number(a.amount||0)-Number(b.amount||0)||String(b.date||'').localeCompare(String(a.date||''));
      if(categorySort==='amount-desc')return Number(b.amount||0)-Number(a.amount||0)||String(b.date||'').localeCompare(String(a.date||''));
      if(categorySort==='date-asc')return String(a.date||'').localeCompare(String(b.date||''))||Number(b.amount||0)-Number(a.amount||0);
      return String(b.date||'').localeCompare(String(a.date||''))||Number(b.amount||0)-Number(a.amount||0);
    });

  async function addExpense(event){
    event.preventDefault();if(!isAdmin)return;
    try{
      let receiptFile=removeReceipt?'':(editingExpense?.receiptFile||'');
      if(receipt){const fd=new FormData();fd.append('file',receipt);const response=await fetch(API+'/receipts',{method:'POST',headers:authHeaders(),body:fd});if(!response.ok)throw new Error('Receipt upload failed');receiptFile=(await response.json()).filename;}
      const payload={...form,amount:Number(form.amount),receiptFile};
      const response=await fetch(editingExpense?API+'/expenses/'+editingExpense.id:API+'/expenses',{method:editingExpense?'PUT':'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(payload)});
      if(!response.ok)throw new Error(editingExpense?'Could not update expense':'Could not save expense');
      setShowExpense(false);setEditingExpense(null);setRemoveReceipt(false);setForm({date:new Date().toISOString().slice(0,10),description:'',category:categories[0],amount:'',paymentMethod:'UPI',paidTo:'',receiptFile:''});setReceipt(null);await load();await loadNotifications();
    }catch(error){alert(error.message)}
  }

  function openAddExpense(){setEditingExpense(null);setRemoveReceipt(false);setForm({date:new Date().toISOString().slice(0,10),description:'',category:categories[0],amount:'',paymentMethod:'UPI',paidTo:'',receiptFile:''});setReceipt(null);setShowExpense(true);}

  function openEditExpense(expense){setEditingExpense(expense);setRemoveReceipt(false);setForm({date:expense.date||new Date().toISOString().slice(0,10),description:expense.description||'',category:expense.category||categories[0],amount:String(expense.amount||''),paymentMethod:expense.paymentMethod||'UPI',paidTo:expense.paidTo||'',receiptFile:expense.receiptFile||''});setReceipt(null);setShowExpense(true);}

  async function addContractor(event){
    if(!isAdmin)return;
    event.preventDefault();
    const response=await fetch(API+'/contractors',{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({...contractorForm,agreedAmount:Number(contractorForm.agreedAmount),paidAmount:Number(contractorForm.paidAmount)})});
    if(response.ok){setShowContractor(false);setContractorForm({name:'',workType:'Civil work',phone:'',agreedAmount:'',paidAmount:'0'});await load();}else alert('Could not save contractor');
  }

  async function removeExpense(id){if(isAdmin&&confirm('Delete this expense?')){await fetch(API+'/expenses/'+id,{method:'DELETE',headers:authHeaders()});await load();}}

  async function setWorkdayStatus(date,workDone){
    if(!isAdmin||savingWorkday)return;
    setSavingWorkday(true);setCalendarError('');
    try{
      const clearing=workDone===null;
      const response=await fetch(`${API}/workdays/${date}`,{
        method:clearing?'DELETE':'PUT',
        headers:authHeaders(clearing?{}:{'Content-Type':'application/json'}),
        ...(clearing?{}:{body:JSON.stringify({workDone})})
      });
      if(!response.ok)throw new Error(clearing?'Could not clear work status':'Could not save work status');
      if(clearing)setWorkdays(current=>current.filter(workday=>workday.date!==date));
      else{
        const saved=await response.json();
        setWorkdays(current=>[...current.filter(workday=>workday.date!==date),saved].sort((a,b)=>a.date.localeCompare(b.date)));
      }
    }catch(error){
      setCalendarError(error.message||'Could not update work status');
    }finally{
      setSavingWorkday(false);
    }
  }

  function exportCSV(){
    const rows=[['Date','Description','Category','Paid to','Payment method','Amount (INR)'],...expenses.map(e=>[e.date,e.description,e.category,e.paidTo,e.paymentMethod,e.amount])];
    const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\n');
    const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));link.download='renovation-expenses.csv';link.click();URL.revokeObjectURL(link.href);
  }

  if(!auth) return <LoginScreen loginForm={loginForm} setLoginForm={setLoginForm} loginError={loginError} onLogin={login}/>;

  const nav=[['Overview',LayoutDashboard],['Expenses',Receipt],['Spending by category',Wallet],['Work calendar',CalendarDays],['Contractors',Users],['Reports',Download]];
  const filtered=expenses.filter(e=>`${e.description} ${e.category} ${e.paidTo||''}`.toLowerCase().includes(search.toLowerCase()));

  function selectCategory(category){
    setSelectedCategory(category);
    setSearch('');
    setCategorySearch('');
    setCategoryPaymentMethod('');
    setCategorySort('date-desc');
    setTab('Spending by category');
    setMobileNav(false);
  }

  function resetCategoryFilters(){
    setCategorySearch('');
    setCategoryPaymentMethod('');
    setCategorySort('date-desc');
  }

  function changeCalendarMonth(offset){
    const nextMonth=new Date(calendarYear,calendarMonth+offset,1);
    setCalendarDate(nextMonth);
    setSelectedWorkDate(localDateKey(nextMonth));
  }

  function goToCurrentCalendarMonth(){
    const today=new Date();
    setCalendarDate(today);
    setSelectedWorkDate(localDateKey(today));
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}>
      <div className="brand"><div className="brand-mark">RL</div><div><strong>Renovation</strong><span>Ledger</span></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
      <div className="project-card"><span className="status-dot"/><div><small>Current project</small><strong>1 BHK Renovation</strong><span>Pimpri, Pune</span></div></div>
      <nav className="nav-list">{nav.map(([name,Icon])=><button key={name} className={tab===name?'active':''} onClick={()=>{setTab(name);setSelectedCategory('');setSearch('');setMobileNav(false)}}><Icon size={18}/><span>{name}</span>{tab===name&&<ChevronRight className="nav-arrow" size={16}/>}</button>)}</nav>
      <div className="sidebar-profile"><div className="profile-avatar">{role==='ADMIN'?'AD':'VR'}</div><div><strong>{role==='ADMIN'?'Administrator':'Read-only user'}</strong><span>{role==='ADMIN'?'Full access':'Viewer'}</span></div><button title="Logout" onClick={logout}><LogOut size={17}/></button></div>
    </aside>
    {mobileNav&&<button className="nav-overlay" aria-label="Close navigation" onClick={()=>setMobileNav(false)}/>} 

    <main className="main-content">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMobileNav(true)}>☰</button><div><h1>{tab}</h1></div><div className="topbar-actions"><div className="notification-wrap"><button className="icon-button" title="Notifications" onClick={openNotifications}><Bell size={18}/>{notifications.some(n=>!n.readByViewer)&&<span className="notification-dot"/>}</button>{showNotifications&&<div className="notification-panel"><div className="notification-head"><strong>Notifications</strong><button onClick={()=>setShowNotifications(false)}><X size={15}/></button></div>{notifications.length?<div className="notification-list">{notifications.slice(0,8).map(n=><div className="notification-item" key={n.id}><span className="notification-icon"><Receipt size={15}/></span><div><strong>{n.message}</strong><small>{new Date(n.createdAt).toLocaleString()}</small></div></div>)}</div>:<div className="notification-empty">You're all caught up.</div>}</div>}</div>{isAdmin&&tab==='Overview'&&<button className="primary-button" onClick={openAddExpense}><Plus size={17}/>Add expense</button>}</div></header>
      {error&&<div className="alert"><span>!</span>{error}</div>}
      {role==='VIEWER'&&notificationAlert&&<div className="notification-toast" role="status" aria-live="polite"><span className="notification-toast-icon"><Bell size={16}/></span><div><strong>New activity</strong><span>{notificationAlert.message}</span></div><button type="button" aria-label="Dismiss notification" onClick={()=>setNotificationAlert(null)}><X size={15}/></button></div>}
      {budgetGuardrail&&(tab==='Overview'||tab==='Reports')&&<div className={`budget-guardrail ${budgetGuardrail.level}`} role={budgetGuardrail.level==='critical'?'alert':'status'} aria-live={budgetGuardrail.level==='critical'?'assertive':'polite'}><span className="budget-guardrail-icon" aria-hidden="true">!</span><div><strong>{budgetGuardrail.title}</strong><span>{budgetGuardrail.message}</span></div></div>}

      {tab==='Overview'&&<div className="page-enter"><section className="hero-card"><div><span className="hero-label">PROJECT OVERVIEW</span><h2>Every rupee,<br/><em>accounted for.</em></h2><p>A clear picture of your renovation, in one place.</p></div><div className="hero-visual"><div className="hero-ring"><Wallet size={34}/></div><span>Budget health</span><strong>{pct.toFixed(0)}%</strong></div></section>
        <section className="metric-grid"><Metric label="Total budget" value={money(budget)} icon={<Wallet/>} accent="green"/><Metric label="Total spent" value={money(spent)} icon={<ArrowUpRight/>} accent="orange" detail={`${pct.toFixed(1)}% utilised`}/><Metric label="Budget remaining" value={money(remaining)} icon={<IndianRupee/>} accent="blue" detail={remaining<0?'Over budget':'Available to spend'}/><Metric label="Contractor dues" value={money(pending)} icon={<Users/>} accent="purple" detail="Outstanding balance"/></section>
        {isAdmin&&<div className="budget-editor"><label htmlFor="project-budget">Total project budget</label><div><span>₹</span><input id="project-budget" type="number" min="0" value={budget} onChange={e=>setBudget(Number(e.target.value))}/></div></div>}
        <section className="dashboard-grid"><div className="card"><CardHeader eyebrow="EXPENDITURE" title="Budget utilisation" action={<span className="percentage-badge">{pct.toFixed(1)}%</span>}/><div className="progress-track"><span style={{width:`${pct}%`}}/></div><div className="progress-meta"><span>{money(spent)} spent</span><span>{money(budget)} budget</span></div><div className="balance-row"><span>Remaining balance</span><strong className={remaining<0?'danger':''}>{money(remaining)}</strong></div></div><div className="card"><CardHeader eyebrow="BREAKDOWN" title="Spending by category"/><div className="category-list">{grouped.length?grouped.slice(0,5).map(item=><CategoryRow key={item.name} item={item} spent={spent} onSelect={selectCategory}/>):<EmptyMini text="No spending recorded yet"/>}</div></div></section>
        <div className="card table-card"><CardHeader eyebrow="ACTIVITY" title="Recent expenses" action={<button className="link-button" onClick={()=>setTab('Expenses')}>View all <ChevronRight size={14}/></button>}/><ExpenseTable expenses={expenses.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5)} onDelete={removeExpense} onEdit={openEditExpense} isAdmin={isAdmin} auth={auth}/></div>
      </div>}

      {tab==='Spending by category'&&!selectedCategory&&<div className="page-enter"><div className="section-toolbar"><div><span className="section-eyebrow">BREAKDOWN</span><h2>Spending by category</h2><p className="category-page-hint">Choose a category to see its expenses.</p></div></div><div className="card category-page-card"><div className="category-list">{grouped.length?grouped.map(item=><CategoryRow key={item.name} item={item} spent={spent} onSelect={selectCategory}/>):<EmptyState icon={<Receipt size={28}/>} title="No category spending yet" text="Recorded expenses will appear here by category."/>}</div></div></div>}

      {tab==='Spending by category'&&selectedCategory&&<div className="page-enter"><div className="section-toolbar category-detail-toolbar"><div><button type="button" className="link-button category-back-button" onClick={()=>setSelectedCategory('')}><ChevronRight size={14}/>All categories</button><span className="section-eyebrow">CATEGORY EXPENSES</span><h2>{selectedCategory} expenses</h2><p className="category-detail-summary">{categoryExpenses.length} expenses · {money(categoryTotal)} total</p></div><div className="category-filter-controls"><label className="search-box category-search-box"><Search size={16}/><input aria-label="Search category expenses" placeholder="Search description or payee" value={categorySearch} onChange={e=>setCategorySearch(e.target.value)}/></label><label className="category-filter-label">Payment method<select aria-label="Filter by payment method" value={categoryPaymentMethod} onChange={e=>setCategoryPaymentMethod(e.target.value)}><option value="">All methods</option>{categoryPaymentMethods.map(method=><option key={method} value={method}>{method}</option>)}</select></label><label className="category-filter-label">Sort by<select aria-label="Sort category expenses" value={categorySort} onChange={e=>setCategorySort(e.target.value)}><option value="date-desc">Date: newest first</option><option value="date-asc">Date: oldest first</option><option value="amount-asc">Amount: low to high</option><option value="amount-desc">Amount: high to low</option></select></label>{(categorySearch||categoryPaymentMethod||categorySort!=='date-desc')&&<button type="button" className="link-button category-filter-clear" onClick={resetCategoryFilters}>Clear filters</button>}</div></div><div className="card table-card"><ExpenseTable expenses={visibleCategoryExpenses} isAdmin={false} auth={auth} emptyTitle={categoryExpenses.length?`No matching ${selectedCategory} expenses`:`No ${selectedCategory} expenses yet`} emptyText={categoryExpenses.length?'Try changing or clearing the filters.':`There are no recorded expenses in ${selectedCategory}.`}/></div></div>}

      {tab==='Expenses'&&<div className="page-enter"><div className="section-toolbar"><div><span className="section-eyebrow">LEDGER</span><h2>All expenses</h2></div><div className="toolbar-actions"><label className="search-box"><Search size={16}/><input placeholder="Search expenses" value={search} onChange={e=>setSearch(e.target.value)}/></label>{isAdmin&&<button className="primary-button" onClick={openAddExpense}><Plus size={17}/>Add expense</button>}</div></div><div className="card table-card"><ExpenseTable expenses={filtered.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)))} onDelete={removeExpense} onEdit={openEditExpense} isAdmin={isAdmin} auth={auth}/></div></div>}

      {tab==='Contractors'&&<div className="page-enter"><div className="section-toolbar"><div><span className="section-eyebrow">DIRECTORY</span><h2>Contractors</h2></div>{isAdmin&&<button className="primary-button" onClick={()=>setShowContractor(true)}><Plus size={17}/>Add contractor</button>}</div><div className="card table-card">{contractors.length?<div className="table-scroll"><table><thead><tr><th>CONTRACTOR</th><th>WORK</th><th>AGREED</th><th>PAID</th><th>BALANCE</th></tr></thead><tbody>{contractors.map(c=><tr key={c.id}><td><b>{c.name}</b><small>{c.phone}</small></td><td>{c.workType}</td><td>{money(c.agreedAmount)}</td><td>{money(c.paidAmount)}</td><td><b className="balance-text">{money(Number(c.agreedAmount)-Number(c.paidAmount))}</b></td></tr>)}</tbody></table></div>:<EmptyState icon={<Users size={28}/>} title="No contractors yet" text="Add your interior designer, civil contractor or specialist team."/>}</div></div>}

      {tab==='Work calendar'&&<div className="page-enter">
        <div className="section-toolbar"><div><span className="section-eyebrow">SITE DIARY</span><h2>Work calendar</h2><p className="work-calendar-hint">Mark each day as work done or no work.</p></div></div>
        {calendarError&&<div className="alert"><span>!</span>{calendarError}</div>}
        <div className="card work-calendar-card">
          <div className="work-calendar-controls">
            <div className="work-calendar-month">
              <button type="button" className="icon-button" aria-label="Previous month" onClick={()=>changeCalendarMonth(-1)}><ChevronRight className="work-calendar-previous" size={16}/></button>
              <h3>{calendarDate.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h3>
              <button type="button" className="icon-button" aria-label="Next month" onClick={()=>changeCalendarMonth(1)}><ChevronRight size={16}/></button>
            </div>
            <button type="button" className="secondary-button work-calendar-today" onClick={goToCurrentCalendarMonth}>Today</button>
          </div>
          <div className="work-calendar-weekdays" aria-hidden="true">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><span key={day}>{day}</span>)}</div>
          <div className="work-calendar-grid">
            {calendarCells.map((day,index)=>{
              if(day===null)return <div className="work-calendar-empty" key={`empty-${index}`} aria-hidden="true"/>;
              const date=localDateKey(new Date(calendarYear,calendarMonth,day));
              const status=workdayStatuses.get(date);
              const statusClass=status===true?'work-done':status===false?'no-work':'unmarked';
              const statusText=status===true?'Work done':status===false?'No work':'Unmarked';
              const dateLabel=new Date(`${date}T00:00:00`).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
              const isToday=date===localDateKey(new Date());
              return <button type="button" key={date} className={`work-calendar-day ${statusClass}${selectedWorkDate===date?' selected':''}${isToday?' today':''}`} aria-pressed={selectedWorkDate===date} aria-label={`${dateLabel}: ${statusText}`} onClick={()=>setSelectedWorkDate(date)}>
                <span className="work-calendar-day-number">{day}</span>
                <span className="work-calendar-day-status">{status===true?'Done':status===false?'No work':''}</span>
              </button>;
            })}
          </div>
          <div className="work-calendar-legend"><span><i className="work-done"/>Work done</span><span><i className="no-work"/>No work</span><span><i className="unmarked"/>Not marked</span></div>
        </div>
        <div className="card workday-details">
          <div className="workday-summary"><span className="section-eyebrow">SELECTED DAY</span><h3>{selectedWorkdayDate.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h3><span className={`workday-current-status ${selectedWorkdayStatus===true?'done':selectedWorkdayStatus===false?'no-work':'unmarked'}`}>{selectedWorkdayStatus===true?'Work done':selectedWorkdayStatus===false?'No work':'Not marked'}</span></div>
          {isAdmin?<div className="workday-actions">
            <button type="button" className={`secondary-button workday-action${selectedWorkdayStatus===true?' active':''}`} disabled={savingWorkday||selectedWorkdayStatus===true} onClick={()=>setWorkdayStatus(selectedWorkDate,true)}>Work done</button>
            <button type="button" className={`secondary-button workday-action${selectedWorkdayStatus===false?' active':''}`} disabled={savingWorkday||selectedWorkdayStatus===false} onClick={()=>setWorkdayStatus(selectedWorkDate,false)}>No work</button>
            {selectedWorkdayStatus!==undefined&&<button type="button" className="link-button workday-clear" disabled={savingWorkday} onClick={()=>setWorkdayStatus(selectedWorkDate,null)}>Clear mark</button>}
          </div>:<p className="workday-readonly">Only admins can update this status.</p>}
        </div>
      </div>}

      {tab==='Reports'&&<div className="page-enter">
        <div className="section-toolbar"><div><span className="section-eyebrow">ANALYSIS</span><h2>Budget report</h2></div><button className="secondary-button" onClick={exportCSV}><Download size={16}/>Export CSV</button></div>
        <div className="report-summary"><SummaryItem label="PROJECT BUDGET" value={money(budget)}/><SummaryItem label="ACTUAL SPEND" value={money(spent)}/><SummaryItem label="VARIANCE" value={money(remaining)} negative={remaining<0}/></div>
        <div className="card monthly-trend-card">
          <CardHeader eyebrow="CASH FLOW" title="Monthly spending" action={<span className="trend-period">Last 6 months</span>}/>
          {!expenses.length?<EmptyMini text="No expenses to chart yet"/>:<div className="monthly-chart-wrap"><svg className="monthly-chart" viewBox="0 0 680 250" role="img" aria-labelledby="monthly-chart-title monthly-chart-description">
            <title id="monthly-chart-title">Monthly spending over the last six months</title>
            <desc id="monthly-chart-description">{monthlySpending.map(month=>`${month.label}: ${money(month.total)}`).join('. ')}</desc>
            <defs><linearGradient id="monthly-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#79a889" stopOpacity=".3"/><stop offset="100%" stopColor="#79a889" stopOpacity=".02"/></linearGradient></defs>
            {[38,88,138,188].map(y=><line className="monthly-chart-grid" key={y} x1="56" x2="668" y1={y} y2={y}/>)}
            <text className="monthly-chart-axis-label" x="2" y="42">{compactMoney(monthlySpendMax)}</text>
            <text className="monthly-chart-axis-label" x="2" y="192">₹0</text>
            <path className="monthly-chart-area" d={chartAreaPath}/>
            <path className="monthly-chart-line" d={chartPath}/>
            {chartPoints.map(point=><g key={point.key}>
              <text className="monthly-chart-value" x={point.x} y={Math.max(23,point.y-11)} textAnchor="middle">{compactMoney(point.total)}</text>
              <circle className="monthly-chart-point" cx={point.x} cy={point.y} r="4"><title>{point.label}: {money(point.total)}</title></circle>
              <text className="monthly-chart-month" x={point.x} y="226" textAnchor="middle">{point.label}</text>
            </g>)}
          </svg></div>}
        </div>
        <div className="card table-card"><div className="table-scroll"><table><thead><tr><th>CATEGORY</th><th>ACTUAL SPEND</th><th>SHARE</th></tr></thead><tbody>{grouped.map(item=><tr key={item.name}><td><b>{item.name}</b></td><td>{money(item.total)}</td><td><div className="share-cell"><span><i style={{width:`${spent?item.total/spent*100:0}%`}}/></span><b>{spent?(item.total/spent*100).toFixed(1):0}%</b></div></td></tr>)}</tbody></table></div></div>
      </div>}
      <footer>Renovation Ledger · v1.0.0.2 · Developed by Shreyas</footer>
    </main>

    {showExpense&&<ExpenseModal form={form} setForm={setForm} receipt={receipt} setReceipt={setReceipt} onSubmit={addExpense} editing={!!editingExpense} removeReceipt={removeReceipt} setRemoveReceipt={setRemoveReceipt} onClose={()=>{setShowExpense(false);setEditingExpense(null);setRemoveReceipt(false);}}/>} 
    {showContractor&&<ContractorModal form={contractorForm} setForm={setContractorForm} onSubmit={addContractor} onClose={()=>setShowContractor(false)}/>} 
  </div>
}

function LoginScreen({loginForm,setLoginForm,loginError,onLogin}){return <main className="login-shell"><div className="login-visual"><div className="login-logo"><span>RL</span></div><div><div className="login-kicker">RENOVATION LEDGER</div><h1>Build with clarity.<br/><em>Track every rupee.</em></h1><p>Your project finances, documents and progress — organised in one place.</p></div><div className="login-pattern"/></div><form className="login-form" onSubmit={onLogin}><div className="login-mobile-logo"><div className="brand-mark">RL</div><strong>Renovation Ledger</strong></div><div className="login-heading"><span>WELCOME BACK</span><h2>Sign in to your account</h2><p>Enter your credentials to continue.</p></div>{loginError&&<div className="login-error">{loginError}</div>}<Field label="Username"><input required autoComplete="username" value={loginForm.username} onChange={e=>setLoginForm({...loginForm,username:e.target.value})}/></Field><Field label="Password"><input required type="password" autoComplete="current-password" value={loginForm.password} onChange={e=>setLoginForm({...loginForm,password:e.target.value})}/></Field><button className="login-submit">Sign in <ChevronRight size={17}/></button><div className="login-footer">Renovation Ledger · v1.0.0.2 · Developed by Shreyas</div></form></main>}
function Metric({label,value,icon,accent,detail}){return <article className="metric-card"><div className={`metric-icon ${accent}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</div></article>}
function CardHeader({eyebrow,title,action}){return <div className="card-header"><div><span>{eyebrow}</span><h3>{title}</h3></div>{action}</div>}
const categoryVisuals={
  'Civil work':{icon:Hammer,tone:'terracotta'},
  'Demolition & debris':{icon:Wrench,tone:'orange'},
  'Plumbing':{icon:Droplets,tone:'blue'},
  'Electrical':{icon:Zap,tone:'yellow'},
  'Flooring & tiles':{icon:Building2,tone:'stone'},
  'False ceiling':{icon:Building2,tone:'slate'},
  'Painting':{icon:Paintbrush,tone:'pink'},
  'Modular kitchen':{icon:CookingPot,tone:'green'},
  'Wardrobes & furniture':{icon:Armchair,tone:'wood'},
  'Bathroom fittings':{icon:Bath,tone:'aqua'},
  'Lighting':{icon:Lightbulb,tone:'yellow'},
  'Designer fees':{icon:PencilRuler,tone:'purple'},
  'Rent':{icon:House,tone:'green'},
  'Architect (Neel)':{icon:PencilRuler,tone:'purple'},
  'Miscellaneous':{icon:Package,tone:'slate'}
};

function CategoryRow({item,spent,onSelect}){
  const visual=categoryVisuals[item.name]||categoryVisuals.Miscellaneous;
  const Icon=visual.icon;
  return <button type="button" className="category-row category-row-button" onClick={()=>onSelect(item.name)} aria-label={`View ${item.name} expenses`}><div className="category-main"><span className={`category-icon ${visual.tone}`}><Icon size={16}/></span><div className="category-details"><div><span>{item.name}</span><strong>{money(item.total)}</strong></div><div className="category-track"><i style={{width:`${spent?item.total/spent*100:0}%`}}/></div></div></div></button>
}
function EmptyMini({text}){return <div className="empty-mini">{text}</div>}
function SummaryItem({label,value,negative=false}){return <div><small>{label}</small><strong className={negative?'danger':''}>{value}</strong></div>}
function EmptyState({icon,title,text}){return <div className="empty-state"><div>{icon}</div><h3>{title}</h3><p>{text}</p></div>}

async function openReceipt(auth,url){const viewer=window.open('', '_blank');try{const response=await fetch(url,{headers:{Authorization:'Basic '+auth}});if(!response.ok)throw new Error('Could not open receipt');const blob=await response.blob();const objectUrl=URL.createObjectURL(blob);if(viewer)viewer.location.href=objectUrl;else window.open(objectUrl,'_blank','noopener,noreferrer');}catch(error){if(viewer)viewer.close();alert(error.message)}}

function ExpenseTable({expenses,onDelete,onEdit,isAdmin,auth,emptyTitle='No expenses yet',emptyText='Add your first renovation expense to begin tracking.'}){return expenses.length?<div className="table-scroll"><table className="expense-table"><thead><tr><th>DATE</th><th>DESCRIPTION</th><th>CATEGORY</th><th>PAYMENT</th><th>AMOUNT</th>{isAdmin&&<th>ACTIONS</th>}</tr></thead><tbody>{expenses.map(e=><tr key={e.id}><td data-label="Date"><span className="date-cell"><CalendarDays size={14}/>{e.date}</span></td><td data-label="Description"><b>{e.description}</b>{e.paidTo&&<small>Paid to {e.paidTo}</small>}{e.receiptFile&&<button className="receipt-link" onClick={()=>openReceipt(auth,API+'/receipts/'+encodeURIComponent(e.receiptFile))}><Eye size={13}/>View receipt</button>}</td><td data-label="Category"><span className="category-pill">{e.category}</span></td><td data-label="Payment">{e.paymentMethod}</td><td data-label="Amount"><b className="amount-cell">{money(e.amount)}</b></td>{isAdmin&&<td data-label="Actions"><div className="row-actions"><button className="edit-button" title="Edit expense" onClick={()=>onEdit(e)}><Pencil size={14}/></button><button className="delete-button" title="Delete expense" onClick={()=>onDelete(e.id)}><Trash2 size={15}/></button></div></td>}</tr>)}</tbody></table></div>:<EmptyState icon={<Receipt size={28}/>} title={emptyTitle} text={emptyText}/>}

function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,subtitle,close,children}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><div className="modal"><div className="modal-header"><div><span>NEW RECORD</span><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button onClick={close}><X size={19}/></button></div>{children}</div></div>}

function ExpenseModal({form,setForm,receipt,setReceipt,onSubmit,onClose,editing=false,removeReceipt,setRemoveReceipt})
{const categoriesLocal=categories;return <Modal title={editing?'Edit expense':'Add an expense'} subtitle={editing?'Update the expense details':'Record a renovation payment'} close={onClose}><form onSubmit={onSubmit}><div className="form-grid"><Field label="Date"><input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></Field><Field label="Amount (₹)"><input required min="1" type="number" placeholder="e.g. 12500" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></Field><Field label="Description"><input required placeholder="e.g. Bathroom tiles" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></Field><Field label="Category"><select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categoriesLocal.map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Payment method"><select value={form.paymentMethod} onChange={e=>setForm({...form,paymentMethod:e.target.value})}>{['UPI','Cash','Credit card','Debit card','Bank transfer'].map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Paid to"><input placeholder="Vendor or contractor" value={form.paidTo} onChange={e=>setForm({...form,paidTo:e.target.value})}/></Field></div><Field label="Receipt"><label className="upload-zone"><Camera size={22}/><div><strong>{receipt?receipt.name:'Choose receipt or invoice'}</strong><span>Image or PDF, up to 10 MB</span></div><input type="file" accept="image/*,.pdf" onChange={e=>setReceipt(e.target.files[0])}/></label></Field>{editing&&<Field label="Remove existing receipt"><div className="checkbox-group"><label className="checkbox-label"><input type="checkbox" checked={removeReceipt} onChange={e=>setRemoveReceipt(e.target.checked)}/><span className="checkbox-custom"/><span className="checkbox-label-text">Yes, remove receipt</span></label></div></Field>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button"><Plus size={16}/>Save expense</button></div></form></Modal>}

function ContractorModal({form,setForm,onSubmit,onClose}){return <Modal title="Add contractor" subtitle="Create a contractor balance record" close={onClose}><form onSubmit={onSubmit}><div className="form-grid"><Field label="Contractor name"><input required placeholder="Name or company" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="Phone"><input placeholder="Contact number" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field><Field label="Work type"><select value={form.workType} onChange={e=>setForm({...form,workType:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Agreed amount (₹)"><input required type="number" min="0" value={form.agreedAmount} onChange={e=>setForm({...form,agreedAmount:e.target.value})}/></Field><Field label="Already paid (₹)"><input type="number" min="0" value={form.paidAmount} onChange={e=>setForm({...form,paidAmount:e.target.value})}/></Field></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button"><Plus size={16}/>Save contractor</button></div></form></Modal>}
