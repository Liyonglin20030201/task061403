<template>
  <div class="tags-page">
    <div class="toolbar">
      <h2>标签管理</h2>
      <el-button type="primary" @click="showCreate = true">新建标签</el-button>
    </div>

    <el-tree
      :data="tags"
      :props="treeProps"
      node-key="id"
      default-expand-all
    >
      <template #default="{ data }">
        <div class="tag-node">
          <span class="tag-color-dot" :style="{ background: data.color }"></span>
          <span class="tag-name">{{ data.name }}</span>
          <span class="tag-count">{{ data.paper_count }} 篇</span>
          <el-button text size="small" type="danger" @click.stop="handleDelete(data.id)">删除</el-button>
        </div>
      </template>
    </el-tree>

    <el-empty v-if="tags.length === 0" description="暂无标签" />

    <el-dialog v-model="showCreate" title="新建标签" width="400px">
      <el-form :model="newTag" label-width="80px">
        <el-form-item label="标签名">
          <el-input v-model="newTag.name" placeholder="输入标签名称" />
        </el-form-item>
        <el-form-item label="颜色">
          <el-color-picker v-model="newTag.color" />
        </el-form-item>
        <el-form-item label="父标签">
          <el-select v-model="newTag.parentId" placeholder="无（顶级标签）" clearable>
            <el-option
              v-for="t in flatTags"
              :key="t.id"
              :label="t.name"
              :value="t.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" @click="createTag">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'

const tags = ref([])
const flatTags = ref([])
const showCreate = ref(false)
const newTag = reactive({ name: '', color: '#409EFF', parentId: null })

const treeProps = { label: 'name', children: 'children' }

onMounted(loadTags)

async function loadTags() {
  const result = await window.electronAPI.listTags()
  if (result.success) {
    tags.value = result.tags
    flatTags.value = result.flatTags
  }
}

async function createTag() {
  if (!newTag.name.trim()) {
    ElMessage.warning('请输入标签名称')
    return
  }
  const result = await window.electronAPI.createTag({
    name: newTag.name,
    color: newTag.color,
    parentId: newTag.parentId
  })
  if (result.success) {
    showCreate.value = false
    newTag.name = ''
    newTag.color = '#409EFF'
    newTag.parentId = null
    await loadTags()
    ElMessage.success('标签创建成功')
  } else {
    ElMessage.error(result.error)
  }
}

async function handleDelete(id) {
  await window.electronAPI.deleteTag(id)
  await loadTags()
  ElMessage.success('标签已删除')
}
</script>

<style scoped>
.tags-page {
  padding: 20px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}
.tag-node {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
}
.tag-color-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
}
.tag-name {
  font-size: 14px;
  color: #303133;
}
.tag-count {
  font-size: 12px;
  color: #909399;
}
</style>
