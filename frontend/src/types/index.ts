export interface User {
  id: number
  name: string
  phone: string
  community: string
  role: string
  overdue_count: number
  frozen_until: string | null
  created_at: string
  is_frozen?: boolean
}

export type ToolCategory = '电动' | '手动' | '测量'
export type ToolStatus = '可用' | '借出' | '维修中'

export interface Tool {
  id: number
  name: string
  category: ToolCategory
  description: string
  status: ToolStatus
  community: string
  owner_id: number
  created_at: string
  owner_name?: string
  owner_phone?: string
}

export type BorrowStatus = '待审批' | '已批准' | '已拒绝' | '使用中' | '已归还' | '已超期'

export interface BorrowRecord {
  id: number
  tool_id: number
  borrower_id: number
  approver_id: number | null
  status: BorrowStatus
  purpose: string
  expected_return_at: string
  requested_at: string
  approved_at: string | null
  borrowed_at: string | null
  returned_at: string | null
  overdue_notified: number
  tool_name?: string
  tool_category?: ToolCategory
  tool_community?: string
  borrower_name?: string
  borrower_phone?: string
  approver_name?: string
  owner_name?: string
  days_left?: number
  warn_level?: 'normal' | 'warning' | 'urgent' | 'overdue'
}

export type NotificationType = '站内信' | '短信'

export interface Notification {
  id: number
  user_id: number
  type: NotificationType
  title: string
  content: string
  sent_at: string
  is_read: number
  user_name?: string
}
