<template>
  <div class="library-page">
    <div class="toolbar">
      <h2>文献库</h2>
      <div class="actions">
        <el-button type="primary" @click="handleImport">导入论文</el-button>
        <el-input v-model="quickSearch" placeholder="快速筛选..." style="width: 200px" clearable />
      </div>
    </div>

    <div
      class="drop-zone"
      :class="{ active: isDragging }"
      @dragover.prevent="isDragging = true"
      @dragleave="isDragging = false"
      @drop.prevent="handleDrop"
    >
      <p v-if="isDragging">释放文件以导入</p>
    </div>

    <el-table :data="filteredPapers" v-loading="paperStore.loading" stripe style="width: 100%">
      <el-table-column prop="title" label="标题" min-width="300">
        <template #default="{ row }">
          <el-link type="primary" @click="openPaper(row.id)">
            {{ row.title || row.file_name }}
          </el-link>
          <el-tag v-if="row.parse_status === 'failed'" type="danger" size="small" style="margin-left: 8px">
            解析失败
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="authors" label="作者" width="200">
        <template #default="{ row }">
          {{ formatAuthors(row.authors) }}
        </template>
      </el-table-column>
      <el-table-column prop="year" label="年份" width="80" />
      <el-table-column prop="created_at" label="导入时间" width="160" />
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button text size="small" @click="openPaper(row.id)">查看</el-button>
          <el-popconfirm title="确认删除？将移入回收站" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button text size="small" type="danger">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-if="paperStore.total > 50"
      v-model:current-page="paperStore.currentPage"
      :total="paperStore.total"
      :page-size="50"
      layout="prev, pager, next, total"
      @current-change="paperStore.fetchPapers()"
      style="margin-top: 16px; justify-content: center"
    />

    <el-dialog v-model="importDialogVisible" title="导入结果">
      <div v-for="(r, idx) in importResults" :key="idx" class="import-result-item">
        <el-icon :color="r.success ? '#67C23A' : '#F56C6C'">
          <component :is="r.success ? 'CircleCheck' : 'CircleClose'" />
        </el-icon>
        <span>{{ r.file }}</span>
        <span v-if="!r.success" class="error-msg">{{ r.error }}</span>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePaperStore } from '../stores/papers'
import { ElMessage } from 'element-plus'

const router = useRouter()
const paperStore = usePaperStore()
const isDragging = ref(false)
const quickSearch = ref('')
const importDialogVisible = ref(false)
const importResults = ref([])

const filteredPapers = computed(() => {
  if (!quickSearch.value) return paperStore.papers
  const q = quickSearch.value.toLowerCase()
  return paperStore.papers.filter(p =>
    (p.title || '').toLowerCase().includes(q) ||
    (p.authors || '').toLowerCase().includes(q) ||
    (p.file_name || '').toLowerCase().includes(q)
  )
})

onMounted(() => {
  paperStore.fetchPapers()
})

function formatAuthors(authors) {
  if (!authors) return '-'
  try {
    const arr = JSON.parse(authors)
    return arr.join(', ')
  } catch {
    return authors
  }
}

function openPaper(id) {
  router.push(`/paper/${id}`)
}

async function handleImport() {
  const { dialog } = require('@electron/remote') || {}
  // In Electron, use IPC to trigger native dialog
  // For now, fallback to file input
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.pdf'
  input.multiple = true
  input.onchange = async (e) => {
    const files = Array.from(e.target.files)
    if (files.length === 0) return
    const paths = files.map(f => f.path)
    const result = await paperStore.importFiles(paths)
    if (result.success) {
      importResults.value = result.results
      importDialogVisible.value = true
    }
  }
  input.click()
}

async function handleDrop(e) {
  isDragging.value = false
  const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.pdf'))
  if (files.length === 0) {
    ElMessage.warning('请拖入 PDF 文件')
    return
  }
  const paths = files.map(f => f.path)
  const result = await paperStore.importFiles(paths)
  if (result.success) {
    importResults.value = result.results
    importDialogVisible.value = true
  }
}

async function handleDelete(id) {
  await paperStore.deletePaper(id)
  ElMessage.success('已移入回收站')
}
</script>

<style scoped>
.library-page {
  padding: 20px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}
.actions {
  display: flex;
  gap: 12px;
  align-items: center;
}
.drop-zone {
  border: 2px dashed transparent;
  border-radius: 8px;
  transition: all 0.3s;
  min-height: 4px;
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.drop-zone.active {
  border-color: #409EFF;
  background: #ecf5ff;
  min-height: 80px;
}
.import-result-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
}
.error-msg {
  color: #F56C6C;
  font-size: 12px;
}
</style>
