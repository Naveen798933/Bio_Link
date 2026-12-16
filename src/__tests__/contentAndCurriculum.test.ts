import { describe, expect, it } from 'vitest';
import { getAllNotes, getNoteByDay } from '../services/contentService';
import { homepageSections } from '../data/navigation';
import { getSafeExternalUrl } from '../utils/validation';

describe('Python Mama Frontend Curriculum, Homepage & URL Safety', () => {
  it('exposes strictly Day 01 through Day 08 publicly in exact order', () => {
    const notes = getAllNotes();
    expect(notes.map((n) => n.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(notes.map((n) => n.title)).toEqual([
      'Introduction to Python',
      'Python Installation & VS Code Setup',
      'First Program: Hello World',
      'Variables',
      'Data Types',
      'Type Conversion',
      'Input & Output',
      'Comments & Indentation',
    ]);
    expect(notes.find((n) => n.day === 8)?.status).toBe('coming_soon');
    expect(getNoteByDay(9)).toBeUndefined();
    expect(notes.every((n) => n.pdfUrl === null)).toBe(true);
  });

  it('enables exactly 3 primary homepage cards: Notes, Quizzes, and Careers', () => {
    const enabled = homepageSections.filter((s) => s.enabled);
    expect(enabled.map((s) => s.title)).toEqual([
      'Python Notes',
      'Python Quizzes',
      'Jobs & Internships',
    ]);
  });

  it('validates external URLs and blocks unsafe protocols', () => {
    expect(getSafeExternalUrl('https://www.instagram.com/_python_mama/')).toBe(
      'https://www.instagram.com/_python_mama/'
    );
    expect(getSafeExternalUrl('/notes/day-01/page-01.webp')).toBe(
      '/notes/day-01/page-01.webp'
    );
    expect(getSafeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });
});
