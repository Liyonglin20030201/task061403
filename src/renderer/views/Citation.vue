<template>
  <div class="citation-page">
    <div class="page-header">
      <h2>引用管理</h2>
      <div class="header-actions">
        <el-select v-model="formatType" style="width: 160px">
          <el-option label="APA (7th)" value="apa" />
          <el-option label="MLA (9th)" value="mla" />
          <el-option label="GB/T 7714" value="gbt7714" />
        </el-select>
        <el-button type="primary" @click="batchFormat" :disabled="selectedIds.length === 0">
          批量生成 ({{ selectedIds.length }})
        </el-button>
        <el-dropdown @command="handleExport" :disabled="selectedIds.length === 0">
          <el-button>导出<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="bibtex">导出 BibTeX (.bib)</el-dropdown-item>
              <el-dropdown-item command="endnote">导出 EndNote (.enw)</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <el-table :data="papers" @selection-change="handleSelection" v-loading="loading" style="width: 100%">
      <el-table-column type="selection" width="50" />
      <el-table-column prop="title" label="标题" min-width="200" />
      <el-table-column prop="year" label="年份" width="80" />
      <el-table-column prop="journal" label="期刊" width="150" />
      <el-table-column label="操作" width="180">
        <template #default="{ row }">
          <el-button text size="small" @click="showPreview(row)">预览</el-button>
          <el-button text size="small" @click="editMetadata(row)">编辑</el-button>
          <el-button text size="small" @click="copyCitation(row)">复制</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="previewVisible" title="引用预览" width="600px">
      <div class="citation-preview" v-if="previewCitation">
        <div class="format-label">{{ formatLabel }}</div>
        <div class="citation-text" v-html="previewCitation"></div>
        <el-button type="primary" size="small" @click="copyPreview" style="margin-top: 12px">复制到剪贴板</el-button>
      </div>
    </el-dialog>

    <el-dialog v-model="batchVisible" title="批量引用结果" width="700px">
      <div v-for="item in batchResults" :key="item.id" class="batch-item">
        <div class="batch-citation">{{ item.citation }}</div>
        <el-divider />
      </div>
      <template #footer>
        <el-button @click="copyAllCitations">全部复制</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editVisible" title="编辑引用元数据" width="500px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="类型">
          <el-select v-model="editForm.citation_type" style="width: 100%">
            <el-option label="期刊文章" value="article" />
            <el-option label="书籍" value="book" />
            <el-option label="会议论文" value="conference" />
            <el-option label="学位论文" value="thesis" />
            <el-option label="报告" value="report" />
            <el-option label="网页" value="webpage" />
          </el-select>
        </el-form-item>
        <el-form-item label="期刊名"><el-input v-model="editForm.journal" /></el-form-item>
        <el-form-item label="卷号"><el-input v-model="editForm.volume" /></el-form-item>
        <el-form-item label="期号"><el-input v-model="editForm.issue" /></el-form-item>
        <el-form-item label="页码"><el-input v-model="editForm.pages" placeholder="如: 100-120" /></el-form-item>
        <el-form-item label="出版社"><el-input v-model="editForm.publisher" /></el-form-item>
        <el-form-item label="URL"><el-input v-model="editForm.url" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" @click="saveMetadata">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'

const papers = ref([])
const loading = ref(false)
const formatType = ref('apa')
const selectedIds = ref([])
const previewVisible = ref(false)
const previewCitation = ref('')
const batchVisible = ref(false)
const batchResults = ref([])
const editVisible = ref(false)
const editForm = ref({})
const editingPaperId = ref(null)

const formatLabel = computed(() => {
  const labels = { apa: 'APA (7th Edition)', mla: 'MLA (9th Edition)', gbt7714: 'GB/T 7714-2015' }
  return labels[formatType.value] || formatType.value
})

onMounted(loadPapers)

async function loadPapers() {
  loading.value = true
  const result = await window.electronAPI.listPapers({ pageSize: 500 })
  papers.value = result.papers || []
  loading.value = false
}

function handleSelection(selected) {
  selectedIds.value = selected.map(p => p.id)
}

async function showPreview(paper) {
  const result = await window.electronAPI.formatCitation(paper.id, formatType.value)
  if (result.success) {
    previewCitation.value = result.citation
    previewVisible.value = true
  }
}

async function copyCitation(paper) {
  const result = await window.electronAPI.formatCitation(paper.id, formatType.value)
  if (result.success) {
    await navigator.clipboard.writeText(result.citation)
    ElMessage.success('已复制到剪贴板')
  }
}

async function batchFormat() {
  const result = await window.electronAPI.formatCitationBatch(selectedIds.value, formatType.value)
  if (result.success) {
    batchResults.value = result.citations
    batchVisible.value = true
  }
}

async function copyAllCitations() {
  const text = batchResults.value.map(r => r.citation).join('\n\n')
  await navigator.clipboard.writeText(text)
  ElMessage.success('全部引用已复制')
}

async function copyPreview() {
  await navigator.clipboard.writeText(previewCitation.value)
  ElMessage.success('已复制到剪贴板')
}

function editMetadata(paper) {
  editingPaperId.value = paper.id
  editForm.value = {
    citation_type: paper.citation_type || 'article',
    journal: paper.journal || '',
    volume: paper.volume || '',
    issue: paper.issue || '',
    pages: paper.pages || '',
    publisher: paper.publisher || '',
    url: paper.url || ''
  }
  editVisible.value = true
}

async function saveMetadata() {
  const result = await window.electronAPI.updateCitationMetadata(editingPaperId.value, editForm.value)
  if (result.success) {
    ElMessage.success('元数据已更新')
    editVisible.value = false
    await loadPapers()
  } else {
    ElMessage.error(result.error)
  }
}

async function handleExport(command) {
  if (command === 'bibtex') {
    const result = await window.electronAPI.exportBibTeX(selectedIds.value)
    if (result.success) ElMessage.success(`已导出 ${result.count} 篇至 BibTeX`)
    else if (result.error !== '已取消') ElMessage.error(result.error)
  } else if (command === 'endnote') {
    const result = await window.electronAPI.exportEndNote(selectedIds.value)
    if (result.success) ElMessage.success(`已导出 ${result.count} 篇至 EndNote`)
    else if (result.error !== '已取消') ElMessage.error(result.error)
  }
}
</script>

<style scoped>
.citation-page { padding: 20px; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.header-actions { display: flex; gap: 12px; align-items: center; }
.citation-preview { padding: 16px; }
.format-label { font-size: 12px; color: #909399; margin-bottom: 8px; }
.citation-text { font-size: 14px; line-height: 1.8; padding: 12px; background: #f5f7fa; border-radius: 4px; }
.batch-item { padding: 8px 0; }
.batch-citation { font-size: 14px; line-height: 1.6; }
</style>
