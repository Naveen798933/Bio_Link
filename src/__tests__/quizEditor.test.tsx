// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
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
