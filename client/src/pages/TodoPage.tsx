import { useEffect, useState, type FormEvent } from 'react'
import { fieldStyle } from '@/components/ui/Controls'
import { SheetDialog as Modal, useIsPhone } from '@/components/ui/Sheet'
import { useSearchParams } from 'react-router-dom'
import api from '@/api/client'
import type { TaskList, Group } from '@/types'
import Button from '@/components/ui/Button'
import ShoppingLists from '@/components/ShoppingLists'
import TaskBoard from '@/components/TaskBoard'
import { useAuthStore } from '@/store/authStore'

const inputStyle: React.CSSProperties = fieldStyle

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 650,
  color: 'var(--text-2)',
  marginBottom: 6,
}

// ── Tasks column ──────────────────────────────────────────────────────────────
function TasksTab({ createListOpen, setCreateListOpen, onCount }: {
  createListOpen: boolean
  setCreateListOpen: (open: boolean) => void
  onCount: (open: number) => void
}) {
  const currentUserId = useAuthStore((s) => s.userId)
  const [taskLists, setTaskLists] = useState<TaskList[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [listForm, setListForm] = useState({ title: '', description: '', groups_id: '' })
  const [saving, setSaving] = useState(false)

  async function load() {
    try {
      const { data } = await api.get('/todo')
      setLoadError(!data.success)
      if (data.success) {
        const lists: TaskList[] = data.yourTaskLists ?? []
        const gs: Group[] = data.groupTagObj?.map((g: { gid: string; tag: string }) => ({
          groups_id: g.gid,
          groups_title: g.tag,
          groups_description: '',
          tag_name: g.tag,
        })) ?? []
        setTaskLists(lists)
        setGroups(gs)
        onCount(lists.reduce((n, tl) => n + tl.taskItems.filter(t => !t.is_completed).length, 0))
      }
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleCreateList(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api.post('/createTaskList', listForm)
      setCreateListOpen(false)
      setListForm({ title: '', description: '', groups_id: '' })
      load()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {loadError && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', marginBottom: 12, borderRadius: 12, background: 'var(--fill)', color: 'var(--text-2)', fontSize: 14 }}>
          Couldn't load your tasks.
          <Button variant="outline" size="sm" onClick={load}>Retry</Button>
        </div>
      )}
      {loading ? (
        <p style={{ fontSize: 14, color: 'var(--text-3)', padding: '24px 0' }}>Loading…</p>
      ) : taskLists.length > 0 ? (
        <TaskBoard taskLists={taskLists} groups={groups} currentUserId={currentUserId} onChanged={load} />
      ) : !loadError && (
        <div style={{ padding: '32px 8px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <p style={{ fontSize: 14, color: 'var(--text-3)' }}>No task lists yet.</p>
          <Button variant="secondary" icon="plus" onClick={() => setCreateListOpen(true)}>New list</Button>
        </div>
      )}

      {/* Create list modal */}
      {createListOpen && (
        <Modal title="New task list" onClose={() => setCreateListOpen(false)}>
          <form onSubmit={handleCreateList} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={labelStyle}>Title</label>
              <input
                required
                value={listForm.title}
                onChange={(e) => setListForm((p) => ({ ...p, title: e.target.value }))}
                style={inputStyle}
                placeholder="My task list"
              />
            </div>
            <div>
              <label style={labelStyle}>Group</label>
              <select
                required
                value={listForm.groups_id}
                onChange={(e) => setListForm((p) => ({ ...p, groups_id: e.target.value }))}
                style={{ ...inputStyle }}
              >
                <option value="">Select a group</option>
                {groups.map((g) => (
                  <option key={g.groups_id} value={g.groups_id}>{g.tag_name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <Button type="submit" variant="primary" full disabled={saving}>
                {saving ? 'Creating…' : 'Create'}
              </Button>
              <Button type="button" variant="secondary" full onClick={() => setCreateListOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

/** The page title doubles as the Tasks / Shopping switch */
function TitleSwitch({ tab, onChange }: { tab: 'tasks' | 'shopping'; onChange: (tab: 'tasks' | 'shopping') => void }) {
  return (
    <h1 className="page-title" style={{ display: 'flex', gap: 16 }}>
      {([['tasks', 'Tasks'], ['shopping', 'Shopping']] as const).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={tab === value} onClick={() => onChange(value)} style={{
          font: 'inherit', letterSpacing: 'inherit', minHeight: 44, padding: 0, border: 0, background: 'transparent', cursor: 'pointer',
          color: tab === value ? 'var(--text-1)' : 'var(--text-3)',
        }}>{label}</button>
      ))}
    </h1>
  )
}

export default function TodoPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'shopping' ? 'shopping' : 'tasks'
  const phone = useIsPhone()
  const [createListOpen, setCreateListOpen] = useState(false)
  const [openCount, setOpenCount] = useState(0)

  const title = <TitleSwitch tab={tab} onChange={(v) => setParams(v === 'shopping' ? { tab: 'shopping' } : {}, { replace: true })} />
  const tasks = <TasksTab createListOpen={createListOpen} setCreateListOpen={setCreateListOpen} onCount={setOpenCount} />

  if (phone) {
    return (
      <div>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 16px' }}>
          {title}
          {tab === 'tasks' && <Button variant="secondary" size="sm" icon="plus" onClick={() => setCreateListOpen(true)}>New list</Button>}
        </header>
        {tab === 'shopping' ? <ShoppingLists /> : <div style={{ padding: '4px 16px 32px' }}>{tasks}</div>}
      </div>
    )
  }

  return (
    <div>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '6px 16px 6px 24px', borderBottom: '1px solid var(--border)' }}>
        {title}
        <div style={{ flex: 1 }} />
        {tab === 'tasks' && (
          <>
            <span style={{ fontSize: 13, color: 'var(--text-3)' }}>{openCount} open task{openCount === 1 ? '' : 's'}</span>
            <Button variant="primary" icon="plus" onClick={() => setCreateListOpen(true)}>New list</Button>
          </>
        )}
      </header>
      {tab === 'shopping' ? (
        <div style={{ maxWidth: 680, padding: '16px 8px 40px' }}><ShoppingLists /></div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 32, padding: 24 }}>
          <div style={{ flex: '999 1 420px', minWidth: 0, maxWidth: 680 }}>{tasks}</div>
          <aside style={{ flex: '1 1 300px', maxWidth: 360, minWidth: 0, background: 'var(--bg-deep)', borderRadius: 14, padding: 16, boxSizing: 'border-box' }}>
            <ShoppingLists compact />
          </aside>
        </div>
      )}
    </div>
  )
}
