<script setup lang="ts">
import { ref, computed, markRaw } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAppStore } from '@/stores/app'
import * as Icons from '@element-plus/icons-vue'
import type { User } from '@/types'

const store = useAppStore()
const router = useRouter()
const route = useRoute()
const activeKey = computed(() => route.name as string)

const menuItems = [
  { key: 'dashboard', title: '运营概览', icon: markRaw(Icons.DataAnalysis) },
  { key: 'tools', title: '工具列表', icon: markRaw(Icons.Tools) },
  { key: 'approvals', title: '借用审批', icon: markRaw(Icons.Checked) },
  { key: 'my-records', title: '个人借还', icon: markRaw(Icons.Tickets) },
]

function goto(key: string) { router.push({ name: key }) }

const showNotif = ref(false)
</script>

<template>
  <el-container style="height: 100vh">
    <el-aside width="220px" style="background: #1e293b; color: #fff">
      <div style="padding: 20px 18px; border-bottom: 1px solid #334155;">
        <div style="font-size: 20px; font-weight: 700; display: flex; align-items: center; gap: 8px;">
          <el-icon :size="24" color="#60a5fa"><Tools /></el-icon>
          ToolVault
        </div>
        <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">社区共享工具柜</div>
      </div>
      <el-menu
        :default-active="activeKey"
        background-color="#1e293b"
        text-color="#cbd5e1"
        active-text-color="#60a5fa"
        style="border: none"
        @select="goto"
      >
        <el-menu-item v-for="m in menuItems" :key="m.key" :index="m.key">
          <el-icon><component :is="m.icon" /></el-icon>
          <span>{{ m.title }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header style="background: #fff; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; padding: 0 24px;">
        <div style="font-size: 18px; font-weight: 600;">
          {{ menuItems.find(m => m.key === activeKey)?.title }}
        </div>
        <div style="display: flex; align-items: center; gap: 20px;">
          <el-popover
            v-model:visible="showNotif"
            placement="bottom-end"
            :width="360"
            trigger="click"
          >
            <template #reference>
              <el-badge :value="store.unreadCount" :hidden="store.unreadCount === 0" class="notif-badge">
                <el-button :icon="Icons.Bell" circle plain />
              </el-badge>
            </template>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
              <div style="font-weight: 600;">消息通知</div>
              <el-button size="small" link @click="store.readAllNotif()">全部已读</el-button>
            </div>
            <el-empty v-if="!store.notifications.length" description="暂无消息" :image-size="80" />
            <div v-else style="max-height: 380px; overflow: auto;">
              <div
                v-for="n in store.notifications.slice(0, 20)"
                :key="n.id"
                @click="store.readNotif(n.id)"
                style="padding: 10px 12px; border-bottom: 1px solid #f1f5f9; cursor: pointer; background: n.is_read ? 'transparent' : '#f0f9ff';"
              >
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <div style="font-size: 13px; font-weight: 600;">
                    <el-tag v-if="n.type === '短信'" type="danger" size="small" style="margin-right: 6px;">短信</el-tag>
                    {{ n.title }}
                  </div>
                  <div style="font-size: 11px; color: #94a3b8;">{{ n.sent_at.slice(5, 16).replace('T', ' ') }}</div>
                </div>
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">{{ n.content }}</div>
              </div>
            </div>
          </el-popover>

          <el-select
            v-model="store.currentUser"
            style="width: 180px"
            @change="(u: User) => store.setCurrentUser(u)"
            value-key="id"
          >
            <template #prefix>
              <el-icon><User /></el-icon>
            </template>
            <el-option
              v-for="u in store.users"
              :key="u.id"
              :label="u.name + (u.role === 'admin' ? ' (管理员)' : '') + ' · ' + u.community"
              :value="u"
            >
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span>{{ u.name }} <el-tag v-if="u.role==='admin'" size="small" type="primary">管理</el-tag></span>
                <span style="color: #94a3b8; font-size: 12px;">{{ u.community }}</span>
              </div>
            </el-option>
          </el-select>
        </div>
      </el-header>

      <el-main style="overflow: auto; padding: 20px 24px;">
        <router-view v-slot="{ Component }">
          <component :is="Component" />
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.notif-badge :deep(.el-badge__content) { top: 4px; }
</style>
