export function inputLines(stdin: string) {
  if (!stdin) return [];
  return stdin.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
}

export function pythonError(message: string) {
  const location = message.match(/Line [0-9]+ · /)?.[0] ?? '';
  if (message.includes('EOFError:')) return location + 'Missing input. Add one line in Sample Stdin for each input() call.';
  const last = message.trim().split('\n').at(-1) || 'Python could not run this program.';
  if (last.includes('ValueError: invalid literal for int')) return location + 'Expected a whole number. Check the values and line breaks in Sample Stdin.';
  return last;
}
