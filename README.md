# 科研资料管理器 (Research Paper Manager)

桌面端科研资料整理工具，基于 Electron + Vue 3 + Node.js + SQLite 构建。

## 功能特性

- **本地登录** - 支持本地用户认证，密码加密存储
- **论文导入** - 拖拽/选择导入 PDF，自动提取标题、作者、年份
- **PDF 预览** - 内置 PDF 阅读器，支持大文件虚拟滚动
- **标签分类** - 多级标签管理，支持批量操作
- **引用信息解析** - 自动解析 BibTeX/DOI 获取元数据
- **笔记批注** - 对论文添加笔记，支持 Markdown
- **全文搜索** - 基于 FlexSearch 的中英文全文检索
- **文件去重** - SHA-256 哈希比对，防止重复导入
- **版本备份** - 自动增量备份，支持回滚
- **加密存储** - AES-256 加密敏感数据
- **回收站** - 软删除 + 30天自动清理
- **同步日志** - 完整操作日志，冲突检测

## 项目结构

```
├── src/
│   ├── main/                    # Electron 主进程
│   │   ├── index.js             # 主入口，窗口管理
│   │   ├── ipc/                 # IPC 通信处理器
│   │   │   ├── auth.js          # 认证相关
│   │   │   ├── papers.js        # 论文管理
│   │   │   ├── tags.js          # 标签操作
│   │   │   ├── notes.js         # 笔记批注
│   │   │   ├── search.js        # 搜索接口
│   │   │   └── sync.js          # 同步与备份
│   │   ├── db/                  # 数据库层
│   │   │   ├── index.js         # 连接管理
│   │   │   ├── schema.sql       # 建表语句
│   │   │   └── migrations/      # 数据库迁移
│   │   ├── services/            # 核心服务
│   │   │   ├── pdf-parser.js    # PDF 解析（标题/作者/年份提取）
│   │   │   ├── dedup.js         # 文件去重（SHA-256）
│   │   │   ├── encryption.js    # AES-256 加密
│   │   │   ├── backup.js        # 版本备份
│   │   │   ├── search-index.js  # FlexSearch 全文索引
│   │   │   ├── recycle-bin.js   # 回收站管理
│   │   │   └── sync-log.js      # 同步日志
│   │   └── workers/             # 后台任务
│   │       ├── index-builder.js # 索引构建 Worker
│   │       └── backup-worker.js # 备份 Worker
│   └── renderer/                # Vue 前端
│       ├── index.html
│       ├── main.js
│       ├── App.vue
│       ├── router/
│       ├── stores/              # Pinia 状态管理
│       ├── views/               # 页面组件
│       │   ├── Login.vue
│       │   ├── Library.vue
│       │   ├── PdfViewer.vue
│       │   ├── Tags.vue
│       │   ├── Notes.vue
│       │   ├── Search.vue
│       │   ├── RecycleBin.vue
│       │   └── SyncLog.vue
│       ├── components/          # 通用组件
│       └── assets/
├── tests/                       # 测试
│   ├── db.test.js
│   ├── pdf-parser.test.js
│   ├── dedup.test.js
│   ├── encryption.test.js
│   ├── search-index.test.js
│   └── backup.test.js
├── package.json
├── vite.config.js
└── README.md
```

## 数据库设计

详见 `src/main/db/schema.sql`，包含以下核心表：

| 表名 | 用途 |
|------|------|
| users | 本地用户，密码 bcrypt 哈希 |
| papers | 论文主表，含元数据和文件路径 |
| tags | 标签定义 |
| paper_tags | 论文-标签关联 |
| notes | 笔记批注 |
| search_index | 全文检索辅助 |
| recycle_bin | 回收站（软删除记录） |
| sync_log | 同步/操作日志 |
| backups | 备份版本记录 |

## 核心接口

| 模块 | 接口 | 说明 |
|------|------|------|
| Auth | `auth:login` / `auth:register` | 本地登录注册 |
| Papers | `papers:import` / `papers:list` / `papers:delete` | 论文增删查 |
| Tags | `tags:create` / `tags:attach` / `tags:list` | 标签管理 |
| Notes | `notes:save` / `notes:list` | 笔记批注 |
| Search | `search:fulltext` / `search:rebuild-index` | 全文搜索 |
| Sync | `sync:backup` / `sync:restore` / `sync:log` | 备份与日志 |
| Recycle | `recycle:list` / `recycle:restore` / `recycle:purge` | 回收站 |

## 启动方式

```bash
# 安装依赖
npm install

# 开发模式（热重载）
npm run dev

# 构建生产版本
npm run build

# 运行测试
npm test
```

## 边界场景处理

1. **大 PDF 卡顿** - Worker 线程异步解析 + PDF.js 虚拟化渲染 + 分页加载
2. **文件重名** - SHA-256 去重 + 自动追加序号重命名
3. **解析失败** - 优雅降级，标记为待人工补全，不阻塞导入流程
4. **索引损坏** - 启动时校验索引完整性，损坏自动从数据库重建
5. **误删恢复** - 回收站软删除，30天保留期，支持一键还原
6. **离线同步冲突** - 基于时间戳的乐观锁 + 冲突标记 + 人工选择解决
