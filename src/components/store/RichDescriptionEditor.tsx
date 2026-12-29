'use client'
// Product description editor (Lot C): paragraphs, bold, headings, lists and images between paragraphs.
// A contenteditable whose HTML is never stored: every change goes through htmlToDoc() (whitelist parser) and the
// parent keeps the resulting doc. Pastes are converted the same way (Word / Google Docs / web pages lose everything
// but the allowed structure). Images are uploaded like the product photos (storeApi.uploadImage → store-images).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Bold, Heading, ImagePlus, List, ListOrdered, Loader2, Pilcrow } from 'lucide-react'
import { storeApi } from '@/lib/store-api'
import { docToEditorHtml, htmlToDoc, plainToDoc, type DescriptionDoc } from '@/lib/rich-description'
import { tx } from '@/lib/i18n'
import { input } from './ui'
import { IMAGE_ACCEPT } from '@/lib/image-file'

export default function RichDescriptionEditor({ doc, resetKey, onChange, disabled }: {
  /** The doc shown when the editor (re)mounts or resetKey changes. */
  doc: DescriptionDoc | null
  /** Change it to replace the content from outside (product loaded, AI draft). */
  resetKey: number
  onChange: (doc: DescriptionDoc | null) => void
  disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const docRef = useRef(doc)
  useLayoutEffect(() => { docRef.current = doc })

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = docToEditorHtml(docRef.current)
  }, [resetKey])

  // Only real changes reach the parent (a focus / blur must not mark an untouched description as edited).
  const sync = () => {
    if (!ref.current) return
    const next = htmlToDoc(ref.current.innerHTML)
    if (JSON.stringify(next) !== JSON.stringify(docRef.current)) onChange(next)
  }
  const exec = (cmd: string, value?: string) => {
    ref.current?.focus()
    document.execCommand(cmd, false, value)
    sync()
  }
  /** Turns the current block into a heading, or back into a paragraph. */
  const toggleHeading = () => {
    const block = String(document.queryCommandValue('formatBlock') || '').toLowerCase()
    exec('formatBlock', block === 'h3' ? 'p' : 'h3')
  }

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const pasted = html ? htmlToDoc(html) : plainToDoc(e.clipboardData.getData('text/plain'))
    if (pasted) document.execCommand('insertHTML', false, docToEditorHtml(pasted))
    sync()
  }

  const addImage = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const url = await storeApi.uploadImage(file)
      ref.current?.focus()
      document.execCommand('insertHTML', false, `${docToEditorHtml({ v: 1, blocks: [{ t: 'img', url }] })}<p><br></p>`)
      sync()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx('Image non envoyée'))
    } finally { setUploading(false) }
  }


  return (
    <div>
      <div role="toolbar" aria-label={tx('Mise en forme')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        <Tool label={tx('Gras')} disabled={disabled} onClick={() => exec('bold')}><Bold size={15} /></Tool>
        <Tool label={tx('Titre')} disabled={disabled} onClick={toggleHeading}><Heading size={15} /></Tool>
        <Tool label={tx('Paragraphe')} disabled={disabled} onClick={() => exec('formatBlock', 'p')}><Pilcrow size={15} /></Tool>
        <Tool label={tx('Liste à puces')} disabled={disabled} onClick={() => exec('insertUnorderedList')}><List size={15} /></Tool>
        <Tool label={tx('Liste numérotée')} disabled={disabled} onClick={() => exec('insertOrderedList')}><ListOrdered size={15} /></Tool>
        <Tool label={tx('Ajouter une image')} disabled={disabled} onClick={() => fileRef.current?.click()}>{uploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}</Tool>
        <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => { void addImage(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <div ref={ref} className="rich-editor" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={tx('Description')}
        onInput={sync} onBlur={sync} onPaste={onPaste} onDrop={(e) => e.preventDefault()}
        style={{ ...input, minHeight: 140, maxHeight: 520, overflowY: 'auto', lineHeight: 1.6, whiteSpace: 'normal', cursor: 'text' }} />
      <style>{`
        .rich-editor p { margin: 0 0 8px; }
        .rich-editor h3 { font-size: 16px; font-weight: 800; margin: 10px 0 6px; }
        .rich-editor ul, .rich-editor ol { margin: 0 0 8px; padding-inline-start: 22px; }
        .rich-editor ul { list-style: disc; } .rich-editor ol { list-style: decimal; }
        .rich-editor figure { margin: 6px 0 10px; }
        .rich-editor img { display: block; max-width: 100%; height: auto; border-radius: 6px; }
      `}</style>
    </div>
  )
}

function Tool({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled}
      style={{ display: 'inline-grid', placeItems: 'center', width: 34, height: 32, borderRadius: 6, border: '1px solid var(--border, #e4e4e7)', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
      {children}
    </button>
  )
}
