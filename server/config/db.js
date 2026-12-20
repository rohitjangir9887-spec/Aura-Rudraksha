import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const isVercelServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME);

// Disable buffering commands during disconnects to prevent 30-second request hangs
mongoose.set("bufferCommands", false);

let cached = global.mongoose;
if (!cached) {
  cached = global.mongoose = {
    conn: null,
    promise: null,
    lastConnected: null,
    lastAttempt: null,
    errorLogs: []
  };
}

if (!Array.isArray(cached.errorLogs)) cached.errorLogs = [];
const MAX_ERROR_LOGS = 20;

export function recordConnectionError(err, context = "connection") {
  const errorObj = {
    id: "err_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
    timestamp: new Date().toISOString(),
    message: err?.message || String(err || "Unknown connection error"),
    type: err?.name || "MongoConnectionError",
    code: err?.code || (err?.reason ? "ServerSelectionFailed" : "ECONN_ERROR"),
    context,
    details: err?.stack ? err.stack.split("\n").slice(0, 3).join("\n") : null,
    readyState: mongoose?.connection?.readyState ?? 0
  };
  if (!Array.isArray(cached.errorLogs)) cached.errorLogs = [];
  cached.errorLogs.unshift(errorObj);
  if (cached.errorLogs.length > MAX_ERROR_LOGS) cached.errorLogs.pop();
  return errorObj;
}

export function getDbErrorLogs(limit = 5) {
  return (Array.isArray(cached.errorLogs) ? cached.errorLogs : []).slice(0, limit);
}

export function clearDbErrorLogs() {
  if (cached) cached.errorLogs = [];
  return true;
}

let reconnectTimer = null;
function scheduleBackgroundReconnect(delayMs = 3000) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (mongoose?.connection?.readyState === 0) {
      connectDB().catch(err => {
        console.warn("⚠️ [MongoDB] Background reconnect retry notice:", err?.message);
        scheduleBackgroundReconnect(Math.min(delayMs * 1.5, 15000));
      });
    }
  }, delayMs);
  if (reconnectTimer && typeof reconnectTimer.unref === "function") {
    reconnectTimer.unref();
  }
}

if (!global.__mongoose_listeners_attached) {
  global.__mongoose_listeners_attached = true;
  mongoose.connection.on("connected", () => {
    cached.lastConnected = new Date().toISOString();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    console.log("⚡ [MongoDB] Connection established / restored.");
    warmCatalogCacheFromDb().catch(() => {});
  });
  mongoose.connection.on("reconnected", () => {
    cached.lastConnected = new Date().toISOString();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    console.log("⚡ [MongoDB] Connection successfully reconnected to cluster.");
    warmCatalogCacheFromDb().catch(() => {});
  });
  mongoose.connection.on("disconnected", () => {
    console.warn("⚠️ [MongoDB] Connection socket idle / disconnected. Initiating resilient auto-reconnect...");
    cached.conn = null;
    cached.promise = null;
    connectDB().catch(err => console.warn("⚠️ [MongoDB] Auto-reconnect immediate notice:", err?.message));
    scheduleBackgroundReconnect(2000);
  });
  mongoose.connection.on("error", (err) => {
    console.warn("⚠️ [MongoDB] Connection error:", err.message);
    recordConnectionError(err, "event:error");
    cached.conn = null;
    cached.promise = null;
    scheduleBackgroundReconnect(3000);
  });

  // Background keep-alive & watchdog: pings every 15s on long-running instances
  // Disabled on serverless (Vercel/AWS Lambda) to prevent socket freezes and lingering timers
  if (!isVercelServerless) {
    const keepAliveTimer = setInterval(() => {
      if (mongoose?.connection?.readyState === 1 && mongoose?.connection?.db) {
        mongoose.connection.db.command({ ping: 1 }).catch((err) => {
          console.warn("⚠️ [MongoDB] Keep-alive ping notice:", err?.message);
          if (mongoose.connection.readyState === 0) {
            connectDB().catch(() => {});
          }
        });
      } else if (mongoose?.connection?.readyState === 0 || mongoose?.connection?.readyState === 3) {
        // Proactively recover disconnected socket before user requests arrive
        connectDB().catch(() => {});
      }
    }, 15000);
    if (keepAliveTimer && typeof keepAliveTimer.unref === "function") {
      keepAliveTimer.unref();
    }
  }
}

let catalogWarmInFlight = null;
function isTestEnv() {
  return Boolean(process.env.VITEST === "true" || process.env.NODE_ENV === "test");
}

export async function waitForDatabaseInit(timeoutMs = 3000) {
  const pending = global.__db_init_promise;
  if (!pending) return true;
  try {
    await Promise.race([
      pending,
      new Promise((resolve) => setTimeout(resolve, timeoutMs))
    ]);
  } catch (_) {}
  return true;
}

export async function warmCatalogCacheFromDb() {
  if (isTestEnv()) return false;
  if (catalogWarmInFlight) return catalogWarmInFlight;
  if (!mongoose || mongoose.connection?.readyState !== 1) return false;
  catalogWarmInFlight = (async () => {
    try {
      const [{ Product }, { inMemoryStore }] = await Promise.all([
        import("../models/Product.js"),
        import("../data/inMemoryStore.js")
      ]);
      const publicProds = await Product.find({
        status: { $nin: ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"] }
      })
        .sort({ homeOrder: 1, sortOrder: 1, displayOrder: 1, createdAt: -1 })
        .lean();
      if (Array.isArray(publicProds) && (publicProds.length > 0 || !global.__db_init_promise)) {
        inMemoryStore.products = publicProds;
        inMemoryStore.isProductsSyncedFromDb = true;
      }
      return true;
    } catch (_) {
      return false;
    } finally {
      catalogWarmInFlight = null;
    }
  })();
  return catalogWarmInFlight;
}

export function sanitizeMongoUriString(rawUri) {
  if (!rawUri || typeof rawUri !== "string") return "";
  return rawUri.trim().replace(/^["']+|["']+$/g, "").trim();
}

export function isValidMongoUri(rawUri) {
  const trimmed = sanitizeMongoUriString(rawUri);
  if (!trimmed) return false;
  return trimmed.startsWith("mongodb://") || trimmed.startsWith("mongodb+srv://");
}

let memoryServerInstance = null;
let memoryServerStart = null;

export function isMemoryMongoActive() {
  return Boolean(memoryServerInstance && !getMongoUri());
}

export async function getOrStartMemoryMongo() {
  if (isVercelServerless || isTestEnv() || process.env.DISABLE_MEMORY_MONGO === "true" || getMongoUri()) return null;
  if (memoryServerInstance) return memoryServerInstance.getUri();
  if (!memoryServerStart) {
    memoryServerStart = import("mongodb-memory-server")
      .then(({ MongoMemoryServer }) => MongoMemoryServer.create({ instance: { dbName: "aurarudraksha" } }))
      .then(instance => {
        memoryServerInstance = instance;
        return instance.getUri();
      })
      .catch(err => {
        console.warn("⚠️ [MongoDB] Could not start MongoMemoryServer:", err?.message);
        return null;
      })
      .finally(() => {
        memoryServerStart = null;
      });
  }
  return memoryServerStart;
}

export function getMongoUri() {
  const raw =
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.MONGODB_URL ||
    process.env.DATABASE_URL ||
    "";
  const uri = sanitizeMongoUriString(raw);
  return isValidMongoUri(uri) ? uri : null;
}

export function getMaskedMongoUri() {
  const uri = getMongoUri() || "";
  if (!uri) {
    if (memoryServerInstance || mongoose?.connection?.readyState === 1) {
      const host = mongoose?.connection?.host || "127.0.0.1";
      const port = mongoose?.connection?.port || "27017";
      const dbName = mongoose?.connection?.name || "aurarudraksha";
      return `mongodb://${host}:${port}/${dbName}`;
    }
    return null;
  }
  try {
    return uri.replace(/:\/\/([^:]+):([^@]+)@/, (match, user) => {
      const maskedUser = user.length > 2 ? user.slice(0, 2) + "***" : "***";
      return `://${maskedUser}:********@`;
    });
  } catch (_) {
    return "mongodb://[MASKED_URI]";
  }
}

let lastConnectionAttemptTime = 0;

export async function connectDB(options = {}) {
  const forceAttempt = Boolean(options?.force);
  const configuredUri = getMongoUri();
  cached.lastAttempt = new Date().toISOString();

  const targetUri = configuredUri || await getOrStartMemoryMongo();

  if (!targetUri) {
    const raw = sanitizeMongoUriString(process.env.MONGODB_URI || "");
    const errMsg = raw && raw !== "."
      ? "MONGODB_URI is provided but invalid (must start with 'mongodb://' or 'mongodb+srv://')."
      : "MONGODB_URI environment variable is not defined and local fallback could not be started.";
    if (!global.__mongo_warned_unconfigured) {
      global.__mongo_warned_unconfigured = true;
      console.warn(`⚠️ [MongoDB] ${errMsg} Database is disconnected.`);
    }
    recordConnectionError(new Error(errMsg), "config:missing_or_invalid_uri");
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose;
    cached.lastFailedAttempt = null;
    return true;
  }

  // If a connection attempt is already in flight, reuse it
  if (cached.promise) {
    try {
      cached.conn = await cached.promise;
      return mongoose.connection.readyState === 1;
    } catch (_) {
      return false;
    }
  }

  // Throttle rapid failed bursts to prevent hanging consecutive serverless requests
  const now = Date.now();
  const failureCooldown = isVercelServerless ? 2500 : 2000;
  if (!forceAttempt && mongoose.connection.readyState === 0 && cached.lastFailedAttempt && (now - cached.lastFailedAttempt < failureCooldown)) {
    return false;
  }

  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    const configuredTimeout = Number(process.env.MONGO_TIMEOUT_MS);
    const timeoutVal = configuredTimeout > 0 ? Math.min(configuredTimeout, 12000) : (isVercelServerless ? 8000 : 10000);
    
    // High-resilience options: reliable Atlas handshake timeout, connection pool, continuous keep-alive
    const opts = {
      serverSelectionTimeoutMS: timeoutVal,
      connectTimeoutMS: timeoutVal,
      socketTimeoutMS: isVercelServerless ? 20000 : 25000,
      maxIdleTimeMS: isVercelServerless ? 15000 : 60000,
      maxPoolSize: isVercelServerless ? 5 : 20,
      minPoolSize: isVercelServerless ? 0 : 1,
      heartbeatFrequencyMS: 10000,
      family: 4, // IPv4 preference prevents DNS resolution delays on cloud networks
      retryWrites: true,
      retryReads: true,
      autoIndex: false,
      noDelay: true
    };

    const isTestRunner = Boolean(process.env.VITEST === "true" || process.env.NODE_ENV === "test");

    const doConnect = async () => {
      const maxAttempts = isVercelServerless ? 1 : 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const mongooseInstance = await mongoose.connect(targetUri, opts);
          console.log(`✅ [MongoDB] Connected successfully: ${mongooseInstance.connection.host}/${mongooseInstance.connection.name}`);
          cached.conn = mongooseInstance;
          cached.lastConnected = new Date().toISOString();
          cached.lastFailedAttempt = null;
          cached.isIpWhitelistError = false;

          if (!isTestRunner) {
            if (!global.__db_init_triggered) {
              global.__db_init_triggered = true;
              global.__db_init_promise = import("../services/dbInitService.js")
                .then(({ ensureDatabaseInitialized }) => ensureDatabaseInitialized())
                .then(() => warmCatalogCacheFromDb())
                .catch(err => console.warn("⚠️ [DB Init Error]:", err?.message))
                .finally(() => {
                  global.__db_init_promise = null;
                });
              if (isMemoryMongoActive()) {
                await waitForDatabaseInit(4000);
              }
            } else {
              warmCatalogCacheFromDb().catch(() => {});
            }
          }
          return mongooseInstance;
        } catch (err) {
          cached.lastFailedAttempt = Date.now();
          const isIpWhitelist = err?.name === "MongooseServerSelectionError" || 
                                err?.name === "MongoNetworkTimeoutError" || 
                                String(err?.message || "").toLowerCase().includes("whitelist") ||
                                String(err?.message || "").toLowerCase().includes("timed out");
          if (isIpWhitelist) {
            cached.isIpWhitelistError = true;
            console.warn("⚠️ [MongoDB] Atlas unreachable. Check the deployment’s network access and database configuration.");
          }
          const isLastAttempt = attempt >= maxAttempts;
          if (!isLastAttempt) {
            console.warn(`⚠️ [MongoDB] Connection attempt ${attempt}/${maxAttempts} notice: ${err?.message || err}. Retrying in 500ms...`);
            await new Promise(r => setTimeout(r, 500));
          } else {
            throw err;
          }
        }
      }
    };

    lastConnectionAttemptTime = Date.now();
    cached.promise = doConnect()
      .catch((error) => {
        cached.promise = null;
        cached.conn = null;
        cached.lastFailedAttempt = Date.now();
        recordConnectionError(error, "connect:handshake_failed");
        console.warn("⚠️ [MongoDB] Connection handshake notice:", error.message);
        if (!isVercelServerless) {
          scheduleBackgroundReconnect(5000);
        }
        throw error;
      })
      .finally(() => {
        cached.promise = null;
      });
  }

  try {
    cached.conn = await cached.promise;
    return mongoose.connection.readyState === 1;
  } catch (error) {
    cached.promise = null;
    cached.conn = null;
    recordConnectionError(error, "connect:failed");
    return false;
  }
}

export function isDbConnected() {
  return Boolean(mongoose && mongoose.connection && mongoose.connection.readyState === 1);
}

export function getLastDbSync() {
  return cached?.lastConnected || null;
}

export async function measureDbPing(timeoutMs = 2000) {
  if (!isDbConnected() || !mongoose.connection?.db) return null;
  try {
    const start = Date.now();
    await Promise.race([
      mongoose.connection.db.command({ ping: 1 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("PING_TIMEOUT")), timeoutMs))
    ]);
    const pingMs = Math.max(1, Date.now() - start);
    if (cached) cached.lastPingMs = pingMs;
    return pingMs;
  } catch (err) {
    recordConnectionError(err, "ping:error");
    return null;
  }
}

export async function getDbDiagnostics() {
  if (mongoose?.connection?.readyState !== 1) {
    await connectDB().catch(() => {});
  }
  const readyStateNum = mongoose?.connection?.readyState ?? 0;
  const readyStateNames = ["Disconnected", "Connected", "Connecting", "Disconnecting"];
  const readyStateText = readyStateNames[readyStateNum] || "Unknown";
  const isConnected = readyStateNum === 1;
  let pingMs = null;
  let collectionNames = [];
  let serverVersion = cached?.lastServerVersion || null;

  if (isConnected && mongoose.connection?.db) {
    pingMs = await measureDbPing(3000);
    if (pingMs === null && typeof cached?.lastPingMs === "number") {
      pingMs = cached.lastPingMs;
    }
    try {
      const adminDb = mongoose.connection.db.admin();
      const serverInfo = await adminDb.serverInfo().catch(() => null);
      if (serverInfo?.version) {
        serverVersion = serverInfo.version;
        if (cached) cached.lastServerVersion = serverVersion;
      }
      const cols = await mongoose.connection.db.listCollections().toArray().catch(() => []);
      collectionNames = cols.map(c => c.name);
    } catch (_) {}
  }

  const rawUri = getMongoUri() || "";
  const hasActiveEngine = Boolean(isConnected || memoryServerInstance || isValidMongoUri(rawUri));
  const uriConfigured = hasActiveEngine;
  let uriScheme = "none";
  if (rawUri.startsWith("mongodb+srv://")) uriScheme = "mongodb+srv";
  else if (rawUri.startsWith("mongodb://") || hasActiveEngine) uriScheme = "mongodb";

  if (isConnected && cached) {
    cached.isIpWhitelistError = false;
  }

  return {
    status: isConnected ? "connected" : (readyStateNum === 2 ? "connecting" : (!uriConfigured ? "unconfigured" : "disconnected")),
    isConnected,
    connected: isConnected,
    readyState: { code: readyStateNum, label: readyStateText },
    host: mongoose.connection?.host || null,
    port: mongoose.connection?.port || null,
    databaseName: mongoose.connection?.name || null,
    lastConnected: cached?.lastConnected || null,
    lastAttempt: (cached?.lastAttempt || cached?.lastFailedAttempt)
      ? new Date(cached.lastAttempt || cached.lastFailedAttempt).toISOString()
      : null,
    lastSync: cached?.lastConnected || null,
    pingMs,
    serverVersion,
    collectionsCount: collectionNames.length,
    collections: collectionNames,
    uriConfigured,
    uriScheme,
    maskedUri: getMaskedMongoUri(),
    isIpWhitelistError: isConnected ? false : Boolean(cached?.isIpWhitelistError),
    lastErrors: isConnected ? [] : getDbErrorLogs(5),
    totalErrorsLogged: isConnected ? 0 : (cached?.errorLogs || []).length,
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString()
  };
}

export async function testDbConnection() {
  const start = Date.now();
  try {
    const success = await connectDB({ force: true });
    const durationMs = Date.now() - start;
    const diagnostics = await getDbDiagnostics();
    return {
      success,
      durationMs,
      diagnostics,
      message: success
        ? `Successfully connected to MongoDB (${diagnostics.host}/${diagnostics.databaseName}) in ${durationMs}ms.`
        : `Connection test failed after ${durationMs}ms.`
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    recordConnectionError(err, "test_connection:catch");
    return {
      success: false,
      durationMs,
      error: err.message,
      diagnostics: await getDbDiagnostics(),
      message: `Connection test error: ${err.message}`
    };
  }
}
