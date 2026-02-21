'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'

import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Label } from '@/components/ui/label'

import { FaBug, FaStar, FaArrowUp, FaArrowDown, FaMinus, FaFire } from 'react-icons/fa'
import { VscProject } from 'react-icons/vsc'
import { MdDashboard, MdViewKanban } from 'react-icons/md'
import { IoMdAdd } from 'react-icons/io'
import { BsListTask, BsKanban } from 'react-icons/bs'
import { AiOutlineRobot, AiOutlineSend } from 'react-icons/ai'
import { HiOutlineSparkles } from 'react-icons/hi'
import { BiTask } from 'react-icons/bi'
import { RiLoader4Line } from 'react-icons/ri'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const AGENT_ID = '6999acb13932d6fc00e7dc3b'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface TaskItem {
  id: string
  title: string
  description: string
  priority: string
  status: string
  type: string
  assignee: string
  sprint: string
  story_points: number
}

interface SummaryData {
  total_tasks: number
  completed: number
  in_progress: number
  to_do: number
  in_review: number
  completion_percentage: number
  insights: string[]
}

interface AgentParsed {
  message: string
  action_type: string
  task_data: {
    title: string
    description: string
    priority: string
    status: string
    type: string
    assignee: string
    sprint: string
    story_points: number
  } | null
  summary_data: SummaryData | null
  tasks_list: Array<{
    title: string
    priority: string
    status: string
    type: string
    assignee: string
  }> | null
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  parsed?: AgentParsed | null
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const STATUS_COLUMNS = ['To Do', 'In Progress', 'In Review', 'Done'] as const

function generateId(): string {
  return 'task_' + Math.random().toString(36).substring(2, 10)
}

function getInitials(name: string): string {
  if (!name) return '??'
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

const AVATAR_COLORS: Record<string, string> = {
  'Alex M.': 'bg-blue-600',
  'Sarah K.': 'bg-pink-600',
  'Mike R.': 'bg-green-600',
  'Lisa T.': 'bg-amber-600',
}

function avatarColor(name: string): string {
  return AVATAR_COLORS[name] ?? 'bg-indigo-600'
}

function priorityIcon(priority: string) {
  const p = (priority ?? '').toLowerCase()
  if (p === 'critical') return <FaFire className="text-red-500" size={14} />
  if (p === 'high') return <FaArrowUp className="text-orange-400" size={14} />
  if (p === 'medium') return <FaMinus className="text-yellow-400" size={14} />
  if (p === 'low') return <FaArrowDown className="text-green-400" size={14} />
  return <FaMinus className="text-gray-400" size={14} />
}

function priorityLabel(priority: string) {
  const p = (priority ?? '').toLowerCase()
  if (p === 'critical') return 'text-red-400'
  if (p === 'high') return 'text-orange-400'
  if (p === 'medium') return 'text-yellow-400'
  if (p === 'low') return 'text-green-400'
  return 'text-gray-400'
}

function typeConfig(type: string): { color: string; bg: string; icon: React.ReactNode } {
  const t = (type ?? '').toLowerCase()
  if (t === 'bug') return { color: 'text-red-400', bg: 'bg-red-500/20 border-red-500/30', icon: <FaBug size={12} /> }
  if (t === 'feature') return { color: 'text-blue-400', bg: 'bg-blue-500/20 border-blue-500/30', icon: <FaStar size={12} /> }
  if (t === 'story') return { color: 'text-green-400', bg: 'bg-green-500/20 border-green-500/30', icon: <HiOutlineSparkles size={12} /> }
  if (t === 'epic') return { color: 'text-purple-400', bg: 'bg-purple-500/20 border-purple-500/30', icon: <MdDashboard size={12} /> }
  return { color: 'text-gray-400', bg: 'bg-gray-500/20 border-gray-500/30', icon: <BiTask size={12} /> }
}

function statusColor(status: string): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'to do') return 'border-slate-500/50'
  if (s === 'in progress') return 'border-blue-500/50'
  if (s === 'in review') return 'border-amber-500/50'
  if (s === 'done') return 'border-green-500/50'
  return 'border-slate-500/50'
}

function statusHeaderColor(status: string): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'to do') return 'bg-slate-600'
  if (s === 'in progress') return 'bg-blue-600'
  if (s === 'in review') return 'bg-amber-600'
  if (s === 'done') return 'bg-green-600'
  return 'bg-slate-600'
}

// ---------------------------------------------------------------------------
// Parse Agent Response
// ---------------------------------------------------------------------------
function parseAgentResponse(result: any): AgentParsed | null {
  try {
    const data = result?.response?.result
    if (!data) return null

    let parsed = data
    if (typeof data === 'string') {
      try {
        parsed = JSON.parse(data)
      } catch {
        return {
          message: data,
          action_type: 'general_response',
          task_data: null,
          summary_data: null,
          tasks_list: null,
        }
      }
    }

    if (parsed?.text && typeof parsed.text === 'string') {
      try {
        parsed = JSON.parse(parsed.text)
      } catch {
        // use as-is
      }
    }

    return {
      message: parsed?.message ?? result?.response?.message ?? '',
      action_type: parsed?.action_type ?? 'general_response',
      task_data: parsed?.task_data ?? null,
      summary_data: parsed?.summary_data ?? null,
      tasks_list: Array.isArray(parsed?.tasks_list) ? parsed.tasks_list : null,
    }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Markdown Renderer
// ---------------------------------------------------------------------------
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-2 mb-1 text-gray-200">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-2 mb-1 text-gray-100">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-3 mb-1 text-white">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm text-gray-300">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm text-gray-300">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm text-gray-300">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => (i % 2 === 1 ? <strong key={i} className="font-semibold text-gray-100">{part}</strong> : part))
}

// ---------------------------------------------------------------------------
// Sample Data
// ---------------------------------------------------------------------------
const SAMPLE_TASKS: TaskItem[] = [
  { id: 'task_01', title: 'Set up CI/CD pipeline', description: 'Configure continuous integration and deployment with GitHub Actions and Docker.', priority: 'High', status: 'In Progress', type: 'Task', assignee: 'Alex M.', sprint: 'Sprint 12', story_points: 5 },
  { id: 'task_02', title: 'Fix login page timeout', description: 'Users are experiencing timeouts on the login page after 30 seconds of inactivity. Investigate and fix the session handling.', priority: 'Critical', status: 'To Do', type: 'Bug', assignee: 'Sarah K.', sprint: 'Sprint 12', story_points: 3 },
  { id: 'task_03', title: 'Implement user dashboard', description: 'Build the main user dashboard with analytics widgets, recent activity feed, and quick action cards.', priority: 'High', status: 'In Progress', type: 'Feature', assignee: 'Mike R.', sprint: 'Sprint 12', story_points: 8 },
  { id: 'task_04', title: 'Update API documentation', description: 'Review and update all REST API endpoints documentation. Add new authentication flow examples.', priority: 'Medium', status: 'In Review', type: 'Task', assignee: 'Lisa T.', sprint: 'Sprint 12', story_points: 2 },
  { id: 'task_05', title: 'Add payment integration', description: 'Integrate Stripe payment gateway for subscription billing. Support credit cards and ACH transfers.', priority: 'High', status: 'To Do', type: 'Feature', assignee: 'Alex M.', sprint: 'Sprint 12', story_points: 13 },
  { id: 'task_06', title: 'Code review automation', description: 'Set up automated code review with SonarQube integration and PR quality gates.', priority: 'Medium', status: 'Done', type: 'Story', assignee: 'Sarah K.', sprint: 'Sprint 12', story_points: 5 },
  { id: 'task_07', title: 'Fix mobile responsive issues', description: 'Several pages break on mobile viewports. Fix the navbar, sidebar, and card layouts for screens under 768px.', priority: 'High', status: 'In Review', type: 'Bug', assignee: 'Mike R.', sprint: 'Sprint 12', story_points: 3 },
  { id: 'task_08', title: 'Database optimization', description: 'Optimize slow database queries. Add indexes to frequently queried columns and implement query caching.', priority: 'Low', status: 'Done', type: 'Task', assignee: 'Lisa T.', sprint: 'Sprint 12', story_points: 5 },
]

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-gray-100">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-gray-400 mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition-colors">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Sub-components (defined as plain functions, not exported)
// ---------------------------------------------------------------------------

function SprintStatsBar({ tasks }: { tasks: TaskItem[] }) {
  const total = tasks.length
  const done = tasks.filter((t) => t.status === 'Done').length
  const inProg = tasks.filter((t) => t.status === 'In Progress').length
  const toDo = tasks.filter((t) => t.status === 'To Do').length
  const inReview = tasks.filter((t) => t.status === 'In Review').length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  const stats = [
    { label: 'Total', value: total, color: 'text-white' },
    { label: 'To Do', value: toDo, color: 'text-slate-400' },
    { label: 'In Progress', value: inProg, color: 'text-blue-400' },
    { label: 'In Review', value: inReview, color: 'text-amber-400' },
    { label: 'Completed', value: done, color: 'text-green-400' },
  ]

  return (
    <div className="bg-slate-800/60 border border-slate-700/50 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Sprint Progress</h3>
        <Badge className="bg-blue-600/20 text-blue-400 border border-blue-500/30 hover:bg-blue-600/30">{pct}% Complete</Badge>
      </div>
      <Progress value={pct} className="h-2 mb-4 bg-slate-700" />
      <div className="grid grid-cols-5 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="text-center">
            <div className={cn('text-2xl font-bold', s.color)}>{s.value}</div>
            <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function TaskCard({ task, onClick }: { task: TaskItem; onClick: () => void }) {
  const tc = typeConfig(task.type)
  return (
    <div onClick={onClick} className="bg-slate-800 border border-slate-700/60 rounded-lg p-3 cursor-pointer hover:border-blue-500/40 hover:bg-slate-750 transition-all duration-200 group">
      <div className="flex items-start justify-between mb-2">
        <Badge className={cn('text-xs border px-1.5 py-0.5 flex items-center gap-1', tc.bg, tc.color)}>
          {tc.icon}
          <span>{task.type}</span>
        </Badge>
        <Badge variant="outline" className="text-xs text-gray-400 border-slate-600 px-1.5 py-0.5">{task.story_points} SP</Badge>
      </div>
      <h4 className="text-sm font-medium text-gray-200 mb-2 group-hover:text-white transition-colors leading-snug">{task.title}</h4>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {priorityIcon(task.priority)}
          <span className={cn('text-xs', priorityLabel(task.priority))}>{task.priority}</span>
        </div>
        <Avatar className="h-6 w-6">
          <AvatarFallback className={cn('text-[10px] text-white', avatarColor(task.assignee))}>{getInitials(task.assignee)}</AvatarFallback>
        </Avatar>
      </div>
    </div>
  )
}

function KanbanColumn({ status, tasks, onTaskClick }: { status: string; tasks: TaskItem[]; onTaskClick: (t: TaskItem) => void }) {
  const filtered = tasks.filter((t) => t.status === status)
  return (
    <div className="flex flex-col min-w-[260px] flex-1">
      <div className="flex items-center gap-2 mb-3 px-1">
        <div className={cn('w-2.5 h-2.5 rounded-full', statusHeaderColor(status))} />
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">{status}</h3>
        <Badge variant="outline" className="text-xs text-gray-500 border-slate-600 ml-auto">{filtered.length}</Badge>
      </div>
      <ScrollArea className="flex-1">
        <div className="space-y-2.5 pr-1 pb-2">
          {filtered.map((task) => (
            <TaskCard key={task.id} task={task} onClick={() => onTaskClick(task)} />
          ))}
          {filtered.length === 0 && (
            <div className="border border-dashed border-slate-700 rounded-lg p-4 text-center text-xs text-gray-600">No tasks</div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function ChatResponseView({ parsed }: { parsed: AgentParsed | null }) {
  if (!parsed) return null

  return (
    <div className="space-y-3">
      {parsed.message && (
        <div className="text-sm text-gray-300">{renderMarkdown(parsed.message)}</div>
      )}

      {parsed.action_type === 'create_task' && parsed.task_data && (
        <div className="bg-slate-700/50 border border-slate-600/50 rounded-lg p-3 space-y-1.5">
          <div className="flex items-center gap-2 mb-1">
            <BiTask className="text-blue-400" size={14} />
            <span className="text-xs font-semibold text-blue-400 uppercase">Created Task</span>
          </div>
          <p className="text-sm font-medium text-gray-200">{parsed.task_data.title}</p>
          <div className="flex flex-wrap gap-1.5">
            <Badge className={cn('text-xs border px-1.5 py-0.5', typeConfig(parsed.task_data.type).bg, typeConfig(parsed.task_data.type).color)}>{parsed.task_data.type}</Badge>
            <Badge variant="outline" className="text-xs border-slate-600 text-gray-400">{parsed.task_data.priority}</Badge>
            <Badge variant="outline" className="text-xs border-slate-600 text-gray-400">{parsed.task_data.status}</Badge>
            <Badge variant="outline" className="text-xs border-slate-600 text-gray-400">{parsed.task_data.story_points} SP</Badge>
          </div>
          <p className="text-xs text-gray-500">{parsed.task_data.assignee} | {parsed.task_data.sprint}</p>
        </div>
      )}

      {parsed.action_type === 'sprint_summary' && parsed.summary_data && (
        <div className="bg-slate-700/50 border border-slate-600/50 rounded-lg p-3 space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <MdDashboard className="text-amber-400" size={14} />
            <span className="text-xs font-semibold text-amber-400 uppercase">Sprint Summary</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="text-center"><div className="text-lg font-bold text-white">{parsed.summary_data.total_tasks}</div><div className="text-[10px] text-gray-500">Total</div></div>
            <div className="text-center"><div className="text-lg font-bold text-green-400">{parsed.summary_data.completed}</div><div className="text-[10px] text-gray-500">Done</div></div>
            <div className="text-center"><div className="text-lg font-bold text-blue-400">{parsed.summary_data.in_progress}</div><div className="text-[10px] text-gray-500">In Prog</div></div>
          </div>
          <Progress value={parsed.summary_data.completion_percentage} className="h-1.5 bg-slate-600" />
          {Array.isArray(parsed.summary_data?.insights) && parsed.summary_data.insights.length > 0 && (
            <ul className="space-y-1 mt-1">
              {parsed.summary_data.insights.map((ins, idx) => (
                <li key={idx} className="text-xs text-gray-400 flex items-start gap-1.5"><HiOutlineSparkles className="text-amber-400 mt-0.5 flex-shrink-0" size={10} /><span>{ins}</span></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {parsed.action_type === 'project_insight' && parsed.summary_data && Array.isArray(parsed.summary_data?.insights) && (
        <div className="bg-slate-700/50 border border-slate-600/50 rounded-lg p-3 space-y-1.5">
          <div className="flex items-center gap-2 mb-1">
            <HiOutlineSparkles className="text-purple-400" size={14} />
            <span className="text-xs font-semibold text-purple-400 uppercase">Insights</span>
          </div>
          <ul className="space-y-1">
            {parsed.summary_data.insights.map((ins, idx) => (
              <li key={idx} className="text-xs text-gray-300 flex items-start gap-1.5"><span className="text-purple-400 mt-0.5">-</span><span>{ins}</span></li>
            ))}
          </ul>
        </div>
      )}

      {parsed.action_type === 'task_list' && Array.isArray(parsed.tasks_list) && parsed.tasks_list.length > 0 && (
        <div className="bg-slate-700/50 border border-slate-600/50 rounded-lg p-3 space-y-1.5">
          <div className="flex items-center gap-2 mb-1">
            <BsListTask className="text-cyan-400" size={14} />
            <span className="text-xs font-semibold text-cyan-400 uppercase">Tasks</span>
          </div>
          <div className="space-y-1.5">
            {parsed.tasks_list.map((t, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-slate-600/30 last:border-0">
                <div className="flex items-center gap-1.5">
                  {priorityIcon(t.priority)}
                  <span className="text-gray-300">{t.title}</span>
                </div>
                <Badge variant="outline" className="text-[10px] border-slate-600 text-gray-500">{t.status}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
export default function Page() {
  // Tasks state
  const [tasks, setTasks] = useState<TaskItem[]>(SAMPLE_TASKS)

  // Navigation
  const [activeNav, setActiveNav] = useState<'board' | 'backlog' | 'sprint' | 'assistant'>('board')

  // Create issue dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    type: 'Task',
    priority: 'Medium',
    assignee: '',
    sprint: 'Sprint 12',
    story_points: 3,
  })
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createSuccess, setCreateSuccess] = useState('')

  // Task detail
  const [detailTask, setDetailTask] = useState<TaskItem | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailInsight, setDetailInsight] = useState('')

  // AI chat
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Summary loading
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // ---------------------------------------------------------------------------
  // Create Issue Handler
  // ---------------------------------------------------------------------------
  const handleCreateIssue = useCallback(async () => {
    if (!createForm.title.trim()) {
      setCreateError('Title is required')
      return
    }
    setCreateLoading(true)
    setCreateError('')
    setCreateSuccess('')
    setActiveAgentId(AGENT_ID)

    const msg = `Create a new task: Title: ${createForm.title}, Description: ${createForm.description || 'No description'}, Type: ${createForm.type}, Priority: ${createForm.priority}, Assignee: ${createForm.assignee || 'Unassigned'}, Sprint: ${createForm.sprint}, Story Points: ${createForm.story_points}`

    try {
      const result = await callAIAgent(msg, AGENT_ID)
      setActiveAgentId(null)

      if (result.success) {
        const parsed = parseAgentResponse(result)
        const td = parsed?.task_data

        const newTask: TaskItem = {
          id: generateId(),
          title: td?.title ?? createForm.title,
          description: td?.description ?? createForm.description,
          priority: td?.priority ?? createForm.priority,
          status: td?.status ?? 'To Do',
          type: td?.type ?? createForm.type,
          assignee: td?.assignee ?? createForm.assignee,
          sprint: td?.sprint ?? createForm.sprint,
          story_points: td?.story_points ?? createForm.story_points,
        }

        setTasks((prev) => [...prev, newTask])
        setCreateSuccess('Task created successfully')
        setCreateForm({ title: '', description: '', type: 'Task', priority: 'Medium', assignee: '', sprint: 'Sprint 12', story_points: 3 })
        setTimeout(() => {
          setCreateOpen(false)
          setCreateSuccess('')
        }, 1200)
      } else {
        setCreateError(result.error ?? 'Failed to create task')
      }
    } catch {
      setCreateError('Network error, please try again')
    }
    setCreateLoading(false)
  }, [createForm])

  // ---------------------------------------------------------------------------
  // Get Sprint Summary
  // ---------------------------------------------------------------------------
  const handleGetSummary = useCallback(async () => {
    setSummaryLoading(true)
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent('Give me a sprint summary for the current sprint with completion metrics and insights', AGENT_ID)
      setActiveAgentId(null)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        if (parsed?.summary_data) {
          setSummaryData(parsed.summary_data)
        }
      }
    } catch {
      // silent
    }
    setSummaryLoading(false)
  }, [])

  // ---------------------------------------------------------------------------
  // Chat Handler
  // ---------------------------------------------------------------------------
  const handleChatSend = useCallback(async () => {
    if (!chatInput.trim() || chatLoading) return
    const userMsg: ChatMessage = { id: generateId(), role: 'user', text: chatInput.trim(), parsed: null }
    setChatMessages((prev) => [...prev, userMsg])
    const inputText = chatInput.trim()
    setChatInput('')
    setChatLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(inputText, AGENT_ID)
      setActiveAgentId(null)
      const parsed = parseAgentResponse(result)

      const aiMsg: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        text: parsed?.message ?? result?.response?.message ?? 'I received your request.',
        parsed,
      }
      setChatMessages((prev) => [...prev, aiMsg])

      // Side-effects: add tasks or update summary
      if (parsed?.action_type === 'create_task' && parsed.task_data) {
        const newTask: TaskItem = {
          id: generateId(),
          title: parsed.task_data.title,
          description: parsed.task_data.description ?? '',
          priority: parsed.task_data.priority ?? 'Medium',
          status: parsed.task_data.status ?? 'To Do',
          type: parsed.task_data.type ?? 'Task',
          assignee: parsed.task_data.assignee ?? 'Unassigned',
          sprint: parsed.task_data.sprint ?? 'Sprint 12',
          story_points: parsed.task_data.story_points ?? 0,
        }
        setTasks((prev) => [...prev, newTask])
      }

      if (parsed?.summary_data) {
        setSummaryData(parsed.summary_data)
      }
    } catch {
      setChatMessages((prev) => [...prev, { id: generateId(), role: 'assistant', text: 'Sorry, there was an error processing your request.', parsed: null }])
    }
    setChatLoading(false)
  }, [chatInput, chatLoading])

  // ---------------------------------------------------------------------------
  // Task Detail - Ask AI
  // ---------------------------------------------------------------------------
  const handleAskAboutTask = useCallback(async (task: TaskItem) => {
    setDetailLoading(true)
    setDetailInsight('')
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(`Provide insights and suggestions for this task: "${task.title}" which is a ${task.type} with ${task.priority} priority, currently ${task.status}, assigned to ${task.assignee} with ${task.story_points} story points. Description: ${task.description}`, AGENT_ID)
      setActiveAgentId(null)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        setDetailInsight(parsed?.message ?? 'No insights available.')
      } else {
        setDetailInsight('Could not get insights at this time.')
      }
    } catch {
      setDetailInsight('Network error occurred.')
    }
    setDetailLoading(false)
  }, [])

  // ---------------------------------------------------------------------------
  // Move Task
  // ---------------------------------------------------------------------------
  const handleMoveTask = useCallback((taskId: string, newStatus: string) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)))
    setDetailTask((prev) => (prev && prev.id === taskId ? { ...prev, status: newStatus } : prev))
  }, [])

  // ---------------------------------------------------------------------------
  // Quick Prompts
  // ---------------------------------------------------------------------------
  const quickPrompts = [
    'Give me a sprint summary',
    'What are the high priority tasks?',
    'Show all bugs in this sprint',
    'Suggest task priorities',
  ]

  // ---------------------------------------------------------------------------
  // Sidebar Nav Items
  // ---------------------------------------------------------------------------
  const navItems = [
    { key: 'board' as const, label: 'Board', icon: <BsKanban size={18} /> },
    { key: 'backlog' as const, label: 'Backlog', icon: <BsListTask size={18} /> },
    { key: 'sprint' as const, label: 'Active Sprint', icon: <MdViewKanban size={18} /> },
    { key: 'assistant' as const, label: 'AI Assistant', icon: <AiOutlineRobot size={18} /> },
  ]

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-950 text-gray-100 flex flex-col">
        {/* ---------------------------------------------------------------- */}
        {/* TOP BAR */}
        {/* ---------------------------------------------------------------- */}
        <header className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between flex-shrink-0 z-20">
          <div className="flex items-center gap-3">
            <VscProject className="text-blue-500" size={24} />
            <h1 className="text-lg font-bold tracking-tight text-white">Jira Dashboard</h1>
            <Separator orientation="vertical" className="h-5 bg-slate-700 mx-1" />
            <Badge className="bg-blue-600/20 text-blue-400 border border-blue-500/30 text-xs hover:bg-blue-600/30">Sprint 12</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="border-slate-700 text-gray-300 hover:bg-slate-800 hover:text-white gap-1.5" onClick={handleGetSummary} disabled={summaryLoading}>
              {summaryLoading ? <RiLoader4Line className="animate-spin" size={14} /> : <MdDashboard size={14} />}
              <span className="hidden sm:inline">Get Summary</span>
            </Button>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                  <IoMdAdd size={16} />
                  <span className="hidden sm:inline">Create Issue</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-slate-900 border-slate-700 text-gray-100 sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="text-gray-100">Create New Issue</DialogTitle>
                  <DialogDescription className="text-gray-400">Fill in the details below to create a new task.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 mt-2">
                  <div>
                    <Label className="text-xs text-gray-400 mb-1 block">Title *</Label>
                    <Input placeholder="Enter task title" className="bg-slate-800 border-slate-700 text-gray-100 placeholder:text-gray-600" value={createForm.title} onChange={(e) => setCreateForm((prev) => ({ ...prev, title: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-400 mb-1 block">Description</Label>
                    <Textarea placeholder="Describe the task..." className="bg-slate-800 border-slate-700 text-gray-100 placeholder:text-gray-600 min-h-[80px]" value={createForm.description} onChange={(e) => setCreateForm((prev) => ({ ...prev, description: e.target.value }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs text-gray-400 mb-1 block">Type</Label>
                      <Select value={createForm.type} onValueChange={(v) => setCreateForm((prev) => ({ ...prev, type: v }))}>
                        <SelectTrigger className="bg-slate-800 border-slate-700 text-gray-100"><SelectValue /></SelectTrigger>
                        <SelectContent className="bg-slate-800 border-slate-700 text-gray-100">
                          <SelectItem value="Bug">Bug</SelectItem>
                          <SelectItem value="Feature">Feature</SelectItem>
                          <SelectItem value="Story">Story</SelectItem>
                          <SelectItem value="Task">Task</SelectItem>
                          <SelectItem value="Epic">Epic</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-gray-400 mb-1 block">Priority</Label>
                      <Select value={createForm.priority} onValueChange={(v) => setCreateForm((prev) => ({ ...prev, priority: v }))}>
                        <SelectTrigger className="bg-slate-800 border-slate-700 text-gray-100"><SelectValue /></SelectTrigger>
                        <SelectContent className="bg-slate-800 border-slate-700 text-gray-100">
                          <SelectItem value="Critical">Critical</SelectItem>
                          <SelectItem value="High">High</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="Low">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs text-gray-400 mb-1 block">Assignee</Label>
                      <Input placeholder="e.g. Alex M." className="bg-slate-800 border-slate-700 text-gray-100 placeholder:text-gray-600" value={createForm.assignee} onChange={(e) => setCreateForm((prev) => ({ ...prev, assignee: e.target.value }))} />
                    </div>
                    <div>
                      <Label className="text-xs text-gray-400 mb-1 block">Story Points</Label>
                      <Input type="number" min={0} max={21} className="bg-slate-800 border-slate-700 text-gray-100" value={createForm.story_points} onChange={(e) => setCreateForm((prev) => ({ ...prev, story_points: parseInt(e.target.value) || 0 }))} />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-400 mb-1 block">Sprint</Label>
                    <Input placeholder="Sprint 12" className="bg-slate-800 border-slate-700 text-gray-100 placeholder:text-gray-600" value={createForm.sprint} onChange={(e) => setCreateForm((prev) => ({ ...prev, sprint: e.target.value }))} />
                  </div>

                  {createError && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-2 py-1.5">{createError}</p>}
                  {createSuccess && <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded px-2 py-1.5">{createSuccess}</p>}
                </div>
                <DialogFooter className="mt-3">
                  <Button variant="outline" className="border-slate-700 text-gray-300 hover:bg-slate-800" onClick={() => setCreateOpen(false)}>Cancel</Button>
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5" onClick={handleCreateIssue} disabled={createLoading || !createForm.title.trim()}>
                    {createLoading ? <RiLoader4Line className="animate-spin" size={14} /> : <IoMdAdd size={14} />}
                    Create
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* AI Chat toggle */}
            <Button size="sm" variant={chatOpen ? 'default' : 'outline'} className={cn(chatOpen ? 'bg-purple-600 hover:bg-purple-700 text-white' : 'border-slate-700 text-gray-300 hover:bg-slate-800 hover:text-white', 'gap-1.5')} onClick={() => { setChatOpen(!chatOpen); if (!chatOpen) setActiveNav('assistant') }}>
              <AiOutlineRobot size={16} />
              <span className="hidden sm:inline">AI</span>
            </Button>
          </div>
        </header>

        {/* ---------------------------------------------------------------- */}
        {/* BODY */}
        {/* ---------------------------------------------------------------- */}
        <div className="flex flex-1 overflow-hidden">
          {/* LEFT SIDEBAR */}
          <aside className="w-14 lg:w-52 bg-slate-900 border-r border-slate-800 flex-shrink-0 flex flex-col">
            <div className="p-3 hidden lg:block">
              <div className="flex items-center gap-2 mb-1">
                <VscProject className="text-blue-500" size={16} />
                <span className="text-sm font-semibold text-gray-200">Project Alpha</span>
              </div>
              <span className="text-[10px] text-gray-500 uppercase tracking-wider">PA - Software Project</span>
            </div>
            <Separator className="bg-slate-800 hidden lg:block" />
            <nav className="flex-1 py-2">
              {navItems.map((item) => (
                <button key={item.key} onClick={() => { setActiveNav(item.key); if (item.key === 'assistant') setChatOpen(true) }} className={cn('w-full flex items-center gap-3 px-3 lg:px-4 py-2.5 text-sm transition-colors', activeNav === item.key ? 'bg-blue-600/10 text-blue-400 border-r-2 border-blue-500' : 'text-gray-400 hover:bg-slate-800 hover:text-gray-200')}>
                  {item.icon}
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              ))}
            </nav>

            {/* Agent Status */}
            <div className="p-2 lg:p-3 border-t border-slate-800">
              <div className="hidden lg:block mb-1.5">
                <span className="text-[10px] text-gray-600 uppercase tracking-wider">Agent Status</span>
              </div>
              <div className="flex items-center gap-2 px-1">
                <div className={cn('w-2 h-2 rounded-full', activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-slate-600')} />
                <span className="text-[11px] text-gray-500 hidden lg:inline">{activeAgentId ? 'Processing...' : 'Ready'}</span>
              </div>
              <div className="hidden lg:block mt-1.5">
                <span className="text-[10px] text-gray-600 break-all">Jira Dashboard Assistant</span>
              </div>
            </div>
          </aside>

          {/* MAIN CONTENT */}
          <main className="flex-1 overflow-hidden flex flex-col">
            {/* Sprint stats */}
            <div className="p-4 flex-shrink-0">
              {summaryData ? (
                <div className="bg-slate-800/60 border border-slate-700/50 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Sprint Progress (AI Summary)</h3>
                    <Badge className="bg-blue-600/20 text-blue-400 border border-blue-500/30 hover:bg-blue-600/30">{summaryData.completion_percentage}% Complete</Badge>
                  </div>
                  <Progress value={summaryData.completion_percentage} className="h-2 mb-4 bg-slate-700" />
                  <div className="grid grid-cols-5 gap-3">
                    <div className="text-center"><div className="text-2xl font-bold text-white">{summaryData.total_tasks}</div><div className="text-xs text-gray-500 mt-0.5">Total</div></div>
                    <div className="text-center"><div className="text-2xl font-bold text-slate-400">{summaryData.to_do}</div><div className="text-xs text-gray-500 mt-0.5">To Do</div></div>
                    <div className="text-center"><div className="text-2xl font-bold text-blue-400">{summaryData.in_progress}</div><div className="text-xs text-gray-500 mt-0.5">In Progress</div></div>
                    <div className="text-center"><div className="text-2xl font-bold text-amber-400">{summaryData.in_review}</div><div className="text-xs text-gray-500 mt-0.5">In Review</div></div>
                    <div className="text-center"><div className="text-2xl font-bold text-green-400">{summaryData.completed}</div><div className="text-xs text-gray-500 mt-0.5">Completed</div></div>
                  </div>
                  {Array.isArray(summaryData?.insights) && summaryData.insights.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-700/50">
                      <span className="text-[10px] text-gray-500 uppercase tracking-wider">AI Insights</span>
                      <ul className="mt-1 space-y-1">
                        {summaryData.insights.map((ins, idx) => (
                          <li key={idx} className="text-xs text-gray-400 flex items-start gap-1.5"><HiOutlineSparkles className="text-amber-400 mt-0.5 flex-shrink-0" size={10} /><span>{ins}</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <SprintStatsBar tasks={tasks} />
              )}
            </div>

            {/* KANBAN BOARD */}
            <div className="flex-1 overflow-auto px-4 pb-4">
              <div className="flex gap-4 h-full min-h-[400px]">
                {STATUS_COLUMNS.map((status) => (
                  <KanbanColumn key={status} status={status} tasks={tasks} onTaskClick={(t) => { setDetailTask(t); setDetailOpen(true); setDetailInsight('') }} />
                ))}
              </div>
            </div>
          </main>

          {/* AI ASSISTANT PANEL */}
          {chatOpen && (
            <aside className="w-80 lg:w-96 bg-slate-900 border-l border-slate-800 flex flex-col flex-shrink-0">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <AiOutlineRobot className="text-purple-400" size={18} />
                  <h2 className="text-sm font-semibold text-gray-200">AI Assistant</h2>
                </div>
                <Button size="sm" variant="ghost" className="text-gray-500 hover:text-gray-300 h-7 w-7 p-0" onClick={() => setChatOpen(false)}>
                  <span className="text-lg leading-none">&times;</span>
                </Button>
              </div>

              {/* Quick prompts */}
              {chatMessages.length === 0 && (
                <div className="p-3 space-y-2 border-b border-slate-800 flex-shrink-0">
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider">Quick Prompts</span>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPrompts.map((prompt, idx) => (
                      <button key={idx} onClick={() => { setChatInput(prompt) }} className="text-[11px] bg-slate-800 text-gray-400 hover:text-blue-400 hover:bg-slate-700 px-2.5 py-1.5 rounded-md transition-colors border border-slate-700/50">{prompt}</button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat messages */}
              <ScrollArea className="flex-1 p-3">
                <div className="space-y-3">
                  {chatMessages.length === 0 && (
                    <div className="text-center py-8">
                      <AiOutlineRobot className="mx-auto text-slate-700 mb-3" size={40} />
                      <p className="text-sm text-gray-500">Ask me about your tasks, sprints, or request insights.</p>
                    </div>
                  )}
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                      <div className={cn('max-w-[90%] rounded-lg px-3 py-2', msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-800 border border-slate-700/50 text-gray-300')}>
                        {msg.role === 'user' ? (
                          <p className="text-sm">{msg.text}</p>
                        ) : (
                          <ChatResponseView parsed={msg.parsed} />
                        )}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-800 border border-slate-700/50 rounded-lg px-3 py-2 flex items-center gap-2">
                        <RiLoader4Line className="animate-spin text-purple-400" size={14} />
                        <span className="text-xs text-gray-400">Thinking...</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              </ScrollArea>

              {/* Input */}
              <div className="p-3 border-t border-slate-800 flex-shrink-0">
                <div className="flex gap-2">
                  <Input placeholder="Ask about tasks, sprints..." className="bg-slate-800 border-slate-700 text-gray-100 placeholder:text-gray-600 text-sm flex-1" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend() } }} disabled={chatLoading} />
                  <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white h-9 w-9 p-0 flex-shrink-0" onClick={handleChatSend} disabled={chatLoading || !chatInput.trim()}>
                    {chatLoading ? <RiLoader4Line className="animate-spin" size={14} /> : <AiOutlineSend size={14} />}
                  </Button>
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* TASK DETAIL DIALOG */}
        {/* ---------------------------------------------------------------- */}
        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
          <DialogContent className="bg-slate-900 border-slate-700 text-gray-100 sm:max-w-xl max-h-[85vh] overflow-y-auto">
            {detailTask && (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge className={cn('text-xs border px-1.5 py-0.5 flex items-center gap-1', typeConfig(detailTask.type).bg, typeConfig(detailTask.type).color)}>
                      {typeConfig(detailTask.type).icon}
                      <span>{detailTask.type}</span>
                    </Badge>
                    <Badge variant="outline" className="text-xs border-slate-600 text-gray-400">{detailTask.id.toUpperCase()}</Badge>
                  </div>
                  <DialogTitle className="text-lg text-gray-100">{detailTask.title}</DialogTitle>
                  <DialogDescription className="text-gray-400 text-sm">{detailTask.description || 'No description provided.'}</DialogDescription>
                </DialogHeader>

                <Separator className="bg-slate-800 my-2" />

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-1">Status</span>
                    <Badge className={cn('border', statusColor(detailTask.status), 'bg-transparent text-gray-300')}>{detailTask.status}</Badge>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-1">Priority</span>
                    <div className="flex items-center gap-1.5">
                      {priorityIcon(detailTask.priority)}
                      <span className={cn('text-sm', priorityLabel(detailTask.priority))}>{detailTask.priority}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-1">Assignee</span>
                    <div className="flex items-center gap-1.5">
                      <Avatar className="h-5 w-5"><AvatarFallback className={cn('text-[9px] text-white', avatarColor(detailTask.assignee))}>{getInitials(detailTask.assignee)}</AvatarFallback></Avatar>
                      <span className="text-gray-300">{detailTask.assignee || 'Unassigned'}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-1">Story Points</span>
                    <Badge variant="outline" className="border-slate-600 text-gray-300">{detailTask.story_points} SP</Badge>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-1">Sprint</span>
                    <span className="text-gray-300">{detailTask.sprint}</span>
                  </div>
                </div>

                <Separator className="bg-slate-800 my-2" />

                {/* Move status */}
                <div>
                  <span className="text-[10px] text-gray-600 uppercase tracking-wider block mb-2">Move To</span>
                  <div className="flex flex-wrap gap-2">
                    {STATUS_COLUMNS.filter((s) => s !== detailTask.status).map((s) => (
                      <Button key={s} size="sm" variant="outline" className="text-xs border-slate-700 text-gray-400 hover:bg-slate-800 hover:text-white" onClick={() => handleMoveTask(detailTask.id, s)}>{s}</Button>
                    ))}
                  </div>
                </div>

                <Separator className="bg-slate-800 my-2" />

                {/* Ask AI */}
                <div>
                  <Button size="sm" className="bg-purple-600/80 hover:bg-purple-600 text-white gap-1.5 mb-2" onClick={() => handleAskAboutTask(detailTask)} disabled={detailLoading}>
                    {detailLoading ? <RiLoader4Line className="animate-spin" size={14} /> : <HiOutlineSparkles size={14} />}
                    Ask AI About This Task
                  </Button>
                  {detailInsight && (
                    <div className="bg-slate-800/60 border border-slate-700/50 rounded-lg p-3 mt-1">
                      <div className="flex items-center gap-1.5 mb-2">
                        <AiOutlineRobot className="text-purple-400" size={12} />
                        <span className="text-[10px] text-purple-400 uppercase tracking-wider font-semibold">AI Insight</span>
                      </div>
                      {renderMarkdown(detailInsight)}
                    </div>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ErrorBoundary>
  )
}
