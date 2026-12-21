import { safeGetLocalStorage, safeSetLocalStorage } from './storage';

export type Challenge = {
  code: string;
  choices: string[];
  answer: number;
  hint: string;
  why: string;
};
function task(
  code: string,
  choices: string[],
  answer: number,
  hint: string,
  why: string,
): Challenge {
  return { code, choices, answer, hint, why };
}
export const drills: Record<number, { predict: Challenge; bug: Challenge }> = {
  3: {
    predict: task(
      'print("Hi", "Mama")',
      ['HiMama', 'Hi Mama', 'Hi, Mama'],
      1,
      'Look between the arguments.',
      'Comma rendu arguments ni separate chestundi. Default ga oka space vasthundi.',
    ),
    bug: task(
      'print("Hello)',
      ['Add a comma', 'Use Print', 'Close the double quote before )'],
      2,
      'Check where the string ends.',
      'Opening quote ki matching closing quote undaali. Correct line: print("Hello").',
    ),
  },
  4: {
    predict: task(
      'a = 4\nb = a\na = 8\nprint(b)',
      ['8', '4', '12'],
      1,
      'Which name was reassigned?',
      'b ki 4 assign ayyindi. Tarvatha a maatrame maarindi.',
    ),
    bug: task(
      'score = 8\nprint(Score)',
      ['Use print(score)', 'Use print("Score")', 'Remove the first line'],
      0,
      'Compare the capital letters.',
      'Python case-sensitive. Score, score veru perlu. Value kosam print(score) vaadali.',
    ),
  },
  5: {
    predict: task(
      'print(type("7"))',
      ["<class 'int'>", "<class 'float'>", "<class 'str'>"],
      2,
      'Check the quotes.',
      'Quotes lo digit unna adi string.',
    ),
    bug: task(
      'paid = true\nprint(paid)',
      ['Use "true"', 'Use True', 'Use TRUE'],
      1,
      'The result must be a Boolean.',
      'Python Boolean values True, False. First letter capital undaali.',
    ),
  },
  6: {
    predict: task(
      'print(int("2" + "3"))',
      ['23', '5', 'TypeError'],
      0,
      'Start inside the brackets.',
      'Mundu strings kalisi 23 avuthayi. Tarvatha int number ga maarustundi.',
    ),
    bug: task(
      'price = int("3.5")',
      ['Use int(3.5)', 'Use str(3.5)', 'Use float("3.5")'],
      2,
      'Keep the decimal as a number.',
      'Decimal text kosam float vaadali. int(3.5) lo fraction pothundi.',
    ),
  },
  7: {
    predict: task(
      'print("A", "B", sep="-")',
      ['A B', 'A-B', 'AB-'],
      1,
      'sep controls the gap.',
      'sep madhyalo vasthundi. end ayithe chivarlo vasthundi.',
    ),
    bug: task(
      'age = input()\nprint(age + 1)',
      [
        'Read age with int(input())',
        'Use age + "1"',
        'Remove the brackets from input()',
      ],
      0,
      'The user types a whole number. Add one year.',
      'input() text istundi. Age ki 1 add cheyyalante mundu int ga maarchali.',
    ),
  },
  8: {
    predict: task(
      'if False:\n    print("A")\nprint("B")',
      ['A', 'A then B', 'B'],
      2,
      'Which line is outside the block?',
      'False valla indented line skip avuthundi. B block bayata undi.',
    ),
    bug: task(
      'if True:\nprint("Ready")',
      ['Remove the colon', 'Indent print by four spaces', 'Comment out print'],
      1,
      'The body needs a deeper level.',
      'if lopala print raayadaniki naalugu spaces ivvandi.',
    ),
  },
  9: {
    predict: task(
      'print(17 // 5, 17 % 5)',
      ['3 2', '2 3', '3.4 2'],
      0,
      'Think of groups of five.',
      'Moodu groups ki 15 saripothayi. Migilina 2 remainder.',
    ),
    bug: task(
      'minutes = 75\nhours = minutes / 60\nprint(hours)',
      ['Use %', 'Use **', 'Use //'],
      2,
      'Only complete hours should appear.',
      '75 // 60 ante oka full hour. Migilina minutes kosam % vaadali.',
    ),
  },
  10: {
    predict: task(
      'print(40 > 40, 40 >= 40)',
      ['True True', 'False True', 'False False'],
      1,
      'Which operator allows equality?',
      'Rendu equal kabatti > False, >= True.',
    ),
    bug: task(
      'score = 40\nprint(score = 40)',
      ['Use score == 40', 'Use score != 40', 'Use "score = 40"'],
      0,
      'Test whether the score equals 40.',
      'Oka = assignment kosam. Equality check ki == vaadandi.',
    ),
  },
  11: {
    predict: task(
      'print(False or True and False)',
      ['True', 'None', 'False'],
      2,
      'Evaluate and before or.',
      'True and False ante False. False or False kuda False.',
    ),
    bug: task(
      'passed = True\nregular = False\nprint(passed or regular)',
      ['Use not regular', 'Use passed and regular', 'Use passed only'],
      1,
      'Both requirements must pass.',
      'Rendu conditions True ayithene allow cheyyalante and vaadandi.',
    ),
  },
  12: {
    predict: task(
      'x = 6\nx += 2\nx *= 3\nprint(x)',
      ['18', '24', '12'],
      1,
      'Use the updated value after each line.',
      '6 ki 2 add chesthe 8. Tarvatha 8 ni 3 tho multiply chesthe 24.',
    ),
    bug: task(
      'total = 10\ntotal =+ 5\nprint(total)',
      ['Use total += 5', 'Use total == 5', 'Use total -= 5'],
      0,
      'Increase the original total by five.',
      '=+ positive 5 assign chesthundi. += old value ki 5 add chesthundi.',
    ),
  },
};
type Entry = { runs: number; answers: Record<string, boolean> };
export type Activity = Record<string, Entry>;
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
export function daysBack(now: Date = new Date()) {
  return Array.from({ length: 28 }, (_, i) =>
    dateKey(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27 + i),
    ),
  );
}
const key = (user?: string) => 'pm_practice_v1_' + (user || 'guest');
export function activity(user?: string) {
  const data = safeGetLocalStorage<Activity>(key(user), {});
  const recent: Activity = {};
  for (const d of daysBack()) {
    const v = data?.[d];
    if (
      v &&
      Number.isInteger(v.runs) &&
      v.answers &&
      typeof v.answers === 'object'
    )
      recent[d] = v;
  }
  return recent;
}
export function record(
  user?: string,
  answer?: { id: string; correct: boolean },
) {
  const data = activity(user);
  const entry = (data[dateKey(new Date())] ??= { runs: 0, answers: {} });
  if (answer) entry.answers[answer.id] ??= answer.correct;
  else entry.runs++;
  safeSetLocalStorage(key(user), data);
  if (user) window.dispatchEvent(new Event('pm-practice'));
}

export function watchPractice(
  user: string,
  update?: (data: Activity | null) => void,
) {
  let current = 0;
  const refresh = () => {
    const ticket = ++current;
    void import('../services/practiceSync')
      .then((m) => m.syncPractice(user))
      .then((data) => {
        if (current === ticket) update?.(data);
      })
      .catch(() => {
        if (current === ticket) update?.(null);
      });
  };
  refresh();
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('pm-practice', refresh);
  return () => {
    current++;
    window.removeEventListener('online', refresh);
    window.removeEventListener('focus', refresh);
    window.removeEventListener('pm-practice', refresh);
  };
}
