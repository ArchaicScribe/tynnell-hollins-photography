'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Data } from '@measured/puck'
import type { Post } from '@/payload-types'
import { BlogPostSidebar } from './BlogPostSidebar'
import { BlogPostCanvas, type BlogPostEdits } from './BlogPostCanvas'
import { BlogEditorTopBar } from './BlogEditorTopBar'
import { PostSettingsPanel } from './PostSettingsPanel'

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error'

// Body/title edits autosave after this pause in typing; cover/category saves
// fire immediately since those are discrete clicks, not continuous input.
const AUTOSAVE_DELAY = 1800

function editsFromPost(post: Post): BlogPostEdits {
  return {
    title: post.title,
    category: post.category ?? null,
    coverImageId: typeof post.coverImage === 'object' && post.coverImage !== null ? post.coverImage.id : (post.coverImage ?? null),
    body: (post.body as Data | null) ?? { content: [], root: {} },
  }
}

async function sendEdits(id: number, edits: BlogPostEdits, publish = false): Promise<boolean> {
  try {
    const res = await fetch('/api/blog-editor/save', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        patch: {
          title: edits.title,
          category: edits.category,
          coverImage: edits.coverImageId,
          body: edits.body,
        },
        publish,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

export function BlogEditorShell({ selectedPost }: { selectedPost: Post | null }) {
  const [post, setPost] = useState(selectedPost)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [publishing, setPublishing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const latestEdits = useRef<BlogPostEdits | null>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A change that is still waiting for the typing pause, and the post it belongs to.
  const waiting = useRef<{ id: number; edits: BlogPostEdits } | null>(null)
  const openId = useRef(selectedPost?.id)

  const dropWaiting = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current)
    waiting.current = null
  }, [])

  // Leaving a post sends whatever is still waiting, so no typing is lost.
  const flushWaiting = useCallback(() => {
    const change = waiting.current
    dropWaiting()
    if (!change) return
    void sendEdits(change.id, change.edits).then((ok) => {
      if (!ok) window.alert(`The last change to "${change.edits.title}" could not be saved. Open that post and check it.`)
    })
  }, [dropWaiting])

  useEffect(() => {
    if (openId.current !== selectedPost?.id) {
      flushWaiting()
      openId.current = selectedPost?.id
      latestEdits.current = null
      setStatus('saved')
    }
    setPost(selectedPost)
  }, [selectedPost, flushWaiting])

  useEffect(() => () => flushWaiting(), [flushWaiting])

  // Closing the tab stops the page before a waiting change can be saved.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (status === 'saved' && !waiting.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  const save = useCallback(async (edits: BlogPostEdits, publish = false) => {
    if (!post) return
    setStatus('saving')
    if (!(await sendEdits(post.id, edits, publish))) {
      setStatus('error')
      return
    }
    setStatus('saved')
    if (publish) setPost(prev => (prev ? { ...prev, status: 'published' } : prev))
  }, [post])

  const handleEdit = useCallback((edits: BlogPostEdits, opts?: { debounce?: boolean }) => {
    latestEdits.current = edits
    setStatus('unsaved')
    dropWaiting()
    if (opts?.debounce && post) {
      waiting.current = { id: post.id, edits }
      debounceTimer.current = setTimeout(() => { waiting.current = null; void save(edits) }, AUTOSAVE_DELAY)
    } else {
      void save(edits)
    }
  }, [post, save, dropWaiting])

  const handlePublish = useCallback(() => {
    dropWaiting()
    const edits = latestEdits.current ?? (post ? editsFromPost(post) : null)
    if (!edits) return
    setPublishing(true)
    void save(edits, true).finally(() => setPublishing(false))
  }, [post, save, dropWaiting])

  const handleSettingsSaved = useCallback((changes: Partial<Post>) => {
    setStatus('saved')
    setPost(prev => (prev ? { ...prev, ...changes } : prev))
    // A new web address moves the editor with it, without reloading the page.
    if (changes.slug) window.history.replaceState(null, '', `/blog-editor/${changes.slug}`)
  }, [])

  if (!post) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh' }}>
        <BlogPostSidebar selectedSlug={null} />
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <p style={{ color: 'var(--color-detail)' }}>Select a post, or create a new one.</p>
        </main>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <BlogPostSidebar selectedSlug={post.slug} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <BlogEditorTopBar
          status={status}
          published={post.status === 'published'}
          onOpenSettings={() => setSettingsOpen(true)}
          onPublish={handlePublish}
          publishing={publishing}
        />
        {/* key forces a clean remount when switching posts via the sidebar's
            soft navigation, so BlogPostCanvas's local title/category/cover/body
            state never carries over stale values from the previous post. */}
        <BlogPostCanvas key={post.id} post={post} onEdit={handleEdit} />
      </div>

      {settingsOpen && (
        <PostSettingsPanel
          postId={post.id}
          slug={post.slug}
          excerpt={post.excerpt ?? ''}
          publishedAt={post.publishedAt}
          onClose={() => setSettingsOpen(false)}
          onSaved={handleSettingsSaved}
        />
      )}
    </div>
  )
}
