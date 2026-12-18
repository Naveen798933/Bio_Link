// @vitest-environment jsdom
import { cleanup, render, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QuizAttemptPage } from '../pages/QuizAttemptPage';
import { ApiError, apiRequest } from '../services/apiClient';

vi.mock('../services/apiClient', () => ({
  apiRequest: vi.fn(),
  ApiError: class extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  },
}));
vi.mock('../components/mascot/PythonMascot', () => ({ PythonMascot: () => null }));
vi.mock('../components/coding/PythonCodeEditor', () => ({
  PythonCodeEditor: ({onChange}: {onChange: (s: string) => void}) =>
    <button onClick={() => onChange('print(1)')}>Edit code</button>,
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

async function start(expiresAt?: string) {
  vi.mocked(apiRequest).mockResolvedValueOnce({
    expiresAt, attemptId: 'abc', status: 'in_progress', title: 'Practice',
    questions: [{attemptQuestionId:'q', questionType:'write_program', questionText:'Print one', dayNumber:3}],
  });
  const view = render(<MemoryRouter initialEntries={['/quiz/abc']}><Routes>
    <Route path="/quiz/:attemptId" element={<QuizAttemptPage />} />
    <Route path="/quiz/result/abc" element={<div>Graded</div>} />
  </Routes></MemoryRouter>);
  await view.findByText('Edit code');
  return view;
}

it('submits the server snapshot after expiry and permits a grading retry', async () => {
  const view = await start();
  const api = vi.mocked(apiRequest);
  const expired = new ApiError(409, 'Quiz timer has expired');
  api.mockRejectedValueOnce(expired).mockRejectedValueOnce(expired)
    .mockRejectedValueOnce(new ApiError(503, 'Runner unavailable'))
    .mockRejectedValueOnce(expired).mockResolvedValueOnce({});
  fireEvent.click(view.getByText('Edit code'));
  await view.findByText(/Save failed/);
  fireEvent.click(view.getByText('Submit Quiz'));
  fireEvent.click(await view.findByText('Retry submission'));
  await view.findByText('Graded');
  expect(api.mock.calls.filter(([url]) => url.endsWith('/submit')).map(c => c[2])).toEqual([65000,65000]);
});

it('does not submit after an ordinary save failure', async () => {
  const view = await start();
  vi.mocked(apiRequest).mockRejectedValue(new ApiError(503, 'offline'));
  fireEvent.click(view.getByText('Edit code'));
  await view.findByText(/Save failed/);
  fireEvent.click(view.getByText('Submit Quiz'));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(3));
  expect(vi.mocked(apiRequest).mock.calls.some(([url]) => url.endsWith('/submit'))).toBe(false);
});

it('uses the deadline after returning from a suspended tab', async () => {
  const now = Date.now();
  const view = await start(new Date(now + 60000).toISOString());
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 61000);
  try {
    vi.mocked(apiRequest).mockResolvedValueOnce({});
    fireEvent(document, new Event('visibilitychange'));
    await view.findByText('Graded');
    expect(vi.mocked(apiRequest).mock.calls.filter(([url]) => url.endsWith('/submit'))).toHaveLength(1);
  } finally {
    clock.mockRestore();
  }
});
