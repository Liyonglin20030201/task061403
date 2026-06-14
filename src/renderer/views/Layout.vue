<template>
  <el-container class="layout-container">
    <el-aside width="220px" class="sidebar">
      <div class="logo">
        <h2>科研资料管理器</h2>
      </div>
      <el-menu :default-active="activeMenu" router class="sidebar-menu">
        <el-menu-item index="/library">
          <el-icon><Document /></el-icon>
          <span>文献库</span>
        </el-menu-item>
        <el-menu-item index="/tags">
          <el-icon><PriceTag /></el-icon>
          <span>标签管理</span>
        </el-menu-item>
        <el-menu-item index="/search">
          <el-icon><Search /></el-icon>
          <span>全文搜索</span>
        </el-menu-item>
        <el-menu-item index="/citation">
          <el-icon><Link /></el-icon>
          <span>引用管理</span>
        </el-menu-item>
        <el-menu-item index="/reading-stats">
          <el-icon><DataLine /></el-icon>
          <span>阅读统计</span>
        </el-menu-item>
        <el-menu-item index="/recommendations">
          <el-icon><MagicStick /></el-icon>
          <span>智能推荐</span>
        </el-menu-item>
        <el-menu-item index="/sync-settings">
          <el-icon><Connection /></el-icon>
          <span>同步设置</span>
        </el-menu-item>
        <el-menu-item index="/recycle-bin">
          <el-icon><Delete /></el-icon>
          <span>回收站</span>
        </el-menu-item>
        <el-menu-item index="/sync-log">
          <el-icon><Clock /></el-icon>
          <span>同步日志</span>
        </el-menu-item>
      </el-menu>
      <div class="sidebar-footer">
        <el-button text @click="handleBackup">备份数据</el-button>
        <el-button text type="danger" @click="handleLogout">退出登录</el-button>
      </div>
    </el-aside>
    <el-main class="main-content">
      <router-view />
    </el-main>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'
import { ElMessage } from 'element-plus'
import { Document, PriceTag, Search, Delete, Clock, Link, DataLine, MagicStick, Connection } from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const activeMenu = computed(() => route.path)

function handleLogout() {
  userStore.logout()
  router.push('/login')
}

async function handleBackup() {
  const result = await window.electronAPI.createBackup()
  if (result.success) {
    ElMessage.success('备份创建成功')
  } else {
    ElMessage.error(result.error || '备份失败')
  }
}
</script>

<style scoped>
.layout-container {
  height: 100vh;
}
.sidebar {
  background: #304156;
  display: flex;
  flex-direction: column;
}
.logo {
  padding: 20px;
  text-align: center;
}
.logo h2 {
  color: #fff;
  font-size: 16px;
}
.sidebar-menu {
  flex: 1;
  border-right: none;
  background: transparent;
}
.sidebar-menu .el-menu-item {
  color: #bfcbd9;
}
.sidebar-menu .el-menu-item.is-active {
  background: #263445;
  color: #409EFF;
}
.sidebar-footer {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.main-content {
  background: #f5f7fa;
  overflow-y: auto;
}
</style>
