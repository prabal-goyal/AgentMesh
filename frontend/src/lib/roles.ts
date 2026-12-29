import type { NodeType, NodeStatus } from '../types/workflow'

interface Role {
  name: string
  does: string
  // Full class names, because Tailwind only finds classes written out whole
  badge:  string
  accent: string
}

export const ROLES: Record<NodeType, Role> = {
  research:    { name: 'Researcher', does: 'Searches the web and gathers facts',     badge: 'bg-research-soft text-research',     accent: 'bg-research' },
  writer:      { name: 'Writer',     does: 'Turns the material into finished text',  badge: 'bg-writer-soft text-writer',         accent: 'bg-writer' },
  critic:      { name: 'Reviewer',   does: 'Checks the work and suggests fixes',     badge: 'bg-critic-soft text-critic',         accent: 'bg-critic' },
  custom:      { name: 'Specialist', does: 'Follows whatever instructions you give', badge: 'bg-custom-soft text-custom',         accent: 'bg-custom' },
  conditional: { name: 'Decision',   does: 'Picks the next step based on a word',    badge: 'bg-decision-soft text-decision',     accent: 'bg-decision' },
}

export const ROLE_TYPES = Object.keys(ROLES) as NodeType[]

export const STATUS_TEXT: Record<NodeStatus, string> = {
  idle:    'Ready',
  running: 'Working',
  done:    'Done',
  error:   'Didn’t finish',
  skipped: 'Not needed',
}

export const MODEL_CHOICES = [
  { id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', hint: 'fast' },
  { id: 'openai/gpt-6-luna',            name: 'GPT-6 Luna',            hint: 'fast, lowest cost' },
  { id: 'anthropic/claude-haiku-5.5',   name: 'Claude Haiku 5.5',      hint: 'fast, lowest cost' },
  { id: 'openai/gpt-6-sol',             name: 'GPT-6 Sol',             hint: 'stronger, costs more' },
  { id: 'anthropic/claude-sonnet-5.6',  name: 'Claude Sonnet 5.6',     hint: 'stronger, costs more' },
]

export function modelName(id: string): string {
  return MODEL_CHOICES.find((model) => model.id === id)?.name ?? id
}
