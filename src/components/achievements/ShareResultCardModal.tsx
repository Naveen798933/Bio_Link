import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { siteConfig, resolveLogoSrc } from '../../data/siteConfig';
import { socialLinksConfig } from '../../services/contentService';
import { useLivePublicSettings } from '../../hooks/useLiveContent';
import { trackEvent } from '../../services/analytics';

interface ShareResultCardModalProps {
  open: boolean;
  onClose: () => void;
  quizTitle: string;
  displayName?: string;
  marksObtained: number;
  maxMarks: number;
  accuracy: number;
  correctCount: number;
  totalQuestions: number;
  isVerified: boolean;
  challengeUrl?: string;
}

export function ShareResultCardModal({
  open,
  onClose,
  quizTitle,
  displayName,
  marksObtained,
  maxMarks,
  accuracy,
  correctCount,
  totalQuestions,
  isVerified,
  challengeUrl,
}: ShareResultCardModalProps) {
  const { data: liveSettings } = useLivePublicSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1080;
    const h = 1920;
    canvas.width = w;
    canvas.height = h;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#080F20');
    grad.addColorStop(0.5, '#101C30');
    grad.addColorStop(1, '#080F20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ambient circles
    ctx.fillStyle = 'rgba(55, 118, 171, 0.25)';
    ctx.beginPath();
    ctx.arc(240, 320, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 211, 67, 0.16)';
    ctx.beginPath();
    ctx.arc(840, 1520, 300, 0, Math.PI * 2);
    ctx.fill();

    // Card frame
    ctx.strokeStyle = '#FFD343';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(80, 200, w - 160, h - 400, 80);
    ctx.stroke();

    // Header Text
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFD343';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('PYTHON MAMA', w / 2, 540);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(quizTitle.toUpperCase(), w / 2, 640);

    if (displayName) {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 40px sans-serif';
      ctx.fillText(displayName, w / 2, 720);
    }

    // Main Score
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 136px sans-serif';
    ctx.fillText(`${marksObtained}/${maxMarks}`, w / 2, 950);

    ctx.fillStyle = '#22C55E';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(
      `Accuracy: ${accuracy}% (${correctCount}/${totalQuestions} Correct)`,
      w / 2,
      1050
    );

    ctx.fillStyle = isVerified ? '#A78BFA' : '#94A3B8';
    ctx.font = '600 32px sans-serif';
    ctx.fillText(
      isVerified ? 'Server-Verified Achievement' : 'Guest Practice Result',
      w / 2,
      1140
    );

    ctx.fillStyle = '#FFD343';
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText('Can You Beat My Score?', w / 2, 1340);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 34px sans-serif';
    ctx.fillText(
      liveSettings?.instagramHandle || socialLinksConfig.instagram.handle,
      w / 2,
      1480
    );
    ctx.fillText(liveSettings?.websiteUrl || siteConfig.websiteUrl, w / 2, 1545);

    // Draw official logo at top center
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, 340, 110, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, w / 2 - 110, 230, 220, 220);
      ctx.restore();
    };
    img.src = resolveLogoSrc(liveSettings?.logoUrl);
  }, [
    open,
    quizTitle,
    displayName,
    marksObtained,
    maxMarks,
    accuracy,
    correctCount,
    totalQuestions,
    isVerified,
    liveSettings?.instagramHandle,
    liveSettings?.websiteUrl,
    liveSettings?.logoUrl,
  ]);

  if (!open) return null;

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    trackEvent('share_click', { location: 'result_card_download' });
    const link = document.createElement('a');
    link.download = `python-mama-result.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(challengeUrl || window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleNativeShare = async () => {
    trackEvent('share_click', { location: 'result_card_native' });
    if (navigator.share) {
      try {
        await navigator.share({
          title: `I scored ${marksObtained}/${maxMarks} on Python Mama!`,
          text: `Can you beat my score on ${quizTitle}?`,
          url: challengeUrl || window.location.href,
        });
        return;
      } catch {
        // Fallback
      }
    }
    await handleCopy();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-label="Share your quiz result"
    >
      <div className="relative w-full max-w-sm rounded-3xl border border-white/15 bg-[#101C30] p-5 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="font-display text-lg font-bold text-white">
          Share Your Result
        </h2>
        <p className="mt-1 text-xs text-slate-300">
          Instagram Story-ready portrait card (1080×1920).
        </p>

        <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#080F20]">
          <canvas ref={canvasRef} className="mx-auto h-64 w-auto" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center justify-center gap-1.5 rounded-full pm-btn-yellow py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="inline-flex items-center justify-center gap-1.5 rounded-full pm-btn-blue py-2 text-xs font-semibold text-white"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share Link
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Link Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Result / Challenge Link
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
