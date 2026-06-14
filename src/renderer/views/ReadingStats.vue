<template>
  <div class="reading-stats-page">
    <h2>阅读统计</h2>

    <el-row :gutter="20" class="stats-cards">
      <el-col :span="6">
        <el-card shadow="hover">
          <template #header>本周阅读论文</template>
          <div class="stat-number">{{ report.uniquePapers || 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <template #header>阅读页数</template>
          <div class="stat-number">{{ report.totalPagesRead || 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <template #header>阅读时长</template>
          <div class="stat-number">{{ formatTime(report.totalTimeSeconds) }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <template #header>阅读会话</template>
          <div class="stat-number">{{ report.totalSessions || 0 }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="16">
        <el-card>
          <template #header>每日阅读量</template>
          <div class="daily-chart">
            <div v-for="(data, date) in report.dailyStats" :key="date" class="daily-bar-item">
              <div class="bar-label">{{ date.slice(5) }}</div>
              <div class="bar-container">
                <div class="bar-fill" :style="{ width: getBarWidth(data.pages) }"></div>
              </div>
              <div class="bar-value">{{ data.pages }}页</div>
            </div>
            <el-empty v-if="!report.dailyStats || Object.keys(report.dailyStats).length === 0" description="本周暂无阅读记录" />
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>已完成论文</template>
          <div class="completed-list">
            <div v-for="paper in report.completedPapers" :key="paper.id" class="completed-item">
              <el-icon color="#67C23A"><CircleCheck /></el-icon>
              <span>{{ paper.title || '未命名' }}</span>
            </div>
            <el-empty v-if="!report.completedPapers || report.completedPapers.length === 0" description="暂无完成的论文" :image-size="60" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card style="margin-top: 20px">
      <template #header>
        <div class="progress-header">
          <span>论文阅读进度</span>
          <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始" end-placeholder="结束" size="small" @change="loadCustomStats" />
        </div>
      </template>
      <el-table :data="paperProgress" style="width: 100%">
        <el-table-column prop="title" label="论文" min-width="200" />
        <el-table-column label="进度" width="250">
          <template #default="{ row }">
            <el-progress :percentage="row.percentage" :color="progressColor(row.percentage)" />
          </template>
        </el-table-column>
        <el-table-column prop="readCount" label="已读页" width="80" />
        <el-table-column prop="totalPages" label="总页数" width="80" />
        <el-table-column label="阅读时间" width="120">
          <template #default="{ row }">{{ formatTime(row.totalTimeSeconds) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { CircleCheck } from '@element-plus/icons-vue'

const report = ref({})
const paperProgress = ref([])
const dateRange = ref(null)

onMounted(async () => {
  await loadReport()
  await loadAllProgress()
})

async function loadReport() {
  const result = await window.electronAPI.getWeeklyReport()
  if (result.success) {
    report.value = result.report
  }
}

async function loadAllProgress() {
  const papersResult = await window.electronAPI.listPapers({ pageSize: 100 })
  const papers = papersResult.papers || []

  const progressList = []
  for (const paper of papers) {
    const result = await window.electronAPI.getReadingProgress(paper.id)
    if (result.success) {
      progressList.push({
        id: paper.id,
        title: paper.title || paper.file_name,
        ...result.progress
      })
    }
  }
  paperProgress.value = progressList.filter(p => p.totalPages > 0)
}

async function loadCustomStats() {
  if (!dateRange.value) return
  const [start, end] = dateRange.value
  const result = await window.electronAPI.getReadingStatistics({
    startDate: start.toISOString().split('T')[0],
    endDate: end.toISOString().split('T')[0]
  })
  if (result.success) {
    report.value = { ...report.value, ...result.stats }
  }
}

function formatTime(seconds) {
  if (!seconds) return '0分'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}时${m}分`
  return `${m}分`
}

function getBarWidth(pages) {
  const max = Math.max(...Object.values(report.value.dailyStats || {}).map(d => d.pages), 1)
  return Math.round((pages / max) * 100) + '%'
}

function progressColor(percentage) {
  if (percentage < 30) return '#E6A23C'
  if (percentage < 70) return '#409EFF'
  return '#67C23A'
}
</script>

<style scoped>
.reading-stats-page { padding: 20px; }
.stats-cards { margin-top: 16px; }
.stat-number { font-size: 32px; font-weight: bold; color: #303133; text-align: center; padding: 12px 0; }
.daily-chart { padding: 12px 0; }
.daily-bar-item { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.bar-label { width: 50px; font-size: 12px; color: #606266; text-align: right; }
.bar-container { flex: 1; height: 20px; background: #f0f2f5; border-radius: 4px; overflow: hidden; }
.bar-fill { height: 100%; background: linear-gradient(90deg, #409EFF, #67C23A); border-radius: 4px; transition: width 0.3s; }
.bar-value { width: 50px; font-size: 12px; color: #909399; }
.completed-list { max-height: 300px; overflow-y: auto; }
.completed-item { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid #f0f2f5; }
.progress-header { display: flex; justify-content: space-between; align-items: center; }
</style>
