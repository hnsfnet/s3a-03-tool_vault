import { defineStore } from 'pinia'
import { userApi, notifApi, toolsApi } from '@/api'
import type { User, Notification } from '@/types'

export const useAppStore = defineStore('app', {
  state: () => ({
    currentUser: null as User | null,
    users: [] as User[],
    unreadCount: 0,
    notifications: [] as Notification[],
    communities: [] as string[],
    loading: false,
  }),
  actions: {
    async bootstrap() {
      this.loading = true
      try {
        this.users = await userApi.list()
        if (!this.currentUser && this.users.length) {
          this.currentUser = this.users[0]
        }
        this.communities = await toolsApi.communities()
        if (this.currentUser) {
          await this.fetchNotifications()
          await this.fetchUnreadCount()
        }
      } finally {
        this.loading = false
      }
    },
    setCurrentUser(user: User) {
      this.currentUser = user
      this.fetchNotifications()
      this.fetchUnreadCount()
    },
    async fetchNotifications() {
      if (!this.currentUser) return
      this.notifications = await notifApi.list({ user_id: this.currentUser.id })
    },
    async fetchUnreadCount() {
      if (!this.currentUser) return
      const r = await notifApi.unreadCount(this.currentUser.id)
      this.unreadCount = r.count
    },
    async readNotif(id: number) {
      await notifApi.read(id)
      await this.fetchUnreadCount()
      const n = this.notifications.find(x => x.id === id)
      if (n) n.is_read = 1
    },
    async readAllNotif() {
      if (!this.currentUser) return
      await notifApi.readAll(this.currentUser.id)
      this.notifications.forEach(n => n.is_read = 1)
      this.unreadCount = 0
    }
  }
})
