<script setup lang="ts">
import { ref, onMounted, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { toolsApi, borrowApi } from '@/api'
import { useAppStore } from '@/stores/app'
import type { Tool } from '@/types'

const store = useAppStore()
const tools = ref<Tool[]>([])
const loading = ref(false)
const filters = reactive({ category: '', status: '', community: '', keyword: '' })

const showAdd = ref(false)
const addForm = reactive({ name: '', category: '电动' as const, description: '', community: '', owner_id: null as number | null })

const showBorrow = ref(false)
const borrowForm = reactive({ tool: null as Tool | null, purpose: '', days: 7 })

const categories = ['电动', '手动', '测量'] as const
const statuses = ['可用', '借出', '维修中'] as const
const statusType = (s: string) => s === '可用' ? 'success' : s === '借出' ? 'warning' : 'info'
const catType = (c: string) => c === '电动' ? 'primary' : c === '手动' ? 'success' : 'warning'

async function loadTools() {
  loading.value = true
  try { tools.value = await toolsApi.list(filters) } finally { loading.value = false }
}

function openAdd() {
  addForm.name = ''
  addForm.category = '电动'
  addForm.description = ''
  addForm.community = store.currentUser?.community || ''
  addForm.owner_id = store.currentUser?.id || null
  showAdd.value = true
}
async function submitAdd() {
  if (!addForm.name || !addForm.category || !addForm.community || !addForm.owner_id) return ElMessage.warning('请填写完整信息')
  await toolsApi.create(addForm)
  ElMessage.success('入库成功')
  showAdd.value = false
  loadTools()
}

function openBorrow(t: Tool) {
  borrowForm.tool = t
  borrowForm.purpose = ''
  borrowForm.days = 7
  showBorrow.value = true
}
async function submitBorrow() {
  if (!store.currentUser) return ElMessage.warning('请先选择用户')
  if (!borrowForm.tool) return
  if (!borrowForm.purpose) return ElMessage.warning('请填写借用用途')
  try {
    await borrowApi.create({
      tool_id: borrowForm.tool.id,
      borrower_id: store.currentUser.id,
      purpose: borrowForm.purpose,
      expected_return_days: borrowForm.days,
    })
    ElMessage.success('申请已提交，等待持有人审批')
    showBorrow.value = false
    loadTools()
  } catch (e: any) { ElMessage.error(e.message) }
}

async function removeTool(t: Tool) {
  try {
    await ElMessageBox.confirm(`确定删除「${t.name}」？`, '提示', { type: 'warning' })
    await toolsApi.remove(t.id)
    ElMessage.success('已删除')
    loadTools()
  } catch (e: any) { e !== 'cancel' && ElMessage.error(e.message) }
}

async function setRepair(t: Tool) {
  try {
    await toolsApi.update(t.id, { status: t.status === '维修中' ? '可用' : '维修中' })
    ElMessage.success(`已标记为${t.status === '维修中' ? '可用' : '维修中'}`)
    loadTools()
  } catch (e: any) { ElMessage.error(e.message) }
}

onMounted(loadTools)
</script>

<template>
  <div class="tv-card">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <el-input v-model="filters.keyword" placeholder="搜索工具名/描述" clearable style="width: 200px" @change="loadTools">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="filters.category" placeholder="分类" clearable style="width: 110px" @change="loadTools">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <el-select v-model="filters.status" placeholder="状态" clearable style="width: 110px" @change="loadTools">
          <el-option v-for="s in statuses" :key="s" :label="s" :value="s" />
        </el-select>
        <el-select v-model="filters.community" placeholder="社区" clearable style="width: 140px" @change="loadTools">
          <el-option v-for="c in store.communities" :key="c" :label="c" :value="c" />
        </el-select>
      </div>
      <el-button type="primary" :icon="Plus" @click="openAdd">登记入库</el-button>
    </div>

    <el-table :data="tools" v-loading="loading" stripe style="width: 100%">
      <el-table-column prop="name" label="工具名称" min-width="140">
        <template #default="{ row }">
          <div style="font-weight: 600;">{{ row.name }}</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 2px;">{{ row.description || '—' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="分类" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="catType(row.category) as any">{{ row.category }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="statusType(row.status) as any" effect="dark">{{ row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="community" label="归属社区" width="120" align="center" />
      <el-table-column prop="owner_name" label="持有人" width="100" align="center" />
      <el-table-column label="操作" width="260" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="row.status === '可用' && store.currentUser && row.owner_id !== store.currentUser.id"
            size="small" type="primary" link
            @click="openBorrow(row)"
          >申请借用</el-button>
          <el-button
            v-if="store.currentUser && row.owner_id === store.currentUser.id"
            size="small" type="warning" link
            @click="setRepair(row)"
          >{{ row.status === '维修中' ? '结束维修' : '标记维修' }}</el-button>
          <el-button
            v-if="store.currentUser && row.owner_id === store.currentUser.id"
            size="small" type="danger" link
            @click="removeTool(row)"
          >删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!tools.length && !loading" description="暂无工具，点击右上角入库登记" />
  </div>

  <el-dialog v-model="showAdd" title="工具入库登记" width="480px">
    <el-form :model="addForm" label-width="90px">
      <el-form-item label="工具名称" required>
        <el-input v-model="addForm.name" placeholder="例如：电钻套装" />
      </el-form-item>
      <el-form-item label="分类" required>
        <el-radio-group v-model="addForm.category">
          <el-radio-button v-for="c in categories" :key="c" :label="c" />
        </el-radio-group>
      </el-form-item>
      <el-form-item label="描述">
        <el-input v-model="addForm.description" type="textarea" :rows="2" placeholder="型号/规格/使用说明" />
      </el-form-item>
      <el-form-item label="归属社区" required>
        <el-select v-model="addForm.community" placeholder="选择社区" style="width: 100%;">
          <el-option v-for="c in store.communities" :key="c" :label="c" :value="c" />
        </el-select>
      </el-form-item>
      <el-form-item label="持有人" required>
        <el-select v-model="addForm.owner_id" placeholder="选择持有人" style="width: 100%;">
          <el-option v-for="u in store.users" :key="u.id" :label="`${u.name} · ${u.community}`" :value="u.id" />
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="showAdd = false">取消</el-button>
      <el-button type="primary" @click="submitAdd">确认入库</el-button>
    </template>
  </el-dialog>

  <el-dialog v-model="showBorrow" title="提交借用申请" width="460px">
    <div v-if="borrowForm.tool" style="padding: 4px 0 16px; background: #f8fafc; border-radius: 8px; padding: 12px; margin-bottom: 12px;">
      <div style="font-weight: 600; font-size: 15px;">{{ borrowForm.tool.name }}</div>
      <div style="font-size: 13px; color: #64748b; margin-top: 4px;">
        <el-tag :type="catType(borrowForm.tool.category) as any" size="small">{{ borrowForm.tool.category }}</el-tag>
        <span style="margin-left: 8px;">持有人：{{ borrowForm.tool.owner_name }} · {{ borrowForm.tool.community }}</span>
      </div>
      <div v-if="borrowForm.tool.description" style="font-size: 13px; color: #64748b; margin-top: 6px;">{{ borrowForm.tool.description }}</div>
    </div>
    <el-form label-width="90px">
      <el-form-item label="借用用途" required>
        <el-input v-model="borrowForm.purpose" type="textarea" :rows="2" placeholder="简要说明用途，例如：家庭装修打孔" />
      </el-form-item>
      <el-form-item label="借用时长">
        <el-radio-group v-model="borrowForm.days">
          <el-radio-button :label="3">3天</el-radio-button>
          <el-radio-button :label="7">7天</el-radio-button>
          <el-radio-button :label="14">14天</el-radio-button>
          <el-radio-button :label="30">30天</el-radio-button>
        </el-radio-group>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="showBorrow = false">取消</el-button>
      <el-button type="primary" @click="submitBorrow">提交申请</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts">
import { Plus } from '@element-plus/icons-vue'
export default { data() { return { Plus } } }
</script>
