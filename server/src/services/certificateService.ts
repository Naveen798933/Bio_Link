import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { certificateRenderSemaphore } from './concurrencyGuard.js';
import type {
  BadgeTier,
  CertificateIssuanceType,
  CertificateOverlayConfig,
  CertificateTranscriptRecord,
  GrandTestSectionScore,
} from '../types/models.js';

function resolveWorkspaceRoot(): string {
  const cwd = process.cwd();
  if (cwd.endsWith(`${path.sep}server`) || cwd.endsWith('/server')) {
    return path.resolve(cwd, '..');
  }
  return cwd;
}

export function getDefaultCertificateOverlayConfig(): CertificateOverlayConfig {
  return {
    nameBox: {
      x: 768,
      y: 424,
      maxWidth: 820,
      baseFontSize: 56,
      minFontSize: 26,
      color: '#0F1D3A',
    },
    pointsValue: {
      x: 330,
      y: 722,
      fontSize: 34,
      color: '#0F1D3A',
      align: 'center',
    },
    scoreValue: {
      x: 1256,
      y: 722,
      fontSize: 34,
      color: '#0F1D3A',
      align: 'center',
    },
    badgeBox: {
      centerX: 768,
      centerY: 786,
      maxWidth: 266,
      maxHeight: 218,
    },
    dateValue: {
      x: 332,
      y: 904,
      fontSize: 23,
      color: '#0F1D3A',
      align: 'center',
    },
    certIdLabel: {
      x: 768,
      y: 964,
      fontSize: 12,
      color: '#334155',
      align: 'center',
    },
    qrBox: {
      x: 478,
      y: 824,
      size: 78,
    },
  };
}

export function calculateBadgeTier(
  marksObtained: number,
  maximumMarks = 40
): BadgeTier | null {
  if (maximumMarks <= 0 || marksObtained < 0) return null;
  const pct = (marksObtained / maximumMarks) * 100;
  if (pct < 60) return null;
  if (pct >= 90) return 'platinum';
  if (pct >= 80) return 'gold';
  if (pct >= 70) return 'silver';
  return 'bronze';
}

export function sanitizeCertificateName(raw: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, sanitized: '', error: 'Full name is required' };
  }
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  // Strip ASCII control characters cleanly
  let noControl = '';
  for (let i = 0; i < withoutTags.length; i++) {
    const code = withoutTags.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      noControl += withoutTags[i];
    }
  }
  const normalized = noControl.trim().replace(/\s+/g, ' ');

  if (normalized.length < 2 || normalized.length > 72) {
    return {
      valid: false,
      sanitized: normalized,
      error: 'Certificate name must be between 2 and 72 characters',
    };
  }
  const letterMatches = normalized.match(/\p{L}/gu) ?? [];
  if (letterMatches.length < 2) {
    return {
      valid: false,
      sanitized: normalized,
      error: 'Certificate name must contain at least 2 letter characters',
    };
  }
  // Reject script-like tokens or dangerous characters
  if (/[<>{}`$;\\]/.test(normalized)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Certificate name contains unsupported special symbols',
    };
  }
  return { valid: true, sanitized: normalized };
}

export function generateCertificateCode(year = new Date().getFullYear()): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PM-${year}-${token}`;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function computeFittedFontSize(
  text: string,
  maxWidth: number,
  baseFontSize: number,
  minFontSize: number
): number {
  let size = baseFontSize;
  // Average Latin/Unicode serif glyph width ~0.53 * fontSize; slightly wider for caps
  const uppercaseRatio =
    (text.match(/[A-Z]/g)?.length ?? 0) / Math.max(1, text.length);
  const widthFactor = 0.52 + uppercaseRatio * 0.1;

  while (size > minFontSize && text.length * size * widthFactor > maxWidth) {
    size -= 2;
  }
  return Math.max(minFontSize, size);
}

export function formatScoreNumberForOverlay(percentage: number): string {
  const rounded = Number(percentage.toFixed(1));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export async function renderCertificatePngBuffer(params: {
  certificateName: string;
  badgeTier: BadgeTier;
  totalCoursePoints: number;
  grandTestPercentage: number;
  issuedAt: string;
  certificateCode: string;
  verificationUrl: string;
  issuanceType?: CertificateIssuanceType;
  awardTitle?: string;
  assessmentApplicable?: boolean;
  overlayConfig?: CertificateOverlayConfig;
  templatePath?: string;
}): Promise<Buffer> {
  return certificateRenderSemaphore.run(async () => {
  const root = resolveWorkspaceRoot();
  const tplPath =
    params.templatePath ??
    path.join(root, 'assets', 'certificates', 'original-template.jpeg');
  const badgePath = path.join(
    root,
    'assets',
    'certificates',
    'badges',
    'transparent',
    `${params.badgeTier}.png`
  );

  const cfg = params.overlayConfig ?? getDefaultCertificateOverlayConfig();
  const tplMeta = await sharp(tplPath).metadata();
  const width = tplMeta.width ?? 1536;
  const height = tplMeta.height ?? 1024;

  // Prepare transparent badge scaled cleanly via contain fit inside badgeBox
  const resizedBadge = await sharp(badgePath)
    .resize({
      width: cfg.badgeBox.maxWidth,
      height: cfg.badgeBox.maxHeight,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const badgeMeta = await sharp(resizedBadge).metadata();
  const bWidth = badgeMeta.width ?? cfg.badgeBox.maxWidth;
  const bHeight = badgeMeta.height ?? cfg.badgeBox.maxHeight;
  const badgeLeft = Math.round(cfg.badgeBox.centerX - bWidth / 2);
  const badgeTop = Math.round(cfg.badgeBox.centerY - bHeight / 2);

  // Prepare crisp QR code for certificate verification
  const qrBuffer = await QRCode.toBuffer(params.verificationUrl, {
    width: cfg.qrBox.size,
    margin: 1,
    color: { dark: '#0F1D3A', light: '#FAF7F0' },
  });

  // Compute exact auto-fitting font size for the student's certificate name
  const nameFontSize = computeFittedFontSize(
    params.certificateName,
    cfg.nameBox.maxWidth,
    cfg.nameBox.baseFontSize,
    cfg.nameBox.minFontSize
  );

  const dateFormatted = new Date(params.issuedAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // Render strictly the numeric value into Total Points (/ 1000 is printed on template)
  // and Final Quiz Score (% is printed on template) -> zero duplication!
  // For admin special awards without an applicable assessment score, show N/A honestly.
  const isSpecialAward = params.issuanceType === 'admin_special_award';
  const showScoreNumber = params.assessmentApplicable !== false;
  const pointsNumericText = String(Math.round(params.totalCoursePoints));
  const scoreNumericText = showScoreNumber
    ? formatScoreNumberForOverlay(params.grandTestPercentage)
    : 'N/A';
  const idFooterText = isSpecialAward
    ? `Special Recognition Award  •  ID: ${params.certificateCode}  |  Verify at pythonmama.in`
    : `Certificate ID: ${params.certificateCode}  |  Verify at pythonmama.in`;

  const svgOverlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <text x="${cfg.nameBox.x}" y="${cfg.nameBox.y}"
      text-anchor="middle"
      font-family="Georgia, 'Times New Roman', serif"
      font-weight="700"
      font-style="italic"
      font-size="${nameFontSize}"
      fill="${cfg.nameBox.color}">${escapeXml(params.certificateName)}</text>

    <text x="${cfg.pointsValue.x}" y="${cfg.pointsValue.y}"
      text-anchor="${cfg.pointsValue.align === 'center' ? 'middle' : cfg.pointsValue.align === 'right' ? 'end' : 'start'}"
      font-family="Georgia, 'Times New Roman', serif"
      font-weight="700"
      font-size="${cfg.pointsValue.fontSize}"
      fill="${cfg.pointsValue.color}">${escapeXml(pointsNumericText)}</text>

    <text x="${cfg.scoreValue.x}" y="${cfg.scoreValue.y}"
      text-anchor="${cfg.scoreValue.align === 'center' ? 'middle' : cfg.scoreValue.align === 'right' ? 'end' : 'start'}"
      font-family="Georgia, 'Times New Roman', serif"
      font-weight="700"
      font-size="${cfg.scoreValue.fontSize}"
      fill="${cfg.scoreValue.color}">${escapeXml(scoreNumericText)}</text>

    <text x="${cfg.dateValue.x}" y="${cfg.dateValue.y}"
      text-anchor="${cfg.dateValue.align === 'center' ? 'middle' : cfg.dateValue.align === 'right' ? 'end' : 'start'}"
      font-family="Georgia, 'Times New Roman', serif"
      font-weight="600"
      font-size="${cfg.dateValue.fontSize}"
      fill="${cfg.dateValue.color}">${escapeXml(dateFormatted)}</text>

    <text x="${cfg.certIdLabel.x}" y="${cfg.certIdLabel.y}"
      text-anchor="middle"
      font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif"
      font-weight="600"
      font-size="${cfg.certIdLabel.fontSize}"
      letter-spacing="0.8"
      fill="${cfg.certIdLabel.color}">${escapeXml(idFooterText)}</text>
  </svg>`;

  return sharp(tplPath)
    .composite([
      {
        input: resizedBadge,
        left: badgeLeft,
        top: badgeTop,
      },
      {
        input: qrBuffer,
        left: cfg.qrBox.x,
        top: cfg.qrBox.y,
      },
      {
        input: Buffer.from(svgOverlay),
        left: 0,
        top: 0,
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
  });
}

export async function renderCertificatePdfBuffer(
  pngBuffer: Buffer,
  meta?: { title?: string; subject?: string }
): Promise<Buffer> {
  return certificateRenderSemaphore.run(
    () =>
      new Promise((resolve, reject) => {
    // 1536x1024 at 2x ratio -> 768x512 PDF points (landscape aspect preserved cleanly)
    const doc = new PDFDocument({
      size: [768, 512],
      margin: 0,
      info: {
        Title: meta?.title ?? 'Python Mama Official Certificate',
        Author: 'Python Mama',
        Subject: meta?.subject ?? '100 Days of Python Completion Certificate',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.image(pngBuffer, 0, 0, { width: 768, height: 512 });
    doc.end();
      })
  );
}

export async function renderTranscriptPdfBuffer(params: {
  certificateName: string;
  certificateCode: string;
  badgeTier: BadgeTier;
  totalCoursePoints: number;
  maxCoursePoints: number;
  grandTestScore: number;
  grandTestMax: number;
  grandTestPercentage: number;
  issuedAt: string;
  verificationUrl: string;
  issuanceType?: CertificateIssuanceType;
  awardTitle?: string;
  assessmentApplicable?: boolean;
  transcript: Pick<CertificateTranscriptRecord, 'dailyScores' | 'sectionScores'>;
}): Promise<Buffer> {
  return certificateRenderSemaphore.run(async () => {
  const qrBuffer = await QRCode.toBuffer(params.verificationUrl, {
    width: 110,
    margin: 1,
    color: { dark: '#080F20', light: '#FFFFFF' },
  });

  const root = resolveWorkspaceRoot();
  const logoPath = path.join(root, 'public', 'logo', 'python-mama-logo.jpg');
  let logoBuffer: Buffer | null = null;
  try {
    logoBuffer = await fs.readFile(logoPath);
  } catch {
    logoBuffer = null;
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      info: {
        Title: `Python Mama Transcript — ${params.certificateCode}`,
        Author: 'Python Mama',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawHeader = (pageTitle: string) => {
      doc.rect(0, 0, 595.28, 84).fill('#080F20');
      if (logoBuffer) {
        doc.image(logoBuffer, 36, 16, { width: 52, height: 52 });
      }
      doc
        .fillColor('#FFD343')
        .font('Helvetica-Bold')
        .fontSize(18)
        .text('PYTHON MAMA — OFFICIAL ACADEMIC TRANSCRIPT', logoBuffer ? 100 : 36, 22);
      doc
        .fillColor('#CBD5E1')
        .font('Helvetica')
        .fontSize(10)
        .text(pageTitle, logoBuffer ? 100 : 36, 48);
    };

    // Page 1: Summary + Grand Test Section Breakdown + Days 01-35
    const isSpecial = params.issuanceType === 'admin_special_award';
    drawHeader(
      isSpecial
        ? `${params.awardTitle || 'Admin Special Recognition Award'} — Official Record`
        : '100 Days of Python Course & Grand Final Assessment Record'
    );

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13).text('Candidate Record', 36, 102);
    doc.font('Helvetica').fontSize(10).fillColor('#1E293B');
    doc.text(`Certificate Holder: ${params.certificateName}`, 36, 122);
    doc.text(`Certificate ID: ${params.certificateCode}`, 36, 138);
    doc.text(
      `Classification: ${
        isSpecial
          ? `${params.awardTitle || 'Special Recognition Award'} (Admin Issued)`
          : '100 Days of Python Official Completion'
      }`,
      36,
      154
    );
    doc.text(`Badge Tier: ${params.badgeTier.toUpperCase()}`, 36, 170);
    doc.text(
      `Awarded Course Points: ${params.totalCoursePoints} / ${params.maxCoursePoints}`,
      36,
      186
    );
    doc.text(
      params.assessmentApplicable === false
        ? 'Assessment Score: N/A (Special Recognition Award — Grand Test Not Substituted)'
        : `Assessment Score: ${params.grandTestScore} / ${params.grandTestMax} (${formatScoreNumberForOverlay(params.grandTestPercentage)}%)`,
      36,
      202
    );
    doc.text(
      `Issued Date: ${new Date(params.issuedAt).toLocaleDateString('en-IN')}`,
      36,
      218
    );

    doc.image(qrBuffer, 470, 102, { width: 88, height: 88 });
    doc
      .fontSize(7.5)
      .fillColor('#475569')
      .text('Scan to Verify', 470, 194, { width: 88, align: 'center' });

    // Grand Test Sections
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(
        isSpecial
          ? 'Genuine Course Breakdown & Assessment Summary'
          : 'Grand Final Assessment Section Breakdown',
        36,
        240
      );

    let y = 260;
    params.transcript.sectionScores.forEach((sec: GrandTestSectionScore) => {
      doc.rect(36, y, 523, 22).fill('#F8FAFC');
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(sec.section, 46, y + 6);
      doc
        .font('Helvetica')
        .fillColor('#334155')
        .text(`${sec.correct} / ${sec.total} (${sec.percentage}%)`, 440, y + 6, {
          width: 110,
          align: 'right',
        });
      y += 24;
    });

    // Daily Scores Table (Paged cleanly)
    const daily = params.transcript.dailyScores;
    y += 14;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('Official Daily Quiz Scores (Day 01 – Day 100)', 36, y);
    y += 20;

    const renderTableRowHeader = (startY: number) => {
      doc.rect(36, startY, 523, 20).fill('#0F1D3A');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
      doc.text('Day', 44, startY + 6);
      doc.text('Topic', 95, startY + 6);
      doc.text('Score', 415, startY + 6);
      doc.text('Locked Date', 475, startY + 6);
      return startY + 22;
    };

    y = renderTableRowHeader(y);
    for (let i = 0; i < daily.length; i++) {
      if (y > 768) {
        doc.addPage();
        drawHeader(`Official Daily Quiz Scores (Continued) — ${params.certificateCode}`);
        y = renderTableRowHeader(102);
      }
      const row = daily[i];
      if (i % 2 === 0) {
        doc.rect(36, y, 523, 17).fill('#F8FAFC');
      }
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5);
      doc.text(`Day ${String(row.day).padStart(2, '0')}`, 44, y + 4);
      doc.text(row.topic.slice(0, 55), 95, y + 4, { width: 310 });
      doc.text(`${row.score} / ${row.maxScore}`, 415, y + 4);
      doc.text(
        row.lockedAt ? new Date(row.lockedAt).toLocaleDateString('en-IN') : 'Locked',
        475,
        y + 4
      );
      y += 17;
    }

    doc.end();
  });
  });
}
