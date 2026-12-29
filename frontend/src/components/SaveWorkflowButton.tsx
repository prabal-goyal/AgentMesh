import { useEffect, useState } from 'react'
import { useWorkflowStore } from '../store/workflowStore'
import { Button, FIELD_CLASS } from './ui'

const SAVED_MESSAGE_MS = 2_500
const MAX_NAME_LENGTH  = 80

export function SaveWorkflowButton() {
  const currentWorkflowName = useWorkflowStore((s) => s.currentWorkflowName)
  const goal                = useWorkflowStore((s) => s.goal)
  const hasSteps            = useWorkflowStore((s) => s.nodes.length > 0)
  const saveCurrentWorkflow = useWorkflowStore((s) => s.saveCurrentWorkflow)

  const [open, setOpen]   = useState(false)
  const [name, setName]   = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(false), SAVED_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [saved])

  function openForm() {
    setName(currentWorkflowName ?? goal.slice(0, MAX_NAME_LENGTH))
    setError(null)
    setOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      saveCurrentWorkflow(name.trim())
      setOpen(false)
      setSaved(true)
    } catch (err) {
      // Browsers name this error differently, but a full or blocked store is the
      // only realistic way a localStorage write fails.
      console.error('Saving workflow failed:', err)
      setError('Your browser’s storage is full or blocked. Delete an old workflow, or leave private browsing, then try again.')
    }
  }

  return (
    <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}>
      <Button onClick={openForm} disabled={!hasSteps} aria-expanded={open}>
        <span aria-live="polite">{saved ? 'Saved' : 'Save'}</span>
      </Button>

      {open && (
        <form onSubmit={handleSave}
          className="fixed inset-x-4 top-28 z-20 rounded-xl border border-line bg-white p-4 shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80">
          <label htmlFor="workflow-name" className="text-sm font-semibold">Name this workflow</label>
          <input
            id="workflow-name"
            autoFocus
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setName(e.target.value)}
            className={`${FIELD_CLASS} mt-2`}
          />
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            {currentWorkflowName ? 'Keep the name to update it, or change it to save a copy.' : 'It’s saved in this browser only.'}
          </p>
          {error && <p role="alert" className="mt-2 text-[13px] leading-relaxed text-danger">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button>
            <Button look="primary" type="submit" disabled={!name.trim()}>Save</Button>
          </div>
        </form>
      )}
    </div>
  )
}
