import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { usePageMeta } from '../hooks/usePageMeta';
import { BrandLogo } from '../components/common/BrandLogo';

interface VerifiedV3Certificate {
  certificateCode: string;
  title: string;
  recipientName: string;
  badgeTier?: 'bronze' | 'silver' | 'gold' | 'platinum';
  totalCoursePoints?: number;
  maxCoursePoints?: number;
  grandTestScore?: number;
  grandTestMax?: number;
  grandTestPercentage?: number;
  status: 'active' | 'revoked' | 'superseded' | 'valid';
  revokedReason: string | null;
  issuedAt: string;
  issuer: string;
}

export function CertificateVerifyPage() {
  const { certificateId } = useParams();
  const [cert, setCert] = useState<VerifiedV3Certificate | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  usePageMeta(`Verify Certificate ${certificateId ?? ''} — Python Mama`);

  useEffect(() => {
    if (!certificateId) return;
    apiRequest<VerifiedV3Certificate>(`/api/v3/certificates/verify/${certificateId}`)
      .then((data) => {
        setCert(data);
        QRCode.toDataURL(window.location.href, { width: 180, margin: 1 })
          .then(setQrUrl)
          .catch(() => {});
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Certificate not found')
      );
  }, [certificateId]);

  if (error) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-rose-400/30 bg-[#101C30] p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
        <h1 className="mt-3 font-display text-xl font-bold text-white">
          Verification Failed
        </h1>
        <p className="mt-1 text-sm text-rose-200">{error}</p>
      </div>
    );
  }

  if (!cert) {
    return (
      <div className="py-12 text-center text-sm text-slate-300">
        Verifying certificate authenticity...
      </div>
    );
  }

  const isRevoked = cert.status === 'revoked';
  const isSuperseded = cert.status === 'superseded';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div
        className={`rounded-3xl border p-6 sm:p-8 backdrop-blur-xl ${
          isRevoked
            ? 'border-rose-400/40 bg-rose-500/10'
            : isSuperseded
              ? 'border-amber-400/40 bg-amber-500/10'
              : 'border-emerald-400/40 bg-[#101C30]/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold uppercase ${
                  isRevoked
                    ? 'text-rose-300'
                    : isSuperseded
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {isRevoked
                  ? 'Certificate Revoked'
                  : isSuperseded
                    ? 'Superseded by Corrected Reissue'
                    : 'Verified Authentic Certificate'}
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                {cert.recipientName}
              </h1>
            </div>
          </div>

          {cert.badgeTier && (
            <img
              src={`/assets/certificates/badges/${cert.badgeTier}.png`}
              alt={`${cert.badgeTier} tier`}
              className="h-20 w-auto object-contain"
            />
          )}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5">
            <span className="text-slate-400">Credential</span>
            <strong className="mt-1 block text-sm text-white">{cert.title}</strong>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5">
            <span className="text-slate-400">Certificate ID</span>
            <strong className="mt-1 block font-mono text-sm text-[#38BDF8]">
              {cert.certificateCode}
            </strong>
          </div>
          {typeof cert.totalCoursePoints === 'number' && (
            <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5">
              <span className="text-slate-400">Course Learning Points</span>
              <strong className="mt-1 block text-sm text-[#FFD343]">
                {cert.totalCoursePoints} / {cert.maxCoursePoints ?? 1000}
              </strong>
            </div>
          )}
          {typeof cert.grandTestPercentage === 'number' && (
            <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5">
              <span className="text-slate-400">Grand Final Assessment</span>
              <strong className="mt-1 block text-sm text-emerald-300">
                {cert.grandTestScore}/{cert.grandTestMax} ({cert.grandTestPercentage}%)
              </strong>
            </div>
          )}
        </div>

        {isRevoked && cert.revokedReason && (
          <p className="mt-4 text-xs text-rose-200">
            Revocation reason: {cert.revokedReason}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4 text-xs text-slate-400">
          <div>
            <p>{cert.issuer}</p>
            <p>Issued on {new Date(cert.issuedAt).toLocaleDateString('en-IN')}</p>
          </div>
          {qrUrl && (
            <img
              src={qrUrl}
              alt="Certificate QR"
              className="h-20 w-20 rounded-xl border border-white/10 bg-white p-1"
            />
          )}
        </div>
      </div>
    </div>
  );
}
