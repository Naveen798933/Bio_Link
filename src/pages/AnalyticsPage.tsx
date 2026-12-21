import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuthStore } from '../stores/useAuthStore';
import { usePageMeta } from '../hooks/usePageMeta';
import { NotificationAdminPanel } from '../components/admin/NotificationAdminPanel';

interface Report {
  days:number; views:number; lessons:number; opens:number; downloads:number;
  applications:number; jobs:number; quizzes:number; partial:boolean;
  notificationViews?:number; notificationClicks?:number; notificationDismissals?:number;
  popular:{day:number;views:number}[];
}
export default function AnalyticsPage() {
  usePageMeta('Site analytics | Python Mama');
  const user = useAuthStore(s => s.user);
  const [days,setDays] = useState(14);
  const {data,error,isFetching,refetch} = useQuery({
    queryKey:['admin-engagement',user?.id,days], enabled:!!user, retry:false, gcTime:0,
    queryFn:()=>apiRequest<Report>('/api/admin/engagement?days='+days,{cache:'no-store'}),
  });
  const cards = data ? [
    ['Public page views',data.views],['Lesson views',data.lessons],['PDF opens',data.opens],
    ['PDF download clicks',data.downloads],['Quiz results',data.quizzes],
    ['Job detail views',data.jobs],['Apply clicks',data.applications],
    ['Popup views',data.notificationViews ?? 0],['Notification clicks',data.notificationClicks ?? 0],
    ['Popup dismissals',data.notificationDismissals ?? 0]
  ] as const : [];
  return <section className="mx-auto max-w-4xl space-y-5 py-6 text-white">
    <p className="text-xs uppercase tracking-widest text-sky-300">Python Mama · Admin</p>
    <h1 className="text-3xl font-bold">Site analytics</h1>
    {!user ? <Link className="inline-block rounded-xl bg-yellow-300 px-5 py-3 font-bold text-slate-950" to="/login">Sign in with your admin account</Link> :
    <>
      <div className="flex flex-wrap gap-2">{[7,14,30].map(n=>
        <button key={n} aria-pressed={days===n} onClick={()=>setDays(n)} className={'rounded-xl px-4 py-2 '+(days===n?'bg-sky-300 text-slate-950':'bg-white/10')}>{n} days</button>)}
        <button className="ml-auto underline" disabled={isFetching} onClick={()=>void refetch()}>Refresh</button>
      </div>
      {isFetching && <p role="status">Loading activity…</p>}
      {error ? <p role="alert">{error instanceof ApiError && [401,403].includes(error.status) ? 'Super admin access required.' : 'Could not load activity. Try Refresh.'}</p> : data && <>
        {data.partial && <p>Showing the latest 20,000 events. Quiz results cover the full period.</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{cards.map(([name,count])=>
          <div key={name} className="rounded-2xl border border-white/10 bg-[#101C30] p-4"><p className="text-sm text-slate-300">{name}</p><strong className="text-3xl text-yellow-300">{count.toLocaleString('en-IN')}</strong></div>)}</div>
        <NotificationAdminPanel />
        <h2 className="text-xl font-bold">Most viewed lessons</h2>
        {!data.popular.length && <p>No lesson views in this period.</p>}
        {data.popular.map(({day,views})=><div key={day} className="flex items-center gap-4">
          <Link to={'/notes/day/'+day} className="w-16">Day {day}</Link>
          <div className="flex-1 rounded bg-white/10"><div className="h-3 rounded bg-sky-400" style={{width:(100*views/data.popular[0].views)+'%'}} /></div>
          <span>{views}</span></div>)}
        <p className="text-sm text-slate-400">Site events include repeat visits. Page views start from tracking setup. Downloads and applications measure clicks only. Google Analytics reports consenting visitors separately.</p>
      </>}
    </>}
  </section>;
}
