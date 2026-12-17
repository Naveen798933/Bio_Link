import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import { formatIstDateTime } from '../utils/cmsHelpers';
import { PaginationBar } from './common/CmsPrimitives';
import type { AdminAuditLog } from '../types/cms';

export function AuditLogsSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [q, setQ] = useState('');
  const [targetTable, setTargetTable] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', String(pageSize));
      if (q.trim()) qs.set('q', q.trim());
      if (targetTable) qs.set('targetTable', targetTable);
      const res = await adminFetch<{ logs: AdminAuditLog[]; total: number }>(
        `/api/admin/audit-logs?${qs.toString()}`
      );
      setLogs(res.logs);
      setTotal(res.total);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, q, targetTable, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Immutable Admin Audit Logs</h2>
            <p className="text-xs text-slate-400">
              Every administrative mutation recorded chronologically in Asia/Kolkata time
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, target ID, or admin user..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={targetTable}
            onChange={(e) => {
              setTargetTable(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Tables</option>
            <option value="opportunities">Opportunities</option>
            <option value="companies">Companies</option>
            <option value="notes">Notes</option>
            <option value="note_assets">Note Assets</option>
            <option value="questions">Questions</option>
            <option value="user_roles">User Roles</option>
            <option value="profiles">Profiles</option>
            <option value="certificate_issuances">Certificates</option>
            <option value="announcements">Announcements</option>
            <option value="site_settings">Site Settings</option>
            <option value="media_assets">Media</option>
          </select>
        </div>
      </div>

      <div className="space-y-2.5">
        {logs.map((log) => {
          const open = expandedId === log.id;
          return (
            <div
              key={log.id}
              className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-3.5"
            >
              <button
                type="button"
                onClick={() => setExpandedId(open ? null : log.id)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#3776AB]/25 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#38BDF8]">
                      {log.targetTable}
                    </span>
                    <span className="text-xs font-bold text-white">{log.action}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 truncate">
                    Target: {log.targetId} • Admin: {log.adminUserId.slice(0, 8)}...
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-slate-500">
                    {formatIstDateTime(log.createdAt)}
                  </span>
                  {open ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </div>
              </button>

              {open && (
                <pre className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#080F20] p-3 text-[11px] text-emerald-200">
                  {JSON.stringify(log.changes ?? {}, null, 2)}
                </pre>
              )}
            </div>
          );
        })}

        {logs.length === 0 && !loading && (
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-6 text-center text-xs text-slate-400">
            No audit logs match this query.
          </div>
        )}

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
