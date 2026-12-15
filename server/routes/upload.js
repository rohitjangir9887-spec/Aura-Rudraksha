import express from "express";
import mongoose from "mongoose";
import { Media, initMediaIndexes } from "../models/Media.js";
import { Setting } from "../models/Setting.js";
import { isDbConnected } from "../config/db.js";
import { requireAdmin } from "../middleware/auth.js";
import { getPcloudStatus, uploadToPcloud, deleteFromPcloud, exchangePcloudCode, savePcloudToken, clearPcloudToken, getPcloudApiHost } from "../services/pcloudService.js";
import { getImagekitStatus, getImagekitAuthParams, uploadToImagekit, deleteFromImagekit, saveImagekitCredentials } from "../services/imagekitService.js";
import { clearSettingsCache } from "../controllers/settingController.js";
import { logAuditEvent } from "../services/auditService.js";
import crypto from "crypto";

const router = express.Router();

// Trigger background index check once DB is connected
initMediaIndexes().catch(() => {});

/**
 * GET /api/upload/provider
 * Returns currently active storage provider ("puter" | "pcloud" | "imagekit") persisted in MongoDB STORE_SETTINGS
 */
router.get("/provider", async (req, res) => {
  try {
    let activeProvider = null;

    if (isDbConnected()) {
      const settings = await Setting.findOne({ id: "STORE_SETTINGS" }).lean();
      if (settings && settings.storageProvider) {
        activeProvider = settings.storageProvider;
      } else {
        // Initial setup default: If ImageKit ENV exists, prefer ImageKit, else Puter
        const hasImagekitEnv = Boolean(
          (process.env.IMAGEKIT_PUBLIC_KEY || "").trim() &&
          (process.env.IMAGEKIT_PRIVATE_KEY || "").trim() &&
          (process.env.IMAGEKIT_URL_ENDPOINT || "").trim()
        );
        activeProvider = hasImagekitEnv ? "imagekit" : "puter";

        // Persist initial default to MongoDB so it is permanently authoritative
        await Setting.findOneAndUpdate(
          { id: "STORE_SETTINGS" },
          { $set: { storageProvider: activeProvider } },
          { upsert: true }
        ).catch(() => {});
      }
    } else {
      const hasImagekitEnv = Boolean(
        (process.env.IMAGEKIT_PUBLIC_KEY || "").trim() &&
        (process.env.IMAGEKIT_PRIVATE_KEY || "").trim() &&
        (process.env.IMAGEKIT_URL_ENDPOINT || "").trim()
      );
      activeProvider = hasImagekitEnv ? "imagekit" : "puter";
    }

    const validProviders = ["puter", "pcloud", "imagekit"];
    if (!validProviders.includes(activeProvider)) {
      activeProvider = "puter";
    }

    return res.json({
      success: true,
      provider: activeProvider
    });
  } catch (err) {
    console.error("[Storage Provider] Failed to read active provider:", err);
    return res.status(503).json({
      success: false,
      code: "STORAGE_PROVIDER_UNAVAILABLE",
      message: "Unable to read the persisted storage provider from database."
    });
  }
});

/**
 * POST /api/upload/provider
 * Admin route to switch active storage provider ("puter" | "pcloud" | "imagekit")
 * Persists value in MongoDB STORE_SETTINGS
 */
router.post("/provider", requireAdmin, async (req, res) => {
  try {
    const { provider } = req.body || {};
    const validProviders = ["puter", "pcloud", "imagekit"];
    if (!provider || !validProviders.includes(provider)) {
      return res.status(400).json({
        success: false,
        message: "Invalid storage provider. Must be one of: 'imagekit', 'pcloud', 'puter'."
      });
    }

    const targetProvider = provider;

    if (targetProvider === "pcloud") {
      const pcloudStatus = await getPcloudStatus();
      if (!pcloudStatus.connected) {
        return res.status(400).json({
          success: false,
          message: pcloudStatus.message || "pCloud authentication is invalid or not connected. Please connect pCloud before activating."
        });
      }
    } else if (targetProvider === "imagekit") {
      const ikStatus = await getImagekitStatus();
      if (!ikStatus.connected) {
        return res.status(400).json({
          success: false,
          message: ikStatus.message || "ImageKit credentials are not configured or invalid. Please check ImageKit configuration before activating."
        });
      }
    }

    if (isDbConnected()) {
      await Setting.findOneAndUpdate(
        { id: "STORE_SETTINGS" },
        { $set: { storageProvider: targetProvider } },
        { upsert: true, returnDocument: "after" }
      );
    }

    clearSettingsCache();

    await logAuditEvent({
      actor: req.user?.email || "admin",
      actorRole: "admin",
      action: "STORAGE_PROVIDER_SWITCHED",
      entityType: "Storage",
      entityId: targetProvider,
      newState: { storageProvider: targetProvider },
      req
    }).catch(() => {});

    console.log(`[Storage Provider] Active storage provider switched to: ${targetProvider}`);

    const providerNames = {
      puter: "Puter Cloud Storage",
      pcloud: "pCloud Storage",
      imagekit: "ImageKit Storage"
    };

    return res.json({
      success: true,
      provider: targetProvider,
      message: `Active storage provider switched to ${providerNames[targetProvider]}. New uploads will use ${providerNames[targetProvider]}. Existing media is preserved.`
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update storage provider"
    });
  }
});

export const pendingOauthStates = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pendingOauthStates.entries()) {
    if (now - v.timestamp > 15 * 60 * 1000) pendingOauthStates.delete(k);
  }
}, 5 * 60 * 1000).unref?.();

function escapeHtml(str) {
  if (!str || typeof str !== "string") return "";
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

export function getOauthSecret() {
  const secret = process.env.PCLOUD_OAUTH_SECRET || process.env.JWT_SECRET || process.env.ADMIN_SETUP_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("PCLOUD_OAUTH_SECRET or JWT_SECRET is required in production for secure OAuth state.");
  }
  return secret || "aura_oauth_secret_salt_dev";
}

export function generateOauthState(userId) {
  const nonce = crypto.randomBytes(16).toString("hex");
  const timestamp = Date.now();
  const secret = getOauthSecret();
  const signature = crypto.createHmac("sha256", secret).update(`${userId}:${timestamp}:${nonce}`).digest("hex");
  const state = `${nonce}.${timestamp}.${signature}`;
  pendingOauthStates.set(state, { userId, timestamp });
  return state;
}

export function verifyOauthState(state) {
  if (!state || typeof state !== "string") return false;
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const [nonce, timestampStr, signature] = parts;
  const timestamp = Number(timestampStr);
  if (isNaN(timestamp) || Date.now() - timestamp > 15 * 60 * 1000) return false;

  try {
    const secret = getOauthSecret();
    const cached = pendingOauthStates.get(state);
    const expectedSig = crypto.createHmac("sha256", secret).update(`${cached?.userId || ""}:${timestamp}:${nonce}`).digest("hex");
    
    if (signature.length === expectedSig.length && crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expectedSig, "hex"))) {
      pendingOauthStates.delete(state);
      return true;
    }
  } catch (_) {}
  return false;
}

/**
 * GET /api/upload/pcloud/connect
 * Starts pCloud OAuth authorization flow (Admin Authenticated)
 */
router.get("/pcloud/connect", requireAdmin, async (req, res) => {
  try {
    const clientId = (process.env.PCLOUD_CLIENT_ID || "").trim();
    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "pCloud server configuration is missing. Add PCLOUD_CLIENT_ID and PCLOUD_CLIENT_SECRET environment variables on the server."
      });
    }

    const protocol = req.headers?.["x-forwarded-proto"] || req.protocol || "https";
    const reqHost = req.headers?.["x-forwarded-host"] || (typeof req.get === "function" ? req.get("host") : req.headers?.host) || "aurarudraksha.bond";
    const redirectUri = process.env.PCLOUD_REDIRECT_URI || `${protocol}://${reqHost}${req.baseUrl}/pcloud/callback`;
    const state = generateOauthState(req.user?.authUserId || "admin");
    const authUrl = `https://my.pcloud.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`;

    if (req.query.redirect === "true") {
      return res.redirect(authUrl);
    }

    return res.json({
      success: true,
      authUrl,
      redirectUri,
      state
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/upload/pcloud/callback
 * Handles OAuth code exchange callback from pCloud with Mandatory CSRF State Verification
 */
router.get("/pcloud/callback", async (req, res) => {
  try {
    const { code, error, state } = req.query;
    if (error) {
      const safeError = escapeHtml(String(error || "Authorization was denied by pCloud."));
      const jsonError = JSON.stringify(safeError);
      return res.send(`
        <!DOCTYPE html>
        <html>
          <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #fffdfa;">
            <h2 style="color: #dc2626;">pCloud Connection Refused</h2>
            <p>${safeError}</p>
            <script>
              if (window.opener) { 
                try {
                  window.opener.postMessage({ type: 'pcloud:error', error: ${jsonError} }, window.location.origin); 
                } catch(e) {}
                setTimeout(() => window.close(), 2500); 
              }
            </script>
          </body>
        </html>
      `);
    }

    if (!code) {
      return res.status(400).send("Missing OAuth code parameter from pCloud redirect.");
    }

    // CSRF State parameter check (Mandatory)
    if (!state || !verifyOauthState(state)) {
      return res.status(403).send("OAuth State Verification Failed: Potential CSRF or expired session.");
    }

    const protocol = req.headers?.["x-forwarded-proto"] || req.protocol || "https";
    const reqHost = req.headers?.["x-forwarded-host"] || (typeof req.get === "function" ? req.get("host") : req.headers?.host) || "aurarudraksha.bond";
    const redirectUri = process.env.PCLOUD_REDIRECT_URI || `${protocol}://${reqHost}${req.baseUrl}/pcloud/callback`;

    await exchangePcloudCode(code, redirectUri);

    await logAuditEvent({
      actor: "admin_oauth",
      actorRole: "admin",
      action: "PCLOUD_STORAGE_CONNECTED_OAUTH",
      entityType: "Storage",
      entityId: "pcloud",
      req
    });

    return res.send(`
      <!DOCTYPE html>
      <html>
        <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #f0fdf4;">
          <h2 style="color: #16a34a;">✅ pCloud Storage Connected!</h2>
          <p>You may close this window. Returning to Aura Admin...</p>
          <script>
            if (window.opener) {
              try {
                window.opener.postMessage({ type: 'pcloud:connected' }, window.location.origin);
              } catch(e) {}
              setTimeout(() => window.close(), 1200);
            } else {
              setTimeout(() => { window.location.href = '/admin'; }, 1200);
            }
          </script>
        </body>
      </html>
    `);
  } catch (err) {
    console.error("[pCloud OAuth Error]:", err?.message || err);
    return res.status(500).send("Failed to complete pCloud authorization. Please try again from Admin Settings.");
  }
});

/**
 * POST /api/upload/pcloud/connect-token
 * Manually connect pCloud via an Access Token
 */
router.post("/pcloud/connect-token", requireAdmin, async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token || typeof token !== "string" || !token.trim()) {
      return res.status(400).json({ success: false, message: "Valid pCloud Access Token is required." });
    }

    await savePcloudToken(token.trim());
    const status = await getPcloudStatus();

    if (status.connected) {
      return res.json({
        success: true,
        message: `pCloud Storage connected successfully as ${status.email}.`,
        status
      });
    }

    await clearPcloudToken();
    return res.status(400).json({
      success: false,
      message: status.message || "Failed to verify pCloud Access Token. Please check token permissions."
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/upload/pcloud/disconnect
 * Disconnect pCloud Storage
 */
router.post("/pcloud/disconnect", requireAdmin, async (req, res) => {
  try {
    await clearPcloudToken();
    return res.json({
      success: true,
      message: "pCloud Storage disconnected successfully. Existing media files remain untouched."
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/upload/pcloud/status
 * Returns pCloud account connection status, quota, and storage statistics
 */
router.get("/pcloud/status", requireAdmin, async (req, res) => {
  try {
    const status = await getPcloudStatus();
    let mediaCount = 0;
    let totalSizeBytes = 0;

    if (isDbConnected()) {
      const pcloudMedia = await Media.find({ provider: "pcloud" }).lean();
      mediaCount = pcloudMedia.length;
      totalSizeBytes = pcloudMedia.reduce((sum, m) => sum + (Number(m.sizeBytes || m.size) || 0), 0);
    }

    return res.json({
      ...status,
      mediaCount,
      totalSizeBytes
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      connected: false,
      status: "Server Error",
      message: err.message || "Failed to check pCloud status"
    });
  }
});

/**
 * POST /api/upload/pcloud/upload
 * Server-side handler to upload media directly to pCloud without exposing secrets
 */
router.post("/pcloud/upload", requireAdmin, async (req, res) => {
  try {
    const { fileData, filename, type, sizeBytes, metadata } = req.body || {};
    if (!fileData) {
      return res.status(400).json({
        success: false,
        message: "No file content provided for pCloud upload"
      });
    }

    let buffer;
    let mimeType = type || "image/jpeg";

    if (fileData.startsWith("data:")) {
      const matches = fileData.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mimeType = matches[1];
        buffer = Buffer.from(matches[2], "base64");
      } else {
        return res.status(400).json({ success: false, message: "Invalid base64 data URL format" });
      }
    } else {
      buffer = Buffer.from(fileData, "base64");
    }

    const cleanFilename = filename || `upload-${Date.now()}.${mimeType.split("/")[1] || "jpg"}`;

    const uploaded = await uploadToPcloud({
      buffer,
      filename: cleanFilename,
      mimeType
    });

    const finalReadURL = uploaded.url;
    const finalFileId = uploaded.fileId;
    const finalSize = Number(uploaded.sizeBytes || sizeBytes || buffer.length);

    let mediaRecord = null;
    if (isDbConnected()) {
      mediaRecord = new Media({
        readURL: finalReadURL,
        url: finalReadURL,
        fileId: finalFileId,
        puterFileId: finalFileId,
        path: `/pcloud/${finalFileId}`,
        filename: cleanFilename,
        type: mimeType,
        sizeBytes: finalSize,
        size: finalSize,
        metadata: metadata || {},
        provider: "pcloud"
      });
      await mediaRecord.save().catch((err) => {
        console.warn("[pCloud Upload] Media record save notice:", err?.message || err);
      });
    } else {
      mediaRecord = {
        readURL: finalReadURL,
        url: finalReadURL,
        fileId: finalFileId,
        filename: cleanFilename,
        type: mimeType,
        provider: "pcloud"
      };
    }

    return res.json({
      success: true,
      url: finalReadURL,
      readURL: finalReadURL,
      fileId: finalFileId,
      provider: "pcloud",
      media: mediaRecord,
      message: "File successfully uploaded to pCloud Storage and registered in MongoDB."
    });
  } catch (err) {
    console.error("pCloud Upload Endpoint Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "pCloud upload failed. Please check server authentication."
    });
  }
});

/**
 * GET /api/upload/imagekit/status
 * Returns ImageKit connection status and storage statistics
 */
router.get("/imagekit/status", requireAdmin, async (req, res) => {
  try {
    const status = await getImagekitStatus();
    let mediaCount = 0;
    let totalSizeBytes = 0;

    if (isDbConnected()) {
      const ikMedia = await Media.find({ provider: "imagekit" }).lean();
      mediaCount = ikMedia.length;
      totalSizeBytes = ikMedia.reduce((sum, m) => sum + (Number(m.sizeBytes || m.size) || 0), 0);
    }

    return res.json({
      ...status,
      mediaCount,
      totalSizeBytes
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      connected: false,
      status: "Server Error",
      message: err.message || "Failed to check ImageKit status"
    });
  }
});

/**
 * GET /api/upload/imagekit/auth
 * Generates client upload authentication parameters (token, signature, expire, publicKey, urlEndpoint)
 * Admin authorization required
 */
router.get("/imagekit/auth", requireAdmin, async (req, res) => {
  try {
    const authParams = await getImagekitAuthParams();
    return res.json({
      success: true,
      ...authParams
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Failed to generate ImageKit auth parameters"
    });
  }
});

/**
 * POST /api/upload/imagekit/credentials
 * Admin route to save ImageKit credentials
 */
router.post("/imagekit/credentials", requireAdmin, async (req, res) => {
  try {
    const { publicKey, privateKey, urlEndpoint } = req.body || {};
    await saveImagekitCredentials({ publicKey, privateKey, urlEndpoint });
    const status = await getImagekitStatus();

    return res.json({
      success: status.connected,
      message: status.message,
      status
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/upload/imagekit/upload
 * Server-side proxy handler to upload media directly to ImageKit without exposing secrets
 */
router.post("/imagekit/upload", requireAdmin, async (req, res) => {
  try {
    const { fileData, filename, type, sizeBytes, metadata, folder } = req.body || {};
    if (!fileData) {
      return res.status(400).json({
        success: false,
        message: "No file content provided for ImageKit upload"
      });
    }

    let buffer;
    let mimeType = type || "image/jpeg";

    if (typeof fileData === "string" && fileData.startsWith("data:")) {
      const matches = fileData.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mimeType = matches[1];
        buffer = Buffer.from(matches[2], "base64");
      } else {
        return res.status(400).json({ success: false, message: "Invalid base64 data URL format" });
      }
    } else if (typeof fileData === "string") {
      buffer = Buffer.from(fileData, "base64");
    } else {
      return res.status(400).json({ success: false, message: "Invalid file payload for ImageKit upload" });
    }

    const cleanFilename = filename || `upload-${Date.now()}.${mimeType.split("/")[1] || "jpg"}`;
    const uploaded = await uploadToImagekit({
      buffer,
      filename: cleanFilename,
      mimeType,
      folder: folder || "/products"
    });

    const finalReadURL = uploaded.url;
    const finalFileId = uploaded.fileId;
    const finalSize = Number(uploaded.sizeBytes || sizeBytes || buffer.length);

    let mediaRecord = null;
    if (isDbConnected()) {
      mediaRecord = new Media({
        readURL: finalReadURL,
        url: finalReadURL,
        fileId: finalFileId,
        puterFileId: finalFileId,
        path: `${folder || "/products"}/${uploaded.filename || cleanFilename}`,
        filename: uploaded.filename || cleanFilename,
        type: mimeType,
        sizeBytes: finalSize,
        size: finalSize,
        thumbnailUrl: uploaded.thumbnailUrl || finalReadURL,
        width: uploaded.width || 0,
        height: uploaded.height || 0,
        metadata: metadata || {},
        provider: "imagekit"
      });
      await mediaRecord.save().catch((err) => {
        console.warn("[ImageKit Upload] Media record save notice:", err?.message || err);
      });
    } else {
      mediaRecord = {
        readURL: finalReadURL,
        url: finalReadURL,
        fileId: finalFileId,
        filename: uploaded.filename || cleanFilename,
        type: mimeType,
        provider: "imagekit"
      };
    }

    return res.json({
      success: true,
      url: finalReadURL,
      readURL: finalReadURL,
      fileId: finalFileId,
      provider: "imagekit",
      media: mediaRecord,
      message: "File successfully uploaded to ImageKit Storage and registered in MongoDB."
    });
  } catch (err) {
    console.error("ImageKit Upload Proxy Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "ImageKit upload failed. Please check credentials."
    });
  }
});

/**
 * DELETE /api/upload/media/:id
 * Delete media record from MongoDB and corresponding storage provider
 */
router.delete("/media/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!isDbConnected()) {
      return res.json({ success: true, message: "Media deleted in fallback mode" });
    }

    const conditions = [
      { fileId: id },
      { puterFileId: id },
      { readURL: id },
      { url: id }
    ];
    if (mongoose.Types.ObjectId.isValid(id)) {
      conditions.push({ _id: id });
    }

    const media = await Media.findOne({ $or: conditions });

    if (!media) {
      return res.status(404).json({ success: false, message: "Media item not found" });
    }

    let providerDeleteSuccess = true;
    let providerName = "Puter Cloud";

    if (media.provider === "pcloud" && media.fileId) {
      providerName = "pCloud Storage";
      const delRes = await deleteFromPcloud(media.fileId);
      if (!delRes.success) {
        console.warn(`pCloud media deletion notice for ${media.fileId}:`, delRes.message);
        if (delRes.message && !delRes.message.includes("404") && !delRes.message.includes("not found")) {
          providerDeleteSuccess = false;
        }
      }
    } else if (media.provider === "imagekit" && media.fileId) {
      providerName = "ImageKit";
      const delRes = await deleteFromImagekit(media.fileId);
      if (!delRes.success) {
        console.warn(`ImageKit media deletion notice for ${media.fileId}:`, delRes.message);
        if (delRes.message && !delRes.message.includes("404") && !delRes.message.includes("not found")) {
          providerDeleteSuccess = false;
        }
      }
    }

    if (!providerDeleteSuccess) {
      media.reconciliationState = 'failed_delete';
      await media.save();
      return res.status(500).json({
        success: false,
        message: `Failed to delete media from ${providerName}. The database record was updated with failed_delete state.`
      });
    }

    await Media.deleteOne({ _id: media._id });

    return res.json({
      success: true,
      message: `Media item deleted from MongoDB and ${providerName}.`
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to delete media item"
    });
  }
});
/**
 * GET /api/upload/stats
 * Returns real counts of media stored in MongoDB
 */
router.get("/stats", requireAdmin, async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.json({
        success: true,
        serverStorage: "In-Memory / Fallback Mode",
        imagesCount: 0,
        videosCount: 0,
        totalCount: 0,
        puterCount: 0,
        pcloudCount: 0,
        imagekitCount: 0,
        totalSizeBytes: 0,
        lastUpload: null
      });
    }

    const totalMedia = await Media.find({})
      .select("type provider sizeBytes size createdAt readURL url")
      .sort({ createdAt: -1 })
      .maxTimeMS(5000)
      .lean();

    const images = totalMedia.filter(m => m.type && m.type.startsWith("image/"));
    const videos = totalMedia.filter(m => m.type && m.type.startsWith("video/"));
    const puterMedia = totalMedia.filter(m => m.provider === "puter" || !m.provider);
    const pcloudMedia = totalMedia.filter(m => m.provider === "pcloud");
    const imagekitMedia = totalMedia.filter(m => m.provider === "imagekit");

    const totalSizeBytes = totalMedia.reduce((sum, m) => sum + (Number(m.sizeBytes || m.size) || 0), 0);
    const lastUpload = totalMedia.length > 0 ? totalMedia[0] : null;

    return res.json({
      success: true,
      imagesCount: images.length,
      videosCount: videos.length,
      totalCount: totalMedia.length,
      puterCount: puterMedia.length,
      pcloudCount: pcloudMedia.length,
      imagekitCount: imagekitMedia.length,
      totalSizeBytes,
      lastUpload: lastUpload ? {
        url: lastUpload.readURL || lastUpload.url,
        readURL: lastUpload.readURL || lastUpload.url,
        provider: lastUpload.provider || "puter",
        createdAt: lastUpload.createdAt,
        type: lastUpload.type || "image/jpeg",
        sizeBytes: lastUpload.sizeBytes || lastUpload.size || 0
      } : null
    });
  } catch (err) {
    console.error("Failed to fetch media stats:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch media statistics"
    });
  }
});

/**
 * POST /api/upload/register
 * Registers metadata for a file uploaded directly to Puter Cloud.
 * Fully idempotent with duplicate race condition handling.
 */
router.post("/register", requireAdmin, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const finalReadURL = (req.body?.readURL || req.body?.url || "").trim();
      return res.json({
        success: true,
        source: "in_memory",
        message: "Media metadata registered in fallback mode",
        media: { readURL: finalReadURL, url: finalReadURL, filename: req.body?.filename || "media" },
        deduplicated: false
      });
    }

    const { url, readURL, puterFileId, fileId, path, filename, type, sizeBytes, size, metadata, provider, thumbnailUrl, mimeType, mediaType, width, height, folder, uploadedBy } = req.body || {};

    const finalReadURL = (readURL || url || "").trim();
    if (!finalReadURL) {
      return res.status(400).json({
        success: false,
        source: "api",
        error: "Missing URL",
        message: "No media URL provided for registration"
      });
    }

    const finalFileId = (puterFileId || fileId || path || "").trim();
    const finalSizeBytes = Number(sizeBytes ?? size ?? 0);
    const finalFilename = filename || (finalReadURL.split('/').pop() || "media");
    const finalType = type || "image/jpeg";
    if (!finalType.startsWith('image/') && !finalType.startsWith('video/')) {
        return res.status(400).json({
            success: false,
            message: "Only image and video files are permitted."
        });
    }
    const finalProvider = provider || "puter";

    // Deduplicate registration by puterFileId, path, or URL in MongoDB
    let existing = null;
    if (finalFileId) {
      existing = await Media.findOne({
        $or: [
          { puterFileId: finalFileId },
          { fileId: finalFileId },
          { path: finalFileId },
          { readURL: finalReadURL },
          { url: finalReadURL }
        ]
      });
    } else {
      existing = await Media.findOne({
        $or: [
          { readURL: finalReadURL },
          { url: finalReadURL }
        ]
      });
    }

    if (existing) {
      // Update existing record with any newly supplied metadata without creating duplicate
      existing.readURL = finalReadURL;
      existing.url = finalReadURL;
      if (finalFileId) {
        existing.puterFileId = finalFileId;
        existing.fileId = finalFileId;
        existing.path = path || finalFileId;
      }
      if (finalSizeBytes) {
        existing.sizeBytes = finalSizeBytes;
        existing.size = finalSizeBytes;
      }
      if (finalFilename) existing.filename = finalFilename;
      if (metadata && typeof metadata === "object") {
        existing.metadata = { ...(existing.metadata || {}), ...metadata };
      }
      if (thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
      if (mimeType) existing.mimeType = mimeType;
      if (mediaType) existing.mediaType = mediaType;
      if (width) existing.width = width;
      if (height) existing.height = height;
      if (folder) existing.folder = folder;
      if (uploadedBy) existing.uploadedBy = uploadedBy;
      await existing.save();

      return res.json({
        success: true,
        source: "mongodb",
        message: "Media metadata verified and deduplicated in MongoDB",
        media: existing,
        deduplicated: true
      });
    }

    const mediaRecord = new Media({
      readURL: finalReadURL,
      url: finalReadURL,
      puterFileId: finalFileId,
      fileId: finalFileId,
      path: path || finalFileId,
      filename: finalFilename,
      type: finalType,
      sizeBytes: finalSizeBytes,
      size: finalSizeBytes,
      metadata: metadata || {},
      provider: finalProvider,
      thumbnailUrl,
      mimeType: mimeType || finalType,
      mediaType,
      width,
      height,
      folder,
      uploadedBy
    });

    try {
      await mediaRecord.save();
    } catch (saveErr) {
      // Handle race condition: another concurrent request already saved this record
      if (saveErr.code === 11000) {
        const found = await Media.findOne({
          $or: [
            { puterFileId: finalFileId },
            { path: finalFileId },
            { readURL: finalReadURL }
          ]
        });
        if (found) {
          return res.json({
            success: true,
            source: "mongodb",
            message: "Media metadata verified and deduplicated in MongoDB",
            media: found,
            deduplicated: true
          });
        }
      }
      throw saveErr;
    }

    return res.json({
      success: true,
      source: "mongodb",
      message: "Media metadata registered in MongoDB",
      media: mediaRecord,
      deduplicated: false
    });
  } catch (err) {
    console.error("Media registration error:", err);
    return res.status(500).json({
      success: false,
      source: "mongodb",
      error: "Registration Error",
      message: err.message || "Failed to register media metadata in MongoDB"
    });
  }
});

/**
 * POST /api/upload/register-batch
 * Registers metadata for multiple files uploaded directly to Puter Cloud in ONE request.
 * Fully idempotent with duplicate race condition handling in bulk.
 */
router.post("/register-batch", requireAdmin, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const items = req.body?.items || [];
      const results = items.map(item => ({
        readURL: item.readURL || item.url || "",
        success: true,
        deduplicated: false,
        media: { readURL: item.readURL || item.url || "", url: item.readURL || item.url || "" }
      }));
      return res.json({
        success: true,
        source: "in_memory",
        message: `Registered ${results.length} media items in fallback mode`,
        batchId: req.body?.batchId,
        results
      });
    }

    const { items, batchId } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        source: "api",
        error: "Invalid Request",
        message: "No media items provided for batch registration"
      });
    }

    const results = [];
    for (const item of items) {
      const { url, readURL, puterFileId, fileId, path, filename, type, sizeBytes, size, metadata, provider } = item || {};
      const finalReadURL = (readURL || url || "").trim();
      if (!finalReadURL) continue;

      const finalFileId = (puterFileId || fileId || path || "").trim();
      const finalSizeBytes = Number(sizeBytes ?? size ?? 0);
      const finalFilename = filename || (finalReadURL.split('/').pop() || "media");
      const finalType = type || "image/jpeg";
      const finalProvider = provider || "puter";

      let existing = null;
      if (finalFileId) {
        existing = await Media.findOne({
          $or: [
            { puterFileId: finalFileId },
            { fileId: finalFileId },
            { path: finalFileId },
            { readURL: finalReadURL },
            { url: finalReadURL }
          ]
        });
      } else {
        existing = await Media.findOne({
          $or: [
            { readURL: finalReadURL },
            { url: finalReadURL }
          ]
        });
      }

      if (existing) {
        existing.readURL = finalReadURL;
        existing.url = finalReadURL;
        if (finalFileId) {
          existing.puterFileId = finalFileId;
          existing.fileId = finalFileId;
          existing.path = path || finalFileId;
        }
        if (finalSizeBytes) {
          existing.sizeBytes = finalSizeBytes;
          existing.size = finalSizeBytes;
        }
        if (finalFilename) existing.filename = finalFilename;
        if (metadata && typeof metadata === "object") {
          existing.metadata = { ...(existing.metadata || {}), ...metadata, batchId };
        }
        await existing.save();
        results.push({ readURL: finalReadURL, success: true, deduplicated: true, media: existing });
      } else {
        const mediaRecord = new Media({
          readURL: finalReadURL,
          url: finalReadURL,
          puterFileId: finalFileId,
          fileId: finalFileId,
          path: path || finalFileId,
          filename: finalFilename,
          type: finalType,
          sizeBytes: finalSizeBytes,
          size: finalSizeBytes,
          metadata: { ...(metadata || {}), batchId },
          provider: finalProvider
        });

        try {
          await mediaRecord.save();
          results.push({ readURL: finalReadURL, success: true, deduplicated: false, media: mediaRecord });
        } catch (saveErr) {
          if (saveErr.code === 11000) {
            const found = await Media.findOne({
              $or: [
                { puterFileId: finalFileId },
                { path: finalFileId },
                { readURL: finalReadURL }
              ]
            });
            if (found) {
              results.push({ readURL: finalReadURL, success: true, deduplicated: true, media: found });
              continue;
            }
          }
          console.error("Batch media item save error:", saveErr);
          results.push({ readURL: finalReadURL, success: false, error: saveErr.message });
        }
      }
    }

    return res.json({
      success: true,
      source: "mongodb",
      message: `Registered ${results.filter(r => r.success).length} of ${items.length} media items in MongoDB`,
      batchId,
      results
    });
  } catch (err) {
    console.error("Batch media registration error:", err);
    return res.status(500).json({
      success: false,
      source: "mongodb",
      error: "Registration Error",
      message: err.message || "Failed to register batch media metadata in MongoDB"
    });
  }
});

/**
 * Disable local filesystem upload fallback in production
 */
router.post("/", async (req, res) => {
  return res.status(400).json({
    success: false,
    message: "Local server file storage is disabled in production on Vercel. Product media must be uploaded directly to Puter Cloud Storage via Admin Panel."
  });
});

export default router;
