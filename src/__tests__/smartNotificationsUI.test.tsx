// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  member: false, settings: { smartNotificationsEnabled: true, welcomePopupEnabled: true, jobAlertsEnabled: true, announcementAlertsEnabled: true, showCareersSection: true, notificationAudience: 'all', notificationPopupDelaySeconds: 18 },
  jobs: [] as unknown[], events: vi.fn(),
}));
vi.mock('../hooks/useLiveContent', () => ({
  useLivePublicSettings: () => ({ data: mocks.settings, isSuccess: true, isPlaceholderData: false }),
  useLiveOpportunities: () => ({ data: mocks.jobs, isSuccess: true, isPlaceholderData: false }),
  useLiveAnnouncements: () => ({ data: [], isSuccess: true, isPlaceholderData: false }),
}));
vi.mock('../stores/useAuthStore', () => ({ useAuthStore: (select: (s: { user: object | null; initialized: boolean }) => unknown) => select({user: mocks.member ? {id:'user'} : null, initialized:true}) }));
vi.mock('../hooks/useTabVisibility', () => ({ useTabVisibility: () => true }));
vi.mock('../hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
vi.mock('../services/analytics', () => ({ trackEvent: mocks.events }));
vi.mock('../components/common/BrandLogo', () => ({ BrandLogo: () => <span>PM</span> }));
import { NotificationBell, SmartNotificationsProvider } from '../components/notifications/SmartNotifications';

function view(path = '/', suppressPopups = false) {
  return <MemoryRouter initialEntries={[path]}><SmartNotificationsProvider suppressPopups={suppressPopups}><NotificationBell/></SmartNotificationsProvider></MemoryRouter>;
}
function sampleJob() {
  return {id:'job1',slug:'acme-new-job',status:'active',role:'Intern',company:{name:'Acme',isActive:true},publishedAt:new Date(Date.now()-1000).toISOString(),applyUrl:'https://example.com/job',location:'Hyderabad',isFresherEligible:true};
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  mocks.member = false; mocks.jobs = []; mocks.settings.smartNotificationsEnabled = true;
  mocks.events.mockClear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-21T07:00:00Z'));
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('Notification UI', () => {
  it('shows a dismissible welcome after the delay; retains the snooze', async () => {
    render(view());
    expect(screen.queryByText('Welcome, Mama!')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(18_000); });
    expect(screen.getByText('Welcome, Mama!')).toBeTruthy();
    expect(screen.getByRole('link',{name:'Create free account'}).getAttribute('href')).toBe('/register');
    fireEvent.click(screen.getByRole('button',{name:'Maybe later'}));
    expect(localStorage.getItem('pm_notification_welcome_v1')).toBeTruthy();
    expect(mocks.events).toHaveBeenCalledWith('notification_view',expect.objectContaining({kind:'welcome'}));
    expect(mocks.events).toHaveBeenCalledWith('notification_dismiss',expect.objectContaining({kind:'welcome'}));
  });
  it('alerts signed-in members about a new job, records a click and does not show the same job again', async () => {
    mocks.member = true; mocks.jobs = [sampleJob()];
    const first = render(view());
    await act(async () => { vi.advanceTimersByTime(18_000); });
    expect(screen.getByText('Acme is hiring!')).toBeTruthy();
    fireEvent.click(screen.getByRole('link',{name:'View job & apply'}));
    expect(mocks.events).toHaveBeenCalledWith('notification_click',expect.objectContaining({kind:'job',surface:'popup'}));
    first.unmount();
    render(view());
    await act(async () => { vi.advanceTimersByTime(120_000); });
    expect(screen.queryByText('Acme is hiring!')).toBeNull();
  });
  it('opens a notification center with new job, marks all read, and saves preference', () => {
    mocks.member = true; mocks.jobs = [sampleJob()];
    render(view());
    fireEvent.click(screen.getByRole('button',{name:'Notifications, 1 unread'}));
    expect(screen.getByText('Acme is hiring!')).toBeTruthy();
    expect(screen.getByRole('link',{name:'View job & apply'}).getAttribute('href')).toBe('/careers/job/acme-new-job');
    fireEvent.click(screen.getByRole('button',{name:'Mark all read'}));
    expect(screen.getByRole('button',{name:'Notifications'})).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox',{name:'Show pop-up suggestions on this device'}));
    expect(localStorage.getItem('pm_notification_popup_pref_v1')).toBe('false');
  });
  it('suppresses welcome for signed-in members and during quiz attempts, intro and disabled settings', async () => {
    mocks.member = true;
    const first = render(view());
    await act(async () => { vi.advanceTimersByTime(20_000); });
    expect(screen.queryByText('Welcome, Mama!')).toBeNull();
    first.unmount(); mocks.member = false; sessionStorage.clear();
    const second = render(view('/quiz/attempt/test'));
    await act(async () => { vi.advanceTimersByTime(20_000); });
    expect(screen.queryByText('Welcome, Mama!')).toBeNull();
    second.unmount();
    const third = render(view('/', true));
    await act(async () => { vi.advanceTimersByTime(20_000); });
    expect(screen.queryByText('Welcome, Mama!')).toBeNull();
    third.unmount();
    mocks.settings.smartNotificationsEnabled = false;
    render(view());
    expect(screen.queryByRole('button',{name:'Notifications'})).toBeNull();
  });
});
