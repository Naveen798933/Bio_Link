// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { TracePanel } from '../components/coding/TracePanel';
import { sharedSource } from '../utils/playground';
afterEach(cleanup);
it('decodes only bounded playground fragments', () => {
  const code = 'print("a + b # hi")\n';
  expect(sharedSource('#python=' + encodeURIComponent(code))).toBe(code);
  expect(sharedSource('#python=%xx')).toBeNull();
  expect(sharedSource('#python=' + 'x'.repeat(16000))).toBeNull();
  expect(sharedSource('#playground')).toBeNull();
});
it('replays values and output without running the code again', () => {
  const view = render(
    <TracePanel
      code={'a = 10\nprint(a)'}
      trace={{
        truncated: false,
        steps: [
          {
            line: 1,
            values: [['a', '10']],
            output: '',
            scope: 'main',
            error: '',
          },
          {
            line: 2,
            values: [['a', '10']],
            output: '10\n',
            scope: 'main',
            error: '',
          },
        ],
      }}
    />,
  );
  expect(view.getByText(/ki assign chestundi/)).toBeTruthy();
  fireEvent.click(view.getByText('Next'));
  expect(view.getByText(/Step 2 \/ 2/)).toBeTruthy();
  fireEvent.click(view.getByText('English'));
  expect(view.getByText(/added to the output/)).toBeTruthy();
  fireEvent.click(view.getByText('Restart'));
  expect(view.getByText(/Step 1 \/ 2/)).toBeTruthy();
});
