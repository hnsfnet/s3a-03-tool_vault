<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { ElMessage, ElEmpty } from 'element-plus'
import dayjs from 'dayjs'
import { borrowApi, userApi } from '@/api'
import { useAppStore } from '@/stores/app'
import type { BorrowRecord } from '@/types'

const store = useAppStore()
const records = ref<BorrowRecord[]>([])
const summary = ref<any>({})
const loading = ref(false)
const statusFilter = ref('')

const statusOpts = [
  { label: '全部', value: '' },
  { label: '进行中(待审批/使用中/已批准)', value: 'active' },
  { label: '待审批', value: '待审批' },
  { label: '使用中', value: 'inuse' },
  { label: '已归还', value: '已归还' },
  { label: '已超期', value: '已超期' },
  { label: '已拒绝', value: '已拒绝' },
]

const statusColor: Record<string, string> = {
  '待审批': '#f59e0b',
  '已批准': '#3b82f6',
  '已拒绝': '#64748b',
  '使用中': '#3b82f6',
  '已归还': '#10b981',
  '已超期': '#ef4444',
}

const filtered = computed(() => {
  let arr = records.value
  if (statusFilter.value === 'active') arr = arr.filter(r => ['待审批','已批准','使用中','已超期'].includes(r.status))
  else if (statusFilter.value === 'inuse') arr = arr.filter(r => ['已批准','使用中','已超期'].includes(r.status))
  else if (statusFilter.value) arr = arr.filter(r => r.status === statusFilter.value)
  return arr
})

async function loadAll() {
  if (!store.currentUser) return
  loading.value = true
  try {
    records.value = await borrowApi.list({ borrower_id: store.currentUser.id })
    summary.value = await userApi.borrowSummary(store.currentUser.id)
  } finally { loading.value = false }
}

async function cancelApply(r: BorrowRecord) {
  ElMessage.info('取消申请功能请联系持有人审批拒绝')
}

async function returnTool(r: BorrowRecord) {
  try {
    const { overdue } = await borrowApi.return(r.id)
    ElMessage.success(overdue ? '归还成功（本次超期已累计）' : '归还成功')
    loadAll()
    store.fetchNotifications()
  } catch (e: any) { ElMessage.error(e.message) }
}

function daysText(r: BorrowRecord) {
  if (!r.expected_return_at) return ''
  if (r.status === '已归还') {
    const used = r.returned_at ? dayjs(r.returned_at).diff(dayjs(r.borrowed_at), 'day') : 0
    return `用时 ${used} 天`
  }
  const d = dayjs(r.expected_return_at).diff(dayjs(), 'day')
  if (d < 0) return { text: `超期 ${-d} 天`, danger: true }
  if (d <= 2) return { text: `剩余 ${d} 天`, warn: true }
  return { text: `剩余 ${d} 天`, ok: true }
}

watch(() => store.currentUser?.id, () => loadAll())
onMounted(loadAll)
</script>

<template>
  <div v-if="!store.currentUser">
    <div class="tv-card"><el-empty description="请先在右上角选择用户以查看其借还记录" /></div>
  </div>

  <div v-else>
    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 16px;">
      <div class="stat-card" style="background: linear-gradient(135deg, #6366f1, #4f46e5)">
        <div class="label">累计申请</div>
        <div class="num">{{ summary.total || 0 }}</div>
        <el-icon class="icon"><Tickets /></el-icon>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #3b82f6, #2563eb)">
        <div class="label">正在借用</div>
        <div class="num">{{ summary.borrowing || 0 }}</div>
        <el-icon class="icon"><Loading /></el-icon>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #10b981, #059669)">
        <div class="label">已归还</div>
        <div class="num">{{ summary.returned || 0 }}</div>
        <el-icon class="icon"><CircleCheck /></el-icon>
      </div>
      <div class="stat-card" :style="(summary.overdue || 0) > 0 ? 'background: linear-gradient(135deg, #ef4444, #dc2626)' : 'background: linear-gradient(135deg, #94a3b8, #64748b)'">
        <div class="label">超期记录</div>
        <div class="num">{{ summary.overdue || 0 }}</div>
        <el-icon class="icon"><Warning /></el-icon>
      </div>
    </div>

    <div v-if="store.currentUser.is_frozen" style="background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; display: flex; align-items: center; gap: 10px;">
      <el-icon :size="20"><Warning /></el-icon>
      <div>
        <b>您的借用权限已被冻结</b>（累计超期 {{ store.currentUser.overdue_count }} 次），
        解封日期：<b>{{ dayjs(store.currentUser.frozen_until!).format('YYYY年MM月DD日') }}</b>
      </div>
    </div>

    <div class="tv-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 class="tv-title" style="margin-bottom: 0;">我的借还记录</h3>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <el-tag
            v-for="o in statusOpts" :key="o.label"
            :type="statusFilter === o.value ? 'primary' : 'info'"
            :effect="statusFilter === o.value ? 'dark' : 'plain'"
            style="cursor: pointer; padding: 4px 10px;"
            @click="statusFilter = o.value"
          >{{ o.label }}</el-tag>
        </div>
      </div>

      <el-table :data="filtered" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="tool_name" label="工具" min-width="140">
          <template #default="{ row }">
            <div style="font-weight: 600;">{{ row.tool_name }}</div>
            <div style="font-size: 12px; color: #94a3b8;">
              {{ row.tool_category }} · {{ row.tool_community }} · 持有人: {{ row.owner_name || '-' }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :color="statusColor[row.status]" effect="dark" round style="color: #fff; border: none;">
              {{ row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="purpose" label="用途" min-width="120" show-overflow-tooltip />
        <el-table-column label="申请时间" width="140" align="center">
          <template #default="{ row }">{{ dayjs(row.requested_at).format('MM-DD HH:mm') }}</template>
        </el-table-column>
        <el-table-column label="预计归还" width="160" align="center">
          <template #default="{ row }">
            <div>{{ dayjs(row.expected_return_at).format('YYYY-MM-DD') }}</div>
            <div
              v-if="typeof daysText(row) === 'object'"
              :style="{ fontSize: '12px', marginTop: '2px', color: daysText(row).danger ? '#ef4444' : daysText(row).warn ? '#f59e0b' : '#10b981', fontWeight: 600 }"
            >{{ (daysText(row) as any).text }}</div>
          </template>
        </el-table-column>
        <el-table-column label="实际归还" width="140" align="center">
          <template #default="{ row }">{{ row.returned_at ? dayjs(row.returned_at).format('MM-DD HH:mm') : '—' }}</template>
        </el-table-column>
        <el-table-column label="审批人" width="90" align="center">
          <template #default="{ row }">{{ row.approver_name || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.status === '待审批'"
              size="small" type="info" link
              @click="cancelApply(row)"
            >取消</el-button>
            <el-button
              v-if="['已批准','使用中','已超期'].includes(row.status)"
              size="small" type="primary"
              @click="returnTool(row)"
            >我要归还</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!filtered.length && !loading" description="暂无相关记录" />
    </div>
  </div>
</template>

<script lang="ts">
import { Tickets, Loading, CircleCheck, Warning } from '@element-plus/icons-vue'
export default { data() { return { Tickets, Loading, CircleCheck, Warning } } }
</script>
