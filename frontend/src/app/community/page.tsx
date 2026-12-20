'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Send, ThumbsUp, Users } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useApp } from '@/components/providers/AppProviders';
import { SpeakButton } from '@/components/common/SpeakButton';
import { localizeCrop } from '@/lib/i18nHelpers';
import cropAdvisory from '@/data/crop_advisory.json';

interface CommentItem {
  id: string;
  author_name: string;
  content: string;
  is_expert_tip?: boolean;
  created_at: string;
}

interface PostItem {
  id: string;
  author_name: string;
  author_location?: string;
  title: string;
  content: string;
  crop_tag?: string;
  disease_tag?: string;
  likes_count: number;
  created_at: string;
  comments: CommentItem[];
}

const DEFAULT_POSTS: PostItem[] = [
  {
    id: 'demo-post-1',
    author_name: 'Ramesh Gowda',
    author_location: 'Davanagere, Karnataka',
    title: 'Early signs of Leaf Blast in Paddy — Trichoderma + Tricyclazole tips?',
    content:
      'Spotted diamond-shaped gray spots on lower rice leaves after 3 days of morning dew. Should I drain water slightly before spraying?',
    crop_tag: 'Rice (Paddy)',
    disease_tag: 'Rice___Leaf_blast',
    likes_count: 7,
    created_at: '2026-12-12T08:30:00Z',
    comments: [
      {
        id: 'demo-c-1',
        author_name: 'KVK Agronomy Volunteer',
        content:
          'Avoid excess nitrogen top-dressing immediately and apply Tricyclazole 75 WP (0.6 g/L) in calm morning weather.',
        is_expert_tip: true,
        created_at: '2026-12-12T10:00:00Z',
      },
    ],
  },
  {
    id: 'demo-post-2',
    author_name: 'Ananya Mondal',
    author_location: 'Hooghly, West Bengal',
    title: 'Preventing Late Blight in Winter Potato during cloudy fog',
    content:
      'Humidity crossed 85% for two nights. Sharing our preventive Bordeaux/Cymoxanil schedule that protected our 1.2 ha ridge plot.',
    crop_tag: 'Potato',
    disease_tag: 'Potato___Late_blight',
    likes_count: 12,
    created_at: '2026-12-14T11:15:00Z',
    comments: [],
  },
];

export default function CommunityPage() {
  const { t } = useTranslation();
  const { isOnline, sessionUser } = useApp();

  const [posts, setPosts] = useState<PostItem[]>(DEFAULT_POSTS);
  const [filterCrop, setFilterCrop] = useState('All');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [cropTag, setCropTag] = useState(cropAdvisory[0].crop_name);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOnline) {
      void apiFetch<{ items: PostItem[] }>('/api/community')
        .then((res) => {
          if (res.items?.length) setPosts(res.items);
        })
        .catch(() => undefined);
    }
  }, [isOnline]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setNotice(null);

    const author = sessionUser?.fullName || sessionUser?.email || t('common.localFarmer');
    const localPost: PostItem = {
      id: `local-post-${Date.now()}`,
      author_name: author,
      author_location: t('common.fieldUser'),
      title: title.trim(),
      content: content.trim(),
      crop_tag: cropTag,
      likes_count: 0,
      created_at: new Date().toISOString(),
      comments: [],
    };

    if (isOnline && sessionUser?.accessToken) {
      try {
        const res = await apiFetch<{ item: PostItem }>('/api/community', {
          method: 'POST',
          body: JSON.stringify({
            author_name: author,
            title: localPost.title,
            content: localPost.content,
            crop_tag: cropTag,
          }),
        });
        setPosts([res.item, ...posts]);
        setTitle('');
        setContent('');
        return;
      } catch (err) {
        setNotice(err instanceof Error ? err.message : t('scan.queued'));
      }
    }

    setPosts([localPost, ...posts]);
    setTitle('');
    setContent('');
  };

  const handleReply = async (postId: string) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    const author = sessionUser?.fullName || sessionUser?.email || t('common.localFarmer');

    let created: CommentItem = {
      id: `c-${Date.now()}`,
      author_name: author,
      content: text,
      created_at: new Date().toISOString(),
    };

    if (isOnline && sessionUser?.accessToken) {
      try {
        const res = await apiFetch<{ item: CommentItem }>(`/api/community/${postId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ author_name: author, content: text }),
        });
        created = res.item;
      } catch {
        // Keep local reply
      }
    }

    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, comments: [...(p.comments || []), created] } : p))
    );
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const handleLike = (postId: string) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likes_count: p.likes_count + 1 } : p))
    );
    if (isOnline && sessionUser?.accessToken) {
      void apiFetch(`/api/community/${postId}/like`, { method: 'POST' }).catch(() => undefined);
    }
  };

  const visiblePosts =
    filterCrop === 'All' ? posts : posts.filter((p) => p.crop_tag === filterCrop);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-agro-900">{t('community.title')}</h1>
          <p className="text-sm text-earth-700">{t('community.subtitle')}</p>
        </div>
        <select
          value={filterCrop}
          onChange={(e) => setFilterCrop(e.target.value)}
          className="rounded-xl border border-agro-200 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="All">{t('common.allCrops')}</option>
          {cropAdvisory.map((c) => (
            <option key={c.crop_name} value={c.crop_name}>
              {localizeCrop(c.crop_name, t)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="lg:col-span-4 rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3 h-fit"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
            <Users className="h-4 w-4 text-agro-700" />
            {t('community.newPost')}
          </h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('community.postTitle')}
            className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm"
          />
          <select
            value={cropTag}
            onChange={(e) => setCropTag(e.target.value)}
            className="w-full rounded-xl border border-agro-200 px-3 py-2 text-xs font-semibold"
          >
            {cropAdvisory.map((c) => (
              <option key={c.crop_name} value={c.crop_name}>
                {localizeCrop(c.crop_name, t)}
              </option>
            ))}
          </select>
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t('community.postBody')}
            className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm"
          />
          {notice && <p className="text-xs text-amber-800">{notice}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-agro-700 py-2.5 text-xs font-bold text-white hover:bg-agro-800"
          >
            {t('community.publish')}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          {visiblePosts.map((post) => (
            <article
              key={post.id}
              className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-agro-900">
                      {t(`community.demoPosts.${post.id}.author`, {
                        defaultValue: post.author_name,
                      })}
                    </span>
                    {post.author_location && (
                      <span className="text-earth-700">
                        •{' '}
                        {t(`community.demoPosts.${post.id}.location`, {
                          defaultValue: post.author_location,
                        })}
                      </span>
                    )}
                    {post.crop_tag && (
                      <span className="rounded-full bg-agro-100 px-2.5 py-0.5 font-bold text-agro-900">
                        {localizeCrop(post.crop_tag, t)}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-agro-900">
                    {t(`community.demoPosts.${post.id}.title`, { defaultValue: post.title })}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <SpeakButton
                    text={`${t(`community.demoPosts.${post.id}.title`, {
                      defaultValue: post.title,
                    })}. ${t(`community.demoPosts.${post.id}.content`, {
                      defaultValue: post.content,
                    })}`}
                    size="xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-agro-200 bg-agro-50 px-3 py-1.5 text-xs font-bold text-agro-900 hover:bg-agro-100"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>{post.likes_count}</span>
                  </button>
                </div>
              </div>

              <p className="text-sm text-earth-800 leading-relaxed">
                {t(`community.demoPosts.${post.id}.content`, { defaultValue: post.content })}
              </p>

              <div className="border-t border-agro-100 pt-3 space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-earth-800">
                  <MessageSquare className="h-3.5 w-3.5 text-agro-700" />
                  {t('community.comments')} ({post.comments?.length || 0})
                </p>
                {post.comments?.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl p-3 text-xs ${
                      c.is_expert_tip
                        ? 'bg-agro-50 border border-agro-200'
                        : 'bg-earth-50 border border-earth-100'
                    }`}
                  >
                    <p className="font-bold text-agro-900">
                      {t(`community.demoComments.${c.id}.author`, {
                        defaultValue: c.author_name,
                      })}{' '}
                      {c.is_expert_tip && (
                        <span className="ml-1 rounded bg-agro-700 px-1.5 py-0.5 text-[10px] text-white">
                          {t('common.tip')}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-earth-800">
                      {t(`community.demoComments.${c.id}.content`, { defaultValue: c.content })}
                    </p>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[post.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder={t('community.replyPlaceholder')}
                    className="flex-1 rounded-xl border border-agro-200 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleReply(post.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-agro-700 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Send className="h-3 w-3" />
                    {t('community.replyBtn')}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
