<script setup lang="ts">
import { ref, onMounted, nextTick, markRaw } from 'vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { statsApi, borrowApi } from '@/api'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const overview = ref<any>({})
const heatmap = ref<any>({ communities: [], categories: [], grid: [] })
const warnings = ref<any[]>([])
const flowRef = ref<HTMLDivElement>()
const pieRef = ref<HTMLDivElement>()
let flowChart: any, pieChart: any

function heatColor(rate: number) {
  if (rate >= 80) return { bg: '#10b981', text: '优' }
  if (rate >= 60) return { bg: '#22c55e', text: '良' }
  if (rate >= 40) return { bg: '#f59e0b', text: '中' }
  if (rate >= 20) return { bg: '#f97316', text: '低' }
  return { bg: '#ef4444', text: '紧张' }
}

function warnTag(lv: string) {
  switch (lv) {
    case 'overdue': return { type: 'danger', text: '已超期' }
    case 'urgent': return { type: 'danger', text: '紧急(1天内)' }
    case 'warning': return { type: 'warning', text: '3天内到期' }
    default: return { type: 'info', text: '正常' }
  }
}

async function returnTool(id: number) {
  try {
    const r = await borrowApi.return(id)
    ElMessage.success(r.overdue ? '已归还（本次超期，已计入统计）' : '归还成功')
    await loadAll()
  } catch (e: any) { ElMessage.error(e.message) }
}

async function loadAll() {
  overview.value = await statsApi.overview()
  heatmap.value = await statsApi.heatmap()
  warnings.value = await statsApi.overdueWarnings()
  const flow = await statsApi.monthlyFlow(6)
  const dist = await statsApi.categoryDist()

  await nextTick()
  if (!flowChart && flowRef.value) flowChart = echarts.init(flowRef.value)
  if (flowChart) {
    flowChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['借出', '归还'], top: 0 },
      grid: { left: 30, right: 16, top: 40, bottom: 24 },
      xAxis: { type: 'category', data: flow.map(f => f.label) },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        { name: '借出', type: 'bar', data: flow.map(f => f.borrowed), itemStyle: { color: '#3b82f6' }, barWidth: 22 },
        { name: '归还', type: 'bar', data: flow.map(f => f.returned), itemStyle: { color: '#10b981' }, barWidth: 22 },
      ]
    })
  }

  const catMap: Record<string, { 可用: number; 借出: number; 维修中: number }> = {
    '电动': { '可用': 0, '借出': 0, '维修中': 0 },
    '手动': { '可用': 0, '借出': 0, '维修中': 0 },
    '测量': { '可用': 0, '借出': 0, '维修中': 0 },
  }
  dist.forEach(d => { if (catMap[d.category]) catMap[d.category][d.status] = d.count })
  if (!pieChart && pieRef.value) pieChart = echarts.init(pieRef.value)
  if (pieChart) {
    pieChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, left: 'center' },
      series: [{
        type: 'pie', radius: ['40%', '65%'], center: ['50%', '42%'],
        label: { formatter: '{b}\n{c}件' },
        data: Object.keys(catMap).map(k => ({
          name: k,
          value: catMap[k]['可用'] + catMap[k]['借出'] + catMap[k]['维修中'],
          itemStyle: { color: k === '电动' ? '#3b82f6' : k === '手动' ? '#10b981' : '#f59e0b' }
        }))
      }]
    })
  }
}

onMounted(loadAll)
</script>

<template>
  <div v-loading="store.loading">
    <el-row :gutter="16">
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #3b82f6, #2563eb)">
          <div class="label">工具总数</div>
          <div class="num">{{ overview.tools?.total || 0 }}</div>
          <div class="label">可用率 <b>{{ overview.tools?.rate || 0 }}%</b></div>
          <el-icon class="icon"><Tools /></el-icon>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #10b981, #059669)">
          <div class="label">可用工具</div>
          <div class="num">{{ overview.tools?.available || 0 }}</div>
          <div class="label">借出 {{ overview.tools?.lent || 0 }} · 维修 {{ overview.tools?.repair || 0 }}</div>
          <el-icon class="icon"><CircleCheck /></el-icon>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed)">
          <div class="label">本月借还</div>
          <div class="num">{{ (overview.thisMonth?.borrowed || 0) + (overview.thisMonth?.returned || 0) }}</div>
          <div class="label">借出 {{ overview.thisMonth?.borrowed || 0 }} · 归还 {{ overview.thisMonth?.returned || 0 }}</div>
          <el-icon class="icon"><Refresh /></el-icon>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #f59e0b, #d97706)">
          <div class="label">用户总数</div>
          <div class="num">{{ overview.users?.total || 0 }}</div>
          <div class="label">冻结用户 <b>{{ overview.users?.frozen || 0 }}</b> 人</div>
          <el-icon class="icon"><User /></el-icon>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top: 16px;">
      <el-col :span="14">
        <div class="tv-card">
          <h3 class="tv-title">工具可用率热力图（按社区 × 分类）</h3>
          <div v-if="heatmap.communities.length">
              <div :style="`display: grid; grid-template-columns: 90px repeat(${heatmap.categories.length}, 1fr); gap: 8px; margin-bottom: 8px; font-weight: 600; color: #64748b;`">
                <div></div>
                <div v-for="c in heatmap.categories" :key="c" style="text-align: center;">{{ c }}</div>
              </div>
              <div v-for="(row, ci) in heatmap.grid" :key="ci" :style="`display: grid; grid-template-columns: 90px repeat(${heatmap.categories.length}, 1fr); gap: 8px; margin-bottom: 8px; align-items: center;`">
                <div style="color: #475569; font-size: 13px;">{{ row[0]?.community }}</div>
                <div v-for="cell in row" :key="cell.category" class="heat-cell" :style="{ background: heatColor(cell.rate).bg }">
                  <div class="v">{{ cell.rate }}%</div>
                  <div class="s">{{ cell.available }}/{{ cell.total }} · {{ heatColor(cell.rate).text }}</div>
                </div>
              </div>
            </div>
          <el-empty v-else description="暂无数据" />
        </div>

        <div class="tv-card" style="margin-top: 16px;">
          <h3 class="tv-title">近6个月借还流水</h3>
          <div ref="flowRef" style="width: 100%; height: 260px;"></div>
        </div>
      </el-col>

      <el-col :span="10">
        <div class="tv-card">
          <h3 class="tv-title">即将超期预警</h3>
          <el-table :data="warnings.slice(0, 10)" size="small" stripe style="width: 100%">
            <el-table-column prop="tool_name" label="工具" min-width="110" />
            <el-table-column prop="borrower_name" label="借用人" width="80" />
            <el-table-column label="归还时间" width="100">
              <template #default="{ row }">{{ dayjs(row.expected_return_at).format('MM-DD HH:mm') }}</template>
            </el-table-column>
            <el-table-column label="预警" width="110" align="center">
              <template #default="{ row }">
                <el-tag :type="warnTag(row.warn_level).type" size="small">
                  {{ row.warn_level === 'overdue' ? `${-row.days_left}天` : `${row.days_left}天` }}
                  {{ warnTag(row.warn_level).text }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center" v-if="store.currentUser">
              <template #default="{ row }">
                <el-button
                  size="small" type="primary" link
                  v-if="row.status === '已超期'"
                  @click="returnTool(row.id)"
                >归还</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!warnings.length" description="暂无预警" :image-size="70" />
        </div>

        <div class="tv-card" style="margin-top: 16px;">
          <h3 class="tv-title">工具分类分布</h3>
          <div ref="pieRef" style="width: 100%; height: 260px;"></div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>
