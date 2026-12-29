import { describe, expect, it } from 'vitest';
import { getAllNotes, getNoteByDay, withBundledLessonContent, getVisibleJobs, getJobBySlug, isOpenOpportunity } from '../services/contentService';
import { homepageSections } from '../data/navigation';
import { getSafeExternalUrl } from '../utils/validation';

describe('Python Mama Frontend Curriculum, Homepage & URL Safety', () => {
  it('exposes strictly Day 01 through Day 20 publicly in exact order', () => {
    const notes = getAllNotes();
    expect(notes.map((n) => n.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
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
      'Membership & Identity Operators',
      'Strings',
      'String Indexing & Slicing',
      'String Methods',
      'String Formatting & F-Strings',
      'Boolean Values',
      'Python If Statement',
      'Python If-Else Statement',
    ]);
    expect(notes.every(n => n.status === 'published')).toBe(true);
    expect(getNoteByDay(21)).toBeUndefined();
    for (let day = 16; day <= 20; day++) {
      expect(getNoteByDay(day)?.codingExamples).toHaveLength(10);
      expect(getNoteByDay(day)?.interviewQa).toHaveLength(10);
    }
    expect(getNoteByDay(15)).toMatchObject({
      instagramReelUrl: 'https://www.instagram.com/reel/DhUKkgbIYnP/?jplx=cTdza2IxdXBodzd0',
      youtubeShortUrl: 'https://youtube.com/shorts/6E-1m7G-RHk?si=q-N5-wYRjNZhL4Qt',
      pdfUrl: '/notes/PythonMama_Day15.pdf',
      status: 'published',
    });
    expect(getNoteByDay(15)?.codingExamples).toHaveLength(10);
    const cms = withBundledLessonContent([{ ...getNoteByDay(3)!, codingExamples: [], interviewQa: [] }]);
    expect(cms[0].codingExamples?.length).toBe(getNoteByDay(3)?.codingExamples?.length);
    for (let day = 1; day <= 11; day++) {
      expect(getNoteByDay(day)?.codingExamples?.length).toBeGreaterThanOrEqual(6);
      expect(getNoteByDay(day)?.interviewQa?.length).toBeGreaterThanOrEqual(6);
    }
    expect(getNoteByDay(15)?.interviewQa).toHaveLength(10);
    expect(getNoteByDay(14)).toMatchObject({
      instagramReelUrl: 'https://www.instagram.com/reel/DhRta87IyRO/',
      youtubeShortUrl: 'https://youtube.com/shorts/inqh5Ya5PxQ',
      pdfUrl: '/notes/PythonMama_Day14.pdf',
      status: 'published',
    });
    expect(getNoteByDay(14)?.codingExamples).toHaveLength(10);
    expect(getNoteByDay(14)?.interviewQa).toHaveLength(10);
    expect(getNoteByDay(13)).toMatchObject({
      instagramReelUrl: "https://www.instagram.com/reel/DhO8TkmIRY_/?cnvx=MWNhbjY4eGNuZGVkdA==",
      youtubeShortUrl: "https://youtube.com/shorts/3bNiyvuwOaM?si=Aksml3wCDshFSurs",
      pdfUrl: '/notes/PythonMama_Day13.pdf',
      status: 'published',
    });
    expect(getNoteByDay(13)?.codingExamples).toHaveLength(10);
    expect(getNoteByDay(13)?.interviewQa).toHaveLength(8);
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
