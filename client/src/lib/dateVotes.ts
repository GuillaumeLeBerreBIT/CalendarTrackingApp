// Date voting on tentative events: one yes/maybe/no answer per person per proposed date.
import type { Availability, CalEvent, DateOption } from '../types'

type MyVotes = Record<number, Availability>

/** The options and my answers after voting, without waiting for the server ("clear" takes an answer back). */
export function applyVote(
  options: DateOption[],
  myVotes: MyVotes,
  optionId: number,
  availability: Availability | 'clear',
  userId: string,
  username = '',
): { options: DateOption[]; myVotes: MyVotes } {
  const nextMine = { ...myVotes }
  if (availability === 'clear') delete nextMine[optionId]
  else nextMine[optionId] = availability

  const nextOptions = options.map((o) => {
    if (o.optionId !== optionId) return o
    const votes = o.votes.filter((v) => v.userId !== userId)
    if (availability !== 'clear') votes.push({ userId, username, availability })
    const count = (a: Availability) => votes.filter((v) => v.availability === a).length
    return { ...o, votes, yesCount: count('yes'), maybeCount: count('maybe'), noCount: count('no'), voteCount: count('yes') }
  })
  return { options: nextOptions, myVotes: nextMine }
}

/** The date most people can make (yes first, then maybe). null while nobody said yes, or on an exact tie. */
export function bestOption(options: DateOption[]): number | null {
  const ranked = [...options].sort((a, b) => b.yesCount - a.yesCount || b.maybeCount - a.maybeCount)
  const [first, second] = ranked
  if (!first || first.yesCount === 0) return null
  if (second && second.yesCount === first.yesCount && second.maybeCount === first.maybeCount) return null
  return first.optionId
}

export function answeredCount(options: DateOption[], myVotes: MyVotes): number {
  return options.filter((o) => myVotes[o.optionId]).length
}

/** An open vote with at least one date I haven't answered */
export function needsMyVote(ev: CalEvent): boolean {
  const options = ev.extendedProps?.dateOptions ?? []
  return ev.extendedProps?.status === 'tentative'
    && options.length > 0
    && answeredCount(options, ev.extendedProps?.myVotes ?? {}) < options.length
}
