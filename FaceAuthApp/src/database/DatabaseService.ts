/**
 * DatabaseService
 * Local SQLite database for storing:
 * - Users and their face embeddings
 * - Authentication logs
 * - Sync queue for offline-to-online data transfer
 *
 * Uses react-native-sqlite-storage for SQLite and
 * react-native-mmkv for fast encrypted key-value storage
 */

import SQLite from 'react-native-sqlite-storage';
import {MMKV} from 'react-native-mmkv';
import {DB_NAME} from '../utils/constants';
import {UserEmbedding} from '../services/FaceRecognitionService';

// Enable SQLite promise mode
SQLite.enablePromise(true);

export interface User {
  id: string;
  name: string;
  department: string;
  createdAt: string;
}

export interface AuthLog {
  id: string;
  userId: string;
  userName: string;
  timestamp: string;
  status: 'SUCCESS' | 'FAILED' | 'SPOOFING_DETECTED';
  livenessChallenge: string;
  livenessPassed: boolean;
  similarityScore: number;
  synced: boolean;
}

class DatabaseService {
  private static instance: DatabaseService;
  private db: SQLite.SQLiteDatabase | null = null;
  private mmkv: MMKV;

  private constructor() {
    // MMKV for fast encrypted storage of embeddings
    this.mmkv = new MMKV({
      id: 'face-auth-embeddings',
      encryptionKey: 'face-auth-secure-key-2026',
    });
  }

  static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * Initialize the database and create tables
   */
  async initialize(): Promise<void> {
    try {
      this.db = await SQLite.openDatabase({
        name: DB_NAME,
        location: 'default',
      });

      await this.createTables();
      console.log('[Database] Initialized successfully');
    } catch (error) {
      console.error('[Database] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Create required database tables
   */
  private async createTables(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.executeSql(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        department TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    await this.db.executeSql(`
      CREATE TABLE IF NOT EXISTS auth_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        status TEXT NOT NULL,
        liveness_challenge TEXT DEFAULT '',
        liveness_passed INTEGER DEFAULT 0,
        similarity_score REAL DEFAULT 0,
        synced INTEGER DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
    `);

    await this.db.executeSql(`
      CREATE INDEX IF NOT EXISTS idx_auth_logs_synced 
      ON auth_logs(synced);
    `);

    await this.db.executeSql(`
      CREATE INDEX IF NOT EXISTS idx_auth_logs_timestamp 
      ON auth_logs(timestamp DESC);
    `);
  }

  // ==================== USER OPERATIONS ====================

  /**
   * Add a new user
   */
  async addUser(user: User): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.executeSql(
      `INSERT OR REPLACE INTO users (id, name, department, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, user.name, user.department, user.createdAt, new Date().toISOString()],
    );
  }

  /**
   * Get all users
   */
  async getAllUsers(): Promise<User[]> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT * FROM users ORDER BY name ASC',
    );

    const users: User[] = [];
    for (let i = 0; i < results.rows.length; i++) {
      const row = results.rows.item(i);
      users.push({
        id: row.id,
        name: row.name,
        department: row.department,
        createdAt: row.created_at,
      });
    }
    return users;
  }

  /**
   * Get a single user by ID
   */
  async getUser(userId: string): Promise<User | null> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT * FROM users WHERE id = ?',
      [userId],
    );

    if (results.rows.length === 0) return null;

    const row = results.rows.item(0);
    return {
      id: row.id,
      name: row.name,
      department: row.department,
      createdAt: row.created_at,
    };
  }

  /**
   * Delete a user and their embeddings
   */
  async deleteUser(userId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.executeSql('DELETE FROM users WHERE id = ?', [userId]);
    this.deleteEmbedding(userId);
  }

  // ==================== EMBEDDING OPERATIONS (MMKV) ====================

  /**
   * Store face embedding for a user (encrypted in MMKV)
   */
  saveEmbedding(userId: string, embedding: number[]): void {
    const key = `embedding_${userId}`;
    this.mmkv.set(key, JSON.stringify(embedding));
    console.log(`[Database] Saved embedding for user: ${userId}`);
  }

  /**
   * Retrieve face embedding for a user
   */
  getEmbedding(userId: string): number[] | null {
    const key = `embedding_${userId}`;
    const data = this.mmkv.getString(key);
    if (!data) return null;

    try {
      return JSON.parse(data) as number[];
    } catch {
      return null;
    }
  }

  /**
   * Delete face embedding for a user
   */
  deleteEmbedding(userId: string): void {
    const key = `embedding_${userId}`;
    this.mmkv.delete(key);
  }

  /**
   * Load all stored user embeddings for recognition service
   */
  async loadAllEmbeddings(): Promise<UserEmbedding[]> {
    const users = await this.getAllUsers();
    const embeddings: UserEmbedding[] = [];

    for (const user of users) {
      const embedding = this.getEmbedding(user.id);
      if (embedding) {
        embeddings.push({
          userId: user.id,
          userName: user.name,
          embedding,
        });
      }
    }

    return embeddings;
  }

  // ==================== AUTH LOG OPERATIONS ====================

  /**
   * Add an authentication log entry
   */
  async addAuthLog(log: AuthLog): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.executeSql(
      `INSERT INTO auth_logs (id, user_id, user_name, timestamp, status, 
       liveness_challenge, liveness_passed, similarity_score, synced) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        log.id,
        log.userId,
        log.userName,
        log.timestamp,
        log.status,
        log.livenessChallenge,
        log.livenessPassed ? 1 : 0,
        log.similarityScore,
        log.synced ? 1 : 0,
      ],
    );
  }

  /**
   * Get recent authentication logs
   */
  async getRecentAuthLogs(limit: number = 50): Promise<AuthLog[]> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT * FROM auth_logs ORDER BY timestamp DESC LIMIT ?',
      [limit],
    );

    const logs: AuthLog[] = [];
    for (let i = 0; i < results.rows.length; i++) {
      const row = results.rows.item(i);
      logs.push({
        id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        timestamp: row.timestamp,
        status: row.status,
        livenessChallenge: row.liveness_challenge,
        livenessPassed: row.liveness_passed === 1,
        similarityScore: row.similarity_score,
        synced: row.synced === 1,
      });
    }
    return logs;
  }

  /**
   * Get unsynced authentication logs
   */
  async getUnsyncedLogs(): Promise<AuthLog[]> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT * FROM auth_logs WHERE synced = 0 ORDER BY timestamp ASC',
    );

    const logs: AuthLog[] = [];
    for (let i = 0; i < results.rows.length; i++) {
      const row = results.rows.item(i);
      logs.push({
        id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        timestamp: row.timestamp,
        status: row.status,
        livenessChallenge: row.liveness_challenge,
        livenessPassed: row.liveness_passed === 1,
        similarityScore: row.similarity_score,
        synced: false,
      });
    }
    return logs;
  }

  /**
   * Mark logs as synced
   */
  async markLogsSynced(logIds: string[]): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const placeholders = logIds.map(() => '?').join(',');
    await this.db.executeSql(
      `UPDATE auth_logs SET synced = 1 WHERE id IN (${placeholders})`,
      logIds,
    );
  }

  /**
   * Purge synced logs (delete them after successful sync)
   */
  async purgeSyncedLogs(): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');

    const [result] = await this.db.executeSql(
      'DELETE FROM auth_logs WHERE synced = 1',
    );

    const deletedCount = result.rowsAffected;
    console.log(`[Database] Purged ${deletedCount} synced logs`);
    return deletedCount;
  }

  /**
   * Get count of pending (unsynced) logs
   */
  async getPendingCount(): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT COUNT(*) as count FROM auth_logs WHERE synced = 0',
    );

    return results.rows.item(0).count;
  }

  /**
   * Get total registered users count
   */
  async getUserCount(): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');

    const [results] = await this.db.executeSql(
      'SELECT COUNT(*) as count FROM users',
    );

    return results.rows.item(0).count;
  }

  /**
   * Generate a unique ID
   */
  static generateId(): string {
    return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

export default DatabaseService;
