import { operatorNotes, operatorQuestions } from '../data/questions/operators.js';
import { assignmentNote, assignmentQuestions } from '../data/questions/assignment.js';
import { lessonCases } from '../data/questions/lessonCases.js';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { foundationNotes, foundationQuestions } from '../data/questions/foundation.js';

// Stable IDs let an interrupted release resume without duplicate options or test cases.
function rowId(key: string) {
  const hex = createHash('sha256').update('python-mama:foundation-v1:' + key).digest('hex');
  return [hex.slice(0,8), hex.slice(8,12), '8'+hex.slice(13,16), 'a'+hex.slice(17,20), hex.slice(20,32)].join('-');
}

export async function seedFoundation(db: SupabaseClient) {
  // Normal Render wake-ups should not perform six sequential marker requests.
  // If any marker is absent, keep the original ordered, idempotent seed path.
  const markerKeys = [
    'python_foundation_01_09_v1', 'python_lesson_cases_01_09_v1',
    'python_operators_10_11_v1', 'python_operator_links_10_11_v1',
    'python_assignment_12_v1', 'python_lesson_cases_tenglish_v1',
  ];
  const { data: markers } = await db.from('site_settings').select('key,value')
    .in('key', markerKeys).throwOnError();
  if (markerKeys.every(key => markers?.some(row => row.key === key && row.value === true))) return;

  await seedLessons(db);
  await seedCases(db);
  await seedOperators(db);
  await seedOperatorLinks(db);
  await seedAssignment(db);
  const key = 'python_lesson_cases_tenglish_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  const originalFeedback: Record<string,string> = {
  "pm-foundation-v1-01-case1": "31\u0c28\u0c3f \u0c28\u0c3f\u0c2f\u0c2e\u0c02\u0c24\u0c4b \u0c2a\u0c4b\u0c32\u0c4d\u0c1a\u0c47 \u0c26\u0c36\u0c47 processing. \u0c2b\u0c32\u0c3f\u0c24\u0c02\u0c17\u0c3e \u0c15\u0c28\u0c3f\u0c2a\u0c3f\u0c02\u0c1a\u0c47\u0c26\u0c3f Hot.",
  "pm-foundation-v1-01-case2": "\u0c35\u0c47\u0c30\u0c4d\u0c35\u0c47\u0c30\u0c41 \u0c2a\u0c28\u0c41\u0c32\u0c41 \u0c1a\u0c47\u0c2f\u0c17\u0c32\u0c17\u0c21\u0c02 general-purpose. \u0c2f\u0c02\u0c24\u0c4d\u0c30\u0c02 \u0c32\u0c4b\u0c2a\u0c32\u0c3f \u0c35\u0c3f\u0c35\u0c30\u0c3e\u0c32\u0c41 \u0c26\u0c3e\u0c1a\u0c21\u0c02 high-level.",
  "pm-foundation-v1-01-case3": "\u0c2e\u0c41\u0c02\u0c26\u0c41 bytecode \u0c24\u0c2f\u0c3e\u0c30\u0c35\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f. \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24 \u0c0f \u0c38\u0c42\u0c1a\u0c28 \u0c0e\u0c28\u0c4d\u0c28\u0c3f\u0c38\u0c3e\u0c30\u0c4d\u0c32\u0c41 \u0c28\u0c21\u0c35\u0c3e\u0c32\u0c4b \u0c28\u0c3f\u0c30\u0c4d\u0c23\u0c2f\u0c3e\u0c32\u0c41, loops \u0c2a\u0c4d\u0c30\u0c2d\u0c3e\u0c35\u0c3f\u0c24\u0c02 \u0c1a\u0c47\u0c38\u0c4d\u0c24\u0c3e\u0c2f\u0c3f.",
  "pm-foundation-v1-02-case1": "\u0c2b\u0c48\u0c32\u0c4d \u0c24\u0c46\u0c30\u0c41\u0c1a\u0c41\u0c15\u0c4b\u0c35\u0c21\u0c02 editor \u0c2a\u0c28\u0c3f\u0c1a\u0c47\u0c38\u0c4d\u0c24\u0c4b\u0c02\u0c26\u0c28\u0c3f \u0c1a\u0c46\u0c2c\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f. Python \u0c09\u0c02\u0c26\u0c4b \u0c32\u0c47\u0c26\u0c4b terminal\u0c32\u0c4b \u0c1a\u0c42\u0c21\u0c3e\u0c32\u0c3f.",
  "pm-foundation-v1-02-case2": "PATH\u0c32\u0c4b \u0c35\u0c46\u0c24\u0c15\u0c3e\u0c32\u0c4d\u0c38\u0c3f\u0c28 folders \u0c09\u0c02\u0c1f\u0c3e\u0c2f\u0c3f. \u0c2a\u0c3e\u0c24 terminal\u0c32\u0c4b \u0c2a\u0c3e\u0c24 \u0c1c\u0c3e\u0c2c\u0c3f\u0c24\u0c3e \u0c09\u0c02\u0c21\u0c4a\u0c1a\u0c4d\u0c1a\u0c41. \u0c2e\u0c33\u0c4d\u0c32\u0c40 \u0c24\u0c46\u0c30\u0c3f\u0c1a\u0c3f \u0c2a\u0c30\u0c40\u0c15\u0c4d\u0c37\u0c3f\u0c02\u0c1a\u0c02\u0c21\u0c3f.",
  "pm-foundation-v1-02-case3": "\u0c30\u0c46\u0c02\u0c21\u0c41 versions \u0c09\u0c02\u0c21\u0c35\u0c1a\u0c4d\u0c1a\u0c41. VS Code\u0c32\u0c4b \u0c0e\u0c02\u0c1a\u0c41\u0c15\u0c41\u0c28\u0c4d\u0c28 interpreter \u0c2e\u0c3e\u0c30\u0c4d\u0c17\u0c3e\u0c28\u0c4d\u0c28\u0c3f \u0c38\u0c30\u0c3f\u0c1a\u0c42\u0c38\u0c3f \u0c15\u0c4a\u0c24\u0c4d\u0c24 terminal \u0c24\u0c46\u0c30\u0c35\u0c02\u0c21\u0c3f.",
  "pm-foundation-v1-03-case1": "\u0c2e\u0c4a\u0c26\u0c1f\u0c3f comma quotes \u0c32\u0c4b\u0c2a\u0c32 \u0c09\u0c02\u0c26\u0c3f. \u0c2c\u0c2f\u0c1f \u0c09\u0c28\u0c4d\u0c28 comma \u0c2e\u0c3e\u0c24\u0c4d\u0c30\u0c2e\u0c47 \u0c30\u0c46\u0c02\u0c21\u0c41 arguments\u0c28\u0c3f \u0c35\u0c47\u0c30\u0c41 \u0c1a\u0c47\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-03-case2": "quotes \u0c2e\u0c27\u0c4d\u0c2f \u0c09\u0c02\u0c1f\u0c47 \u0c05\u0c26\u0c3f \u0c05\u0c15\u0c4d\u0c37\u0c30\u0c3e\u0c32\u0c41\u0c17\u0c3e \u0c15\u0c28\u0c3f\u0c2a\u0c3f\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f. quotes \u0c24\u0c40\u0c38\u0c47\u0c38\u0c4d\u0c24\u0c47 \u0c15\u0c32\u0c3f\u0c2a\u0c3f 7 \u0c1a\u0c42\u0c2a\u0c3f\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-03-case3": "quotes \u0c32\u0c47\u0c15\u0c2a\u0c4b\u0c24\u0c47 Welcome \u0c05\u0c28\u0c47 \u0c2a\u0c47\u0c30\u0c41 \u0c15\u0c4b\u0c38\u0c02 \u0c35\u0c46\u0c24\u0c41\u0c15\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f. \u0c06 \u0c2a\u0c47\u0c30\u0c41 \u0c32\u0c47\u0c15\u0c2a\u0c4b\u0c24\u0c47 NameError. \u0c2a\u0c26\u0c02 \u0c15\u0c3e\u0c35\u0c3e\u0c32\u0c02\u0c1f\u0c47 quotes \u0c2a\u0c46\u0c1f\u0c4d\u0c1f\u0c3e\u0c32\u0c3f.",
  "pm-foundation-v1-04-case1": "B\u0c15\u0c3f \u0c05\u0c2a\u0c4d\u0c2a\u0c1f\u0c3f A \u0c35\u0c3f\u0c32\u0c41\u0c35 10 \u0c35\u0c1a\u0c4d\u0c1a\u0c3f\u0c02\u0c26\u0c3f. \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24 A \u0c2e\u0c3e\u0c30\u0c3f\u0c28\u0c3e B \u0c07\u0c2a\u0c4d\u0c2a\u0c1f\u0c3f\u0c15\u0c40 10\u0c28\u0c47 \u0c38\u0c42\u0c1a\u0c3f\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-04-case2": "\u0c05\u0c02\u0c15\u0c46 \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24 \u0c30\u0c3e\u0c35\u0c1a\u0c4d\u0c1a\u0c41. \u0c2a\u0c47\u0c30\u0c41\u0c32\u0c4b \u0c16\u0c3e\u0c33\u0c40 \u0c09\u0c02\u0c21\u0c15\u0c42\u0c21\u0c26\u0c41. class \u0c2a\u0c4d\u0c30\u0c24\u0c4d\u0c2f\u0c47\u0c15 \u0c2a\u0c26\u0c02.",
  "pm-foundation-v1-04-case3": "quotes \u0c2a\u0c46\u0c21\u0c3f\u0c24\u0c47 city \u0c05\u0c28\u0c47 \u0c2a\u0c26\u0c02 \u0c35\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f. \u0c24\u0c40\u0c38\u0c47\u0c38\u0c4d\u0c24\u0c47 \u0c06 \u0c2a\u0c47\u0c30\u0c41\u0c15\u0c41 \u0c07\u0c1a\u0c4d\u0c1a\u0c3f\u0c28 Pune \u0c35\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-05-case1": "\u0c17\u0c41\u0c30\u0c4d\u0c24\u0c3f\u0c02\u0c2a\u0c41 \u0c15\u0c4b\u0c38\u0c02 \u0c2e\u0c41\u0c02\u0c26\u0c41 \u0c38\u0c41\u0c28\u0c4d\u0c28\u0c3e\u0c32\u0c41 \u0c2e\u0c41\u0c16\u0c4d\u0c2f\u0c02. int\u0c17\u0c3e \u0c2e\u0c3e\u0c30\u0c4d\u0c1a\u0c3f\u0c24\u0c47 5 \u0c2e\u0c3e\u0c24\u0c4d\u0c30\u0c2e\u0c47 \u0c2e\u0c3f\u0c17\u0c41\u0c32\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-05-case2": "\u0c2e\u0c3e\u0c30\u0c4d\u0c15\u0c41 \u0c30\u0c3e\u0c15\u0c2a\u0c4b\u0c24\u0c47 None \u0c09\u0c02\u0c1a\u0c35\u0c1a\u0c4d\u0c1a\u0c41. 0 \u0c15\u0c42\u0c21\u0c3e \u0c28\u0c3f\u0c1c\u0c2e\u0c48\u0c28 \u0c2e\u0c3e\u0c30\u0c4d\u0c15\u0c47 \u0c15\u0c3e\u0c2c\u0c1f\u0c4d\u0c1f\u0c3f \u0c30\u0c46\u0c02\u0c21\u0c3f\u0c02\u0c1f\u0c3f\u0c28\u0c40 \u0c15\u0c32\u0c2a\u0c15\u0c42\u0c21\u0c26\u0c41.",
  "pm-foundation-v1-05-case3": "\u0c35\u0c3f\u0c26\u0c4d\u0c2f\u0c3e\u0c30\u0c4d\u0c25\u0c3f ID\u0c28\u0c3f key\u0c17\u0c3e \u0c07\u0c1a\u0c4d\u0c1a\u0c3f \u0c26\u0c3e\u0c28\u0c3f\u0c15\u0c3f \u0c38\u0c02\u0c2c\u0c02\u0c27\u0c3f\u0c02\u0c1a\u0c3f\u0c28 \u0c2e\u0c3e\u0c30\u0c4d\u0c15\u0c41\u0c28\u0c41 value\u0c17\u0c3e \u0c2a\u0c4a\u0c02\u0c26\u0c35\u0c1a\u0c4d\u0c1a\u0c41.",
  "pm-foundation-v1-06-case1": "\u0c2e\u0c4a\u0c26\u0c1f text \u0c15\u0c32\u0c41\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f. \u0c06 \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24 \u0c2e\u0c4a\u0c24\u0c4d\u0c24\u0c02 45 \u0c38\u0c02\u0c16\u0c4d\u0c2f\u0c17\u0c3e \u0c2e\u0c3e\u0c30\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-06-case2": "\u0c15\u0c4a\u0c24\u0c4d\u0c24 \u0c35\u0c3f\u0c32\u0c41\u0c35 n\u0c15\u0c3f \u0c07\u0c1a\u0c4d\u0c1a\u0c3e\u0c02. raw\u0c15\u0c3f \u0c15\u0c4a\u0c24\u0c4d\u0c24\u0c17\u0c3e \u0c0f\u0c2e\u0c40 \u0c07\u0c35\u0c4d\u0c35\u0c32\u0c47\u0c26\u0c41 \u0c15\u0c3e\u0c2c\u0c1f\u0c4d\u0c1f\u0c3f \u0c05\u0c26\u0c3f \u0c05\u0c32\u0c3e\u0c17\u0c47 \u0c09\u0c02\u0c1f\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-06-case3": "\u0c26\u0c36\u0c3e\u0c02\u0c36 \u0c2d\u0c3e\u0c17\u0c02 \u0c24\u0c40\u0c38\u0c47\u0c38\u0c4d\u0c24\u0c47 -2 \u0c2e\u0c3f\u0c17\u0c41\u0c32\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f. \u0c07\u0c26\u0c3f rounding \u0c15\u0c3e\u0c26\u0c41.",
  "pm-foundation-v1-07-case1": "\u0c2e\u0c27\u0c4d\u0c2f\u0c32\u0c4b \u0c17\u0c40\u0c24 \u0c15\u0c3e\u0c35\u0c3e\u0c32\u0c02\u0c1f\u0c47 sep. \u0c1a\u0c3f\u0c35\u0c30\u0c32\u0c4b \u0c2a\u0c46\u0c1f\u0c4d\u0c1f\u0c3e\u0c32\u0c02\u0c1f\u0c47 end.",
  "pm-foundation-v1-07-case2": "input \u0c07\u0c1a\u0c4d\u0c1a\u0c3f\u0c28 text\u0c32\u0c4b \u0c26\u0c36\u0c3e\u0c02\u0c36 \u0c2c\u0c3f\u0c02\u0c26\u0c41\u0c35\u0c41 \u0c09\u0c02\u0c26\u0c3f. float \u0c26\u0c3e\u0c28\u0c3f\u0c15\u0c3f \u0c38\u0c30\u0c3f\u0c2a\u0c4b\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-07-case3": "Enter \u0c35\u0c32\u0c4d\u0c32 \u0c35\u0c1a\u0c4d\u0c1a\u0c3f\u0c28 newline \u0c24\u0c40\u0c38\u0c47\u0c38\u0c4d\u0c24\u0c47 \u0c05\u0c15\u0c4d\u0c37\u0c30\u0c3e\u0c32\u0c41 \u0c2e\u0c3f\u0c17\u0c32\u0c35\u0c41. \u0c05\u0c02\u0c26\u0c41\u0c15\u0c47 \u0c16\u0c3e\u0c33\u0c40 string \u0c35\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-08-case1": "# quotes \u0c2e\u0c27\u0c4d\u0c2f \u0c09\u0c02\u0c26\u0c3f \u0c15\u0c3e\u0c2c\u0c1f\u0c4d\u0c1f\u0c3f \u0c05\u0c26\u0c3f text\u0c32\u0c4b \u0c2d\u0c3e\u0c17\u0c02.",
  "pm-foundation-v1-08-case2": "pass \u0c2a\u0c28\u0c3f \u0c1a\u0c47\u0c2f\u0c28\u0c3f \u0c1a\u0c46\u0c32\u0c4d\u0c32\u0c41\u0c2c\u0c3e\u0c1f\u0c41 \u0c05\u0c2f\u0c4d\u0c2f\u0c47 statement. comment \u0c2e\u0c3e\u0c24\u0c4d\u0c30\u0c2e\u0c47 \u0c38\u0c30\u0c3f\u0c2a\u0c4b\u0c26\u0c41.",
  "pm-foundation-v1-08-case3": "if \u0c2e\u0c4a\u0c26\u0c32\u0c48\u0c28 \u0c38\u0c4d\u0c25\u0c3e\u0c2f\u0c3f\u0c15\u0c3f \u0c24\u0c3f\u0c30\u0c3f\u0c17\u0c3f \u0c35\u0c38\u0c4d\u0c24\u0c47 block \u0c2c\u0c2f\u0c1f\u0c15\u0c41 \u0c35\u0c1a\u0c4d\u0c1a\u0c3e\u0c02. \u0c37\u0c30\u0c24\u0c41 \u0c24\u0c2a\u0c4d\u0c2a\u0c48\u0c28\u0c3e \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24\u0c3f print \u0c28\u0c21\u0c41\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.",
  "pm-foundation-v1-09-case1": "\u0c30\u0c46\u0c02\u0c21\u0c41 \u0c17\u0c02\u0c1f\u0c32\u0c41 120 \u0c28\u0c3f\u0c2e\u0c3f\u0c37\u0c3e\u0c32\u0c41. 137\u0c32\u0c4b \u0c05\u0c35\u0c3f \u0c24\u0c40\u0c38\u0c47\u0c38\u0c4d\u0c24\u0c47 17 \u0c2e\u0c3f\u0c17\u0c41\u0c32\u0c41\u0c24\u0c3e\u0c2f\u0c3f.",
  "pm-foundation-v1-09-case2": "-3.33 \u0c15\u0c02\u0c1f\u0c47 \u0c1a\u0c3f\u0c28\u0c4d\u0c28 \u0c35\u0c48\u0c2a\u0c41 \u0c26\u0c17\u0c4d\u0c17\u0c30\u0c3f \u0c2a\u0c42\u0c30\u0c4d\u0c23 \u0c38\u0c02\u0c16\u0c4d\u0c2f -4. \u0c05\u0c02\u0c26\u0c41\u0c15\u0c47 floor division \u0c2b\u0c32\u0c3f\u0c24\u0c02 -4.",
  "pm-foundation-v1-09-case3": "\u0c2e\u0c41\u0c02\u0c26\u0c41 2 + 3 \u0c1a\u0c47\u0c38\u0c4d\u0c24\u0c47 5. \u0c26\u0c3e\u0c28\u0c4d\u0c28\u0c3f \u0c05\u0c26\u0c47 \u0c38\u0c02\u0c16\u0c4d\u0c2f\u0c24\u0c4b \u0c17\u0c41\u0c23\u0c3f\u0c38\u0c4d\u0c24\u0c47 25."
};
  // Only correct the original Telugu-script feedback on the seeded questions.
  for (const q of lessonCases) {
    await db.from('question_explanations').update({explanation_tenglish:q.explanationTenglish})
      .eq('question_version_id',rowId(q.id + ':version'))
      .eq('explanation_tenglish', originalFeedback[q.id]).throwOnError();
  }
  await db.from('site_settings').upsert({key,value:true,updated_at:new Date().toISOString()},{onConflict:'key'}).throwOnError();
}

async function seedCases(db: SupabaseClient) {
  const key = 'python_lesson_cases_01_09_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  await publishQuestions(db, lessonCases);
  await db.from('site_settings').upsert({key,value:true,updated_at:new Date().toISOString()},{onConflict:'key'}).throwOnError();
}

async function seedLessons(db: SupabaseClient) {
  const key = 'python_foundation_01_09_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  const now = new Date().toISOString();
  const batch = { onConflict: 'id', ignoreDuplicates: true };
  const questions = foundationQuestions;
  await db.from('learning_topics').upsert([
    { id:'day-08', day_number:8, title:'Comments & Indentation', slug:'comments-indentation' },
    { id:'day-09', day_number:9, title:'Arithmetic Operators', slug:'arithmetic-operators' },
  ], batch).throwOnError();
  await publishQuestions(db, questions);
  // Preserve existing videos, assets, links and historical attempts.
  await db.from('notes').upsert(foundationNotes.map(n => ({
    ...n, lesson_explanation:n.summary, updated_at:now,
  })), {onConflict:'topic_id'}).throwOnError();
  await db.from('notes').update({status:'published',is_public:true,published_at:now})
    .in('topic_id',['day-08','day-09']).throwOnError();
  await db.from('learning_topics').update({is_published:true,updated_at:now})
    .in('id',['day-08','day-09']).throwOnError();
  await db.from('site_settings').upsert({key,value:true,updated_at:now},{onConflict:'key'}).throwOnError();
}

async function publishQuestions(db: SupabaseClient, questions: typeof foundationQuestions) {
  const batch = { onConflict: 'id', ignoreDuplicates: true };
  await db.from('questions').upsert(questions.map(q => ({
    id:rowId(q.id), external_key:q.id, topic_id:q.topicId, concept_id:q.conceptId,
    question_type:q.questionType, difficulty:q.difficulty, max_marks:q.maxMarks,
    estimated_seconds:q.estimatedSeconds, publication_status:'draft', current_version:1,
  })), batch).throwOnError();
  const version = (id: string) => rowId(id + ':version');
  await db.from('question_versions').upsert(questions.map(q => ({
    id:version(q.id), question_id:rowId(q.id), version_number:1, question_text:q.questionText,
    code_snippet:q.codeSnippet ?? null, related_note_day:q.dayNumber,
  })), batch).throwOnError();
  await db.from('question_options').upsert(questions.flatMap(q => (q.options ?? []).map((opt,i) => ({
    id:rowId(q.id+':option:'+i), question_version_id:version(q.id), option_key:opt.id,
    option_text:opt.text, sort_order:i,
  }))), batch).throwOnError();
  await db.from('question_answer_keys').upsert(questions.map(q => ({
    id:rowId(q.id+':key'), question_version_id:version(q.id),
    correct_option_ids:q.correctOptionIds ?? null, reference_solution:q.referenceSolution ?? null,
  })), batch).throwOnError();
  await db.from('question_explanations').upsert(questions.map(q => ({
    id:rowId(q.id+':review'), question_version_id:version(q.id), explanation_english:q.explanationEnglish,
    explanation_tenglish:q.explanationTenglish, example_code:q.exampleCode ?? null,
  })), batch).throwOnError();
  if (questions.some(q => q.sampleTestCases?.length || q.hiddenTestCases?.length)) await db.from('question_test_cases').upsert(questions.flatMap(q =>
    [...(q.sampleTestCases ?? []), ...(q.hiddenTestCases ?? [])].map((t,i) => ({
      id:rowId(q.id+':test:'+i), question_version_id:version(q.id), stdin_input:t.stdin,
      expected_output:t.expectedOutput, is_hidden:t.isHidden, marks_weight:t.marksWeight,
      normalize_whitespace:true,
    }))), batch).throwOnError();
  await db.from('questions').update({publication_status:'published'})
    .in('id',questions.map(q=>rowId(q.id))).eq('publication_status','draft').throwOnError();
}

async function seedOperators(db: SupabaseClient) {
  const key = 'python_operators_10_11_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  const now = new Date().toISOString();
  await db.from('learning_topics').upsert([
    { course_slug: 'python', id: 'day-10', day_number: 10, title: 'Comparison Operators', slug: 'comparison-operators' },
    { course_slug: 'python', id: 'day-11', day_number: 11, title: 'Logical Operators', slug: 'logical-operators' },
  ], { onConflict: 'id', ignoreDuplicates: true }).throwOnError();
  await publishQuestions(db, operatorQuestions);
  for (const note of operatorNotes) {
    await db.from('notes').upsert({
      ...note, status: 'published', is_public: true, published_at: now, updated_at: now,
    }, { onConflict: 'topic_id' }).throwOnError();
  }
  await db.from('learning_topics').update({is_published: true, updated_at: now})
    .in('id', ['day-10','day-11']).throwOnError();
  await db.from('site_settings').upsert({key, value: true, updated_at: now}, {onConflict:'key'}).throwOnError();
}

async function seedOperatorLinks(db: SupabaseClient) {
  const key = 'python_operator_links_10_11_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  const now = new Date().toISOString();
  for (const {topic_id, youtube_short_url, instagram_reel_url} of operatorNotes) {
    await db.from('notes').update({youtube_short_url, instagram_reel_url, updated_at: now})
      .eq('topic_id', topic_id).select('topic_id').single().throwOnError();
  }
  await db.from('site_settings').upsert({key, value: true, updated_at: now}, {onConflict:'key'}).throwOnError();
}

async function seedAssignment(db: SupabaseClient) {
  const key = 'python_assignment_12_v1';
  const { data } = await db.from('site_settings').select('value').eq('key', key).maybeSingle().throwOnError();
  if (data?.value === true) return;
  const now = new Date().toISOString();
  await db.from('learning_topics').upsert({
    course_slug: 'python', id: 'day-12', day_number: 12, title: 'Assignment Operators', slug: 'assignment-operators',
  }, { onConflict: 'id', ignoreDuplicates: true }).throwOnError();
  await publishQuestions(db, assignmentQuestions);
  await db.from('notes').upsert({
    ...assignmentNote, status: 'published', is_public: true, published_at: now, updated_at: now,
  }, { onConflict: 'topic_id' }).throwOnError();
  await db.from('learning_topics').update({is_published: true, updated_at: now})
    .eq('id', 'day-12').throwOnError();
  await db.from('site_settings').upsert({key, value: true, updated_at: now}, {onConflict: 'key'}).throwOnError();
}
