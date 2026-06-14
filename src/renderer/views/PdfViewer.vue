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
      <el-main class="pdf-container" ref="scrollContainer" @scroll="onScroll">
        <div v-if="loading" class="loading-state">
          <el-icon class="is-loading" :size="40"><Loading /></el-icon>
          <p>加载 PDF 中...</p>
        </div>

        <div v-show="!loading" class="pages-wrapper" :style="{ height: totalHeight + 'px' }">
          <div
            v-for="page in visiblePages"
            :key="page.num"
            class="page-slot"
            :style="{ top: page.top + 'px', height: page.height + 'px' }"
          >
            <canvas
              :ref="el => setCanvasRef(page.num, el)"
              class="pdf-canvas"
            ></canvas>
          </div>
        </div>

        <div v-if="totalPages > 0" class="page-nav">
          <el-button :disabled="currentPage <= 1" @click="goToPage(currentPage - 1)">上一页</el-button>
          <el-input-number
            v-model="jumpPage"
            :min="1"
            :max="totalPages"
            size="small"
            style="width: 80px"
            @change="goToPage(jumpPage)"
          />
          <span>/ {{ totalPages }}</span>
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
import { ref, reactive, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'

const route = useRoute()
const paperId = parseInt(route.params.id)

const paper = ref(null)
const loading = ref(true)
const scrollContainer = ref(null)
const currentPage = ref(1)
const jumpPage = ref(1)
const totalPages = ref(0)
const notes = ref([])
const newNote = ref('')

let pdfDoc = null
const pageHeights = reactive([])
const PAGE_GAP = 12
const SCALE = 1.5
const BUFFER_PAGES = 2
const MAX_CACHED_CANVASES = 10

const canvasRefs = {}
const renderedPages = new Set()
const renderQueue = new Set()
let isRendering = false

const totalHeight = computed(() => {
  if (pageHeights.length === 0) return 0
  return pageHeights.reduce((sum, h) => sum + h + PAGE_GAP, 0)
})

const visiblePages = computed(() => {
  if (!scrollContainer.value || pageHeights.length === 0) return []

  const container = scrollContainer.value.$el || scrollContainer.value
  const scrollTop = container.scrollTop || 0
  const viewHeight = container.clientHeight || 800

  const startY = scrollTop - viewHeight
  const endY = scrollTop + viewHeight * 2

  const pages = []
  let accTop = 0

  for (let i = 0; i < pageHeights.length; i++) {
    const h = pageHeights[i]
    const top = accTop
    const bottom = accTop + h

    if (bottom >= startY && top <= endY) {
      pages.push({ num: i + 1, top, height: h })
    }

    accTop += h + PAGE_GAP
    if (top > endY) break
  }

  return pages
})

function setCanvasRef(pageNum, el) {
  if (el) {
    canvasRefs[pageNum] = el
    if (!renderedPages.has(pageNum)) {
      scheduleRender(pageNum)
    }
  }
}

function scheduleRender(pageNum) {
  renderQueue.add(pageNum)
  processRenderQueue()
}

async function processRenderQueue() {
  if (isRendering || renderQueue.size === 0) return
  isRendering = true

  while (renderQueue.size > 0) {
    const pageNum = renderQueue.values().next().value
    renderQueue.delete(pageNum)

    if (canvasRefs[pageNum] && !renderedPages.has(pageNum)) {
      await renderPageToCanvas(pageNum, canvasRefs[pageNum])
      renderedPages.add(pageNum)
    }
  }

  evictOldCanvases()
  isRendering = false
}

async function renderPageToCanvas(pageNum, canvas) {
  if (!pdfDoc || !canvas) return
  try {
    const page = await pdfDoc.getPage(pageNum)
    const viewport = page.getViewport({ scale: SCALE })

    canvas.width = viewport.width
    canvas.height = viewport.height
    canvas.style.width = viewport.width + 'px'
    canvas.style.height = viewport.height + 'px'

    await page.render({
      canvasContext: canvas.getContext('2d'),
      viewport
    }).promise
  } catch (err) {
    console.warn(`Page ${pageNum} render failed:`, err.message)
  }
}

function evictOldCanvases() {
  if (renderedPages.size <= MAX_CACHED_CANVASES) return

  const visibleNums = new Set(visiblePages.value.map(p => p.num))
  const toEvict = []

  for (const pageNum of renderedPages) {
    if (!visibleNums.has(pageNum)) {
      toEvict.push(pageNum)
    }
  }

  toEvict.sort((a, b) => {
    const distA = Math.abs(a - currentPage.value)
    const distB = Math.abs(b - currentPage.value)
    return distB - distA
  })

  while (renderedPages.size > MAX_CACHED_CANVASES && toEvict.length > 0) {
    const pageNum = toEvict.shift()
    renderedPages.delete(pageNum)
    if (canvasRefs[pageNum]) {
      const ctx = canvasRefs[pageNum].getContext('2d')
      ctx.clearRect(0, 0, canvasRefs[pageNum].width, canvasRefs[pageNum].height)
    }
  }
}

let scrollRAF = null
function onScroll() {
  if (scrollRAF) cancelAnimationFrame(scrollRAF)
  scrollRAF = requestAnimationFrame(() => {
    updateCurrentPage()
    visiblePages.value.forEach(p => {
      if (!renderedPages.has(p.num)) {
        scheduleRender(p.num)
      }
    })
  })
}

function updateCurrentPage() {
  if (!scrollContainer.value || pageHeights.length === 0) return
  const container = scrollContainer.value.$el || scrollContainer.value
  const scrollTop = container.scrollTop + container.clientHeight / 3

  let accTop = 0
  for (let i = 0; i < pageHeights.length; i++) {
    accTop += pageHeights[i] + PAGE_GAP
    if (accTop > scrollTop) {
      currentPage.value = i + 1
      jumpPage.value = i + 1
      return
    }
  }
}

function goToPage(pageNum) {
  if (pageNum < 1 || pageNum > totalPages.value) return
  currentPage.value = pageNum
  jumpPage.value = pageNum

  let accTop = 0
  for (let i = 0; i < pageNum - 1; i++) {
    accTop += pageHeights[i] + PAGE_GAP
  }

  const container = scrollContainer.value.$el || scrollContainer.value
  container.scrollTop = accTop
}

onMounted(async () => {
  await loadPaper()
  await loadNotes()
})

onUnmounted(() => {
  if (pdfDoc) pdfDoc.destroy()
  if (scrollRAF) cancelAnimationFrame(scrollRAF)
})

async function loadPaper() {
  const result = await window.electronAPI.getPaper(paperId)
  if (!result.success) {
    ElMessage.error(result.error)
    loading.value = false
    return
  }
  paper.value = result.paper

  const fileResult = await window.electronAPI.getPaperFile(paperId)
  if (!fileResult.success) {
    ElMessage.error(fileResult.error)
    loading.value = false
    return
  }

  await initPdf(fileResult.data)
}

async function initPdf(base64Data) {
  try {
    const pdfjsLib = await import('pdfjs-dist')
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-dist/build/pdf.worker.mjs'

    const data = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))
    pdfDoc = await pdfjsLib.getDocument({ data, disableAutoFetch: true, disableStream: false }).promise
    totalPages.value = pdfDoc.numPages

    // 预计算所有页面高度（仅获取 viewport，不渲染）
    const defaultHeight = 800 * SCALE
    for (let i = 0; i < pdfDoc.numPages; i++) {
      pageHeights.push(defaultHeight)
    }

    // 异步获取精确高度（前几页先算）
    const batchSize = 5
    for (let start = 0; start < pdfDoc.numPages; start += batchSize) {
      const end = Math.min(start + batchSize, pdfDoc.numPages)
      const promises = []
      for (let i = start; i < end; i++) {
        promises.push(
          pdfDoc.getPage(i + 1).then(page => {
            const vp = page.getViewport({ scale: SCALE })
            pageHeights[i] = vp.height
          })
        )
      }
      await Promise.all(promises)
      if (start === 0) {
        loading.value = false
        await nextTick()
      }
    }
  } catch (err) {
    ElMessage.error('PDF 加载失败: ' + err.message)
    loading.value = false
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
  overflow-y: auto;
  padding: 20px;
  background: #525659;
}
.pages-wrapper {
  position: relative;
  width: 100%;
  margin: 0 auto;
}
.page-slot {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pdf-canvas {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
  background: #fff;
}
.page-nav {
  position: sticky;
  bottom: 12px;
  left: 50%;
  z-index: 10;
  background: rgba(255, 255, 255, 0.95);
  padding: 8px 16px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  width: fit-content;
  margin: 12px auto 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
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
