<template>
  <div class="recycle-page">
    <div class="toolbar">
      <h2>回收站</h2>
      <el-button type="danger" @click="emptyAll" :disabled="items.length === 0">清空回收站</el-button>
    </div>
    <p class="tip">文件在回收站保留 30 天后自动清除</p>

    <el-table :data="items" stripe>
      <el-table-column label="内容" min-width="300">
        <template #default="{ row }">
          {{ getTitle(row) }}
        </template>
      </el-table-column>
      <el-table-column prop="original_table" label="类型" width="100" />
      <el-table-column prop="deleted_at" label="删除时间" width="180" />
      <el-table-column prop="expires_at" label="过期时间" width="180" />
      <el-table-column label="操作" width="180">
        <template #default="{ row }">
          <el-button text size="small" type="primary" @click="handleRestore(row.id)">还原</el-button>
          <el-popconfirm title="永久删除？不可恢复" @confirm="handlePurge(row.id)">
            <template #reference>
              <el-button text size="small" type="danger">永久删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <el-empty v-if="items.length === 0" description="回收站为空" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

const items = ref([])

onMounted(loadItems)

async function loadItems() {
  const result = await window.electronAPI.listRecycled()
  if (result.success) {
    items.value = result.items
  }
}

function getTitle(row) {
  try {
    const data = JSON.parse(row.data_snapshot)
    return data.title || data.file_name || `记录 #${row.original_id}`
  } catch {
    return `记录 #${row.original_id}`
  }
}

async function handleRestore(id) {
  const result = await window.electronAPI.restoreRecycled(id)
  if (result.success) {
    ElMessage.success('已还原')
    await loadItems()
  } else {
    ElMessage.error(result.error)
  }
}

async function handlePurge(id) {
  await window.electronAPI.purgeRecycled(id)
  await loadItems()
}

async function emptyAll() {
  await ElMessageBox.confirm('确认清空回收站？此操作不可恢复', '警告', { type: 'warning' })
  await window.electronAPI.emptyRecycleBin()
  items.value = []
  ElMessage.success('回收站已清空')
}
</script>

<style scoped>
.recycle-page {
  padding: 20px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.tip {
  color: #909399;
  font-size: 13px;
  margin-bottom: 16px;
}
</style>
