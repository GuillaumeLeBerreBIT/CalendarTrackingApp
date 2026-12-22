// "…" button with a small dropdown of actions. Portalled and fixed, so no scroll container clips it.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

export interface MenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

export default function Menu({ label, items, size = 44 }: { label: string; items: MenuItem[]; size?: number }) {
  const [pos, setPos] = useState<{ right: number; top?: number; bottom?: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const open = pos !== null

  function toggle() {
    if (open || !btn.current) { setPos(null); return }
    const r = btn.current.getBoundingClientRect()
    const right = Math.max(8, window.innerWidth - r.right)
    const height = items.length * 48 + 8
    setPos(r.bottom + height > window.innerHeight - 8
      ? { right, bottom: window.innerHeight - r.top + 4 }
      : { right, top: r.bottom + 4 })
  }

  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    const close = () => setPos(null)
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!list.current?.contains(t) && !btn.current?.contains(t)) close()
    }
    // Capture phase: Escape closes the menu only, not the sheet it sits in.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
        btn.current?.focus()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const all = [...(list.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
        const i = all.indexOf(document.activeElement as HTMLButtonElement)
        all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
      } else if (e.key === 'Tab') close()
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={btn}
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        style={{
          width: size, height: size, flexShrink: 0, padding: 0, border: 0, borderRadius: 'var(--r-sm)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          background: open ? 'var(--surface-3)' : 'transparent', color: 'var(--text-2)',
        }}
      >
        <Icon name="dots" size={20} sw={1.8} />
      </button>
      {pos && createPortal(
        <div
          ref={list}
          role="menu"
          aria-label={label}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed', ...pos, zIndex: 600, minWidth: 190, padding: 4, boxSizing: 'border-box',
            background: 'var(--surface)', border: '1px solid var(--border-2)', borderRadius: 12, boxShadow: 'var(--shadow-lg)',
          }}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              className="menu-item"
              onClick={() => { setPos(null); it.onSelect() }}
              style={{
                display: 'block', width: '100%', minHeight: 44, padding: '0 12px', border: 0, borderRadius: 8,
                background: 'transparent', textAlign: 'left', fontSize: 15, whiteSpace: 'nowrap',
                color: it.danger ? 'var(--danger)' : 'var(--text-1)',
                opacity: it.disabled ? 0.5 : 1, cursor: it.disabled ? 'default' : 'pointer',
              }}
            >{it.label}</button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
