import { Preferences } from '@capacitor/preferences'
import type { User } from '../auth/authClient'

const USER_KEY = 'user.v1'

/** Last known account, so the launcher can draw immediately and offline. Not used for authorization. */
export async function cachedUser(): Promise<User | null> {
  try {
    const { value } = await Preferences.get({ key: USER_KEY })
    return value ? (JSON.parse(value) as User) : null
  } catch {
    return null
  }
}

export async function saveUser(user: User | null): Promise<void> {
  try {
    if (user) await Preferences.set({ key: USER_KEY, value: JSON.stringify(user) })
    else await Preferences.remove({ key: USER_KEY })
  } catch {
    // storage is best effort
  }
}
