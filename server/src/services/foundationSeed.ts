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
  await seedLessons(db);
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
