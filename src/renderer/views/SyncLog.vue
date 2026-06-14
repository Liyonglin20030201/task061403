<template>
  <div class="sync-log-page">
    <div class="toolbar">
      <h2>同步日志</h2>
      <el-badge :value="conflicts.length" :hidden="conflicts.length === 0">
        <el-button type="warning" @click="showConflicts = true" :disabled="conflicts.length === 0">
          冲突待解决
        </el-button>
      </el-badge>
    </div>

    <el-table :data="logs" stripe>
      <el-table-column prop="action" label="操作" width="120">
        <template #default="{ row }">
          <el-tag :type="getActionType(row.action)" size="small">{{ getActionLabel(row.action) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="target_table" label="对象" width="100" />
      <el-table-column label="详情" min-width="300">
        <template #default="{ row }">
          {{ formatDetail(row.detail) }}
        </template>
      </el-table-column>
      <el-table-column prop="conflict_status" label="冲突状态" width="120">
        <template #default="{ row }">
          <el-tag v-if="row.conflict_status === 'detected'" type="danger" size="small">有冲突</el-tag>
          <el-tag v-else-if="row.conflict_status === 'resolved'" type="success" size="small">已解决</el-tag>
          <span v-else class="no-conflict">-</span>
        </template>
      </el-table-column>
      <el-table-column prop="device_id" label="设备" width="120" />
      <el-table-column prop="created_at" label="时间" width="180" />
    </el-table>

    <el-pagination
      v-if="total > 50"
      v-model:current-page="currentPage"
      :total="total"
      :page-size="50"
      layout="prev, pager, next, total"
      @current-change="loadLogs"
      style="margin-top: 16px; justify-content: center"
    />

    <el-empty v-if="logs.length === 0" description="暂无日志" />

    <!-- 冲突解决对话框 -->
    <el-dialog v-model="showConflicts" title="同步冲突 — 请选择保留版本" width="700px">
      <div v-for="(group, idx) in conflicts" :key="idx" class="conflict-group">
        <div class="conflict-header">
          <strong>{{ group.targetTable }}</strong> #{{ group.targetId }}
        </div>
        <div class="conflict-entries">
          <div
            v-for="entry in group.entries"
            :key="entry.id"
            class="conflict-entry"
            :class="{ local: entry.source === 'local', remote: entry.source === 'remote' }"
          >
            <el-tag :type="entry.source === 'local' ? 'success' : 'info'" size="small">
              {{ entry.source === 'local' ? '本地' : '远端' }}
            </el-tag>
            <span class="entry-action">{{ getActionLabel(entry.action) }}</span>
            <span class="entry-detail">{{ formatDetail(entry.detail) }}</span>
            <span class="entry-time">{{ entry.created_at }}</span>
          </div>
        </div>
        <div class="conflict-actions">
          <el-button type="success" size="small" @click="resolve(group, 'keep_local')">
            保留本地版本
          </el-button>
          <el-button type="info" size="small" @click="resolve(group, 'keep_remote')">
            保留远端版本
          </el-button>
        </div>
      </div>
      <el-empty v-if="conflicts.length === 0" description="无待解决冲突" />
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'

const logs = ref([])
const total = ref(0)
const currentPage = ref(1)
const conflicts = ref([])
const showConflicts = ref(false)

onMounted(async () => {
  await loadLogs()
  await loadConflicts()
})

async function loadLogs() {
  const result = await window.electronAPI.getSyncLog({ page: currentPage.value })
  if (result.success) {
    logs.value = result.logs
    total.value = result.total
  }
}

async function loadConflicts() {
  const result = await window.electronAPI.listConflicts()
  if (result.success) {
    conflicts.value = result.conflicts
  }
}

async function resolve(group, resolution) {
  const logIds = group.entries.map(e => e.id)
  const result = await window.electronAPI.resolveConflict(logIds, resolution)
  if (result.success) {
    ElMessage.success(resolution === 'keep_local' ? '已保留本地版本' : '已保留远端版本')
    await loadConflicts()
    await loadLogs()
  } else {
    ElMessage.error(result.error)
  }
}

function getActionType(action) {
  const types = { import: 'success', update: '', delete: 'danger', restore: 'warning', backup: 'info', conflict: 'danger' }
  return types[action] || ''
}

function getActionLabel(action) {
  const labels = { import: '导入', update: '更新', delete: '删除', restore: '还原', backup: '备份', conflict: '冲突' }
  return labels[action] || action || '(未知)'
}

function formatDetail(detail) {
  if (!detail) return '-'
  try {
    const obj = JSON.parse(detail)
    return Object.entries(obj)
      .filter(([k]) => k !== 'auto_fixed' && k !== 'resolution')
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ')
  } catch {
    return detail
  }
}
</script>

<style scoped>
.sync-log-page {
  padding: 20px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}
.no-conflict {
  color: #c0c4cc;
}
.conflict-group {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
}
.conflict-header {
  margin-bottom: 12px;
  font-size: 14px;
  color: #303133;
}
.conflict-entries {
  margin-bottom: 12px;
}
.conflict-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 4px;
  margin-bottom: 4px;
}
.conflict-entry.local {
  background: #f0f9eb;
}
.conflict-entry.remote {
  background: #f4f4f5;
}
.entry-action {
  font-size: 13px;
  font-weight: 500;
}
.entry-detail {
  font-size: 12px;
  color: #606266;
  flex: 1;
}
.entry-time {
  font-size: 12px;
  color: #909399;
}
.conflict-actions {
  display: flex;
  gap: 8px;
}
</style>
