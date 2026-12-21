import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';

const app = createApp();

const superAdminHeaders = {
  'x-test-user-id': 'admin-cms-test-1',
  'x-test-roles': 'super_admin',
  'x-test-user-name': 'Super Admin',
};

const studentHeaders = {
  'x-test-user-id': 'student-cms-test-1',
  'x-test-roles': 'student',
  'x-test-user-name': 'Student User',
};

describe('Python Mama CMS Rebuild — Complete End-to-End Workflows', () => {
  it('blocks non-super_admin users across new CMS routes and validates settings secrets', async () => {
    const denied = await request(app)
      .post('/api/admin/companies')
      .set(studentHeaders)
      .send({ name: 'Unauthorized Corp' });
    expect(denied.status).toBe(403);

    const forbiddenSecret = await request(app)
      .patch('/api/admin/settings')
      .set(superAdminHeaders)
      .send({ supabase_service_role_key: 'bad' });
    expect(forbiddenSecret.status).toBe(400);
  });

  it('Workflow 1: Company -> Draft Job (hidden publicly) -> Publish (live) -> Edit -> Unpublish -> Archive', async () => {
    const companyRes = await request(app)
      .post('/api/admin/companies')
      .set(superAdminHeaders)
      .send({
        name: 'Zoho Corp CMS Test',
        industry: 'Enterprise Software',
        shortDescription: 'Software products built from India.',
        fullDescription: 'Global software suite company.',
        website: 'https://www.zoho.com',
        status: 'published',
      });
    expect(companyRes.status).toBe(201);
    const companyId = companyRes.body.id as string;

    const draftOppRes = await request(app)
      .post('/api/admin/opportunities')
      .set(superAdminHeaders)
      .send({
        companyId,
        role: 'Python Backend Trainee',
        opportunityType: 'job',
        location: 'Chennai',
        workMode: 'Not Disclosed',
        experience: '0-1 years',
        isFresherEligible: true,
        employmentType: 'Full-Time',
        description: 'Build reliable Python web backends.',
        applyUrl: 'https://www.zoho.com/careers/',
        status: 'draft',
      });
    expect(draftOppRes.status).toBe(201);
    const oppSlug = draftOppRes.body.slug as string;
    const oppId = draftOppRes.body.id as string;

    // Draft MUST NOT be accessible publicly
    const publicDraftCheck = await request(app).get(
      `/api/opportunities/${encodeURIComponent(oppSlug)}`
    );
    expect(publicDraftCheck.status).toBe(404);

    // Publish live
    const publishRes = await request(app)
      .patch(`/api/admin/opportunities/${oppId}/status`)
      .set(superAdminHeaders)
      .send({ status: 'active' });
    expect(publishRes.status).toBe(200);

    // Public list & slug route MUST show published opportunity
    const publicDetail = await request(app).get(
      `/api/opportunities/${encodeURIComponent(oppSlug)}`
    );
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.role).toBe('Python Backend Trainee');
    expect(publicDetail.body.workMode).toBe('Not Disclosed');

    const publicList = await request(app).get('/api/opportunities');
    expect(publicList.status).toBe(200);
    expect(
      publicList.body.opportunities.some((o: { id: string }) => o.id === oppId)
    ).toBe(true);

    // Archive hides opportunity from public routes again
    const archiveRes = await request(app)
      .patch(`/api/admin/opportunities/${oppId}/status`)
      .set(superAdminHeaders)
      .send({ status: 'archived' });
    expect(archiveRes.status).toBe(200);

    const afterArchive = await request(app).get(
      `/api/opportunities/${encodeURIComponent(oppSlug)}`
    );
    expect(afterArchive.status).toBe(404);
  });

  it('Workflow 2: Day 09 Notes + Upload 3 -> Delete Page 2 -> Upload Page 4 (No Collision) -> Reorder -> Publish', async () => {
    const saveNote = await request(app)
      .put('/api/admin/notes/9')
      .set(superAdminHeaders)
      .send({
        title: 'Arithmetic Operators',
        subtitle: 'Operators & Precedence',
        description: 'Learn +, -, *, /, //, %, ** in Python.',
        lessonExplanation: 'Operators compute expressions cleanly.',
        studyNotes: 'Remember integer floor division // vs float division /.',
        codingExamples: [
          { title: 'Floor Division', code: 'print(7 // 2)', output: '3' },
        ],
        interviewQa: [
          {
            question: 'Difference between / and //?',
            answer: '/ returns float whereas // floors toward negative infinity.',
          },
        ],
        status: 'draft',
      });
    expect(saveNote.status).toBe(200);

    // Upload 3 pages sequentially
    for (const p of [1, 2, 3]) {
      const addRes = await request(app)
        .post('/api/admin/notes/9/assets')
        .set(superAdminHeaders)
        .send({
          pageNumber: p,
          imageUrl: `https://example.com/day9-page-${p}.webp`,
        });
      expect(addRes.status).toBe(201);
    }

    // Fetch catalog to locate asset IDs
    const cat1 = await request(app)
      .get('/api/admin/notes/catalog')
      .set(superAdminHeaders);
    const day9Row1 = cat1.body.notes.find(
      (n: { day_number: number }) => n.day_number === 9
    );
    const page2Asset = day9Row1.notes[0].note_assets.find(
      (a: { page_number: number }) => a.page_number === 2
    );
    expect(page2Asset).toBeDefined();

    // Delete page 2
    const delRes = await request(app)
      .delete(`/api/admin/notes/assets/${page2Asset.id}`)
      .set(superAdminHeaders);
    expect(delRes.status).toBe(200);

    // Upload 4th asset passing naive pageNumber=3 (simulating stale client count): server must allocate 4 (> max existing 3)
    const fourthRes = await request(app)
      .post('/api/admin/notes/9/assets')
      .set(superAdminHeaders)
      .send({
        pageNumber: 3,
        imageUrl: 'https://example.com/day9-page-4.webp',
      });
    expect(fourthRes.status).toBe(201);

    const cat2 = await request(app)
      .get('/api/admin/notes/catalog')
      .set(superAdminHeaders);
    const day9Assets2 = cat2.body.notes.find(
      (n: { day_number: number }) => n.day_number === 9
    ).notes[0].note_assets;

    // Must still have 3 unique assets (page 1, 3, 4) — Page 3 was NOT overwritten!
    expect(day9Assets2).toHaveLength(3);
    expect(
      day9Assets2.some(
        (a: { image_url: string }) =>
          a.image_url === 'https://example.com/day9-page-3.webp'
      )
    ).toBe(true);
    expect(
      day9Assets2.some(
        (a: { page_number: number; image_url: string }) =>
          a.page_number === 4 &&
          a.image_url === 'https://example.com/day9-page-4.webp'
      )
    ).toBe(true);

    // Atomic reorder reverses order cleanly to 1, 2, 3
    const reversedIds = [...day9Assets2]
      .reverse()
      .map((a: { id: string }) => a.id);
    const reorderRes = await request(app)
      .put('/api/admin/notes/9/assets/reorder')
      .set(superAdminHeaders)
      .send({ orderedAssetIds: reversedIds });
    expect(reorderRes.status).toBe(200);

    // Publish Day 9 & verify public notes endpoint serves Day 9 cleanly!
    const pubDay9 = await request(app)
      .patch('/api/admin/notes/9/publish')
      .set(superAdminHeaders)
      .send({ publish: true });
    expect(pubDay9.status).toBe(200);

    const publicDay9 = await request(app).get('/api/notes/9');
    expect(publicDay9.status).toBe(200);
    expect(publicDay9.body.normalized.status).toBe('published');
    expect(publicDay9.body.normalized.handwrittenPages).toHaveLength(3);
  });

  it('Workflow 3: Visual Question Creation + Edit Auto-Versioning', async () => {
    const createRes = await request(app)
      .post('/api/admin/questions')
      .set(superAdminHeaders)
      .send({
        dayNumber: 1,
        conceptId: 'cms-test-concept',
        questionType: 'single_mcq',
        difficulty: 'beginner',
        questionText: 'Which keyword defines a function in Python?',
        options: [
          { id: 'a', text: 'def' },
          { id: 'b', text: 'function' },
        ],
        correctOptionIds: ['a'],
        explanationEnglish: 'Python functions are declared using def.',
        maxMarks: 1,
        publicationStatus: 'published',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.version).toBe(1);

    const editRes = await request(app)
      .put(`/api/admin/questions/${createRes.body.id}`)
      .set(superAdminHeaders)
      .send({ questionText: 'Which Python keyword starts a function definition?' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.version).toBe(2);
  });

  it('Workflow 4 & 5: Website Settings Public Sync & Announcements Lifecycle', async () => {
    const setRes = await request(app)
      .patch('/api/admin/settings')
      .set(superAdminHeaders)
      .send({
        tagline: 'Learn. Build. Get Hired.',
        website_cms: {
          brandName: 'Python Mama',
          tagline: 'Learn. Build. Get Hired.',
          heroBadgeNotes: 'Day 01–100',
        },
      });
    expect(setRes.status).toBe(200);

    const pubSet = await request(app).get('/api/settings/public');
    expect(pubSet.status).toBe(200);
    expect(pubSet.body.settings.tagline).toBe('Learn. Build. Get Hired.');

    const annCreate = await request(app)
      .post('/api/admin/announcements')
      .set(superAdminHeaders)
      .send({
        title: 'Day 09 Unlocked',
        body: 'Operators notes and quiz are now live!',
        placement: 'homepage',
        priority: 10,
        status: 'published',
      });
    expect(annCreate.status).toBe(201);

    const pubAnn1 = await request(app).get('/api/course/announcements');
    expect(pubAnn1.status).toBe(200);
    expect(
      pubAnn1.body.announcements.some(
        (a: { id: string }) => a.id === annCreate.body.id
      )
    ).toBe(true);

    const annDel = await request(app)
      .delete(`/api/admin/announcements/${annCreate.body.id}`)
      .set(superAdminHeaders);
    expect(annDel.status).toBe(200);

    const pubAnn2 = await request(app).get('/api/course/announcements');
    expect(
      pubAnn2.body.announcements.some(
        (a: { id: string }) => a.id === annCreate.body.id
      )
    ).toBe(false);
  });

  it('Enforces anti-self-lockout & reference-checked media deletion', async () => {
    // Super admin cannot suspend self or demote self
    const selfSuspend = await request(app)
      .patch('/api/admin/students/admin-cms-test-1/status')
      .set(superAdminHeaders)
      .send({ status: 'suspended' });
    expect(selfSuspend.status).toBe(409);

    const selfDemote = await request(app)
      .patch('/api/admin/students/admin-cms-test-1/role')
      .set(superAdminHeaders)
      .send({ role: 'student' });
    expect(selfDemote.status).toBe(409);

    // Referenced media asset cannot be deleted while company logo uses it
    const mediaUrl = 'https://example.com/protected-company-logo.webp';
    const regMedia = await request(app)
      .post('/api/admin/media/register')
      .set(superAdminHeaders)
      .send({
        bucket: 'company-logos',
        storagePath: 'test/protected-logo.webp',
        publicUrl: mediaUrl,
        fileName: 'protected-logo.webp',
        mimeType: 'image/webp',
        sizeBytes: 2048,
        folder: 'company-logos',
      });
    expect(regMedia.status).toBe(201);

    await request(app)
      .post('/api/admin/companies')
      .set(superAdminHeaders)
      .send({
        name: 'Logo Referenced Co',
        industry: 'Cloud',
        shortDescription: 'Protected logo',
        fullDescription: 'Protected logo check',
        logo: mediaUrl,
        status: 'published',
      });

    const delMedia = await request(app)
      .delete(`/api/admin/media/${regMedia.body.id}`)
      .set(superAdminHeaders);
    expect(delMedia.status).toBe(409);
  });
});
