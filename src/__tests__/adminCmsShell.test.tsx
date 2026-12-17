// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AdminShell } from '../../admin/src/components/layout/AdminShell';

const MOCK_ADMIN = {
  id: 'admin-1',
  email: 'admin@pythonmama.in',
  displayName: 'Python Mama Super Admin',
  roles: ['super_admin'],
};

describe('AdminShell — Mobile-First Navigation & Quick Create', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders mobile bottom nav (Home | Notes | + | Jobs | More), quick-create bottom sheet & unsaved badge', () => {
    const onSelectTab = vi.fn();
    const onQuickAction = vi.fn();
    const onLogout = vi.fn();
    const onDismissToast = vi.fn();

    render(
      <AdminShell
        activeTab="overview"
        onSelectTab={onSelectTab}
        onQuickAction={onQuickAction}
        authorizedUser={MOCK_ADMIN}
        onLogout={onLogout}
        isDirty={true}
        toast="Saved draft cleanly"
        onDismissToast={onDismissToast}
      >
        <div>CMS Content Area</div>
      </AdminShell>
    );

    expect(screen.getByText('Unsaved')).toBeTruthy();
    expect(screen.getByText('Saved draft cleanly')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notes' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Jobs' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Jobs' }));
    expect(onSelectTab).toHaveBeenCalledWith('careers');

    fireEvent.click(
      screen.getByRole('button', { name: /quick create content/i })
    );
    expect(screen.getByText('Quick Create & Manage')).toBeTruthy();
    fireEvent.click(screen.getByText('Add Job'));
    expect(onQuickAction).toHaveBeenCalledWith('add-job');
  });
});
