import type { ReactNode } from 'react'
import type { NodeType } from '../types/workflow'
import { RoleBadge } from './ui'

export interface TeamMember {
  id:       string
  type:     NodeType
  title:    ReactNode
  body?:    ReactNode
  working?: boolean
  faded?:   boolean
}

// The handoff line: who works on the task, joined by the line work travels
// along. Used wherever the app shows a team, so it always reads the same way.
export function TeamLine({ members }: { members: TeamMember[] }) {
  return (
    <ol>
      {members.map((member, i) => (
        <li key={member.id} className={`relative flex gap-4 pb-6 last:pb-0 ${member.faded ? 'opacity-55' : ''}`}>
          {i < members.length - 1 && (
            <span className="absolute top-10 bottom-1 left-[17px] w-0.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              {member.working && (
                <span className="absolute inset-x-0 top-0 h-1/3 animate-[handoff_1.1s_linear_infinite] bg-brand" />
              )}
            </span>
          )}
          <RoleBadge type={member.type} />
          <div className="min-w-0 flex-1 pt-1.5">
            <div className="text-[15px] leading-snug font-semibold text-ink">{member.title}</div>
            {member.body && <div className="mt-1 text-sm leading-relaxed text-muted">{member.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}
