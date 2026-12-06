import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, X, CornerDownLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { LogoGlyph } from '@/brand/Logo'
import { Kbd } from '@/components/ui/Pill'
import { cn } from '@/lib/cn'
import { answers, FALLBACK, findAnswer, pages } from './knowledge'

type Msg = { role: 'user' | 'assistant'; text: string }

/**
 * Site assistant: a floating button (and Cmd/Ctrl+K) that opens a command
 * palette for asking questions or jumping to pages. Answers come only from
 * knowledge.ts, typed out like a reply.
 */
export function AskWidget() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [typing, setTyping] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30)
    document.body.style.overflow = open ? 'hidden' : ''
  }, [open])

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? pages.filter((p) => p.label.toLowerCase().includes(q)) : pages
  }, [query])

  function ask(text: string) {
    const question = text.trim()
    if (!question || typing) return
    const answer = findAnswer(question)?.a ?? FALLBACK
    setMessages((m) => [...m, { role: 'user', text: question }, { role: 'assistant', text: '' }])
    setQuery('')
    setTyping(true)
    let i = 0
    const tick = () => {
      i = Math.min(answer.length, i + 3)
      setMessages((m) => {
        const copy = [...m]
        copy[copy.length - 1] = { role: 'assistant', text: answer.slice(0, i) }
        return copy
      })
      if (i < answer.length) setTimeout(tick, 12)
      else setTyping(false)
    }
    setTimeout(tick, 250)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(query)
  }

  function go(href: string) {
    setOpen(false)
    if (href.startsWith('/#')) {
      navigate('/')
      setTimeout(() => document.querySelector(href.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 60)
    } else navigate(href)
  }

  const groups = ['Pages', 'Product', 'Trust'] as const

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close assistant' : 'Ask Standout (Cmd K)'}
        className="group fixed bottom-5 right-5 z-50 grid size-[54px] place-items-center rounded-full bg-ink text-white shadow-float ring-1 ring-white/10 transition-transform hover:scale-105"
      >
        {open ? <X className="size-5" /> : <LogoGlyph className="size-6" />}
        <span className="pointer-events-none absolute -left-12 bottom-1 hidden rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink shadow-card ring-1 ring-black/5 group-hover:block">
          ⌘K
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Ask Standout"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto mt-[10vh] w-[calc(100%-2rem)] max-w-[660px]"
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={onSubmit} className="flex h-[54px] items-center gap-3 rounded-[18px] bg-canvas pl-4 pr-2 shadow-float">
                <LogoGlyph className="size-5 text-ink/70" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ask anything, or search pages..."
                  className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-subtle"
                  aria-label="Ask a question or search pages"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={!query.trim() || typing}
                  className="grid size-9 place-items-center rounded-full bg-ink text-white transition-opacity disabled:bg-ink-faint"
                >
                  <ArrowUp className="size-4" />
                </button>
              </form>

              <div className="mt-2 max-h-[62vh] overflow-y-auto rounded-[18px] bg-canvas p-2 shadow-float">
                {messages.length > 0 && (
                  <div className="space-y-3 border-b border-line px-2 pb-4 pt-2" aria-live="polite">
                    {messages.map((m, i) => (
                      <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                        <div
                          className={cn(
                            'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed',
                            m.role === 'user' ? 'bg-ink text-white' : 'bg-surface text-ink',
                          )}
                        >
                          {m.text || <span className="text-ink-subtle">Thinking...</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {messages.length === 0 && !query && (
                  <div className="px-2 pb-2 pt-1">
                    <p className="px-2 pb-1.5 pt-1 text-[12px] font-medium text-ink-subtle">Ask</p>
                    {answers.slice(0, 4).map((a) => (
                      <button
                        key={a.q}
                        type="button"
                        onClick={() => ask(a.q)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[14px] hover:bg-surface"
                      >
                        {a.q}
                        <CornerDownLeft className="size-3.5 text-ink-subtle" />
                      </button>
                    ))}
                  </div>
                )}

                {groups.map((g) => {
                  const list = filteredPages.filter((p) => p.group === g)
                  if (!list.length) return null
                  return (
                    <div key={g} className="px-2 pb-2">
                      <p className="px-2 pb-1.5 pt-2 text-[12px] font-medium text-ink-subtle">{g}</p>
                      {list.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => go(p.href)}
                          className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[14px] hover:bg-surface"
                        >
                          {p.label}
                          <span className="text-[12px] text-ink-subtle">{p.href}</span>
                        </button>
                      ))}
                    </div>
                  )
                })}
                <div className="flex items-center justify-between border-t border-line px-3 pb-1 pt-2.5 text-[12px] text-ink-subtle">
                  <span>Answers come from our docs only. No guessing.</span>
                  <span className="flex items-center gap-1">
                    <Kbd>esc</Kbd> to close
                  </span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
