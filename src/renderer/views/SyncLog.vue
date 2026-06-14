<template>
  <div class="sync-log-page">
    <h2>同步日志</h2>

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
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const logs = ref([])
const total = ref(0)
const currentPage = ref(1)

onMounted(loadLogs)

async function loadLogs() {
  const result = await window.electronAPI.getSyncLog({ page: currentPage.value })
  if (result.success) {
    logs.value = result.logs
    total.value = result.total
  }
}

function getActionType(action) {
  const types = { import: 'success', update: '', delete: 'danger', restore: 'warning', backup: 'info', conflict: 'danger' }
  return types[action] || ''
}

function getActionLabel(action) {
  const labels = { import: '导入', update: '更新', delete: '删除', restore: '还原', backup: '备份', conflict: '冲突' }
  return labels[action] || action
}

function formatDetail(detail) {
  try {
    const obj = JSON.parse(detail)
    return Object.entries(obj).map(([k, v]) => `${k}: ${v}`).join(', ')
  } catch {
    return detail || '-'
  }
}
</script>

<style scoped>
.sync-log-page {
  padding: 20px;
}
h2 {
  margin-bottom: 20px;
}
.no-conflict {
  color: #c0c4cc;
}
</style>
