import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { Award, Download, ExternalLink, Share2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { PythonMascot } from '../mascot/PythonMascot';

interface CertificateRevealModalProps {
  open: boolean;
  onClose: () => void;
  certificateCode: string;
  certificateName: string;
  badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
  totalCoursePoints: number;
  grandTestPercentage: number;
  issuanceType?: 'course_completion' | 'admin_special_award';
  awardTitle?: string;
  assessmentApplicable?: boolean;
  onDownloadPng: () => void;
  onDownloadPdf: () => void;
  onDownloadTranscript: () => void;
}

export function CertificateRevealModal({
  open,
  onClose,
  certificateCode,
  certificateName,
  badgeTier,
  totalCoursePoints,
  grandTestPercentage,
  issuanceType = 'course_completion',
  awardTitle,
  assessmentApplicable = true,
  onDownloadPng,
  onDownloadPdf,
  onDownloadTranscript,
}: CertificateRevealModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    if (!reducedMotion) {
      confetti({ particleCount: 110, spread: 85, origin: { y: 0.55 } });
    }
    if (!containerRef.current || reducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.from('.pm-reveal-stage', {
        opacity: 0,
        scale: 0.9,
        y: 20,
        duration: 0.7,
        ease: 'power3.out',
      });
      gsap.from('.pm-reveal-badge', {
        scale: 0.3,
        rotate: -14,
        opacity: 0,
        delay: 0.25,
        duration: 0.7,
        ease: 'back.out(1.7)',
      });
      gsap.from('.pm-reveal-item', {
        opacity: 0,
        y: 12,
        stagger: 0.08,
        delay: 0.4,
        duration: 0.45,
      });
    }, containerRef);

    return () => ctx.revert();
  }, [open, reducedMotion]);

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040814]/90 p-4 backdrop-blur-xl"
    >
      <div className="pm-reveal-stage relative w-full max-w-2xl rounded-3xl border border-[#FFD343]/40 bg-gradient-to-b from-[#101C30] to-[#080F20] p-6 sm:p-8 text-center shadow-[0_0_80px_rgba(255,211,67,0.18)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reveal"
          className="absolute right-4 top-4 rounded-full border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center">
          <img
            src="/logo/python-mama-logo.jpg"
            alt="Python Mama"
            className="h-14 w-14 rounded-full border-2 border-[#FFD343] object-cover"
          />
          <img
            src={`/assets/certificates/badges/${badgeTier}.png`}
            alt={`${badgeTier} badge`}
            className="pm-reveal-badge mt-4 h-36 w-auto object-contain drop-shadow-[0_0_24px_rgba(255,211,67,0.45)]"
          />

          <span className="pm-reveal-item mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FFD343]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#FFD343]">
            <Award className="h-3.5 w-3.5" /> {badgeTier.toUpperCase()} TIER CERTIFIED
          </span>

          <h2 className="pm-reveal-item mt-3 font-display text-2xl sm:text-3xl font-bold text-white">
            Congratulations, {certificateName}!
          </h2>
          <p className="pm-reveal-item mt-1 text-xs sm:text-sm text-slate-300">
            {issuanceType === 'admin_special_award'
              ? `${awardTitle || 'Python Mama Special Achievement Award'} • ${totalCoursePoints} / 1000 Points${assessmentApplicable ? ` • ${grandTestPercentage}%` : ''}`
              : `Official 100 Days of Python Graduate • ${totalCoursePoints} / 1000 Points • ${grandTestPercentage}% Grand Score`}
          </p>

          <div className="pm-reveal-item mt-3">
            <PythonMascot state="certificate_earned" compact />
          </div>

          <div className="pm-reveal-item mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" /> Certificate PDF
            </button>
            <button
              type="button"
              onClick={onDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-4 py-2 text-xs font-bold text-white"
            >
              <Download className="h-3.5 w-3.5" /> Certificate PNG
            </button>
            <button
              type="button"
              onClick={onDownloadTranscript}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" /> Official Record PDF
            </button>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/certificate/verify/${certificateCode}`;
                if (navigator.share) {
                  navigator.share({
                    title: `${certificateName} — Python Mama Certificate`,
                    url,
                  }).catch(() => {});
                } else {
                  navigator.clipboard?.writeText(url).catch(() => {});
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD343]/40 bg-[#FFD343]/10 px-4 py-2 text-xs font-semibold text-[#FFD343]"
            >
              <Share2 className="h-3.5 w-3.5" /> Share Award
            </button>
            <Link
              to={`/certificate/verify/${certificateCode}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8]"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Public Verify Page
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
