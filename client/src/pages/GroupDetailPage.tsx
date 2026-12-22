import { useEffect, useState, type FormEvent } from 'react'
import { fieldStyle } from '@/components/ui/Controls'
import { SheetDialog as Modal } from '@/components/ui/Sheet'
import { useParams, useNavigate } from 'react-router-dom'
import api from '@/api/client'
import type { Member, CalEvent, TaskList, GroupChallenge, Pact } from '@/types'
import { useAuthStore } from '@/store/authStore'
import Icon from '@/components/ui/Icon'
import { Avatar, AvatarStack } from '@/components/ui/Avatar'
import Button, { IconButton } from '@/components/ui/Button'
import { Section, Empty, Progress, Segmented } from '@/components/ui/Primitives'
import { QRCodeSVG } from 'qrcode.react'
import { groupColorById } from './GroupsPage'
import GroupDeletePreview from '@/components/GroupDeletePreview'
import EventFormModal from '@/components/EventFormModal'
import GroupChallengeCard from '@/components/GroupChallengeCard'
import PactModal from '@/components/PactModal'
import PactCelebration from '@/components/PactCelebration'
import EventModal from '@/components/EventModal'
import TaskBoard from '@/components/TaskBoard'
import Menu from '@/components/ui/Menu'
import { needsMyVote } from '@/lib/dateVotes'

const inputStyle: React.CSSProperties = fieldStyle


/** How many upcoming events to list before "Show more" */
const EVENTS_STEP = 10

const swatch: React.CSSProperties = { width: 44, height: 44, padding: 4, border: '1px solid var(--border-2)', borderRadius: 10, background: 'none', cursor: 'pointer', flexShrink: 0 }

// ── Activity feed ─────────────────────────────────────────────────────────────
interface GroupHabit {
  habit_id: number
  user_id: string
  username: string | null
  title: string
  emoji: string
  color: string
  frequency: 'daily' | 'weekly'
  streak: number
  completedToday: boolean
  recentDays: boolean[]
}

interface ActivityItem {
  user_id: string
  username: string
  action_type: 'event_added' | 'task_completed' | 'member_joined' | 'rsvp_going'
  object_title: string
  created_at: string
}

const ACTION_LABELS: Record<ActivityItem['action_type'], string> = {
  event_added:    'added an event',
  task_completed: 'completed a task',
  member_joined:  'joined the group',
  rsvp_going:     'is going to',
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 60) return `${Math.max(diffMin, 1)}m ago`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `${diffH}h ago`
  const diffD = Math.floor(diffH / 24)
  return `${diffD} day${diffD === 1 ? '' : 's'} ago`
}

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 0' }}>
      <div style={{ flexShrink: 0 }}>
        <Avatar id={item.user_id} size={34} label={item.username} name={item.username} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, color: 'var(--text-1)', margin: 0, lineHeight: 1.4 }}>
          <strong style={{ fontWeight: 650 }}>{item.username}</strong>
          {' '}{ACTION_LABELS[item.action_type]}{' '}
          <span style={{ color: 'var(--text-2)' }}>{item.object_title}</span>
        </p>
        <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: '2px 0 0' }}>
          {relativeTime(item.created_at)}
        </p>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
type Tab = 'events' | 'tasks' | 'pacts' | 'members'

/** Another group = a fresh page, so nothing of the previous one stays on screen */
export default function GroupDetailPage() {
  const { groupId } = useParams<{ groupId: string }>()
  return <GroupDetail key={groupId} groupId={groupId} />
}

function GroupDetail({ groupId }: { groupId?: string }) {
  const navigate = useNavigate()
  const currentUserId = useAuthStore((s) => s.userId)

  const [members, setMembers] = useState<Member[]>([])
  const [events, setEvents] = useState<CalEvent[]>([])
  const [taskLists, setTaskLists] = useState<TaskList[]>([])
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [groupTitle, setGroupTitle] = useState('')
  const [groupTag, setGroupTag] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  // null = no creator-picked shared color yet → fall back to the stable hash color,
  // same rule as groupColorFor() on GroupsPage so card and detail banner match.
  const [sharedColor, setSharedColor] = useState<string | null>(null)
  const [myColor, setMyColor] = useState('#3b82f6')
  const [loading, setLoading] = useState(true)
  const groupColor = sharedColor || groupColorById(groupId ?? '')

  // ── Edit group modal state ───────────────────────────────────────────────────
  const [showEditModal, setShowEditModal] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editTag, setEditTag] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  // ── Delete group state ───────────────────────────────────────────────────────
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // ── Leave group state ────────────────────────────────────────────────────────
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [leaveError, setLeaveError] = useState<string | null>(null)

  // ── Kick member state ────────────────────────────────────────────────────────
  const [kickConfirmId, setKickConfirmId] = useState<string | null>(null)
  const [kicking, setKicking] = useState(false)

  // Pacts
  const [activePact, setActivePact] = useState<Pact | null>(null)
  const [pastPacts, setPastPacts] = useState<Pact[]>([])
  const [showPastPacts, setShowPastPacts] = useState(false)
  const [showPactModal, setShowPactModal] = useState(false)
  const [celebratePactId, setCelebratePactId] = useState<number | null>(null)

  // Challenges
  const [challenges, setChallenges] = useState<GroupChallenge[]>([])

  // Group habits (member progress)
  const [groupHabits, setGroupHabits] = useState<GroupHabit[]>([])
  const [showCreateChallenge, setShowCreateChallenge] = useState(false)
  const [challengeTitle, setChallengeTitle] = useState('')
  const [challengeTarget, setChallengeTarget] = useState('')
  const [challengeUnit, setChallengeUnit] = useState('completions')
  const [challengeStartDate, setChallengeStartDate] = useState('')
  const [challengeEndDate, setChallengeEndDate] = useState('')
  const [challengeDesc, setChallengeDesc] = useState('')
  const [savingChallenge, setSavingChallenge] = useState(false)

  // Event creation modal
  const [showEventModal, setShowEventModal] = useState(false)
  const [eventsShown, setEventsShown] = useState(EVENTS_STEP)
  const [openEvent, setOpenEvent] = useState<CalEvent | null>(null)
  const [editEvent, setEditEvent] = useState<CalEvent | null>(null)
  const [showMyColor, setShowMyColor] = useState(false)
  const [allGroups, setAllGroups] = useState<{ id: string; title: string; }[]>([])

  async function reloadGroupEvents() {
    const { data } = await api.get('/renderEvents')
    if (data.success && Array.isArray(data.events)) {
      setEvents(data.events.filter((e: CalEvent) => String(e.extendedProps?.groupsId) === String(groupId)))
    }
  }

  // ── Invite modal state ───────────────────────────────────────────────────────
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteTab, setInviteTab] = useState<'link' | 'people'>('link')
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [inviteUrlLoading, setInviteUrlLoading] = useState(false)
  const [inviteUrlError, setInviteUrlError] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [peopleQuery, setPeopleQuery] = useState('')
  const [peopleResults, setPeopleResults] = useState<{ user_id: string; username: string; email: string }[]>([])
  const [peopleSearching, setPeopleSearching] = useState(false)
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set())
  const [invitingId, setInvitingId] = useState<string | null>(null)

  // Generate the invite link once, the first time the modal opens
  useEffect(() => {
    if (!inviteOpen || inviteUrl || inviteUrlLoading) return
    let cancelled = false
    setInviteUrlLoading(true)
    setInviteUrlError(false)
    api.post('/generateInviteLink', { groupId })
      .then(({ data }) => {
        if (cancelled) return
        if (data.success && data.url) setInviteUrl(data.url)
        else setInviteUrlError(true)
      })
      .catch(() => { if (!cancelled) setInviteUrlError(true) })
      .finally(() => { if (!cancelled) setInviteUrlLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteOpen])

  // Debounced people search (300ms)
  useEffect(() => {
    if (!inviteOpen || inviteTab !== 'people') return
    const q = peopleQuery.trim()
    if (q.length < 2) {
      setPeopleResults([])
      setPeopleSearching(false)
      return
    }
    setPeopleSearching(true)
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get('/users/search', { params: { q, groups_id: groupId } })
        if (data.success && Array.isArray(data.users)) setPeopleResults(data.users)
        else setPeopleResults([])
      } catch {
        setPeopleResults([])
      } finally {
        setPeopleSearching(false)
      }
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peopleQuery, inviteTab, inviteOpen])

  const [activeTab, setActiveTab] = useState<Tab>('events')
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024)

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 1024)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  async function loadAll() {
    if (!groupId) return
    try {
      // 1. Members + colors
      const membersRes = await api.get(`/getGroupMembers/${groupId}`)
      if (membersRes.data.success) {
        setMembers(membersRes.data.members)
        setSharedColor(membersRes.data.sharedColor ?? null)
        const me = membersRes.data.members.find((m: Member) => m.user_id === currentUserId)
        if (me?.color) setMyColor(me.color)
      }

      // 2. Group title — from /groups list
      api.get('/groups').then(({ data }) => {
        if (data.success && Array.isArray(data.userGroups)) {
          setAllGroups(data.userGroups.map((g: { groupInfo: { groupId: string | number; title: string } }) => ({ id: String(g.groupInfo.groupId), title: g.groupInfo.title })))
          const match = data.userGroups.find(
            (g: { groupInfo: { groupId: string | number; title: string; tag: string } }) =>
              String(g.groupInfo.groupId) === String(groupId)
          )
          if (match) {
            setGroupTitle(match.groupInfo.title)
            setGroupTag(match.groupInfo.tag)
            setGroupDescription(match.groupInfo.description ?? '')
          }
        }
      }).catch(() => {})

      // 3. Events for this group
      api.get('/renderEvents').then(({ data }) => {
        if (data.success && Array.isArray(data.events)) {
          const groupEvents = data.events.filter(
            (e: CalEvent) => String(e.extendedProps?.groupsId) === String(groupId)
          )
          setEvents(groupEvents)
        }
      }).catch(() => {})

      // 4. Task lists for this group
      loadTasks()

      // 5. Activity feed for this group
      api.get(`/groupActivity/${groupId}`).then(({ data }) => {
        if (data.success) setActivity(data.activity ?? [])
      }).catch(() => {})

      // 6. Active pact + full history for this group
      api.get(`/groups/${groupId}/pacts/active`).then(({ data }) => {
        if (data.success) {
          const pact = data.pact as Pact | null
          if (pact && pact.status === 'succeeded' && !sessionStorage.getItem(`pact_celebrated_${pact.pact_id}`)) {
            setCelebratePactId(pact.pact_id)
          }
          setActivePact(pact)
        }
      }).catch(() => {})

      api.get(`/groups/${groupId}/pacts`).then(({ data }) => {
        if (data.success) {
          const all = (data.pacts ?? []) as Pact[]
          setPastPacts(all.filter((p) => p.status !== 'active'))
        }
      }).catch(() => {})

      // 7. Challenges for this group
      api.get(`/groups/${groupId}/challenges`).then(({ data }) => {
        if (data.success) setChallenges(data.challenges ?? [])
      }).catch(() => {})

      // 8. Group habits (member progress)
      api.get(`/groups/${groupId}/habits`).then(({ data }) => {
        if (data.success) setGroupHabits(data.habits ?? [])
      }).catch(() => {})

    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadAll() }, [groupId, currentUserId])

  async function loadTasks() {
    try {
      const { data } = await api.get('/todo')
      if (data.success && Array.isArray(data.yourTaskLists)) {
        setTaskLists(data.yourTaskLists.filter((tl: TaskList) => String(tl.taskListInfo.idG) === String(groupId)))
      }
    } catch { /* the tab keeps what it had */ }
  }

  async function handleSharedColor(color: string) {
    setSharedColor(color)
    await api.post('/setGroupSharedColor', { groupsId: groupId, sharedColor: color }).catch(() => {})
  }

  async function handleMyColor(color: string) {
    setMyColor(color)
    await api.post('/setMemberColor', { groupsId: groupId, color }).catch(() => {})
  }

  async function inviteUser(user: { user_id: string; username: string; email: string }) {
    if (invitedIds.has(user.user_id) || invitingId) return
    setInvitingId(user.user_id)
    try {
      await api.post('/inviteUsers', { groupId, userList: [user] })
      setInvitedIds((prev) => new Set(prev).add(user.user_id))
    } catch {
      // silently fail — row stays invitable
    } finally {
      setInvitingId(null)
    }
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    } catch {
      // clipboard unavailable
    }
  }

  // ── Edit group ───────────────────────────────────────────────────────────────
  function openEditModal() {
    setEditTitle(groupTitle)
    setEditDescription(groupDescription)
    setEditTag(groupTag)
    setShowEditModal(true)
  }

  async function saveGroupEdits() {
    if (!editTitle.trim()) return
    setEditSaving(true)
    try {
      await api.patch(`/groups/${groupId}`, {
        groups_title: editTitle.trim(),
        groups_description: editDescription.trim(),
        tag_name: editTag,
      })
      await loadAll()
      setShowEditModal(false)
    } finally {
      setEditSaving(false)
    }
  }

  // ── Delete group ─────────────────────────────────────────────────────────────
  async function deleteGroup() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await api.delete(`/groups/${groupId}`)
      navigate('/groups')
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error ?? 'Could not delete the group.'
          : 'Could not delete the group.'
      setDeleteError(msg)
    } finally {
      setDeleting(false)
    }
  }

  // ── Leave group ──────────────────────────────────────────────────────────────
  async function leaveGroup() {
    setLeaving(true)
    setLeaveError(null)
    try {
      await api.post(`/groups/${groupId}/leave`)
      navigate('/groups')
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error ?? 'Could not leave group.'
          : 'Could not leave group.'
      setLeaveError(msg)
    } finally {
      setLeaving(false)
    }
  }

  // ── Kick member ──────────────────────────────────────────────────────────────
  async function kickMember(memberId: string) {
    setKicking(true)
    try {
      await api.delete(`/groups/${groupId}/members/${memberId}`)
      setMembers((prev) => prev.filter((m) => m.user_id !== memberId))
      setKickConfirmId(null)
    } finally {
      setKicking(false)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 14 }}>
        Loading…
      </div>
    )
  }

  // Determine if the current user is an admin of this group
  const isCurrentUserAdmin = members.some((m) => m.user_id === currentUserId && m.role === 'admin')

  const groupName = groupTitle || 'Group'
  const memberIds = members.map((m) => m.user_id)
  const memberNames: Record<string, string> = Object.fromEntries(
    members.map((m) => [m.user_id, m.username]),
  )

  const menuItems = [
    ...(isCurrentUserAdmin ? [{ label: 'Invite people', onSelect: () => setInviteOpen(true) }] : []),
    { label: 'My colour', onSelect: () => setShowMyColor(true) },
    ...(isCurrentUserAdmin ? [{ label: 'Group settings', onSelect: openEditModal }] : []),
    { label: 'Leave group', onSelect: () => setShowLeaveConfirm(true), danger: true },
    ...(isCurrentUserAdmin ? [{ label: 'Delete group', onSelect: () => setShowDeleteConfirm(true), danger: true }] : []),
  ]

  const header = (
    <header style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 60, padding: isMobile ? '0 8px 0 4px' : '0 16px 0 24px' }}>
      {isMobile && <IconButton name="chevL" size={44} isz={18} title="All groups" onClick={() => navigate('/groups')} />}
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: groupColor, flexShrink: 0, marginRight: 6 }} />
      <h1 className="page-title" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{groupName}</h1>
      <button type="button" aria-label={`${members.length} members`} title="Members" onClick={() => setActiveTab('members')}
        style={{ display: 'flex', alignItems: 'center', minHeight: 44, border: 0, background: 'transparent', padding: '0 4px', cursor: 'pointer' }}>
        <AvatarStack ids={memberIds} size={26} max={isMobile ? 3 : 5} ringColor="var(--bg)" names={memberNames} />
      </button>
      <Menu label="Group options" items={menuItems} />
    </header>
  )

  // Stays above the tabs on every tab, so switching never moves the tab bar.
  const toVote = events.filter(needsMyVote)
  const voteCard = toVote.length > 0 && (
    <div style={{ padding: isMobile ? '0 16px 8px' : '0 24px 8px', maxWidth: 720, boxSizing: 'border-box' }}>
      <button type="button" onClick={() => setOpenEvent(toVote[0])} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '10px 14px', borderRadius: 12,
        border: 0, background: 'var(--fill)', color: 'var(--text-1)', textAlign: 'left', cursor: 'pointer',
      }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{toVote.length > 1 ? `${toVote.length} events need your vote` : 'Needs your vote'}</span>
          <span style={{ display: 'block', fontSize: 13, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {toVote[0].title} · {toVote[0].extendedProps?.dateOptions?.length} dates
          </span>
        </span>
        <span style={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>Vote <Icon name="chevR" size={13} sw={2.2} /></span>
      </button>
    </div>
  )

  // ── Members section ──────────────────────────────────────────────────────────
  const membersSection = (
    <Section title="Members" count={members.length}>
      <div style={{
        background: 'var(--fill)',
        borderRadius: 12,
        overflow: 'hidden',
      }}>
        {members.length === 0 ? (
          <Empty text="No members yet." />
        ) : (
          members.map((m, i) => {
            const isYou = m.user_id === currentUserId
            const isAdmin = m.role === 'admin'
            return (
              <div
                key={m.user_id}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '13px 16px',
                  borderTop: i === 0 ? 'none' : '1px solid var(--divider)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar id={m.user_id} size={32} label={m.username} name={m.username} />
                  <div>
                    <p style={{
                      fontSize: 15, margin: 0,
                      fontWeight: 500,
                      color: 'var(--text-1)',
                    }}>
                      {m.username}{isYou && <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontWeight: 400, marginLeft: 6 }}>you</span>}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isAdmin && (
                    <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>Organiser</span>
                  )}
                  {isCurrentUserAdmin && !isYou && (
                    kickConfirmId === m.user_id ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={kicking}
                          onClick={() => kickMember(m.user_id)}
                        >
                          {kicking ? '…' : 'Remove'}
                        </Button>
                        <button
                          onClick={() => setKickConfirmId(null)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-3)', fontSize: 12 }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setKickConfirmId(m.user_id)}
                        title={`Remove ${m.username}`}
                        style={{
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          width: 28, height: 28, borderRadius: 'var(--r-sm)',
                          background: 'none', border: '1px solid transparent',
                          color: 'var(--text-3)', cursor: 'pointer',
                          transition: 'var(--transition)',
                        }}
                      >
                        <Icon name="close" size={14} sw={2} />
                      </button>
                    )
                  )}
                </div>
              </div>
            )
          })
        )}
        {/* Invite button — admin only */}
        {isCurrentUserAdmin && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
            <button
              onClick={() => setInviteOpen(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                width: '100%', background: 'none', border: 'none', cursor: 'pointer',
                padding: '8px 0', color: 'var(--accent)',
              }}
            >
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                border: '1.5px dashed var(--accent-line)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <Icon name="plus" size={16} sw={2} style={{ color: 'var(--accent)' }} />
              </div>
              <span style={{ fontSize: 13.5, fontWeight: 650 }}>Invite members</span>
            </button>
          </div>
        )}
      </div>
    </Section>
  )

  // ── Events section ───────────────────────────────────────────────────────────
  const now = new Date()
  const startOf = (e: CalEvent) => new Date(e.start.includes('T') ? e.start : `${e.start}T23:59:59`).getTime()
  const openVotes = events.filter(e => e.extendedProps?.status === 'tentative')
  const dated = events.filter(e => e.extendedProps?.status !== 'tentative')
  const upcoming = dated.filter(e => startOf(e) >= now.getTime()).sort((a, b) => startOf(a) - startOf(b))
  const past = dated.filter(e => startOf(e) < now.getTime()).sort((a, b) => startOf(b) - startOf(a)).slice(0, 3)

  const eventRow = (ev: CalEvent) => {
    const voting = ev.extendedProps?.status === 'tentative'
    const dates = ev.extendedProps?.dateOptions?.length ?? 0
    const going = (ev.extendedProps?.participants ?? []).filter(p => p.rsvpStatus === 'going').length
    const when = new Date(`${ev.start.split('T')[0]}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    return (
      <button key={ev.id} type="button" className="row-hover" onClick={() => setOpenEvent(ev)} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '8px 0', border: 0,
        borderBottom: '1px solid var(--border)', background: 'transparent', color: 'var(--text-1)', textAlign: 'left', cursor: 'pointer',
      }}>
        <span style={{ width: 84, flex: '0 0 84px', fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
          {voting ? `${dates} date${dates === 1 ? '' : 's'}` : when}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.title}</span>
          <span style={{ display: 'block', fontSize: 13, color: 'var(--text-3)' }}>
            {voting ? 'Voting is open' : [ev.start.includes('T') ? ev.start.split('T')[1].slice(0, 5) : 'All day', going > 0 ? `${going} going` : null].filter(Boolean).join(' · ')}
          </span>
        </span>
        <Icon name="chevR" size={13} sw={2} style={{ color: 'var(--text-3)' }} />
      </button>
    )
  }

  const eventsSection = (
    <>
      <div style={{ marginBottom: 20 }}>
        <Button variant="secondary" icon="plus" onClick={() => setShowEventModal(true)}>New event</Button>
      </div>
      {events.length === 0 && <Empty text="No events yet. Add the first one!" />}
      {openVotes.length > 0 && <Section title="Voting open">{openVotes.map(eventRow)}</Section>}
      {upcoming.length > 0 && (
        <Section title="Upcoming">
          {upcoming.slice(0, eventsShown).map(eventRow)}
          {upcoming.length > eventsShown && (
            <Button variant="ghost" style={{ marginTop: 8 }} onClick={() => setEventsShown(n => n + EVENTS_STEP)}>
              Show more ({upcoming.length - eventsShown})
            </Button>
          )}
        </Section>
      )}
      {past.length > 0 && <Section title="Past">{past.map(eventRow)}</Section>}
    </>
  )

  // ── Tasks section ────────────────────────────────────────────────────────────
  const thisGroup = { groups_id: String(groupId), groups_title: groupTitle || 'This group', groups_description: '', tag_name: groupTag }
  const tasksSection = taskLists.length === 0 ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12 }}>
      <Empty text="No task lists for this group yet." />
      <Button variant="secondary" onClick={() => navigate('/todo')}>Go to Tasks to add one</Button>
    </div>
  ) : (
    <TaskBoard taskLists={taskLists} groups={[thisGroup]} currentUserId={currentUserId} onChanged={loadTasks} />
  )

  // ── Activity section ─────────────────────────────────────────────────────────
  const activitySection = (
    <Section title="Recent activity">
      {activity.length === 0 ? (
        <Empty text="No activity yet." />
      ) : (
        <div style={{
          background: 'var(--fill)',
          borderRadius: 12,
          padding: '4px 16px',
        }}>
          {activity.map((item, i) => (
            <div key={`${item.user_id}-${item.created_at}-${i}`} style={{ borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
              <ActivityRow item={item} />
            </div>
          ))}
        </div>
      )}
    </Section>
  )

  // ── Pact banner section ────────────────────────────────────────────────────────
  const pactSection = (
    <div style={{ marginBottom: 24 }}>
      {/* Section label */}
      <div style={{ marginBottom: 10 }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>Group pact</p>
        <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: '2px 0 0' }}>
          Bet a real calendar event on the group's habit completions — hit the target and it unlocks for everyone.
        </p>
      </div>
      {activePact && activePact.status === 'active' ? (
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border-2)',
          borderRadius: 'var(--r-lg)',
          padding: '16px 18px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          {/* Accent accent strip */}
          <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: 'var(--accent)', borderRadius: '3px 0 0 3px' }} />
          <div style={{ paddingLeft: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Icon name="trophy" size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>Group pact</span>
              <span style={{
                marginLeft: 'auto', fontSize: 11, fontWeight: 650,
                color: 'var(--text-3)',
                padding: '2px 8px', borderRadius: 'var(--r-full)',
                background: 'var(--surface-2)', border: '1px solid var(--border)',
              }}>
                ends {new Date(activePact.ends_at + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
            </div>
            <div style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-3)', marginBottom: 5 }}>
                <span>{activePact.completions_count} completions</span>
                <span>{activePact.target_completions} target</span>
              </div>
              <Progress value={activePact.completions_count} total={activePact.target_completions} color="var(--accent)" height={6} />
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
              Hit the target to unlock the reward event.
            </p>
          </div>
        </div>
      ) : activePact && activePact.status === 'succeeded' ? (
        <div style={{
          background: 'color-mix(in srgb, #22d3aa 8%, var(--surface))',
          border: '1px solid color-mix(in srgb, #22d3aa 25%, transparent)',
          borderRadius: 'var(--r-lg)',
          padding: '13px 16px',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ fontSize: 18 }}>🎉</span>
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, color: '#22d3aa', margin: 0 }}>Pact Complete!</p>
            <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '2px 0 0' }}>Your reward event is now on the calendar.</p>
          </div>
        </div>
      ) : activePact && activePact.status === 'failed' ? (
        <div style={{
          background: 'color-mix(in srgb, var(--danger) 6%, var(--surface))',
          border: '1px solid color-mix(in srgb, var(--danger) 18%, transparent)',
          borderRadius: 'var(--r-lg)',
          padding: '13px 16px',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <Icon name="close" size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} />
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--danger)', margin: 0 }}>Pact Failed</p>
            <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '2px 0 0' }}>The group didn't hit the target in time.</p>
          </div>
        </div>
      ) : null}

      {isCurrentUserAdmin && (!activePact || activePact.status !== 'active') && (
        <button type="button"
          onClick={() => setShowPactModal(true)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: activePact ? 10 : 0,
            height: 36,
            padding: '0 14px',
            background: 'var(--bg)',
            border: '1px solid var(--border-2)',
            borderRadius: 8,
            color: 'var(--text-1)',
            fontSize: 14, fontWeight: 500,
            cursor: 'pointer',
            transition: 'var(--transition)',
          }}
        >
          <Icon name="trophy" size={15} />
          Start a group pact
        </button>
      )}

      {/* Past pacts history */}
      {pastPacts.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <button
            onClick={() => setShowPastPacts(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text-3)', fontSize: 12, fontWeight: 600, padding: 0,
            }}
          >
            <Icon name="chevD" size={13} style={{ transform: showPastPacts ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            {pastPacts.length} past pact{pastPacts.length !== 1 ? 's' : ''}
          </button>

          {showPastPacts && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {pastPacts.map((p) => {
                const succeeded = p.status === 'succeeded'
                const pct = p.target_completions > 0
                  ? Math.min(100, Math.round((p.completions_count / p.target_completions) * 100))
                  : 0
                return (
                  <div key={p.pact_id} style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 14px',
                    background: 'var(--surface-2)',
                    border: `1px solid ${succeeded ? 'color-mix(in srgb, #22d3aa 20%, transparent)' : 'var(--border)'}`,
                    borderRadius: 'var(--r-md)',
                  }}>
                    <span style={{ fontSize: 15, flexShrink: 0 }}>{succeeded ? '✅' : '❌'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {succeeded ? 'Completed' : 'Failed'}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-3)', flexShrink: 0 }}>
                          {p.completions_count}/{p.target_completions} · {pct}%
                        </span>
                        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-3)', flexShrink: 0 }}>
                          ended {new Date(p.ends_at + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                      <div style={{ marginTop: 5, height: 3, background: 'var(--surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', width: `${pct}%`,
                          background: succeeded ? '#22d3aa' : '#6b7280',
                          borderRadius: 99,
                        }} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )

  // ── Challenges section ────────────────────────────────────────────────────────
  async function createChallenge(e: FormEvent) {
    e.preventDefault()
    if (!challengeTitle.trim() || !challengeTarget || !challengeStartDate) return
    setSavingChallenge(true)
    try {
      const { data } = await api.post(`/groups/${groupId}/challenges`, {
        title: challengeTitle.trim(),
        description: challengeDesc.trim() || undefined,
        target_value: parseInt(challengeTarget, 10),
        unit: challengeUnit,
        start_date: challengeStartDate,
        end_date: challengeEndDate || undefined,
      })
      if (data.success) {
        setChallenges((prev) => [data.challenge, ...prev])
        setShowCreateChallenge(false)
        setChallengeTitle('')
        setChallengeTarget('')
        setChallengeDesc('')
        setChallengeEndDate('')
      }
    } catch {
      // silently fail
    } finally {
      setSavingChallenge(false)
    }
  }

  function deleteChallenge(id: number) {
    api.delete(`/groups/${groupId}/challenges/${id}`).catch(() => {})
    setChallenges((prev) => prev.filter((c) => c.challenge_id !== id))
  }

  const challengeInputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    background: 'var(--surface-2)', border: '1px solid var(--border-2)',
    borderRadius: 'var(--r-sm)', padding: '8px 11px',
    fontSize: 13.5, color: 'var(--text-1)', outline: 'none',
  }

  // ── Member habit progress section ────────────────────────────────────────────
  const memberProgressSection = groupHabits.length > 0 ? (
    <Section title="Member progress">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {groupHabits.map((habit) => (
          <div key={habit.habit_id} style={{
            display: 'flex', alignItems: 'center', gap: 12,
            background: 'var(--surface-2)', borderRadius: 'var(--r-md)',
            padding: '10px 14px',
          }}>
            <Avatar id={habit.user_id} size={32} label={habit.username ?? ''} name={habit.username ?? ''} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span style={{ fontSize: 16, lineHeight: 1 }}>{habit.emoji}</span>
                <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {habit.title}
                </span>
                {habit.username && (
                  <span style={{ fontSize: 11.5, color: 'var(--text-3)', marginLeft: 'auto', flexShrink: 0 }}>
                    {habit.username}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: habit.color, fontWeight: 700 }}>
                  {habit.streak >= 7 ? '🔥' : '⚡'} {habit.streak}
                </span>
                <div style={{ display: 'flex', gap: 3 }}>
                  {habit.recentDays.map((done, i) => (
                    <div key={i} style={{
                      width: 8, height: 8, borderRadius: 2,
                      background: done ? habit.color : 'var(--surface-3)',
                    }} />
                  ))}
                </div>
                {habit.completedToday && (
                  <span style={{ fontSize: 11, color: habit.color, fontWeight: 650 }}>✓ today</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Section>
  ) : null

  const challengesSection = (
    <Section title="Challenges" count={challenges.length || undefined}>
      <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: '0 0 12px', lineHeight: 1.5 }}>
        Track a shared group goal — workouts logged, books read, steps walked. Different from a pact: no reward event, just collective progress.
      </p>
      {challenges.length === 0 && !isCurrentUserAdmin ? (
        <Empty text="No challenges yet." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {challenges.map((c) => (
            <GroupChallengeCard
              key={c.challenge_id}
              challenge={c}
              groupId={groupId ?? ''}
              isAdmin={isCurrentUserAdmin}
              onDelete={deleteChallenge}
            />
          ))}
          {challenges.length === 0 && isCurrentUserAdmin && (
            <Empty text="No challenges yet — create the first one!" />
          )}
        </div>
      )}
      {isCurrentUserAdmin && (
        <div style={{ marginTop: challenges.length > 0 ? 12 : 0 }}>
          {showCreateChallenge ? (
            <form onSubmit={createChallenge} style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border-2)',
              borderRadius: 'var(--r-lg)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>New Challenge</p>
              <input
                style={challengeInputStyle}
                placeholder="Title"
                value={challengeTitle}
                onChange={(e) => setChallengeTitle(e.target.value)}
                required
                autoFocus
              />
              <textarea
                style={{ ...challengeInputStyle, minHeight: 60, resize: 'vertical' }}
                placeholder="Description (optional)"
                value={challengeDesc}
                onChange={(e) => setChallengeDesc(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-3)', display: 'block', marginBottom: 4, fontWeight: 600 }}>Target</label>
                  <input
                    style={challengeInputStyle}
                    type="number"
                    min={1}
                    placeholder="e.g. 100"
                    value={challengeTarget}
                    onChange={(e) => setChallengeTarget(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-3)', display: 'block', marginBottom: 4, fontWeight: 600 }}>Unit</label>
                  <input
                    style={challengeInputStyle}
                    placeholder="completions"
                    value={challengeUnit}
                    onChange={(e) => setChallengeUnit(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-3)', display: 'block', marginBottom: 4, fontWeight: 600 }}>Start date</label>
                  <input
                    style={challengeInputStyle}
                    type="date"
                    value={challengeStartDate}
                    onChange={(e) => setChallengeStartDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-3)', display: 'block', marginBottom: 4, fontWeight: 600 }}>End date</label>
                  <input
                    style={challengeInputStyle}
                    type="date"
                    value={challengeEndDate}
                    onChange={(e) => setChallengeEndDate(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <Button variant="ghost" size="sm" type="button" onClick={() => setShowCreateChallenge(false)}>Cancel</Button>
                <Button variant="primary" size="sm" type="submit" disabled={savingChallenge}>
                  {savingChallenge ? 'Creating…' : 'Create'}
                </Button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => {
                setChallengeStartDate(new Date().toISOString().slice(0, 10))
                setShowCreateChallenge(true)
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                background: 'none', border: '1px dashed var(--border-2)',
                borderRadius: 'var(--r-md)', padding: '10px 14px',
                color: 'var(--accent)', cursor: 'pointer', width: '100%',
                fontSize: 13.5, fontWeight: 650,
              }}
            >
              <Icon name="plus" size={15} />
              New challenge
            </button>
          )}
        </div>
      )}
    </Section>
  )

  // ── Tabs ─────────────────────────────────────────────────────────────────────
  const TABS: { id: Tab; label: string }[] = [
    { id: 'events',  label: 'Events' },
    { id: 'tasks',   label: 'Tasks' },
    { id: 'pacts',   label: 'Pacts' },
    { id: 'members', label: 'Members' },
  ]

  const tabBar = (
    <div role="tablist" aria-label="Group" style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: isMobile ? '0 8px' : '0 16px' }}>
      {TABS.map((tab) => {
        const on = activeTab === tab.id
        return (
          <button
            key={tab.id}
            id={`group-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls="group-panel"
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: isMobile ? 1 : undefined, minHeight: 44, padding: isMobile ? 0 : '0 12px', border: 0, marginBottom: -1,
              borderBottom: `2px solid ${on ? 'var(--accent)' : 'transparent'}`, background: 'transparent',
              color: on ? 'var(--text-1)' : 'var(--text-3)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
            }}
          >{tab.label}</button>
        )
      })}
    </div>
  )

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      {/* Laptop: the other groups stay one click away */}
      {!isMobile && allGroups.length > 1 && (
        <nav aria-label="Groups" className="scroll" style={{ width: 220, flexShrink: 0, borderRight: '1px solid var(--border)', padding: '16px 12px', boxSizing: 'border-box', overflowY: 'auto' }}>
          <button type="button" onClick={() => navigate('/groups')} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 10px 8px', border: 0, background: 'transparent', color: 'var(--text-2)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <Icon name="chevL" size={13} sw={2.2} />All groups
          </button>
          {allGroups.map((g) => {
            const on = g.id === String(groupId)
            return (
              <button key={g.id} type="button" aria-current={on ? 'page' : undefined} className={`nav-item${on ? ' nav-item--on' : ''}`} onClick={() => navigate(`/groups/${g.id}`)}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, background: on ? groupColor : groupColorById(g.id) }} />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.title}</span>
              </button>
            )
          })}
        </nav>
      )}

      <div className="scroll" style={{ flex: 1, minWidth: 0, overflowY: 'auto', paddingBottom: 48, boxSizing: 'border-box' }}>
        {header}
        {voteCard}
        {tabBar}
        <div id="group-panel" role="tabpanel" aria-labelledby={`group-tab-${activeTab}`} style={{ padding: isMobile ? 16 : 24, maxWidth: 720, boxSizing: 'border-box' }}>
          {groupDescription && activeTab === 'members' && <p style={{ fontSize: 14, color: 'var(--text-2)', marginBottom: 20 }}>{groupDescription}</p>}
          {activeTab === 'events' && eventsSection}
          {activeTab === 'tasks' && tasksSection}
          {activeTab === 'pacts' && <>{pactSection}{challengesSection}</>}
          {activeTab === 'members' && <>{membersSection}{memberProgressSection}{activitySection}</>}
        </div>
      </div>

      {openEvent && (
        <EventModal
          data={openEvent}
          backLabel={groupName}
          currentUserId={currentUserId ?? undefined}
          onClose={() => setOpenEvent(null)}
          onEdit={() => { setEditEvent(openEvent); setOpenEvent(null) }}
          onDeleted={() => { setOpenEvent(null); reloadGroupEvents() }}
          onRsvp={reloadGroupEvents}
          onDateConfirmed={() => { setOpenEvent(null); reloadGroupEvents() }}
        />
      )}

      {editEvent && (
        <EventFormModal
          event={editEvent}
          selectInfo={null}
          groups={[thisGroup]}
          currentUserId={currentUserId}
          onClose={() => setEditEvent(null)}
          onSaved={() => { setEditEvent(null); reloadGroupEvents() }}
        />
      )}

      {showMyColor && (
        <Modal title="My colour" onClose={() => setShowMyColor(false)}>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, fontSize: 15, minHeight: 44 }}>
            <span>
              Colour of my events in {groupName}
              <span style={{ display: 'block', fontSize: 13, color: 'var(--text-3)' }}>Saved when you pick one.</span>
            </span>
            <input type="color" value={myColor} onChange={(e) => handleMyColor(e.target.value)} style={swatch} />
          </label>
        </Modal>
      )}

      {showLeaveConfirm && (
        <Modal title={`Leave ${groupName}?`} onClose={() => { setShowLeaveConfirm(false); setLeaveError(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 15, color: 'var(--text-2)' }}>You will lose access to all its events and tasks.</p>
            {leaveError && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{leaveError}</p>}
            <Button variant="danger" full disabled={leaving} onClick={leaveGroup}>{leaving ? 'Leaving…' : 'Leave group'}</Button>
            <Button variant="secondary" full onClick={() => { setShowLeaveConfirm(false); setLeaveError(null) }}>Cancel</Button>
          </div>
        </Modal>
      )}

      {showDeleteConfirm && (
        <Modal title={`Delete ${groupName}?`} onClose={() => { setShowDeleteConfirm(false); setDeleteError(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 15, color: 'var(--text-2)' }}>This permanently deletes the group and everything in it, and cannot be undone:</p>
            <GroupDeletePreview groupId={groupId!} />
            {deleteError && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{deleteError}</p>}
            <Button variant="danger" full disabled={deleting} onClick={deleteGroup}>{deleting ? 'Deleting…' : 'Delete group'}</Button>
            <Button variant="secondary" full onClick={() => { setShowDeleteConfirm(false); setDeleteError(null) }}>Cancel</Button>
          </div>
        </Modal>
      )}

      {/* Invite modal */}
      {inviteOpen && (
        <Modal title="Invite members" onClose={() => setInviteOpen(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Segmented
                size="sm"
                options={[
                  { value: 'link', label: 'QR / Link', icon: 'share' },
                  { value: 'people', label: 'Find people', icon: 'users' },
                ]}
                value={inviteTab}
                onChange={(v) => setInviteTab(v as 'link' | 'people')}
              />
            </div>

            {inviteTab === 'link' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                {inviteUrlLoading && (
                  <p style={{ fontSize: 13, color: 'var(--text-3)', margin: '24px 0' }}>Generating link…</p>
                )}
                {inviteUrlError && !inviteUrlLoading && (
                  <p style={{
                    fontSize: 12.5, color: 'hsl(0 70% 65%)', margin: 0,
                    padding: '8px 12px', background: 'hsl(0 70% 50% / 0.1)', borderRadius: 'var(--r-sm)',
                  }}>
                    Could not generate an invite link. Close and try again.
                  </p>
                )}
                {inviteUrl && (
                  <>
                    {/* QR tile — white padding so it scans in dark theme */}
                    <div style={{
                      background: '#fff',
                      padding: 12,
                      borderRadius: 'var(--r-lg)',
                      lineHeight: 0,
                      boxShadow: 'var(--shadow-sm)',
                    }}>
                      <QRCodeSVG value={inviteUrl} size={180} aria-label="Group invite QR code" />
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0, textAlign: 'center' }}>
                      Scan the code or share the link — anyone with it can join this group.
                    </p>
                    <div style={{ display: 'flex', gap: 8, width: '100%', alignItems: 'center' }}>
                      <input
                        readOnly
                        value={inviteUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Invite link"
                        style={{ ...inputStyle, flex: 1, fontSize: 12, color: 'var(--text-2)' }}
                      />
                      <Button variant="secondary" size="sm" icon={linkCopied ? 'check' : 'share'} onClick={copyInviteUrl}>
                        {linkCopied ? 'Copied!' : 'Copy'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {inviteTab === 'people' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input
                  value={peopleQuery}
                  onChange={(e) => setPeopleQuery(e.target.value)}
                  placeholder="Search by username or email"
                  aria-label="Search people"
                  style={inputStyle}
                  autoFocus
                />

                {peopleQuery.trim().length < 2 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0, textAlign: 'center', padding: '14px 0' }}>
                    Search by username or email
                  </p>
                ) : peopleSearching ? (
                  <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0, textAlign: 'center', padding: '14px 0' }}>
                    Searching…
                  </p>
                ) : peopleResults.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0, textAlign: 'center', padding: '14px 0' }}>
                    No one found for “{peopleQuery.trim()}”.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }} className="scroll">
                    {peopleResults.map((u) => {
                      const invited = invitedIds.has(u.user_id)
                      return (
                        <div
                          key={u.user_id}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 12,
                            padding: '9px 12px',
                            borderRadius: 'var(--r-md)',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <Avatar id={u.user_id} size={32} name={u.username} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{
                              fontSize: 13.5, fontWeight: 650, color: 'var(--text-1)', margin: 0,
                              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            }}>
                              {u.username}
                            </p>
                          </div>
                          {invited ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              fontSize: 12, fontWeight: 650, color: 'var(--g-work)', flexShrink: 0,
                            }}>
                              <Icon name="check" size={13} sw={2.2} />
                              Invited
                            </span>
                          ) : (
                            <Button
                              variant="soft"
                              size="sm"
                              disabled={invitingId === u.user_id}
                              onClick={() => inviteUser(u)}
                            >
                              {invitingId === u.user_id ? 'Inviting…' : 'Invite'}
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Edit group modal */}
      {showEditModal && (
        <Modal title="Group settings" onClose={() => setShowEditModal(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Title */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-2)' }}>Group name</label>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Group name"
                style={{
                  width: '100%', boxSizing: 'border-box',
                  background: 'var(--surface-2)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', color: 'var(--text-1)',
                  padding: '10px 12px', fontSize: 14, outline: 'none',
                }}
              />
            </div>

            {/* Description */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-2)' }}>Description</label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="What's this group about?"
                rows={3}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  background: 'var(--surface-2)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', color: 'var(--text-1)',
                  padding: '10px 12px', fontSize: 14, outline: 'none',
                  resize: 'vertical', fontFamily: 'inherit',
                }}
              />
            </div>

            {/* Tag selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-2)' }}>Tag</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {([
                  { value: 'family',  color: '#f59e0b' },
                  { value: 'friends', color: '#ec4899' },
                  { value: 'work',    color: '#22d3aa' },
                  { value: 'climb',   color: '#38bdf8' },
                  { value: 'book',    color: '#c084fc' },
                ] as const).map(({ value, color }) => {
                  const selected = editTag === value
                  return (
                    <button
                      key={value}
                      onClick={() => setEditTag(selected ? '' : value)}
                      style={{
                        padding: '5px 14px',
                        borderRadius: 'var(--r-full)',
                        fontSize: 12.5, fontWeight: 650,
                        cursor: 'pointer',
                        transition: 'var(--transition)',
                        background: selected
                          ? `color-mix(in srgb, ${color} 20%, transparent)`
                          : `color-mix(in srgb, ${color} 10%, transparent)`,
                        border: selected
                          ? `1.5px solid ${color}`
                          : `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
                        color: selected ? color : 'var(--text-2)',
                      }}
                    >
                      #{value}
                    </button>
                  )
                })}
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, fontSize: 15, minHeight: 44 }}>
              Shared group colour
              <input type="color" value={groupColor} onChange={(e) => handleSharedColor(e.target.value)} style={swatch} />
            </label>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
              <Button
                variant="primary"
                full
                disabled={editSaving || !editTitle.trim()}
                onClick={saveGroupEdits}
              >
                {editSaving ? 'Saving…' : 'Save changes'}
              </Button>
              <Button variant="secondary" full onClick={() => setShowEditModal(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Pact creation modal */}
      {showPactModal && (
        <PactModal
          groupId={Number(groupId)}
          onClose={() => setShowPactModal(false)}
          onCreated={(pact) => setActivePact(pact)}
        />
      )}

      {/* Pact celebration */}
      {celebratePactId && (
        <PactCelebration
          pactId={celebratePactId}
          onDone={() => setCelebratePactId(null)}
        />
      )}

      {/* Event creation modal — pre-selects this group */}
      {showEventModal && (
        <EventFormModal
          event={null}
          selectInfo={null}
          groups={[thisGroup]}
          currentUserId={currentUserId}
          onClose={() => setShowEventModal(false)}
          onSaved={() => {
            setShowEventModal(false)
            reloadGroupEvents()
          }}
        />
      )}
    </div>
  )
}
