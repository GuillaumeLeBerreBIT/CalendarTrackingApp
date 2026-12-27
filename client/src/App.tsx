import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppShell from '@/components/AppShell'
import ProtectedRoute from '@/components/ProtectedRoute'
import OnboardingWizard from '@/components/OnboardingWizard'
import LoginPage from '@/pages/LoginPage'
import RegisterPage from '@/pages/RegisterPage'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import ConfirmEmailPage from '@/pages/ConfirmEmailPage'
import CalendarPage from '@/pages/CalendarPage'
import GroupsPage from '@/pages/GroupsPage'
import GroupDetailPage from '@/pages/GroupDetailPage'
import TodoPage from '@/pages/TodoPage'
import ProfilePage from '@/pages/ProfilePage'
import NotificationsPage from '@/pages/NotificationsPage'
import PrivacyPage from '@/pages/PrivacyPage'
import JoinGroupPage from '@/pages/JoinGroupPage'
import PublicEventPage from '@/pages/PublicEventPage'
import HabitsPage from '@/pages/HabitsPage'
import CountdownsPage from '@/pages/CountdownsPage'
import RoutinesPage from '@/pages/RoutinesPage'
import { useAuthStore } from '@/store/authStore'
import { subscribeToPush } from '@/lib/pushNotifications'

// ── Inner app — reads auth store after ProtectedRoute has populated it ────────
function AppInner() {
  const { user } = useAuthStore()

  // Silently refresh the push subscription once the user is authenticated — but
  // only when permission was already granted on a prior visit. The first opt-in
  // must come from a user gesture (the Enable button in ProfilePage); prompting
  // from here is a no-op on Safari/iOS and just burns the one-shot prompt.
  useEffect(() => {
    if (user && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      subscribeToPush()
    }
  }, [user])

  // Show onboarding only when auth is resolved (user !== null) and the flag is
  // explicitly false — never flashes for logged-out users or while fetchMe is
  // pending. The wizard flips the flag in the auth store on completion/skip,
  // which unmounts it here without a reload.
  const showOnboarding = !!user && user.hasCompletedOnboarding === false

  return (
    <>
      {showOnboarding && <OnboardingWizard />}

      <Routes>

        {/* Public */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/confirm-email" element={<ConfirmEmailPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/join/:token" element={<JoinGroupPage />} />
        <Route path="/e/:token" element={<PublicEventPage />} />

        {/* Protected — wrapped in AppShell */}
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<CalendarPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/groups/:groupId" element={<GroupDetailPage />} />
          <Route path="/todo" element={<TodoPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/countdowns" element={<CountdownsPage />} />
          <Route path="/routines" element={<RoutinesPage />} />
          {/* Legacy route — old bookmarks/notification links */}
          <Route path="/timers" element={<Navigate to="/countdowns" replace />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppInner />
    </BrowserRouter>
  )
}
