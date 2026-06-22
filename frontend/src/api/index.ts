import axios from 'axios'
import type { Tool, BorrowRecord, Notification, User } from '@/types'

const http = axios.create({ baseURL: '/api', timeout: 10000 })

http.interceptors.response.use(r => r.data, e => {
  const msg = e.response?.data?.message || e.message
  return Promise.reject(new Error(msg))
})

export const toolsApi = {
  list: (params?: Record<string, any>) => http.get<any, Tool[]>('/tools', { params }),
  get: (id: number) => http.get<any, Tool>(`/tools/${id}`),
  create: (data: any) => http.post<any, { id: number }>('/tools', data),
  update: (id: number, data: any) => http.put<any, { ok: boolean }>(`/tools/${id}`, data),
  remove: (id: number) => http.delete<any, { ok: boolean }>(`/tools/${id}`),
  categories: () => http.get<any, Record<string, number>>('/tools/meta/categories'),
  communities: () => http.get<any, string[]>('/tools/meta/communities'),
}

export const borrowApi = {
  list: (params?: Record<string, any>) => http.get<any, BorrowRecord[]>('/borrow-records', { params }),
  get: (id: number) => http.get<any, BorrowRecord>(`/borrow-records/${id}`),
  create: (data: any) => http.post<any, { id: number }>('/borrow-records', data),
  approve: (id: number, approver_id: number) => http.post<any, { ok: boolean }>(`/borrow-records/${id}/approve`, { approver_id }),
  reject: (id: number, approver_id: number, reason?: string) => http.post<any, { ok: boolean }>(`/borrow-records/${id}/reject`, { approver_id, reason }),
  return: (id: number) => http.post<any, { ok: boolean; overdue: boolean }>(`/borrow-records/${id}/return`),
}

export const statsApi = {
  overview: () => http.get<any, any>('/stats/overview'),
  heatmap: () => http.get<any, any>('/stats/heatmap'),
  monthlyFlow: (months = 6) => http.get<any, any[]>('/stats/monthly-flow', { params: { months } }),
  overdueWarnings: () => http.get<any, any[]>('/stats/overdue-warnings'),
  categoryDist: () => http.get<any, any[]>('/stats/category-distribution'),
}

export const userApi = {
  list: (params?: Record<string, any>) => http.get<any, User[]>('/users', { params }),
  get: (id: number) => http.get<any, User>(`/users/${id}`),
  borrowSummary: (id: number) => http.get<any, any>(`/users/${id}/borrow-summary`),
}

export const notifApi = {
  list: (params?: Record<string, any>) => http.get<any, Notification[]>('/notifications', { params }),
  read: (id: number) => http.post<any, { ok: boolean }>(`/notifications/${id}/read`),
  readAll: (user_id: number) => http.post<any, { ok: boolean }>('/notifications/read-all', { user_id }),
  unreadCount: (user_id: number) => http.get<any, { count: number }>(`/notifications/unread-count/${user_id}`),
}
