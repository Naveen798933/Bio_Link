// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, it, expect, vi } from 'vitest';
const request = vi.hoisted(() => vi.fn());
vi.mock('../services/apiClient', () => ({ apiRequest: request }));
vi.mock('../hooks/useLiveContent', () => ({ DEFAULT_PUBLIC_SETTINGS: {notificationPopupDelaySeconds:18} }));
import { NotificationAdminPanel } from '../components/admin/NotificationAdminPanel';
afterEach(() => { cleanup(); request.mockReset(); });
describe('Super-admin notification controls', () => {
  it('merges only notification settings into the latest CMS and preserves other fields', async () => {
    request.mockImplementation(async (path:string, opts?:RequestInit) => {
      if (path==='/api/admin/settings' && opts?.method==='PATCH') return {};
      if (path==='/api/admin/settings') return {website_cms:{brandName:'Python Mama',showNotesSection:false}};
      if (path==='/api/admin/announcements') return {announcements:[]};
      throw new Error(path);
    });
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    render(<QueryClientProvider client={client}><NotificationAdminPanel/></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button',{name:/Smart notifications/}));
    const checkbox=await screen.findByRole('checkbox',{name:'Automatic new job alerts'});
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button',{name:'Save settings'}));
    await waitFor(()=>expect(request).toHaveBeenCalledWith('/api/admin/settings',expect.objectContaining({method:'PATCH',body:expect.any(String)})));
    const payload=JSON.parse(request.mock.calls.find(([url,options])=>url==='/api/admin/settings'&&options?.method==='PATCH')![1].body);
    expect(payload.website_cms).toMatchObject({brandName:'Python Mama',showNotesSection:false,jobAlertsEnabled:false});
    client.clear();
  });
});
