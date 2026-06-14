<template>
  <div class="sync-settings-page">
    <h2>同步设置</h2>

    <el-card>
      <template #header>同步配置</template>
      <el-form :model="config" label-width="120px">
        <el-form-item label="同步提供商">
          <el-select v-model="config.provider" style="width: 200px">
            <el-option label="OneDrive" value="onedrive" />
            <el-option label="Google Drive" value="googledrive" />
            <el-option label="Dropbox" value="dropbox" />
            <el-option label="自定义目录" value="custom" />
          </el-select>
        </el-form-item>
        <el-form-item label="同步文件夹">
          <div style="display: flex; gap: 12px; width: 100%">
            <el-input v-model="config.syncFolderPath" placeholder="选择同步文件夹路径" readonly style="flex: 1" />
            <el-button @click="selectFolder">浏览</el-button>
          </div>
        </el-form-item>
        <el-form-item label="同步间隔">
          <el-select v-model="config.syncInterval" style="width: 200px">
            <el-option label="1 分钟" :value="60" />
            <el-option label="5 分钟" :value="300" />
            <el-option label="15 分钟" :value="900" />
            <el-option label="30 分钟" :value="1800" />
            <el-option label="1 小时" :value="3600" />
          </el-select>
        </el-form-item>
        <el-form-item label="启用同步">
          <el-switch v-model="config.enabled" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="saveConfig">保存配置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card style="margin-top: 20px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>同步状态</span>
          <div style="display: flex; gap: 8px">
            <el-button size="small" @click="triggerManualSync" :loading="syncing">立即同步</el-button>
            <el-button size="small" v-if="syncStatus.status === 'idle'" @click="startSync">启动监听</el-button>
            <el-button size="small" type="danger" v-else-if="syncStatus.status !== 'idle'" @click="stopSync">停止监听</el-button>
          </div>
        </div>
      </template>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="当前状态">
          <el-tag :type="statusType">{{ statusLabel }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="上次同步">{{ syncStatus.lastSync || '从未同步' }}</el-descriptions-item>
        <el-descriptions-item label="待同步数量">{{ syncStatus.pendingCount || 0 }}</el-descriptions-item>
        <el-descriptions-item label="同步目录">{{ syncStatus.syncFolder || '未配置' }}</el-descriptions-item>
      </el-descriptions>
    </el-card>

    <el-card style="margin-top: 20px">
      <template #header>同步队列</template>
      <el-table :data="queue" style="width: 100%" max-height="300">
        <el-table-column prop="operation" label="操作" width="80" />
        <el-table-column prop="target_table" label="目标" width="100" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="queueStatusType(row.status)">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="180" />
        <el-table-column prop="processed_at" label="处理时间" width="180" />
      </el-table>
      <el-empty v-if="queue.length === 0" description="队列为空" :image-size="60" />
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'

const config = ref({
  provider: 'custom',
  syncFolderPath: '',
  syncInterval: 300,
  enabled: false
})
const syncStatus = ref({})
const queue = ref([])
const syncing = ref(false)

const statusType = computed(() => {
  const map = { idle: 'info', watching: 'success', syncing: 'warning', error: 'danger' }
  return map[syncStatus.value.status] || 'info'
})

const statusLabel = computed(() => {
  const map = { idle: '空闲', watching: '监听中', syncing: '同步中', error: '错误' }
  return map[syncStatus.value.status] || '未知'
})

onMounted(async () => {
  await loadConfig()
  await loadStatus()
  await loadQueue()
})

async function loadConfig() {
  const result = await window.electronAPI.getFolderSyncConfig()
  if (result.success && result.config) {
    config.value = {
      provider: result.config.provider || 'custom',
      syncFolderPath: result.config.sync_folder_path || '',
      syncInterval: result.config.sync_interval_seconds || 300,
      enabled: !!result.config.enabled
    }
  }
}

async function loadStatus() {
  const result = await window.electronAPI.getSyncStatus()
  if (result.success) {
    syncStatus.value = result
  }
}

async function loadQueue() {
  const result = await window.electronAPI.getSyncQueue()
  if (result.success) {
    queue.value = result.queue || []
  }
}

async function selectFolder() {
  const result = await window.electronAPI.selectSyncFolder()
  if (result.success) {
    config.value.syncFolderPath = result.folderPath
  }
}

async function saveConfig() {
  const result = await window.electronAPI.configureFolderSync(config.value)
  if (result.success) {
    ElMessage.success('配置已保存')
  }
}

async function startSync() {
  const result = await window.electronAPI.startFolderSync()
  if (result.success) {
    ElMessage.success('同步监听已启动')
    await loadStatus()
  } else {
    ElMessage.error(result.error)
  }
}

async function stopSync() {
  await window.electronAPI.stopFolderSync()
  ElMessage.info('同步已停止')
  await loadStatus()
}

async function triggerManualSync() {
  syncing.value = true
  const result = await window.electronAPI.triggerSync()
  if (result.success) {
    ElMessage.success('同步完成')
  } else {
    ElMessage.error(result.error)
  }
  syncing.value = false
  await loadStatus()
  await loadQueue()
}

function queueStatusType(status) {
  const map = { pending: 'warning', processing: '', completed: 'success', failed: 'danger' }
  return map[status] || 'info'
}
</script>

<style scoped>
.sync-settings-page { padding: 20px; }
</style>
