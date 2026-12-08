'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import { StatusPill } from '@/components/ui/StatusPill';

interface EmailPreviewRow {
  id: string;
  template: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: string;
  attempts: number;
  createdAt: string;
}

interface EmailTemplateShowcase {
  template: string;
  subject: string;
  html: string;
}

export default function AdminEmailsPage() {
  const { apiFetch, token, notify } = useAdminAuth();
  const [previews, setPreviews] = useState<EmailPreviewRow[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateShowcase[]>([]);
  const [selectedHtml, setSelectedHtml] = useState<string>('');
  const [selectedTitle, setSelectedTitle] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadEmails = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        previews: EmailPreviewRow[];
        templates: EmailTemplateShowcase[];
      }>('/admin/emails');
      setPreviews(res.previews || []);
      setTemplates(res.templates || []);
      if (!selectedHtml && res.templates?.[0]) {
        setSelectedHtml(res.templates[0].html);
        setSelectedTitle(res.templates[0].subject);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load email logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Email Logs' }]}
      requiredPermission="dashboard:read"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Transactional Email Previews & Queue
            </h1>
            <p className="text-xs text-[#575A63]">
              Inspect rendered order confirmation, courier dispatch, and payment failure dispatches logged by the demo mailer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadEmails()}
            className="min-h-10 px-3.5 border border-[#E2DFD7] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh Queue</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left: Template Showcase & Triggered Queue */}
          <div className="space-y-5">
            <div className="bg-white border border-[#E2DFD7] p-4 space-y-3">
              <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                Standard Templates ({templates.length})
              </h2>
              {loading ? (
                <p className="text-xs font-mono text-[#575A63]">Loading templates...</p>
              ) : (
                <div className="divide-y divide-[#ECEAE4]">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.template}
                      type="button"
                      onClick={() => {
                        setSelectedHtml(tpl.html);
                        setSelectedTitle(tpl.subject);
                      }}
                      className="w-full py-2.5 text-left hover:bg-[#F7F6F2] px-2 -mx-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#0E0F12]">{tpl.template}</p>
                        <p className="text-[#575A63]">{tpl.subject}</p>
                      </div>
                      <span className="font-mono text-[11px] underline shrink-0">Preview</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2DFD7] p-4 space-y-3">
              <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                Triggered Dispatches This Session ({previews.length})
              </h2>
              {previews.length === 0 ? (
                <p className="text-xs text-[#575A63] py-4">
                  No runtime checkout or dispatch emails triggered since server boot yet. Advance an
                  order to SHIPPED or place a storefront checkout to capture live dispatches here.
                </p>
              ) : (
                <div className="divide-y divide-[#ECEAE4]">
                  {previews.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedHtml(item.html);
                        setSelectedTitle(`${item.subject} → ${item.to}`);
                      }}
                      className="w-full py-2.5 text-left hover:bg-[#F7F6F2] px-2 -mx-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0E0F12] truncate">{item.subject}</p>
                        <p className="font-mono text-[11px] text-[#575A63] truncate">
                          To: {item.to} · {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <StatusPill value={item.status} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Sandboxed Email Preview */}
          <div className="bg-white border border-[#E2DFD7] p-4 space-y-3 self-start">
            <div className="border-b border-[#ECEAE4] pb-2">
              <p className="font-mono text-[10px] uppercase text-[#575A63]">
                Sandboxed Render Preview
              </p>
              <h2 className="font-display text-sm font-bold text-[#0E0F12] truncate">
                {selectedTitle || 'Select a template or log entry'}
              </h2>
            </div>
            {selectedHtml ? (
              <iframe
                sandbox=""
                title="Transactional email preview"
                srcDoc={selectedHtml}
                className="w-full h-80 bg-[#F7F6F2] border border-[#E2DFD7]"
              />
            ) : (
              <div className="h-64 flex items-center justify-center text-xs text-[#575A63]">
                Choose a template to inspect HTML output.
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
