// SQLite 驱动抽象层。
//
// pi-web 的 persistence 原本用 Node 22.5+ 的 node:sqlite（DatabaseSync）。
// 换核到 oh-my-pi 后，服务端运行时改为 bun（omp 的 pi-natives 依赖 Bun 专属
// API），而 bun 1.x 不提供 node:sqlite 内置模块，因此 persistence 层改用
// bun:sqlite。
//
// bun:sqlite 的 Database 与 node:sqlite 的 DatabaseSync 在 prepare/exec/run/
// all/get/close 上的 API 一致，仅类名与导入源不同。这里统一 re-export 一个
// `SqliteDatabase` 类型别名 + 构造函数，让 persistence 仓库/migration 文件
// 只依赖本模块，将来若需切回 Node 只改这一处。
import { Database } from "bun:sqlite";

export type SqliteDatabase = Database;
export type SqliteStatement = ReturnType<Database["prepare"]>;
export const SqliteDatabaseConstructor = Database;
