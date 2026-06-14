-- 科研资料管理器数据库 Schema
-- SQLite 3.x

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,        -- bcrypt 哈希
    salt TEXT NOT NULL,
    display_name TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    last_login_at TEXT,
    is_active INTEGER DEFAULT 1
);

-- 论文主表
CREATE TABLE IF NOT EXISTS papers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT,                          -- 解析提取或手动输入
    authors TEXT,                        -- JSON 数组 ["Author1", "Author2"]
    year INTEGER,
    doi TEXT,
    abstract TEXT,
    file_path TEXT NOT NULL,             -- 相对于存储根目录
    file_name TEXT NOT NULL,             -- 原始文件名
    file_size INTEGER,
    file_hash TEXT NOT NULL,             -- SHA-256 用于去重
    mime_type TEXT DEFAULT 'application/pdf',
    page_count INTEGER,
    parse_status TEXT DEFAULT 'pending', -- pending / success / failed
    parse_error TEXT,                    -- 解析失败原因
    is_encrypted INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_papers_user ON papers(user_id);
CREATE INDEX idx_papers_hash ON papers(file_hash);
CREATE INDEX idx_papers_title ON papers(title);
CREATE INDEX idx_papers_year ON papers(year);

-- 标签表
CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    color TEXT DEFAULT '#409EFF',
    parent_id INTEGER,                   -- 支持层级标签
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (parent_id) REFERENCES tags(id),
    UNIQUE(user_id, name, parent_id)
);

-- 论文-标签关联
CREATE TABLE IF NOT EXISTS paper_tags (
    paper_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (paper_id, tag_id),
    FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- 笔记批注表
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paper_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,               -- Markdown 内容
    page_number INTEGER,                 -- 关联页码
    position_x REAL,                     -- 批注坐标 X
    position_y REAL,                     -- 批注坐标 Y
    highlight_text TEXT,                 -- 高亮的原文
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_notes_paper ON notes(paper_id);

-- 全文搜索虚拟表 (FTS5)
CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
    paper_id,
    title,
    authors,
    abstract,
    full_text,
    content=papers,
    content_rowid=id
);

-- 全文搜索索引触发器
CREATE TRIGGER IF NOT EXISTS papers_ai AFTER INSERT ON papers BEGIN
    INSERT INTO search_index(rowid, paper_id, title, authors, abstract, full_text)
    VALUES (new.id, new.id, new.title, new.authors, new.abstract, '');
END;

CREATE TRIGGER IF NOT EXISTS papers_au AFTER UPDATE ON papers BEGIN
    INSERT INTO search_index(search_index, rowid, paper_id, title, authors, abstract, full_text)
    VALUES ('delete', old.id, old.id, old.title, old.authors, old.abstract, '');
    INSERT INTO search_index(rowid, paper_id, title, authors, abstract, full_text)
    VALUES (new.id, new.id, new.title, new.authors, new.abstract, '');
END;

-- 回收站
CREATE TABLE IF NOT EXISTS recycle_bin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_table TEXT NOT NULL,         -- 来源表名
    original_id INTEGER NOT NULL,        -- 原记录 ID
    data_snapshot TEXT NOT NULL,          -- JSON 完整快照
    file_backup_path TEXT,               -- 文件备份路径
    deleted_by INTEGER NOT NULL,
    deleted_at TEXT DEFAULT (datetime('now')),
    expires_at TEXT,                      -- 30天后自动清理
    FOREIGN KEY (deleted_by) REFERENCES users(id)
);

CREATE INDEX idx_recycle_expires ON recycle_bin(expires_at);

-- 同步日志
CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,                 -- import/update/delete/restore/backup/conflict
    target_table TEXT,
    target_id INTEGER,
    detail TEXT,                          -- JSON 操作详情
    device_id TEXT,                       -- 设备标识（多端同步用）
    is_synced INTEGER DEFAULT 0,
    conflict_status TEXT,                 -- none / detected / resolved
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_sync_log_user ON sync_log(user_id, created_at);
CREATE INDEX idx_sync_log_synced ON sync_log(is_synced);

-- 备份版本表
CREATE TABLE IF NOT EXISTS backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    backup_type TEXT NOT NULL,            -- full / incremental
    file_path TEXT NOT NULL,             -- 备份文件路径
    file_size INTEGER,
    paper_count INTEGER,
    checksum TEXT,                        -- 备份文件校验
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 应用配置表
CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 初始化默认配置
INSERT OR IGNORE INTO app_config (key, value) VALUES
    ('db_version', '1'),
    ('recycle_bin_days', '30'),
    ('auto_backup_interval', '86400'),
    ('max_file_size_mb', '200'),
    ('encryption_enabled', '0');
