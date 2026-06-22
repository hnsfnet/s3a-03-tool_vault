<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { borrowApi } from '@/api'
import { useAppStore } from '@/stores/app'
import type { BorrowRecord } from '@/types'

const store = useAppStore()
const tab = ref<'pending' | 'approved' | 'all'>('pending')
const records = ref<BorrowRecord[]>([])
const loading = ref(false)

const filtered = computed(() => {
  if (tab.value === 'all') return records.value
  if (tab.value === 'pending') return records.value.filter(r => r.status === '待审批')
  return records.value.filter(r => ['已批准','使用中','已超期'].includes(r.status))
})

const statusMap: Record<string, any> = {
  '待审批': { type: 'warning', icon: 'Clock' },
  '已批准': { type: 'primary', icon: 'Select' },
  '已拒绝': { type: 'info', icon: 'Close' },
  '使用中': { type: '', icon: 'Loading' },
  '已归还': { type: 'success', icon: 'CircleCheck' },
  '已超期': { type: 'danger', icon: 'Warning' },
}

async function loadRecords() {
  if (!store.currentUser) return
  loading.value = true
  try {
    records.value = await borrowApi.list({ owner_id: store.currentUser.id })
  } finally { loading.value = false }
}

async function approve(r: BorrowRecord) {
  if (!store.currentUser) return
  try {
    await borrowApi.approve(r.id, store.currentUser.id)
    ElMessage.success('已通过，工具状态已变更为借出')
    loadRecords()
    store.fetchNotifications()
  } catch (e: any) { ElMessage.error(e.message) }
}

async function reject(r: BorrowRecord) {
  if (!store.currentUser) return
  try {
    const { value } = await ElMessageBox.prompt('请输入拒绝原因（可选）', '拒绝申请', {
      confirmButtonText: '确认拒绝', cancelButtonText: '取消', inputPlaceholder: '例如：本周我也要使用',
      inputValidator: () => true,
    })
    await borrowApi.reject(r.id, store.currentUser.id, value)
    ElMessage.success('已拒绝')
    loadRecords()
  } catch (e) { /* cancel */ }
}

async function returnTool(r: BorrowRecord) {
  try {
    const { overdue } = await borrowApi.return(r.id)
    ElMessage.success(overdue ? '已归还（本次超期已记录）' : '归还成功，工具已恢复可用')
    loadRecords()
    store.fetchNotifications()
  } catch (e: any) { ElMessage.error(e.message) }
}

watch(() => store.currentUser?.id, () => loadRecords())
onMounted(loadRecords)
</script>

<template>
  <div>
    <div class="tv-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <el-tabs v-model="tab" class="tabs" style="margin-bottom: 0;">
          <el-tab-pane label="待审批" name="pending">
            <template #label>
              <el-badge :value="records.filter(r=>r.status==='待审批').length" :hidden="!records.filter(r=>r.status==='待审批').length" class="badge">
                待审批
              </el-badge>
            </template>
          </el-tab-pane>
          <el-tab-pane label="出借中" name="approved">
            <template #label>
              <el-badge :value="records.filter(r=>['已批准','使用中','已超期'].includes(r.status)).length" :hidden="!records.filter(r=>['已批准','使用中','已超期'].includes(r.status)).length">
                出借中
              </el-badge>
            </template>
          </el-tab-pane>
          <el-tab-pane label="全部记录" name="all" />
        </el-tabs>
        <el-button size="small" :icon="Refresh" @click="loadRecords">刷新</el-button>
      </div>

      <el-empty v-if="!store.currentUser" description="请先在右上角选择一个用户查看其审批面板" />

      <div v-else-if="!filtered.length && !loading" class="empty-hint">
        <el-empty :description="tab === 'pending' ? '太棒了，没有待审批的申请 🎉' : '暂无记录'" />
      </div>

      <div v-else v-loading="loading" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 14px;">
        <div v-for="r in filtered" :key="r.id" class="borrow-card">
          <div class="card-head">
            <div class="tool">
              <el-icon :size="22" color="#2563eb"><Tools /></el-icon>
              <div>
                <div class="tname">{{ r.tool_name }}</div>
                <div class="tsub">{{ r.tool_category }} · {{ r.tool_community }}</div>
              </div>
            </div>
            <el-tag :type="statusMap[r.status].type" effect="dark" round>
              <el-icon style="vertical-align: -2px;">
                <component :is="statusMap[r.status].icon" />
              </el-icon>
              {{ r.status }}
            </el-tag>
          </div>
          <div class="card-body">
            <div class="row"><span>借用人：</span><b>{{ r.borrower_name }}</b>（{{ r.borrower_phone }}）</div>
            <div class="row"><span>用途：</span>{{ r.purpose || '—' }}</div>
            <div class="row"><span>申请时间：</span>{{ dayjs(r.requested_at).format('MM-DD HH:mm') }}</div>
            <div class="row"><span>预计归还：</span>
              <b :style="{ color: dayjs().isAfter(r.expected_return_at) && ['已批准','使用中','已超期'].includes(r.status) ? '#ef4444' : '#334155' }">
                {{ dayjs(r.expected_return_at).format('YYYY-MM-DD') }}
              </b>
              <span v-if="['已批准','使用中','已超期'].includes(r.status)" style="margin-left: 6px; font-size: 12px; color: #94a3b8;">
                ({{ dayjs().diff(r.expected_return_at, 'day') > 0 ? `已超期${dayjs().diff(r.expected_return_at, 'day')}天` : `还剩${-dayjs().diff(r.expected_return_at, 'day')}天` }})
              </span>
            </div>
            <div v-if="r.status !== '待审批' && r.status !== '已拒绝'" class="row"><span>出借时间：</span>{{ r.borrowed_at ? dayjs(r.borrowed_at).format('MM-DD HH:mm') : '—' }}</div>
            <div v-if="r.status === '已归还'" class="row"><span>归还时间：</span>{{ r.returned_at ? dayjs(r.returned_at).format('MM-DD HH:mm') : '—' }}</div>
          </div>
          <div class="card-foot">
            <template v-if="r.status === '待审批'">
              <el-button size="small" type="danger" plain @click="reject(r)">拒绝</el-button>
              <el-button size="small" type="success" @click="approve(r)">批准借出</el-button>
            </template>
            <template v-else-if="['已批准','使用中','已超期'].includes(r.status)">
              <el-button size="small" type="primary" @click="returnTool(r)">确认归还</el-button>
            </template>
            <template v-else>
              <el-tag size="small" type="info" effect="plain">{{ r.status === '已拒绝' ? '已拒绝申请' : '已完成' }}</el-tag>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.borrow-card {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #fff;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
}
.borrow-card:hover {
  box-shadow: 0 6px 20px rgba(0,0,0,0.08);
  transform: translateY(-2px);
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 14px 16px;
  border-bottom: 1px solid #f1f5f9;
}
.tool { display: flex; gap: 10px; align-items: center; }
.tname { font-weight: 600; color: #1e293b; }
.tsub { font-size: 12px; color: #94a3b8; margin-top: 2px; }
.card-body { padding: 12px 16px; flex: 1; }
.card-body .row { font-size: 13px; color: #475569; margin: 6px 0; display: flex; gap: 4px; }
.card-body .row span { color: #94a3b8; flex-shrink: 0; }
.card-foot {
  padding: 12px 16px;
  border-top: 1px solid #f1f5f9;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.badge :deep(.el-badge__content) { border: none; }
.empty-hint { padding: 40px 0; }
</style>

<script lang="ts">
import { Refresh, Clock, Select, Close, Loading, CircleCheck, Warning, Tools } from '@element-plus/icons-vue'
export default { data() { return { Refresh, Clock, Select, Close, Loading, CircleCheck, Warning, Tools } } }
</script>
