import fs from 'node:fs/promises';
import path from 'node:path';
import { CURRICULUM_TOPICS } from '../data/store.js';
import {
  renderCertificatePdfBuffer,
  renderCertificatePngBuffer,
  renderTranscriptPdfBuffer,
} from '../services/certificateService.js';
import type { BadgeTier } from '../types/models.js';

const ROOT_DIR = process.cwd().endsWith('server')
  ? path.resolve(process.cwd(), '..')
  : process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'public', 'assets', 'certificates', 'previews');

const SAMPLES: Array<{
  filename: string;
  name: string;
  tier: BadgeTier;
  points: number;
  percentage: number;
  code: string;
}> = [
  {
    filename: 'preview-bronze.png',
    name: 'Aarav Sharma',
    tier: 'bronze',
    points: 685,
    percentage: 62.5,
    code: 'PM-2026-BRONZE01',
  },
  {
    filename: 'preview-silver.png',
    name: 'Priya Darshini Nair',
    tier: 'silver',
    points: 790,
    percentage: 75,
    code: 'PM-2026-SILVER01',
  },
  {
    filename: 'preview-gold.png',
    name: 'Kota Naveen Kumar',
    tier: 'gold',
    points: 884,
    percentage: 85,
    code: 'PM-2026-GOLD0001',
  },
  {
    filename: 'preview-platinum.png',
    name: 'Venkata Subrahmanya Sastry Challa-Reddy',
    tier: 'platinum',
    points: 968,
    percentage: 97.5,
    code: 'PM-2026-PLAT0001',
  },
  {
    filename: 'preview-unicode.png',
    name: 'José María Núñez-O’Connor',
    tier: 'gold',
    points: 912,
    percentage: 87.5,
    code: 'PM-2026-UNICO001',
  },
];

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const issuedAt = new Date().toISOString();

  for (const s of SAMPLES) {
    const png = await renderCertificatePngBuffer({
      certificateName: s.name,
      badgeTier: s.tier,
      totalCoursePoints: s.points,
      grandTestPercentage: s.percentage,
      issuedAt,
      certificateCode: s.code,
      verificationUrl: `https://pythonmama.in/certificate/verify/${s.code}`,
    });
    await fs.writeFile(path.join(OUT_DIR, s.filename), png);

    if (s.tier === 'platinum') {
      const pdf = await renderCertificatePdfBuffer(png, {
        title: `Python Mama Preview — ${s.name}`,
      });
      await fs.writeFile(path.join(OUT_DIR, 'preview-platinum.pdf'), pdf);

      const dailyScores = Array.from({ length: 100 }, (_, i) => ({
        day: i + 1,
        topic:
          CURRICULUM_TOPICS.find((t) => t.day === i + 1)?.title ??
          `Python Concept Module ${String(i + 1).padStart(2, '0')}`,
        score: i < 70 ? 10 : 9,
        maxScore: 10,
        lockedAt: issuedAt,
      }));
      const transcriptPdf = await renderTranscriptPdfBuffer({
        certificateName: s.name,
        certificateCode: s.code,
        badgeTier: s.tier,
        totalCoursePoints: s.points,
        maxCoursePoints: 1000,
        grandTestScore: 39,
        grandTestMax: 40,
        grandTestPercentage: s.percentage,
        issuedAt,
        verificationUrl: `https://pythonmama.in/certificate/verify/${s.code}`,
        transcript: {
          dailyScores,
          sectionScores: [
            { section: 'Basics', correct: 10, total: 10, percentage: 100 },
            { section: 'Core', correct: 10, total: 10, percentage: 100 },
            { section: 'Problem Solving', correct: 10, total: 10, percentage: 100 },
            { section: 'Coding', correct: 9, total: 10, percentage: 90 },
          ],
        },
      });
      await fs.writeFile(
        path.join(OUT_DIR, 'preview-transcript.pdf'),
        transcriptPdf
      );
    }
    console.log(`[preview] generated ${s.filename}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
