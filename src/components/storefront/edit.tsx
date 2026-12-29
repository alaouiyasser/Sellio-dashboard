'use client'
// Editing the store ON the store (Dec 2026, the dashboard's editor: components/store/studio). The public store never has
// this context: every helper here then draws exactly what it drew before (plain text, the children as they are), so
// buyers get the same HTML. In the editor (a live frame of the real store), texts can be written in place, blocks are
// outlined and can be hidden, and « + Ajouter une section » sits between them.
import { createContext, useContext, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { EyeOff, ImagePlus, Plus } from 'lucide-react'

export interface StoreEdit {
  /** The element being edited (a key such as 'hero.title', 'section:benefits', 'product.photos'). */
  selected: string | null
  select: (key: string) => void
  /** A text written in place (live: the editor saves it after a pause). */
  setText: (key: string, value: string) => void
  /** An action of the editor: 'hide:<section>', 'add-section:<after>', 'photo:<key>', 'open-product:<slug>', … */
  act: (action: string) => void
  /** The editor's own words (labels, placeholders) in the dashboard language: tx() of lib/i18n. */
  ui: (fr: string) => string
}

const Ctx = createContext<StoreEdit | null>(null)
export const StoreEditProvider = Ctx.Provider
/** null on the public store. */
export const useStoreEdit = () => useContext(Ctx)

const OUTLINE = '#6366f1'

/**
 * A text the merchant can write in place. Public store: the text itself. Editor: the same text, editable (one line,
 * Enter ends), outlined when hovered or chosen; empty shows `placeholder` faded.
 */
export function EditText({ k, value, placeholder, max = 160, multiline = false, style }: {
  k: string; value: string; placeholder?: string; max?: number; multiline?: boolean; style?: CSSProperties
}) {
  const edit = useStoreEdit()
  const ref = useRef<HTMLSpanElement>(null)
  // The DOM holds the text while the merchant types (React does not own it, so the caret never jumps); a change from
  // outside (undo, the side panel) is written in when the text is not being typed.
  useEffect(() => {
    const el = ref.current
    if (el && el.ownerDocument.activeElement !== el && el.textContent !== value) el.textContent = value
  }, [value, edit])
  if (!edit) return <>{value}</>
  const on = edit.selected === k
  const ph = placeholder ? edit.ui(placeholder) : ''
  return (
    <span ref={ref} data-edit-text={k} data-ph={ph} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck
      role="textbox" aria-label={ph || undefined} aria-multiline={multiline}
      onFocus={() => edit.select(k)}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); edit.select(k) }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !multiline) { e.preventDefault(); (e.currentTarget as HTMLElement).blur() }
        if (e.key === 'Escape') (e.currentTarget as HTMLElement).blur()
      }}
      onInput={(e) => {
        const el = e.currentTarget
        let t = el.textContent ?? ''
        if (t.length > max) { t = t.slice(0, max); el.textContent = t }
        edit.setText(k, t)
      }}
      onPaste={(e) => {
        // Plain text only, one line unless multiline.
        e.preventDefault()
        const t = e.clipboardData.getData('text/plain')
        const doc = e.currentTarget.ownerDocument
        doc.execCommand('insertText', false, multiline ? t : t.replace(/\s+/g, ' '))
      }}
      style={{
        outline: on ? `2px solid ${OUTLINE}` : undefined, outlineOffset: 4, borderRadius: 3, cursor: 'text', minWidth: 24,
        display: 'inline-block', background: on ? 'rgba(99,102,241,.10)' : undefined, whiteSpace: multiline ? 'pre-wrap' : undefined, ...style,
      }} />
  )
}

/**
 * A block of the page (a section, the header…). Editor: outlined on hover, its name and « Masquer » on top; a click on an
 * empty part chooses it. Public store: the children, unchanged.
 */
export function EditZone({ k, label, hide, children }: { k: string; label: string; hide?: string; children: ReactNode }) {
  const edit = useStoreEdit()
  if (!edit) return <>{children}</>
  const on = edit.selected === k
  return (
    <div data-edit-zone={k} className={on ? 'sf-ez sf-ez-on' : 'sf-ez'} onClickCapture={(e) => {
      // A click inside a text or a button of the editor keeps its own target; elsewhere it chooses the block.
      const t = e.target as HTMLElement
      if (!t.closest('[data-edit-text],[data-edit-ui]')) edit.select(k)
    }}>
      <div data-edit-ui="" className="sf-ez-bar" dir="ltr">
        <span>{edit.ui(label)}</span>
        {hide && <button type="button" onClick={(e) => { e.stopPropagation(); edit.act(`hide:${hide}`) }} title={edit.ui('Masquer cette section')}><EyeOff size={13} /> {edit.ui('Masquer')}</button>}
      </div>
      {children}
    </div>
  )
}

/** « + Ajouter une section » between two blocks (editor only). */
export function AddSection({ after }: { after: string }) {
  const edit = useStoreEdit()
  if (!edit) return null
  return (
    <div data-edit-ui="" className="sf-add" dir="ltr">
      <button type="button" onClick={(e) => { e.stopPropagation(); edit.act(`add-section:${after}`) }}><Plus size={15} /> {edit.ui('Ajouter une section')}</button>
    </div>
  )
}

/** A dashed « + » box standing for something not filled yet (editor only): a photo, a size, a description… */
export function EditSlot({ k, label, icon, style }: { k: string; label: string; icon?: ReactNode; style?: CSSProperties }) {
  const edit = useStoreEdit()
  if (!edit) return null
  return (
    <button type="button" data-edit-ui="" className="sf-slot" onClick={(e) => { e.preventDefault(); e.stopPropagation(); edit.act(k) }} style={style}>
      {icon ?? <Plus size={16} />}<span>{edit.ui(label)}</span>
    </button>
  )
}

export const PhotoSlotIcon = () => <ImagePlus size={30} strokeWidth={1.6} />

/** Styles of the editor's outlines and « + » boxes (drawn only in the editor's frame). */
export const EDIT_CSS = `
  [data-edit-text]:empty::before { content: attr(data-ph); opacity: .45; }
  [data-edit-text]:hover { outline: 1.5px dashed ${OUTLINE}; outline-offset: 4px; }
  .sf-ez { position: relative; }
  .sf-ez::after { content: ''; position: absolute; inset: 0; pointer-events: none; border: 2px solid transparent; z-index: 5; }
  .sf-ez:hover::after { border-color: ${OUTLINE}66; }
  .sf-ez-on::after, .sf-ez-on:hover::after { border-color: ${OUTLINE}; }
  .sf-ez-bar { position: absolute; top: 6px; left: 6px; z-index: 6; display: none; align-items: center; gap: 6px; padding: 4px 6px 4px 10px;
    border-radius: 8px; background: #111827; color: #fff; font: 600 12px/1.2 system-ui, sans-serif; }
  .sf-ez:hover > .sf-ez-bar, .sf-ez-on > .sf-ez-bar { display: inline-flex; }
  .sf-ez-bar button { display: inline-flex; align-items: center; gap: 4px; border: 0; border-radius: 6px; padding: 4px 7px; cursor: pointer;
    background: rgba(255,255,255,.14); color: #fff; font: inherit; }
  .sf-ez-bar button:hover { background: rgba(255,255,255,.26); }
  .sf-add { display: flex; justify-content: center; padding: 6px 20px; }
  .sf-add button { width: 100%; max-width: 1140px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px;
    border: 1.5px dashed #a5b4fc; border-radius: 10px; background: rgba(238,242,255,.7); color: #4f46e5; cursor: pointer; font: 600 13px/1.2 system-ui, sans-serif;
    opacity: .65; transition: opacity .15s ease; }
  .sf-add:hover button, .sf-add button:focus-visible { opacity: 1; }
  .sf-slot { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 12px; border: 1.5px dashed #a5b4fc;
    border-radius: 10px; background: rgba(238,242,255,.75); color: #4f46e5; cursor: pointer; font: 600 13px/1.2 system-ui, sans-serif; }
  .sf-slot:hover { background: #e0e7ff; }
`
