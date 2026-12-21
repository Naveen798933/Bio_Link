import { describe, expect, it } from 'vitest';
import { getAllNotes, getNoteByDay, getVisibleJobs, getJobBySlug, isOpenOpportunity } from '../services/contentService';
import { homepageSections } from '../data/navigation';
import { getSafeExternalUrl } from '../utils/validation';

describe('Python Mama Frontend Curriculum, Homepage & URL Safety', () => {
  it('exposes strictly Day 01 through Day 12 publicly in exact order', () => {
    const notes = getAllNotes();
    expect(notes.map((n) => n.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(notes.map((n) => n.title)).toEqual([
      'Introduction to Python',
      'Python Installation & VS Code Setup',
      'First Program: Hello World',
      'Variables',
      'Data Types',
      'Type Conversion',
      'Input & Output',
      'Comments & Indentation',
      'Arithmetic Operators',
      'Comparison Operators',
      'Logical Operators',
      'Assignment Operators',
    ]);
    expect(notes.every(n => n.status === 'published')).toBe(true);
    expect(getNoteByDay(13)).toBeUndefined();
    expect(notes.every((n) => n.pdfUrl === `/notes/PythonMama_Day${String(n.day).padStart(2, '0')}.pdf`)).toBe(true);
  });

  it('enables exactly 3 primary homepage cards: Notes, Quizzes, and Careers', () => {
    const enabled = homepageSections.filter((s) => s.enabled);
    expect(enabled.map((s) => s.title)).toEqual([
      'Python Notes',
      'Python Quizzes',
      'Jobs & Internships',
    ]);
  });

  it('excludes demo and closed vacancies from discovery while retaining old detail links', () => {
    const demo = getJobBySlug('amazon-software-development-engineer-demo')!;
    expect(demo.status).toBe('demo_preview');
    expect(isOpenOpportunity(demo)).toBe(false);
    expect(isOpenOpportunity({ ...demo, status: 'active', expiryDate: '2999-01-01' })).toBe(true);
    expect(isOpenOpportunity({ ...demo, status: 'active', expiryDate: '2000-01-01' })).toBe(false);
    expect(isOpenOpportunity({ ...demo, status: 'closed', expiryDate: null })).toBe(false);
    expect(getVisibleJobs(false).every(isOpenOpportunity)).toBe(true);
    expect(getVisibleJobs(true)).toContain(demo);
  });

  it('validates external URLs and blocks unsafe protocols', () => {
    expect(getSafeExternalUrl('https://www.instagram.com/_python_mama/')).toBe(
      'https://www.instagram.com/_python_mama/'
    );
    expect(getSafeExternalUrl('/notes/day-01/page-01.webp')).toBe(
      '/notes/day-01/page-01.webp'
    );
    expect(getSafeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeExternalUrl('//example.com')).toBeNull();
    expect(getSafeExternalUrl('/\\example.com')).toBeNull();
    expect(getSafeExternalUrl('https://user:pass@example.com')).toBeNull();
    expect(getSafeExternalUrl('https://t.me/group')).toBeNull();
    expect(getSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });
});
