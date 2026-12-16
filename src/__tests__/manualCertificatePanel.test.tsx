// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ManualCertificateIssuancePanel } from '../../admin/src/components/ManualCertificateIssuancePanel';

const mockAdminFetch = vi.fn();
const mockAdminFetchBlob = vi.fn();
const mockDownloadBlobSafely = vi.fn();

vi.mock('../../admin/src/lib/adminApi', () => ({
  adminFetch: (...args: unknown[]) => mockAdminFetch(...args),
  adminFetchBlob: (...args: unknown[]) => mockAdminFetchBlob(...args),
  downloadBlobSafely: (...args: unknown[]) => mockDownloadBlobSafely(...args),
}));

const sampleStudentLocked = {
  id: 'user-uuid-123',
  email: 'student@pythonmama.in',
  displayName: 'Arjun Reddy',
  certificateName: 'Arjun V. Reddy',
  certificateNameConfirmedAt: '2026-12-01T00:00:00Z',
  roles: ['student'],
  totalXp: 120,
  currentLevel: 2,
  genuineCompletedDays: 5,
  genuineOfficialPoints: 42,
  genuineGrandTestPassed: false,
  genuineLatestGrandScore: null,
  activeCertificate: null,
  overrideAudits: [],
};

const sampleStudentActive = {
  ...sampleStudentLocked,
  activeCertificate: {
    id: 'cert-id-1',
    certificateCode: 'PM-2026-TEST01',
    certificateNameSnapshot: 'Arjun V. Reddy',
    issuanceType: 'admin_special_award',
    awardTitle: 'Python Mama Special Achievement Award',
    badgeTier: 'platinum' as const,
    totalCoursePoints: 850,
    grandTestPercentage: 0,
    status: 'active',
    issuedAt: '2026-12-16T00:00:00Z',
  },
};

describe('ManualCertificateIssuancePanel — Mobile & Desktop Interactive Audit', () => {
  const originalConfirm = window.confirm;
  const originalPrompt = window.prompt;

  beforeEach(() => {
    vi.clearAllMocks();
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    window.URL.revokeObjectURL = vi.fn();
    // Simulate mobile/in-app browser environment where native blocking confirm/prompt fail if called
    window.confirm = vi.fn(() => {
      throw new Error('window.confirm must not be called');
    });
    window.prompt = vi.fn(() => {
      throw new Error('window.prompt must not be called');
    });
  });

  afterEach(() => {
    cleanup();
    window.confirm = originalConfirm;
    window.prompt = originalPrompt;
  });

  it('exercises Student Search, Select, Badge, Preview, Confirm Modal, Double-Tap Guard, Email Error Separation, Download & Revoke without native confirm/prompt', async () => {
    const onToast = vi.fn();
    let issuedState = false;

    mockAdminFetch.mockImplementation(async (path: string, opts?: RequestInit) => {
      if (path.startsWith('/api/admin/students/lookup')) {
        return {
          students: [
            issuedState ? sampleStudentActive : sampleStudentLocked,
            { ...sampleStudentLocked, id: 'user-uuid-456', displayName: 'Second Student', email: 'second@pythonmama.in' },
          ],
        };
      }
      if (path === '/api/admin/certificates/manual-issue') {
        expect(opts?.method).toBe('POST');
        issuedState = true;
        return {
          issuance: {
            certificateCode: 'PM-2026-TEST01',
            certificateNameSnapshot: 'Arjun V. Reddy',
            badgeTier: 'platinum',
            totalCoursePoints: 850,
          },
          emailDelivery: {
            status: 'failed',
            recipientEmail: 'student@pythonmama.in',
            error: 'Resend domain verification pending (sandbox limit)',
          },
        };
      }
      if (path === '/api/admin/certificates/PM-2026-TEST01/resend-email') {
        expect(opts?.method).toBe('POST');
        return {
          certificateCode: 'PM-2026-TEST01',
          duplicatePrevented: false,
          message: 'Resend API rejected testing recipient: verify domain at resend.com/domains.',
          outbox: {
            status: 'failed',
            lastError: 'You can only send testing emails to your own email address.',
            providerMessageId: null,
          },
        };
      }
      if (path === '/api/admin/certificates/PM-2026-TEST01/revoke') {
        issuedState = false;
        return { certificateCode: 'PM-2026-TEST01', status: 'revoked' };
      }
      throw new Error(`Unexpected adminFetch path: ${path}`);
    });

    mockAdminFetchBlob.mockResolvedValue(new Blob(['fake-binary'], { type: 'image/png' }));

    render(<ManualCertificateIssuancePanel onToast={onToast} />);

    // 1. Search Student & click Select Student explicitly
    fireEvent.change(screen.getByPlaceholderText(/Search UUID, email/i), {
      target: { value: 'arjun' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Search Student/i }));

    await waitFor(() => {
      expect(screen.getByText('Arjun Reddy')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Arjun Reddy/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Arjun Reddy').length).toBeGreaterThanOrEqual(2);
    });

    // 2. Select Badge (Platinum)
    fireEvent.click(screen.getByRole('button', { name: /^platinum$/i }));

    // 3. Preview Certificate
    fireEvent.click(screen.getByRole('button', { name: /Preview Certificate/i }));
    await waitFor(() => {
      expect(screen.getByAltText('Manual Certificate Live Preview')).toBeTruthy();
    });

    // 4. Inline validation error shows visibly near button when reason < 5 chars
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Issue Certificate/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Enter a private administrative reason \(minimum 5 characters\)/i)
      ).toBeTruthy();
    });

    // 5. Fill reason & open accessible In-App Confirmation Modal (never window.confirm)
    fireEvent.change(screen.getByPlaceholderText(/Reason for manual special achievement/i), {
      target: { value: 'Winner of Python Mama community challenge' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Issue Certificate/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Confirm Certificate Issuance/i)).toBeTruthy();
    });

    // 6. Double-tap Confirm & Issue Now -> only 1 POST issued + certificate succeeds while email error shows separately
    const confirmNowBtn = screen.getByRole('button', { name: /Confirm & Issue Now/i });
    fireEvent.click(confirmNowBtn);
    fireEvent.click(confirmNowBtn);

    await waitFor(() => {
      expect(screen.getByText(/Certificate Issued Successfully/i)).toBeTruthy();
      expect(screen.getByText(/Email \/ Storage Notice \(Certificate Preserved\)/i)).toBeTruthy();
      expect(screen.getByText(/Resend domain verification pending/i)).toBeTruthy();
    });

    const issueCalls = mockAdminFetch.mock.calls.filter(
      (c) => c[0] === '/api/admin/certificates/manual-issue'
    );
    expect(issueCalls).toHaveLength(1);

    // 7. Download PNG & PDF
    fireEvent.click(screen.getByRole('button', { name: /Download PNG/i }));
    await waitFor(() => {
      expect(mockDownloadBlobSafely).toHaveBeenCalledWith(
        expect.anything(),
        'PM-2026-TEST01.png'
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    await waitFor(() => {
      expect(mockDownloadBlobSafely).toHaveBeenCalledWith(
        expect.anything(),
        'PM-2026-TEST01.pdf'
      );
    });

    // 7b. Resend Certificate Email surfaces real provider error cleanly
    fireEvent.click(screen.getByRole('button', { name: /Resend Certificate Email/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/You can only send testing emails to your own email address/i)
      ).toBeTruthy();
    });

    // 8. Revoke via In-App Revoke Modal (never window.prompt)
    fireEvent.click(screen.getByRole('button', { name: /^Revoke$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Revoke PM-2026-TEST01/i)).toBeTruthy();
    });
    fireEvent.change(screen.getByPlaceholderText(/Enter reason for revoking/i), {
      target: { value: 'Testing revocation flow' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Revocation/i }));

    await waitFor(() => {
      expect(screen.getByText(/Locked \(No Active Certificate\)/i)).toBeTruthy();
    });
  });
});
