import { useCallback, useEffect, useState } from 'react';
import { Eye, Save } from 'lucide-react';
import { adminFetch, adminFetchBlob } from '../lib/adminApi';
import { ManualCertificateIssuancePanel } from './ManualCertificateIssuancePanel';

interface OverlayConfig {
  nameBox: {
    x: number;
    y: number;
    maxWidth: number;
    baseFontSize: number;
    minFontSize: number;
    color: string;
  };
  pointsValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  scoreValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  badgeBox: { centerX: number; centerY: number; maxWidth: number; maxHeight: number };
  dateValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  certIdLabel: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  qrBox: { x: number; y: number; size: number };
}

export function CertificateStudioSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [studioMode, setStudioMode] = useState<'calibration' | 'manual'>('manual');
  const [overlay, setOverlay] = useState<OverlayConfig | null>(null);
  const [version, setVersion] = useState(1);
  const [testName, setTestName] = useState('Kota Naveen Kumar');
  const [testTier, setTestTier] = useState<'bronze' | 'silver' | 'gold' | 'platinum'>('gold');
  const [testPoints, setTestPoints] = useState(884);
  const [testPct, setTestPct] = useState(85);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const generatePreview = useCallback(
    async (
      cfg: OverlayConfig,
      overrides?: {
        certificateName?: string;
        badgeTier?: 'bronze' | 'silver' | 'gold' | 'platinum';
        totalCoursePoints?: number;
        grandTestPercentage?: number;
      }
    ) => {
      setLoadingPreview(true);
      try {
        const blob = await adminFetchBlob('/api/admin/certificates/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            certificateName: overrides?.certificateName ?? testName,
            badgeTier: overrides?.badgeTier ?? testTier,
            totalCoursePoints: overrides?.totalCoursePoints ?? testPoints,
            grandTestPercentage: overrides?.grandTestPercentage ?? testPct,
            overlayConfig: cfg,
          }),
        });
        const url = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch (e) {
        onToast(e instanceof Error ? e.message : 'Preview failed');
      } finally {
        setLoadingPreview(false);
      }
    },
    [onToast, testName, testTier, testPoints, testPct]
  );

  useEffect(() => {
    let active = true;
    adminFetch<{ activeVersion: number; overlayConfig: OverlayConfig }>(
      '/api/admin/certificates/template'
    )
      .then((res) => {
        if (!active) return;
        setOverlay(res.overlayConfig);
        setVersion(res.activeVersion);
        return adminFetchBlob('/api/admin/certificates/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            certificateName: 'Kota Naveen Kumar',
            badgeTier: 'gold',
            totalCoursePoints: 884,
            grandTestPercentage: 85,
            overlayConfig: res.overlayConfig,
          }),
        });
      })
      .then((blob) => {
        if (!active || !blob) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch((e) => {
        if (active) onToast(e.message);
      });
    return () => {
      active = false;
    };
  }, [onToast]);

  const handleSave = async () => {
    if (!overlay) return;
    try {
      const res = await adminFetch<{ activeVersion: number; overlayConfig: OverlayConfig }>(
        '/api/admin/certificates/template',
        {
          method: 'PUT',
          body: JSON.stringify({ overlayConfig: overlay }),
        }
      );
      setVersion(res.activeVersion);
      onToast(`Certificate Template updated to v${res.activeVersion}.`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Save failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            Certificate Studio (v{version})
          </h2>
          <p className="text-xs text-slate-400">
            Calibrate official certificate coordinates or issue confidential Super Admin Special Achievement Awards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/15 bg-[#080F20] p-1 text-xs">
            <button
              type="button"
              onClick={() => setStudioMode('manual')}
              className={`min-h-[40px] touch-manipulation rounded-lg px-3 py-1.5 font-semibold ${
                studioMode === 'manual'
                  ? 'bg-[#3776AB] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Manual Certificate Issuance
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('calibration')}
              className={`min-h-[40px] touch-manipulation rounded-lg px-3 py-1.5 font-semibold ${
                studioMode === 'calibration'
                  ? 'bg-[#3776AB] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Template Calibration
            </button>
          </div>
          {studioMode === 'calibration' && overlay && (
            <>
              <button
                type="button"
                disabled={loadingPreview}
                onClick={() => generatePreview(overlay)}
                className="inline-flex min-h-[40px] touch-manipulation items-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8]"
              >
                <Eye className="h-4 w-4" />
                {loadingPreview ? 'Rendering...' : 'Render Live Preview'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex min-h-[40px] touch-manipulation items-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]"
              >
                <Save className="h-4 w-4" /> Save Version
              </button>
            </>
          )}
        </div>
      </div>

      {studioMode === 'manual' ? (
        <ManualCertificateIssuancePanel onToast={onToast} />
      ) : !overlay ? (
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-6 text-sm text-slate-400">
          Loading Certificate Studio template coordinates...
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-4 space-y-4 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 text-xs">
          <h3 className="font-bold text-[#FFD343] uppercase tracking-wider">
            Preview Sample Data
          </h3>
          <div className="space-y-2">
            <label className="block text-slate-300">
              Test Student Name
              <input
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-1.5 text-white"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-slate-300">
                Tier
                <select
                  value={testTier}
                  onChange={(e) => setTestTier(e.target.value as typeof testTier)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1.5 text-white"
                >
                  <option value="bronze">Bronze</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="platinum">Platinum</option>
                </select>
              </label>
              <label className="text-slate-300">
                Points
                <input
                  type="number"
                  value={testPoints}
                  onChange={(e) => setTestPoints(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1.5 text-white"
                />
              </label>
              <label className="text-slate-300">
                Grand %
                <input
                  type="number"
                  value={testPct}
                  onChange={(e) => setTestPct(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1.5 text-white"
                />
              </label>
            </div>
          </div>

          <h3 className="pt-2 font-bold text-[#38BDF8] uppercase tracking-wider">
            Pixel Calibration (1536×1024)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-300">
              Name Y
              <input
                type="number"
                value={overlay.nameBox.y}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    nameBox: { ...overlay.nameBox, y: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
            <label className="text-slate-300">
              Name Base Font
              <input
                type="number"
                value={overlay.nameBox.baseFontSize}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    nameBox: { ...overlay.nameBox, baseFontSize: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
            <label className="text-slate-300">
              Badge Center Y
              <input
                type="number"
                value={overlay.badgeBox.centerY}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    badgeBox: { ...overlay.badgeBox, centerY: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
            <label className="text-slate-300">
              Badge Max H
              <input
                type="number"
                value={overlay.badgeBox.maxHeight}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    badgeBox: { ...overlay.badgeBox, maxHeight: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
            <label className="text-slate-300">
              Points X / Y
              <div className="mt-1 flex gap-1">
                <input
                  type="number"
                  value={overlay.pointsValue.x}
                  onChange={(e) =>
                    setOverlay({
                      ...overlay,
                      pointsValue: { ...overlay.pointsValue, x: Number(e.target.value) },
                    })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
                />
                <input
                  type="number"
                  value={overlay.pointsValue.y}
                  onChange={(e) =>
                    setOverlay({
                      ...overlay,
                      pointsValue: { ...overlay.pointsValue, y: Number(e.target.value) },
                    })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
                />
              </div>
            </label>
            <label className="text-slate-300">
              Score X / Y
              <div className="mt-1 flex gap-1">
                <input
                  type="number"
                  value={overlay.scoreValue.x}
                  onChange={(e) =>
                    setOverlay({
                      ...overlay,
                      scoreValue: { ...overlay.scoreValue, x: Number(e.target.value) },
                    })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
                />
                <input
                  type="number"
                  value={overlay.scoreValue.y}
                  onChange={(e) =>
                    setOverlay({
                      ...overlay,
                      scoreValue: { ...overlay.scoreValue, y: Number(e.target.value) },
                    })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
                />
              </div>
            </label>
            <label className="text-slate-300">
              Date Y
              <input
                type="number"
                value={overlay.dateValue.y}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    dateValue: { ...overlay.dateValue, y: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
            <label className="text-slate-300">
              QR Size
              <input
                type="number"
                value={overlay.qrBox.size}
                onChange={(e) =>
                  setOverlay({
                    ...overlay,
                    qrBox: { ...overlay.qrBox, size: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-white"
              />
            </label>
          </div>
        </div>

        <div className="xl:col-span-8 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 flex items-center justify-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Certificate Studio Server Preview"
              className="w-full rounded-xl border border-white/10 shadow-2xl"
            />
          ) : (
            <div className="py-24 text-sm text-slate-400">
              Rendering certificate preview...
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
