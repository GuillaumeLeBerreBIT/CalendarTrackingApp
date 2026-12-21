import { create } from 'zustand'
import api from '@/api/client'

interface Habit {
  habit_id: number
  title: string
  frequency: 'daily' | 'weekly'
  emoji: string
  color: string
  groups_id?: string | null
  streak: number
  completedToday: boolean
  recentDays: boolean[]
  completionHistory: string[]
  challenge_id?: number | null
  contribution_value?: number
  weekly_target?: number | null
  target_increment?: number
  habit_start_week?: string | null
  currentWeekTarget?: number | null
  currentWeekCompletions?: number | null
}

interface LogResult {
  completedToday: boolean
  weeklyTargetHit?: boolean
}

interface HabitStore {
  habits: Habit[]
  /** Server's "today" (EVENT_TZ) and first editable day; set by fetchHabits. */
  today: string
  editableFrom: string
  loading: boolean
  fetchHabits: () => Promise<void>
  logToday: (habitId: number) => Promise<LogResult>
  /** Toggle any day in the heatmap window. Past days are backfills (no group credit). */
  toggleDay: (habitId: number, date: string) => Promise<void>
  createHabit: (data: {
    title: string
    frequency: 'daily' | 'weekly'
    emoji: string
    color: string
    groups_id?: string | null
    challenge_id?: number | null
    contribution_value?: number
    weekly_target?: number | null
    target_increment?: number
  }) => Promise<void>
  editHabit: (habitId: number, data: {
    title?: string
    emoji?: string
    color?: string
    groups_id?: string | null
    challenge_id?: number | null
    contribution_value?: number
    weekly_target?: number | null
    target_increment?: number
  }) => Promise<void>
  deleteHabit: (habitId: number) => Promise<void>
}

export const useHabitStore = create<HabitStore>((set, get) => ({
  habits: [],
  today: '',
  editableFrom: '',
  loading: false,

  fetchHabits: async () => {
    set({ loading: true })
    try {
      const { data } = await api.get('/habits')
      if (data.success) set({ habits: data.habits, today: data.today, editableFrom: data.editableFrom })
    } catch {
      // 401 handled by interceptor
    } finally {
      set({ loading: false })
    }
  },

  logToday: async (habitId) => {
    const todayStr = get().today
    // Optimistic: toggle completedToday, streak, and completionHistory so heatmap updates instantly
    set((s) => ({
      habits: s.habits.map((h) => {
        if (h.habit_id !== habitId) return h
        const logging = !h.completedToday
        return {
          ...h,
          completedToday: logging,
          streak: logging ? h.streak + 1 : Math.max(0, h.streak - 1),
          completionHistory: logging
            ? [...(h.completionHistory ?? []), todayStr]
            : (h.completionHistory ?? []).filter((d) => d !== todayStr),
          currentWeekCompletions: logging
            ? (h.currentWeekCompletions ?? 0) + 1
            : Math.max(0, (h.currentWeekCompletions ?? 0) - 1),
        }
      }),
    }))
    try {
      // The backend log call also drives group pact counters and challenge
      // progress — it must always fire, even though XP is no longer surfaced.
      const { data } = await api.post(`/habits/${habitId}/log`)
      return {
        completedToday: data.completedToday ?? false,
        weeklyTargetHit: data.weeklyTargetHit ?? false,
      }
    } catch {
      get().fetchHabits()
      return { completedToday: false }
    }
  },

  toggleDay: async (habitId, date) => {
    const { today } = get()
    if (date === today) {
      await get().logToday(habitId)
      return
    }
    // Optimistic: flip the cell; the response then replaces streak + week count.
    set((s) => ({
      habits: s.habits.map((h) => {
        if (h.habit_id !== habitId) return h
        const has = (h.completionHistory ?? []).includes(date)
        return {
          ...h,
          completionHistory: has
            ? h.completionHistory.filter((d) => d !== date)
            : [...(h.completionHistory ?? []), date],
        }
      }),
    }))
    try {
      const { data } = await api.put(`/habits/${habitId}/log/${date}`)
      set((s) => ({
        habits: s.habits.map((h) =>
          h.habit_id !== habitId
            ? h
            : {
                ...h,
                streak: data.streak,
                completedToday: data.completedToday,
                currentWeekCompletions: data.currentWeekCompletions,
                completionHistory: data.completionHistory,
              },
        ),
      }))
    } catch {
      get().fetchHabits()
    }
  },

  createHabit: async (data) => {
    await api.post('/habits', data)
    await get().fetchHabits()
  },

  editHabit: async (habitId, data) => {
    await api.put(`/habits/${habitId}`, data)
    await get().fetchHabits()
  },

  deleteHabit: async (habitId) => {
    await api.delete(`/habits/${habitId}`)
    set((s) => ({ habits: s.habits.filter((h) => h.habit_id !== habitId) }))
  },
}))
