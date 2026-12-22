// How the phone month view shows events. Per device, chosen on the Profile page like the theme.
// Titles on one line are the default; dots only appear when someone picks them here.
export type PhoneMonthStyle = 'one-line' | 'two-lines' | 'dots'

// A new key on purpose: the old Dots switch (eventli.mobileMonthLayout) must not carry over.
export const PHONE_MONTH_KEY = 'eventli-phone-month'

export const PHONE_MONTH_STYLES: { value: PhoneMonthStyle; label: string }[] = [
  { value: 'one-line', label: 'One line' },
  { value: 'two-lines', label: 'Two lines' },
  { value: 'dots', label: 'Dots' },
]

export function parsePhoneMonthStyle(value: string | null | undefined): PhoneMonthStyle {
  return PHONE_MONTH_STYLES.find((s) => s.value === value)?.value ?? 'one-line'
}

export function readPhoneMonthStyle(): PhoneMonthStyle {
  try {
    return parsePhoneMonthStyle(window.localStorage.getItem(PHONE_MONTH_KEY))
  } catch {
    return 'one-line'
  }
}

export function savePhoneMonthStyle(style: PhoneMonthStyle): void {
  try {
    window.localStorage.setItem(PHONE_MONTH_KEY, style)
  } catch { /* storage blocked: the default stays */ }
}
