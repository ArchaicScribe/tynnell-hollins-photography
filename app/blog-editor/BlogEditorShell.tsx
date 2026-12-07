'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Data } from '@measured/puck'
import type { Post } from '@/payload-types'
import { BlogPostSidebar } from './BlogPostSidebar'
import { BlogPostCanvas, type BlogPostEdits } from './BlogPostCanvas'
import { BlogEditorTopBar } from './BlogEditorTopBar'
import { PostSettingsPanel } from './PostSettingsPanel'
import { waitingEdits, type WaitingEdits } from './waitingEdits'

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

// `waiting`: saved, but not on the site until she presses Update.
type Saved = { slug?: string; waiting?: boolean }

// What a save does to the post beyond keeping the changes.
type Move = 'publish' | 'unpublish'

async function sendEdits(id: number, edits: BlogPostEdits, move?: Move): Promise<Saved | null> {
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
        publish: move === 'publish',
        unpublish: move === 'unpublish',
      }),
    })
    if (!res.ok) return null
    return ((await res.json().catch(() => null)) as Saved | null) ?? {}
  } catch {
    return null
  }
}

export function BlogEditorShell({ selectedPost }: { selectedPost: Post | null }) {
  const [post, setPost] = useState(selectedPost)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [notLive, setNotLive] = useState(Boolean(selectedPost?.draftEdits))
  const [moving, setMoving] = useState<Move | null>(null)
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
    setNotLive(Boolean(selectedPost?.draftEdits))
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

  const save = useCallback(async (edits: BlogPostEdits, move?: Move) => {
    if (!post) return
    setStatus('saving')
    const saved = await sendEdits(post.id, edits, move)
    if (!saved) {
      setStatus('error')
      return
    }
    setStatus('saved')
    setNotLive(saved.waiting === true)
    if (!move) return
    // A new web address that was waiting is now the post's address.
    const slug = saved.slug ?? post.slug
    if (slug !== post.slug) window.history.replaceState(null, '', `/blog-editor/${slug}`)
    setPost(prev => (prev ? { ...prev, status: move === 'publish' ? 'published' : 'draft', slug, draftEdits: null } : prev))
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

  const movePost = useCallback((move: Move) => {
    dropWaiting()
    const edits = latestEdits.current ?? (post ? editsFromPost(post) : null)
    if (!edits) return
    setMoving(move)
    void save(edits, move).finally(() => setMoving(null))
  }, [post, save, dropWaiting])

  const handleTakeDown = useCallback(() => {
    const sure = window.confirm(
      'Take this post off your site? Visitors will no longer see it. It stays here as a draft, and you can publish it again.',
    )
    if (sure) movePost('unpublish')
  }, [movePost])

  const handleSettingsSaved = useCallback((changes: WaitingEdits, waiting: boolean) => {
    setStatus('saved')
    setNotLive(waiting)
    setPost(prev => {
      if (!prev) return prev
      if (!waiting) return { ...prev, ...changes }
      // The post keeps its address until Update, so the new one is only remembered.
      return { ...prev, ...changes, slug: prev.slug, draftEdits: { ...waitingEdits(prev), ...changes } }
    })
    // A new web address moves the editor with it, without reloading the page.
    if (changes.slug && !waiting) window.history.replaceState(null, '', `/blog-editor/${changes.slug}`)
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
          notLive={notLive}
          published={post.status === 'published'}
          onOpenSettings={() => setSettingsOpen(true)}
          onPublish={() => movePost('publish')}
          publishing={moving === 'publish'}
          onTakeDown={handleTakeDown}
          takingDown={moving === 'unpublish'}
        />
        {/* key forces a clean remount when switching posts via the sidebar's
            soft navigation, so BlogPostCanvas's local title/category/cover/body
            state never carries over stale values from the previous post. */}
        <BlogPostCanvas key={post.id} post={post} onEdit={handleEdit} />
      </div>

      {settingsOpen && (
        <PostSettingsPanel
          postId={post.id}
          slug={waitingEdits(post)?.slug ?? post.slug}
          excerpt={post.excerpt ?? ''}
          publishedAt={post.publishedAt}
          onClose={() => setSettingsOpen(false)}
          onSaved={handleSettingsSaved}
        />
      )}
    </div>
  )
}
