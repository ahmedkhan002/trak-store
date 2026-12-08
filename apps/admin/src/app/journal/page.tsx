'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminJournalArticle } from '@/components/AdminTypes';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { FileDropzone } from '@/components/ui/FileDropzone';
import { FormField, inputBaseClass } from '@/components/ui/FormField';

export default function AdminJournalPage() {
  const { apiFetch, token, can, isDemoAdmin, notify } = useAdminAuth();
  const canWrite = can('cms:write');

  const [articles, setArticles] = useState<AdminJournalArticle[]>([]);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [coverImage, setCoverImage] = useState('/images/editorial/journal-craft.jpg');
  const [author, setAuthor] = useState('TRAK Editorial Lab');
  const [publishedAt, setPublishedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [readMinutes, setReadMinutes] = useState(4);
  const [tagsText, setTagsText] = useState('craft, material, karachi');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminJournalArticle | null>(null);

  const loadArticles = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ articles: AdminJournalArticle[] }>('/admin/journal');
      setArticles(res.articles || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load journal articles', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, apiFetch, notify]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const openEditor = (article?: AdminJournalArticle) => {
    if (article) {
      setEditingSlug(article.slug);
      setSlug(article.slug);
      setTitle(article.title);
      setExcerpt(article.excerpt);
      setBodyText((article.body || []).join('\n\n'));
      setCoverImage(article.coverImage);
      setAuthor(article.author);
      setPublishedAt(article.publishedAt.slice(0, 10));
      setReadMinutes(article.readMinutes);
      setTagsText((article.tags || []).join(', '));
      setMetaTitle(article.seo?.metaTitle || '');
      setMetaDescription(article.seo?.metaDescription || '');
    } else {
      setEditingSlug(null);
      setSlug('');
      setTitle('');
      setExcerpt('');
      setBodyText('');
      setCoverImage('/images/editorial/journal-craft.jpg');
      setAuthor('TRAK Editorial Lab');
      setPublishedAt(new Date().toISOString().slice(0, 10));
      setReadMinutes(4);
      setTagsText('craft, material');
      setMetaTitle('');
      setMetaDescription('');
    }
    setEditorOpen(true);
  };

  const saveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const paragraphs = bodyText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 4);
    if (paragraphs.length === 0) {
      notify('Provide at least one paragraph (minimum 4 characters).', 'error');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        slug: slug.trim().toLowerCase(),
        title: title.trim(),
        excerpt: excerpt.trim(),
        body: paragraphs,
        coverImage: coverImage.trim(),
        author: author.trim(),
        publishedAt: publishedAt.trim(),
        readMinutes: Math.max(1, Number(readMinutes) || 3),
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        seo: {
          metaTitle: metaTitle.trim(),
          metaDescription: metaDescription.trim(),
          ogImage: coverImage.trim(),
        },
      };

      if (editingSlug) {
        await apiFetch(`/admin/journal/${editingSlug}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify(`Updated article "${payload.title}"`, 'success');
      } else {
        await apiFetch('/admin/journal', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(`Published journal entry "${payload.title}"`, 'success');
      }
      setEditorOpen(false);
      await loadArticles();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save journal entry', 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteArticle = async () => {
    if (!deleteTarget || !canWrite || isDemoAdmin) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/journal/${deleteTarget.slug}`, { method: 'DELETE' });
      notify(`Deleted article "${deleteTarget.title}"`, 'success');
      setDeleteTarget(null);
      await loadArticles();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Journal' }]}
      requiredPermission="dashboard:read"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Editorial Journal Studio
            </h1>
            <p className="text-xs text-[#575A63]">
              Author footwear stories, technical material breakdowns, and SEO metadata for /journal.
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => openEditor()}
              className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#23262E]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Article</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2DFD7] p-8 text-xs font-mono text-[#575A63]">
            Loading journal stories...
          </div>
        ) : articles.length === 0 ? (
          <div className="bg-white border border-[#E2DFD7] p-8 text-center text-xs text-[#575A63]">
            No journal articles published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {articles.map((art) => (
              <article
                key={art.slug}
                className="bg-white border border-[#E2DFD7] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={art.coverImage}
                      alt={art.title}
                      className="w-20 h-20 object-cover border border-[#E2DFD7] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase text-[#575A63]">
                        {art.publishedAt.slice(0, 10)} · {art.readMinutes} min read · {art.author}
                      </p>
                      <h2 className="font-display text-base font-bold text-[#0E0F12] mt-0.5">
                        {art.title}
                      </h2>
                      <p className="font-mono text-[11px] text-[#575A63] truncate">
                        /journal/{art.slug}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#575A63] line-clamp-2">{art.excerpt}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECEAE4]">
                  <a
                    href={`/journal/${art.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-[#0E0F12] inline-flex items-center gap-1 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>View Live</span>
                  </a>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => openEditor(art)}
                      className="min-h-8 px-3 border border-[#E2DFD7] text-[11px] font-semibold hover:bg-[#ECEAE4] disabled:opacity-40"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={!canWrite || isDemoAdmin}
                      title={
                        isDemoAdmin
                          ? 'Delete article disabled for DEMO_ADMIN'
                          : 'Delete journal article'
                      }
                      onClick={() => setDeleteTarget(art)}
                      aria-label={`Delete ${art.title}`}
                      className="min-h-8 px-2 border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <Dialog
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          title={editingSlug ? `Edit Article: ${editingSlug}` : 'New Journal Article'}
          size="xl"
        >
          <form onSubmit={saveArticle} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField id="j-title" label="Article Headline" required>
                <input
                  id="j-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <FormField id="j-slug" label="URL Slug" required>
                <input
                  id="j-slug"
                  required
                  disabled={Boolean(editingSlug)}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="anatomy-of-coastal-rubber"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField id="j-excerpt" label="Editorial Excerpt" required>
              <input
                id="j-excerpt"
                required
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id="j-body"
              label="Article Paragraphs (separate paragraphs with a blank line)"
              required
            >
              <textarea
                id="j-body"
                rows={7}
                required
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                className={`${inputBaseClass} min-h-36`}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField id="j-author" label="Author" required>
                <input
                  id="j-author"
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <FormField id="j-date" label="Published Date" required>
                <input
                  id="j-date"
                  type="date"
                  required
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <FormField id="j-mins" label="Read Minutes" required>
                <input
                  id="j-mins"
                  type="number"
                  min={1}
                  max={60}
                  value={readMinutes}
                  onChange={(e) => setReadMinutes(Number(e.target.value))}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-2">
                <FormField id="j-cover" label="Cover Image URL" required>
                  <input
                    id="j-cover"
                    required
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
                <FileDropzone
                  label="Upload cover image"
                  onUploadFile={async (file) => {
                    const fd = new FormData();
                    fd.append('file', file);
                    const res = await apiFetch<{ url: string }>('/admin/uploads', {
                      method: 'POST',
                      body: fd,
                    });
                    setCoverImage(res.url);
                  }}
                />
              </div>

              <div className="space-y-3">
                <FormField id="j-tags" label="Tags (comma separated)">
                  <input
                    id="j-tags"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
                <FormField id="j-seo-title" label="SEO Meta Title">
                  <input
                    id="j-seo-title"
                    maxLength={70}
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    className={inputBaseClass}
                  />
                </FormField>
                <FormField id="j-seo-desc" label="SEO Meta Description">
                  <input
                    id="j-seo-desc"
                    maxLength={170}
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                    className={inputBaseClass}
                  />
                </FormField>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEAE4]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-10 px-4 border border-[#E2DFD7] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold"
              >
                {busy ? 'Saving...' : 'Save Journal Article'}
              </button>
            </div>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={deleteArticle}
          title={`Delete article "${deleteTarget?.title || ''}"?`}
          description="This permanently removes the article from the storefront /journal feed."
          confirmLabel="Delete Article"
          tone="danger"
          busy={busy}
        />
      </div>
    </AdminShell>
  );
}
