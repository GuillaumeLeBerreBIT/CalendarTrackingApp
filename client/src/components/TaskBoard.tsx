// Tasks grouped Today / Later / Done across task lists. Used on the Tasks page and in a group's Tasks tab.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import api from '@/api/client'
import type { Group, Task, TaskList } from '@/types'
import Icon from '@/components/ui/Icon'
import Menu from '@/components/ui/Menu'
import Sheet from '@/components/ui/Sheet'
import { AvatarStack } from '@/components/ui/Avatar'
import { Pill } from '@/components/ui/Primitives'
import { fieldStyle, quickFieldWrap, quickFieldInput } from '@/components/ui/Controls'
import { errorText } from '@/components/QuickAddInput'
import EventFormModal from '@/components/EventFormModal'
import { groupColorById } from '@/pages/GroupsPage'
import { bucketTasks, dueLabel } from '@/lib/taskBuckets'

type ListedTask = Task & { listId: string; listTitle: string; groupId: string }
type BucketKey = 'today' | 'later' | 'done'

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }

function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Some task endpoints answer 200 with success: false */
function assertOk(data: { success?: boolean; error?: string; message?: string }) {
  if (data?.success === false) throw new Error(data.error || data.message || 'Something went wrong')
}

export default function TaskBoard({ taskLists, groups, currentUserId, onChanged }: {
  taskLists: TaskList[]
  /** Calendars offered when a task is put on the calendar */
  groups: Group[]
  currentUserId?: string | null
  onChanged: () => Promise<unknown> | void
}) {
  const [listId, setListId] = useState<string | null>(null)
  const [closed, setClosed] = useState<Record<BucketKey, boolean>>({ today: false, later: false, done: true })
  // Ticks show at once; the reload that follows replaces them with the saved state.
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<ListedTask | 'new' | null>(null)
  const [scheduling, setScheduling] = useState<ListedTask | null>(null)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => { setTicks({}) }, [taskLists])

  const active = taskLists.find((l) => l.taskListInfo.idTl === listId) ?? null
  const targetId = String(active?.taskListInfo.idTl ?? (target || taskLists[0]?.taskListInfo.idTl) ?? '')
  const today = localToday()

  const buckets = useMemo(() => {
    const tasks: ListedTask[] = (active ? [active] : taskLists).flatMap((l) => l.taskItems.map((t) => ({
      ...t,
      is_completed: ticks[t.task_id] ?? t.is_completed,
      listId: String(l.taskListInfo.idTl),
      listTitle: l.taskListInfo.title,
      groupId: String(l.taskListInfo.idG),
    })))
    return bucketTasks(tasks, today)
  }, [active, taskLists, ticks, today])

  async function run(action: () => Promise<{ data: { success?: boolean; error?: string; message?: string } }>) {
    setError('')
    try {
      assertOk((await action()).data)
      await onChanged()
      return true
    } catch (err) {
      setError(errorText(err))
      return false
    }
  }

  async function toggle(t: ListedTask) {
    setTicks((s) => ({ ...s, [t.task_id]: !t.is_completed }))
    const ok = await run(() => api.patch('/updateTask', { taskId: t.task_id, isCompleted: !t.is_completed }))
    if (!ok) setTicks((s) => ({ ...s, [t.task_id]: t.is_completed }))
  }

  async function quickAdd() {
    const task_title = title.trim()
    if (!task_title || adding) return
    setAdding(true)
    const ok = await run(() => api.post('/createTask', { task_title, task_description: '', priority: 'medium', due_date: '', task_list_id: targetId }))
    if (ok) setTitle('')
    setAdding(false)
  }

  function remove(t: ListedTask) {
    if (window.confirm(`Delete "${t.task_title}"? This cannot be undone.`)) run(() => api.delete(`/task/${t.task_id}`))
  }

  const section = (key: BucketKey, label: string, tasks: ListedTask[]) => tasks.length > 0 && (
    <section key={key}>
      <h2 style={{ margin: 0 }}>
        <button type="button" aria-expanded={!closed[key]} onClick={() => setClosed((c) => ({ ...c, [key]: !c[key] }))} style={{
          display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, padding: 0, border: 0, background: 'transparent',
          fontSize: 13, fontWeight: 600, color: 'var(--text-2)', cursor: 'pointer', letterSpacing: 0,
        }}>
          {label} · {tasks.length}
          <Icon name={closed[key] ? 'chevR' : 'chevD'} size={12} sw={2.2} />
        </button>
      </h2>
      {!closed[key] && tasks.map((t) => (
        <TaskRow
          key={t.task_id}
          task={t}
          meta={[
            t.is_completed ? null : dueLabel(t.due_date, today),
            !t.is_completed && t.priority === 'high' ? 'High' : null,
            !active && taskLists.length > 1 ? t.listTitle : null,
          ].filter(Boolean).join(' · ')}
          overdue={!t.is_completed && !!t.due_date && t.due_date.slice(0, 10) < today}
          onToggle={() => toggle(t)}
          onEdit={() => setEditing(t)}
          onSchedule={() => setScheduling(t)}
          onDelete={() => remove(t)}
        />
      ))}
    </section>
  )

  const empty = buckets.today.length + buckets.later.length + buckets.done.length === 0

  return (
    <div>
      {taskLists.length > 1 && (
        <div className="scroll" role="group" aria-label="Task lists" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 12 }}>
          <Pill on={!active} onClick={() => setListId(null)}>All</Pill>
          {taskLists.map((l) => (
            <Pill key={l.taskListInfo.idTl} on={l === active} dot={groupColorById(l.taskListInfo.idG)} onClick={() => setListId(l.taskListInfo.idTl)}>
              {l.taskListInfo.title} · {l.totalCompletedTasks ?? 0}/{l.totalTasks}
            </Pill>
          ))}
        </div>
      )}

      <div style={{ ...quickFieldWrap, marginBottom: 8 }}>
        <Icon name="plus" size={18} sw={2} style={{ flex: '0 0 18px', color: 'var(--text-3)' }} />
        <input
          data-bare
          value={title}
          disabled={adding}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); quickAdd() } }}
          placeholder="Add a task, press Enter"
          aria-label="Add a task"
          maxLength={200}
          style={{ ...quickFieldInput, flex: 1, minWidth: 0 }}
        />
        {!active && taskLists.length > 1 && (
          <select aria-label="Add to list" value={targetId} onChange={(e) => setTarget(e.target.value)} style={{
            border: 0, background: 'transparent', boxShadow: 'none', color: 'var(--text-2)', fontSize: 13, fontFamily: 'inherit',
            maxWidth: 110, height: 44, cursor: 'pointer',
          }}>
            {taskLists.map((l) => <option key={l.taskListInfo.idTl} value={String(l.taskListInfo.idTl)}>{l.taskListInfo.title}</option>)}
          </select>
        )}
        <button type="button" onClick={() => setEditing('new')} style={{ border: 0, background: 'transparent', color: 'var(--text-2)', fontSize: 13, cursor: 'pointer', height: 44, padding: '0 2px' }}>
          Details
        </button>
      </div>

      {error && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', padding: '4px 0' }}>{error}</p>}
      {empty && <p style={{ fontSize: 14, color: 'var(--text-3)', padding: '20px 0', textAlign: 'center' }}>No tasks yet.</p>}
      {section('today', 'Today', buckets.today)}
      {section('later', 'Later', buckets.later)}
      {section('done', 'Done', buckets.done)}

      {editing && (
        <TaskSheet
          task={editing === 'new' ? null : editing}
          initialTitle={title}
          listId={editing === 'new' ? targetId : editing.listId}
          taskLists={taskLists}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            if (editing === 'new') setTitle('')
            setEditing(null)
            await onChanged()
          }}
        />
      )}

      {scheduling && (
        <EventFormModal
          event={null}
          selectInfo={null}
          groups={groups}
          currentUserId={currentUserId}
          prefill={{ title: scheduling.task_title, date: scheduling.due_date?.slice(0, 10) }}
          onClose={() => setScheduling(null)}
          onSaved={() => setScheduling(null)}
        />
      )}
    </div>
  )
}

function TaskRow({ task, meta, overdue, onToggle, onEdit, onSchedule, onDelete }: {
  task: ListedTask
  meta: string
  overdue: boolean
  onToggle: () => void
  onEdit: () => void
  onSchedule: () => void
  onDelete: () => void
}) {
  const done = task.is_completed
  const assignees = task.assignees ?? []
  return (
    <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
      {/* The box and the title are one target, so ticking off never needs precise aim */}
      <button type="button" aria-pressed={done} aria-label={`${done ? 'Reopen' : 'Complete'} ${task.task_title}`} onClick={onToggle} style={{
        flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 12, minHeight: 48, padding: '10px 0',
        border: 0, background: 'transparent', textAlign: 'left', color: 'var(--text-1)', cursor: 'pointer',
      }}>
        <span aria-hidden="true" style={{
          width: 20, height: 20, marginTop: 1, borderRadius: 6, flex: '0 0 20px', boxSizing: 'border-box',
          border: done ? 'none' : '1.5px solid var(--border-hi)', background: done ? 'var(--accent)' : 'transparent',
          color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>{done && <Icon name="check" size={12} sw={3.2} />}</span>
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 15, lineHeight: 1.35, overflowWrap: 'anywhere', color: done ? 'var(--text-3)' : 'var(--text-1)', textDecoration: done ? 'line-through' : 'none' }}>{task.task_title}</span>
          {task.task_description && <span style={{ fontSize: 13, color: 'var(--text-2)', overflowWrap: 'anywhere' }}>{task.task_description}</span>}
          {meta && <span style={{ fontSize: 13, color: overdue ? 'var(--danger)' : 'var(--text-3)' }}>{meta}</span>}
        </span>
      </button>
      {assignees.length > 0 && (
        <span title={`Assigned to ${assignees.map((a) => a.username).join(', ')}`} style={{ paddingLeft: 8 }}>
          <AvatarStack ids={assignees.map((a) => a.userId)} names={Object.fromEntries(assignees.map((a) => [a.userId, a.username ?? '']))} size={24} max={2} ringColor="var(--bg)" />
        </span>
      )}
      <Menu label={`Options for ${task.task_title}`} items={[
        { label: 'Edit or assign', onSelect: onEdit },
        { label: 'Put on the calendar', onSelect: onSchedule },
        { label: 'Delete task', onSelect: onDelete, danger: true },
      ]} />
    </div>
  )
}

/** Create or edit one task, people included */
function TaskSheet({ task, initialTitle, listId, taskLists, onClose, onSaved }: {
  task: ListedTask | null
  initialTitle: string
  listId: string
  taskLists: TaskList[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    title: task?.task_title ?? initialTitle,
    description: task?.task_description ?? '',
    priority: task?.priority || 'medium',
    due: task?.due_date?.slice(0, 10) ?? '',
    listId,
  })
  const [people, setPeople] = useState<{ userId: string; username: string | null }[]>(task?.assignees ?? [])
  const [chosen, setChosen] = useState<string[]>((task?.assignees ?? []).map((a) => a.userId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    let cancelled = false
    api.get('/membersTaskList', { params: { taskListId: form.listId } })
      .then(({ data }) => { if (!cancelled && data.success) setPeople(data.members ?? []) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [form.listId])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving || !form.title.trim()) return
    setSaving(true)
    setError('')
    const body = { task_title: form.title.trim(), task_description: form.description.trim(), priority: form.priority, due_date: form.due, members: chosen }
    try {
      const { data } = task
        ? await api.patch('/updateTaskDetails', { ...body, task_id: task.task_id })
        : await api.post('/createTask', { ...body, task_list_id: form.listId })
      assertOk(data)
      onSaved()
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <Sheet
      title={task ? 'Edit task' : 'New task'}
      onClose={onClose}
      confirmLabel={saving ? 'Saving…' : task ? 'Save' : 'Add'}
      confirmForm="task-form"
      confirmDisabled={saving || !form.title.trim()}
    >
      <form id="task-form" onSubmit={save} style={{ padding: '8px 16px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label>
          <span style={labelStyle}>Task</span>
          <input required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} style={fieldStyle} />
        </label>
        <label>
          <span style={labelStyle}>Note</span>
          <textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} style={{ ...fieldStyle, resize: 'vertical' }} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
          <label>
            <span style={labelStyle}>Due date</span>
            <input type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} style={fieldStyle} />
          </label>
          <label>
            <span style={labelStyle}>Priority</span>
            <select value={form.priority} onChange={(e) => set({ priority: e.target.value })} style={fieldStyle}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        {!task && taskLists.length > 1 && (
          <label>
            <span style={labelStyle}>List</span>
            {/* People belong to the list's group, so a new list starts without anyone chosen */}
            <select value={form.listId} onChange={(e) => { set({ listId: e.target.value }); setChosen([]); setPeople([]) }} style={fieldStyle}>
              {taskLists.map((l) => <option key={l.taskListInfo.idTl} value={String(l.taskListInfo.idTl)}>{l.taskListInfo.title}</option>)}
            </select>
          </label>
        )}
        {people.length > 0 && (
          <div role="group" aria-label="Assign to">
            <span style={labelStyle}>Assign to</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {people.map((p) => (
                <Pill key={p.userId} on={chosen.includes(p.userId)} onClick={() => setChosen((c) => c.includes(p.userId) ? c.filter((id) => id !== p.userId) : [...c, p.userId])}>
                  {p.username ?? 'Member'}
                </Pill>
              ))}
            </div>
          </div>
        )}
        {error && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{error}</p>}
      </form>
    </Sheet>
  )
}
