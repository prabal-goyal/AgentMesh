import { useEffect, useRef, useState } from 'react'
import { useWorkflowStore } from '../store/workflowStore'
import { Button } from './ui'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

export function MyWorkflowsPanel({ onClose }: { onClose: () => void }) {
  const savedWorkflows      = useWorkflowStore((s) => s.savedWorkflows)
  const loadSavedWorkflow   = useWorkflowStore((s) => s.loadSavedWorkflow)
  const deleteSavedWorkflow = useWorkflowStore((s) => s.deleteSavedWorkflow)

  const dialogRef = useRef<HTMLDialogElement>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  // showModal() gives us focus handling, Escape and the backdrop for free
  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      aria-labelledby="saved-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/45"
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-5">
        <h2 id="saved-title" className="text-xl font-bold tracking-tight">My workflows</h2>
        <Button look="quiet" onClick={onClose} className="-mr-3">Close</Button>
      </div>
      <p className="px-6 text-sm text-muted">Saved in this browser only. Clearing your browser data removes them.</p>

      <ul className="mt-4 max-h-[55vh] overflow-y-auto px-6 pb-6">
        {savedWorkflows.length === 0 && (
          <li className="py-6 text-[15px] text-muted">Nothing saved. Workflows you save will appear here.</li>
        )}
        {savedWorkflows.map((wf) => (
          <li key={wf.id} className="flex items-center gap-2 border-t border-line py-2">
            {confirmingId === wf.id ? (
              <>
                <p className="min-w-0 flex-1 truncate text-sm">Delete “{wf.name}” for good?</p>
                <Button look="danger" onClick={() => deleteSavedWorkflow(wf.id)}>Delete</Button>
                <Button look="quiet" autoFocus onClick={() => setConfirmingId(null)}>Keep</Button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => loadSavedWorkflow(wf.id)}
                  className="min-w-0 flex-1 rounded py-1 text-left hover:text-brand">
                  <span className="block truncate text-[15px] font-semibold">{wf.name}</span>
                  <span className="block text-[13px] text-muted">Saved {formatDate(wf.updatedAt)}</span>
                </button>
                <Button look="quiet" onClick={() => setConfirmingId(wf.id)} aria-label={`Delete ${wf.name}`}>Delete</Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </dialog>
  )
}
