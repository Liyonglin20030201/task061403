<template>
  <div class="search-page">
    <h2>全文搜索</h2>
    <div class="search-bar">
      <el-input
        v-model="query"
        placeholder="输入关键词搜索论文标题、作者、摘要和全文..."
        size="large"
        clearable
        @keyup.enter="doSearch"
      >
        <template #append>
          <el-button @click="doSearch" :loading="searching">搜索</el-button>
        </template>
      </el-input>
    </div>

    <div v-if="results.length > 0" class="results">
      <p class="results-count">找到 {{ results.length }} 条结果</p>
      <div v-for="item in results" :key="item.id" class="result-item" @click="openPaper(item.id)">
        <h4>{{ item.title || item.file_name }}</h4>
        <p class="snippet" v-html="item.snippet"></p>
        <div class="result-meta">
          <span v-if="item.year">{{ item.year }}</span>
          <span v-if="item.authors">{{ formatAuthors(item.authors) }}</span>
        </div>
      </div>
    </div>

    <el-empty v-if="searched && results.length === 0" description="未找到匹配结果" />

    <div v-if="needRebuild" class="rebuild-notice">
      <el-alert type="warning" title="搜索索引异常" description="索引可能已损坏，建议重建" show-icon>
        <template #default>
          <el-button size="small" @click="rebuildIndex" :loading="rebuilding">重建索引</el-button>
        </template>
      </el-alert>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

const router = useRouter()
const query = ref('')
const results = ref([])
const searching = ref(false)
const searched = ref(false)
const needRebuild = ref(false)
const rebuilding = ref(false)

async function doSearch() {
  if (!query.value.trim()) return
  searching.value = true
  searched.value = true
  try {
    const result = await window.electronAPI.search(query.value)
    if (result.success) {
      results.value = result.results
      needRebuild.value = false
    } else {
      if (result.needRebuild) {
        needRebuild.value = true
      }
      ElMessage.error(result.error)
    }
  } finally {
    searching.value = false
  }
}

async function rebuildIndex() {
  rebuilding.value = true
  try {
    const result = await window.electronAPI.rebuildIndex()
    if (result.success) {
      ElMessage.success(`索引重建完成，已处理 ${result.count} 条记录`)
      needRebuild.value = false
    } else {
      ElMessage.error(result.error)
    }
  } finally {
    rebuilding.value = false
  }
}

function openPaper(id) {
  router.push(`/paper/${id}`)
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
.search-page {
  padding: 20px;
  max-width: 800px;
  margin: 0 auto;
}
.search-bar {
  margin: 20px 0;
}
.results-count {
  color: #909399;
  margin-bottom: 12px;
}
.result-item {
  padding: 16px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  margin-bottom: 12px;
  cursor: pointer;
  transition: border-color 0.3s;
}
.result-item:hover {
  border-color: #409EFF;
}
.result-item h4 {
  margin-bottom: 8px;
  color: #303133;
}
.snippet {
  font-size: 14px;
  color: #606266;
  line-height: 1.6;
}
.snippet :deep(mark) {
  background: #ffeaa7;
  padding: 0 2px;
}
.result-meta {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
  display: flex;
  gap: 12px;
}
.rebuild-notice {
  margin-top: 20px;
}
</style>
