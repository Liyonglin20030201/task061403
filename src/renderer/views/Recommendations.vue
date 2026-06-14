<template>
  <div class="recommendations-page">
    <div class="page-header">
      <h2>智能推荐</h2>
      <el-button @click="rebuild" :loading="rebuilding">重新计算</el-button>
    </div>

    <el-alert v-if="recommendations.length === 0 && !loading" type="info" :closable="false" style="margin-bottom: 20px">
      推荐基于您的标签使用、阅读历史和论文内容相似度。请先导入一些论文并开始阅读，以获得个性化推荐。
    </el-alert>

    <div v-loading="loading" class="recommendation-grid">
      <el-card v-for="item in recommendations" :key="item.id" class="rec-card" shadow="hover">
        <div class="rec-score">
          <el-tag :type="scoreType(item.score)" effect="dark" size="small">
            {{ Math.round(item.score * 100) }}%
          </el-tag>
        </div>
        <h4 class="rec-title" @click="openPaper(item.id)">{{ item.title || '未命名论文' }}</h4>
        <div class="rec-meta">
          <span v-if="item.year">{{ item.year }}</span>
          <span v-if="item.authors">{{ formatAuthors(item.authors) }}</span>
        </div>
        <div class="rec-reasons">
          <el-tag v-for="reason in item.reasons" :key="reason" size="small" type="info">{{ reason }}</el-tag>
        </div>
        <div class="rec-actions">
          <el-button text size="small" @click="explain(item)">为什么推荐？</el-button>
          <el-button text size="small" type="primary" @click="openPaper(item.id)">查看论文</el-button>
        </div>
      </el-card>
    </div>

    <el-dialog v-model="explainVisible" title="推荐理由" width="500px">
      <div v-if="explanation" class="explain-content">
        <p><strong>标签相关度:</strong> {{ (explanation.tagScore * 100).toFixed(0) }}%</p>
        <p><strong>阅读历史相似:</strong> {{ (explanation.readingScore * 100).toFixed(0) }}%</p>
        <div v-if="explanation.tags && explanation.tags.length > 0">
          <strong>相关标签:</strong>
          <el-tag v-for="tag in explanation.tags" :key="tag.name" size="small" :color="tag.color" style="margin: 4px">{{ tag.name }}</el-tag>
        </div>
        <div v-if="explanation.similarPapers && explanation.similarPapers.length > 0" style="margin-top: 12px">
          <strong>内容相似论文:</strong>
          <ul>
            <li v-for="sp in explanation.similarPapers" :key="sp.title">
              {{ sp.title }} ({{ (sp.score * 100).toFixed(0) }}%)
            </li>
          </ul>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

const router = useRouter()
const recommendations = ref([])
const loading = ref(false)
const rebuilding = ref(false)
const explainVisible = ref(false)
const explanation = ref(null)

onMounted(loadRecommendations)

async function loadRecommendations() {
  loading.value = true
  const result = await window.electronAPI.getRecommendations(20)
  if (result.success) {
    recommendations.value = result.recommendations
  }
  loading.value = false
}

async function rebuild() {
  rebuilding.value = true
  const result = await window.electronAPI.rebuildRecommendations()
  if (result.success) {
    ElMessage.success(`相似度计算完成，生成 ${result.pairCount} 对关联`)
    await loadRecommendations()
  } else {
    ElMessage.error(result.error || '计算失败')
  }
  rebuilding.value = false
}

async function explain(item) {
  const result = await window.electronAPI.explainRecommendation(item.id)
  if (result.success) {
    explanation.value = result.explanation
    explainVisible.value = true
  }
}

function openPaper(id) {
  router.push(`/paper/${id}`)
}

function formatAuthors(authors) {
  try {
    const arr = typeof authors === 'string' ? JSON.parse(authors) : authors
    if (arr.length > 2) return arr.slice(0, 2).join(', ') + ' 等'
    return arr.join(', ')
  } catch { return authors }
}

function scoreType(score) {
  if (score >= 0.7) return 'success'
  if (score >= 0.4) return 'warning'
  return 'info'
}
</script>

<style scoped>
.recommendations-page { padding: 20px; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.recommendation-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
.rec-card { position: relative; cursor: default; }
.rec-score { position: absolute; top: 12px; right: 12px; }
.rec-title { margin: 0 0 8px; font-size: 15px; cursor: pointer; color: #303133; }
.rec-title:hover { color: #409EFF; }
.rec-meta { font-size: 12px; color: #909399; margin-bottom: 8px; display: flex; gap: 12px; }
.rec-reasons { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.rec-actions { display: flex; gap: 8px; border-top: 1px solid #f0f2f5; padding-top: 8px; }
.explain-content p { margin: 8px 0; }
.explain-content ul { padding-left: 20px; margin: 8px 0; }
.explain-content li { margin: 4px 0; font-size: 13px; }
</style>
