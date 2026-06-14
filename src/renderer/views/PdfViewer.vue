<template>
  <div class="pdf-viewer-page">
    <div class="viewer-header">
      <el-button @click="$router.back()">返回</el-button>
      <h3>{{ paper?.title || paper?.file_name || '加载中...' }}</h3>
      <div class="meta-info">
        <el-tag v-if="paper?.year">{{ paper.year }}</el-tag>
        <span v-if="paper?.authors">{{ formatAuthors(paper.authors) }}</span>
      </div>
    </div>

    <el-container class="viewer-body">
      <el-main class="pdf-container">
        <div v-if="loading" class="loading-state">
          <el-icon class="is-loading" :size="40"><Loading /></el-icon>
          <p>加载 PDF 中...</p>
        </div>
        <canvas v-show="!loading" ref="pdfCanvas" class="pdf-canvas"></canvas>
        <div v-if="totalPages > 0" class="page-nav">
          <el-button :disabled="currentPage <= 1" @click="goToPage(currentPage - 1)">上一页</el-button>
          <span>{{ currentPage }} / {{ totalPages }}</span>
          <el-button :disabled="currentPage >= totalPages" @click="goToPage(currentPage + 1)">下一页</el-button>
        </div>
      </el-main>

      <el-aside width="350px" class="notes-panel">
        <h4>笔记批注</h4>
        <el-input
          v-model="newNote"
          type="textarea"
          :rows="4"
          placeholder="在此添加笔记 (支持 Markdown)"
        />
        <el-button type="primary" size="small" @click="saveNote" style="margin-top: 8px">
          保存笔记
        </el-button>

        <el-divider />

        <div class="notes-list">
          <div v-for="note in notes" :key="note.id" class="note-item">
            <div class="note-meta">
              <span v-if="note.page_number">第 {{ note.page_number }} 页</span>
              <span>{{ note.created_at }}</span>
              <el-button text size="small" type="danger" @click="deleteNote(note.id)">删除</el-button>
            </div>
            <div class="note-content">{{ note.content }}</div>
          </div>
          <el-empty v-if="notes.length === 0" description="暂无笔记" />
        </div>
      </el-aside>
    </el-container>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'

const route = useRoute()
const paperId = parseInt(route.params.id)

const paper = ref(null)
const loading = ref(true)
const pdfCanvas = ref(null)
const currentPage = ref(1)
const totalPages = ref(0)
const notes = ref([])
const newNote = ref('')

let pdfDoc = null

onMounted(async () => {
  await loadPaper()
  await loadNotes()
})

onUnmounted(() => {
  if (pdfDoc) pdfDoc.destroy()
})

async function loadPaper() {
  const result = await window.electronAPI.getPaper(paperId)
  if (!result.success) {
    ElMessage.error(result.error)
    return
  }
  paper.value = result.paper

  const fileResult = await window.electronAPI.getPaperFile(paperId)
  if (!fileResult.success) {
    ElMessage.error(fileResult.error)
    loading.value = false
    return
  }

  await renderPdf(fileResult.data)
}

async function renderPdf(base64Data) {
  try {
    const pdfjsLib = await import('pdfjs-dist')
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-dist/build/pdf.worker.mjs'

    const data = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))
    pdfDoc = await pdfjsLib.getDocument({ data }).promise
    totalPages.value = pdfDoc.numPages
    await renderPage(1)
  } catch (err) {
    ElMessage.error('PDF 渲染失败: ' + err.message)
  } finally {
    loading.value = false
  }
}

async function renderPage(pageNum) {
  if (!pdfDoc) return
  const page = await pdfDoc.getPage(pageNum)
  const scale = 1.5
  const viewport = page.getViewport({ scale })

  const canvas = pdfCanvas.value
  canvas.width = viewport.width
  canvas.height = viewport.height

  await page.render({
    canvasContext: canvas.getContext('2d'),
    viewport
  }).promise

  currentPage.value = pageNum
}

function goToPage(pageNum) {
  if (pageNum >= 1 && pageNum <= totalPages.value) {
    renderPage(pageNum)
  }
}

async function loadNotes() {
  const result = await window.electronAPI.listNotes(paperId)
  if (result.success) {
    notes.value = result.notes
  }
}

async function saveNote() {
  if (!newNote.value.trim()) return
  const result = await window.electronAPI.saveNote({
    paperId,
    content: newNote.value,
    pageNumber: currentPage.value
  })
  if (result.success) {
    newNote.value = ''
    await loadNotes()
    ElMessage.success('笔记已保存')
  }
}

async function deleteNote(id) {
  await window.electronAPI.deleteNote(id)
  await loadNotes()
}

function formatAuthors(authors) {
  try {
    return JSON.parse(authors).join(', ')
  } catch {
    return authors
  }
}
</script>

<style scoped>
.pdf-viewer-page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.viewer-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  border-bottom: 1px solid #ebeef5;
  background: #fff;
}
.meta-info {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-left: auto;
}
.viewer-body {
  flex: 1;
  overflow: hidden;
}
.pdf-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow-y: auto;
  padding: 20px;
  background: #525659;
}
.pdf-canvas {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
}
.page-nav {
  position: sticky;
  bottom: 0;
  background: rgba(255, 255, 255, 0.9);
  padding: 8px 16px;
  border-radius: 8px;
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
}
.loading-state {
  color: #fff;
  text-align: center;
  padding: 60px;
}
.notes-panel {
  border-left: 1px solid #ebeef5;
  padding: 16px;
  overflow-y: auto;
  background: #fff;
}
.notes-list {
  margin-top: 12px;
}
.note-item {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  margin-bottom: 8px;
}
.note-meta {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}
.note-content {
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
