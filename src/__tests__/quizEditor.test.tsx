// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { PythonCodeEditor } from '../components/coding/PythonCodeEditor';

vi.mock('../services/apiClient', () => ({ isBackendApiConfigured: () => true }));
vi.mock('@uiw/react-codemirror', () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('sends the displayed input and clears output when the question changes', async () => {
  const sent = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal('Worker', class {
    terminate = terminate;
    onmessage!: (event: unknown) => void;
    postMessage(data: { id: string, stdin: string }) {
      sent(data.stdin);
      this.onmessage({ data: { id: data.id, ok: true, stdout: '15', stderr: '', executionTimeMs: 1 } });
    }
  });
  const view = render(<PythonCodeEditor key="sum" initialStdin={'10\n5\n'} />);
  const input = view.getByLabelText('Sample Stdin') as HTMLTextAreaElement;
  expect(input.value).toBe('10\n5\n');
  fireEvent.change(input, { target: { value: '1\n2' } });
  fireEvent.click(view.getByText('Reset'));
  fireEvent.click(view.getByText('Run Code'));
  expect(sent).toHaveBeenCalledWith('10\n5\n');
  expect(await view.findByText('15')).toBeTruthy();
  view.rerender(<PythonCodeEditor key="print" />);
  expect(terminate).toHaveBeenCalled();
  expect(view.queryByText('15')).toBeNull();
  expect((view.getByLabelText('Sample Stdin') as HTMLTextAreaElement).value).toBe('');
});

it('runs the latest edited program and starts the execution timeout only after loading', async () => {
  vi.useFakeTimers();
  try {
    const send = vi.fn();
    const terminate = vi.fn();
    let reply!: (data: object) => void;
    vi.stubGlobal('Worker', class {
      terminate = terminate;
      onmessage!: (event: unknown) => void;
      postMessage(data: { id: string; code: string }) {
        send(data.code);
        reply = result => this.onmessage({ data: { id: data.id, ...result } });
      }
    });
    const view = render(<PythonCodeEditor value={'print("Hello")'} />);
    view.rerender(<PythonCodeEditor value="print(6 * 7)" />);
    fireEvent.click(view.getByText('Run Code'));
    expect(send).toHaveBeenLastCalledWith('print(6 * 7)');
    vi.advanceTimersByTime(12000);
    expect(terminate).not.toHaveBeenCalled();
    act(() => reply({ phase: 'running' }));
    act(() => vi.advanceTimersByTime(8001));
    expect(terminate).toHaveBeenCalledTimes(1);
    fireEvent.click(view.getByText('Run Code'));
    act(() => reply({ ok: true, stdout: '42', stderr: '', executionTimeMs: 1 }));
    expect(view.getByText('42')).toBeTruthy();
    view.rerender(<PythonCodeEditor value="print(8)" />);
    expect(view.queryByText('42')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('warms the opened playground once and reuses its worker for execution', () => {
  vi.useFakeTimers();
  try {
    const send = vi.fn();
    const terminate = vi.fn();
    let created = 0;
    vi.stubGlobal('Worker', class {
      terminate = terminate;
      onmessage!: (event: unknown) => void;
      constructor() { created++; }
      postMessage(data: { id: string; warmup?: boolean; code: string }) {
        send(data);
        this.onmessage({ data: data.warmup
          ? { id: data.id, phase: 'warmed' }
          : { id: data.id, ok: true, stdout: '42', stderr: '', executionTimeMs: 1 }
        });
      }
    });
    const view = render(<PythonCodeEditor playground value="print(6 * 7)" />);
    act(() => vi.advanceTimersByTime(751));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ warmup: true }));
    fireEvent.click(view.getByText('Run Code'));
    expect(created).toBe(1);
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ code: 'print(6 * 7)' }));
    expect(view.getByText('42')).toBeTruthy();
    view.unmount();
    expect(terminate).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
