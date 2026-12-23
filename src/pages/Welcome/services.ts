export interface Service {
  name: string
  url: string
  /** Its page on eternivity.com. */
  page: string
  logo: string
}

export const services: Service[] = [
  { name: 'Expense Tracker', url: 'https://expensetracker.eternivity.com/', page: '/services/expense-tracker', logo: '/logo/expense-tracker-mark.webp' },
  { name: 'Password Vault', url: 'https://passwordvault.eternivity.com/', page: '/services/password-vault', logo: '/logo/password-vault-mark.webp' },
  { name: 'Cricket Scorer', url: 'https://cricket.eternivity.com/', page: '/services/cricket-scorer', logo: '/logo/cricket-scorer-mark.webp' },
  { name: 'Task Reminder', url: 'https://tasks.eternivity.com/', page: '/services/task-reminder', logo: '/logo/task-reminder-mark.webp' },
]
