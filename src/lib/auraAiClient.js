import { authClient } from "./authClient.js";
import { parseAuraAiPayload, customerSafeAiText } from "./auraAiResponse.js";
import { auraChatStore } from "./auraChatStore.js";

const API_BASE = ((((typeof import.meta !== "undefined" && import.meta.env) ? import.meta.env.VITE_API_BASE_URL : undefined) || "/api").replace(/\/$/, "")) + "/aura-ai";

async function getAuthToken() {
  try {
    const token = await authClient.getToken();
    if (token) return token;
  } catch (_) {}
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("aura_admin_token") || localStorage.getItem("aura_token") || "";
  }
  return "";
}

let activeStreamAbortController = null;
let activeStreamSeq = 0;

export const auraAiClient = {
  async sendAdminChat(messages, sessionId = "admin_master_session", pageContext = "") {
    const token = await getAuthToken();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 42000);
    const lastUserText = [...(Array.isArray(messages) ? messages : [])]
      .reverse()
      .find(m => m && (m.role === "user" || m.sender === "user"))?.text || "";

    const recoverFromSession = async () => {
      try {
        await new Promise((r) => setTimeout(r, 600));
        const sessionRes = await this.getAdminAgentSession(sessionId);
        const sessMessages = sessionRes?.session?.messages || sessionRes?.messages || [];
        if (Array.isArray(sessMessages) && sessMessages.length >= 2) {
          const lastMsg = sessMessages[sessMessages.length - 1];
          const prevMsg = sessMessages[sessMessages.length - 2];
          if (
            (lastMsg?.role === "assistant" || lastMsg?.sender === "ai") &&
            lastMsg?.text &&
            (!lastUserText || String(prevMsg?.text || "").trim() === String(lastUserText).trim())
          ) {
            return {
              success: true,
              text: lastMsg.text,
              modelUsed: lastMsg.modelUsed || "",
              session: sessionRes.session,
              recovered: true
            };
          }
        }
      } catch (_) {}
      return null;
    };

    try {
      const res = await fetch(`${API_BASE}/admin-chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ messages, sessionId, pageContext })
      });
      clearTimeout(timeoutId);

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        const text = await res.text().catch(() => "");
        data = { error: text || `Server responded with status ${res.status}` };
      }
      if (!res.ok) {
        if (res.status === 502 || res.status === 504) {
          const recovered = await recoverFromSession();
          if (recovered) return recovered;
        }
        if (!data?.error) {
          data = { ...data, success: false, error: data?.message || `HTTP ${res.status}` };
        }
      }
      return data;
    } catch (e) {
      clearTimeout(timeoutId);
      console.error("[sendAdminChat] Error:", e);
      const recovered = await recoverFromSession();
      if (recovered) return recovered;
      if (e.name === "AbortError") {
        return { error: "AI model response took too long (42s limit). Please retry or switch to a faster model (e.g. Llama-3.1-Nemotron-70B or Gemini 3.8 Flash)." };
      }
      return { error: e.message || "Failed to reach AI Agent backend." };
    }
  },
  async getAdminAgentSession(sessionId = "admin_master_session") {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/session?sessionId=${encodeURIComponent(sessionId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, status: res.status, message: data?.message || data?.error || `HTTP ${res.status}` };
      }
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async deleteAdminAgentMessage(messageId, sessionId = "admin_master_session") {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/session/message/${encodeURIComponent(messageId)}?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async clearAdminAgentSession(sessionId = "admin_master_session") {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/session/clear?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async executeAdminAgentAction(type, data = {}, sessionId = "admin_master_session") {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ type, data, sessionId })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok && payload.success !== false) {
        return { success: false, message: payload?.message || payload?.error || `HTTP ${res.status}` };
      }
      return payload;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async getAdminActionLogs() {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/actions`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, actions: [], message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, actions: [], message: e.message };
    }
  },
  async undoAdminAction(actionId) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/actions/${encodeURIComponent(actionId)}/undo`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async deleteAdminActionLog(actionId) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/actions/${encodeURIComponent(actionId)}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      return await res.json().catch(() => ({ success: res.ok }));
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async getAdminTasks() {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/tasks`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, tasks: [], message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, tasks: [], message: e.message };
    }
  },
  async createAdminTask(payload) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async controlAdminTask(taskId, command, extraData = {}) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/tasks/${encodeURIComponent(taskId)}/control`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ command, ...extraData })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async deleteAdminTask(taskId) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/tasks/${encodeURIComponent(taskId)}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      return await res.json().catch(() => ({ success: res.ok }));
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async getAdminVault() {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/vault`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async getAdminDiagnostics() {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/diagnostics`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async getAdminGrowthAudit(focus = "all") {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/growth-audit?focus=${encodeURIComponent(focus)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.message || `HTTP ${res.status}` };
      return data;
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  async deleteAdminWorkLog(logId) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-agent/work-logs/${encodeURIComponent(logId)}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      return await res.json().catch(() => ({ success: res.ok }));
    } catch (e) {
      return { success: false, message: e.message };
    }
  },
  abortActiveStream() {
    activeStreamSeq++;
    if (activeStreamAbortController) {
      try {
        activeStreamAbortController.abort();
      } catch (_) {}
      activeStreamAbortController = null;
    }
  },

  // Send chat message to Aura AI (Streaming SSE enabled)
  async getVoiceHistory(signal) {
    try {
      const token = await authClient.getToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      if (!token && !guestSessionId) return [];
      const result = await fetch(`${API_BASE}/conversations?channel=voice&guestSessionId=${encodeURIComponent(guestSessionId || "")}`, {
        headers: {
          ...(guestSessionId ? { "X-Guest-Session-ID": guestSessionId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        signal
      });
      if (!result.ok) return [];
      const payload = await result.json();
      return Array.isArray(payload.data) ? payload.data : [];
    } catch {
      return [];
    }
  },

  async saveVoiceCallSummary(conversationId, summary = {}) {
    try {
      if (!conversationId) return { success: false };
      const token = await authClient.getToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/conversations/${encodeURIComponent(conversationId)}/voice-summary`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(guestSessionId ? { "X-Guest-Session-ID": guestSessionId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ ...summary, guestSessionId })
      });
      return await res.json().catch(() => ({ success: res.ok }));
    } catch {
      return { success: false };
    }
  },

  async clearUserMemories() {
    try {
      const token = await authClient.getToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/memory?guestSessionId=${encodeURIComponent(guestSessionId || "")}`, {
        method: "DELETE",
        headers: {
          ...(guestSessionId ? { "X-Guest-Session-ID": guestSessionId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      return await res.json().catch(() => ({ success: res.ok }));
    } catch {
      return { success: false };
    }
  },

  async sendMessageStream({
    message,
    conversationId,
    userEmail,
    userName,
    mode = "standard",
    cartItems = [],
    history = [],
    birthDetails = null,
    clearBirthDetails = false,
    notesContext = "",
    isContinuation = false,
    continuationTail = "",
    panditPreferences = null,
    voiceCall = false,
    signal,
    onChunk,
    onStatus,
    onDone,
    onError
  }) {
    let accumulatedRaw = "";
    let finalData = null;

    // Cleanly cancel any in-flight stream before starting a new one
    this.abortActiveStream();
    const thisSeq = ++activeStreamSeq;
    const thisController = new AbortController();
    activeStreamAbortController = thisController;
    const cancel = () => thisController.abort();
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });

    const processLine = (line) => {
      if (thisController.signal.aborted || thisSeq !== activeStreamSeq) return;
      const trimmed = line.trim();
      if (!trimmed.startsWith("data: ")) return;
      const dataStr = trimmed.slice(6).trim();
      if (!dataStr || dataStr === "[DONE]") return;

      try {
        const parsed = JSON.parse(dataStr);
        if (parsed.type === "chunk" && parsed.delta) {
          // Ignore explicit reasoning fields
          if (parsed.delta.reasoning_content || parsed.delta.thinking || parsed.delta.reasoning) {
            return;
          }
          const chunkDelta = typeof parsed.delta === "string" ? parsed.delta : String(parsed.delta.content || "");
          accumulatedRaw += chunkDelta;

          const safeAccumulated = customerSafeAiText(accumulatedRaw);
          if (onChunk && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
            onChunk(chunkDelta, safeAccumulated, finalData);
          }
        } else if (parsed.type === "status" && parsed.message) {
          if (onStatus && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
            onStatus(parsed.message);
          }
        } else if (parsed.type === "meta" && (parsed.data || parsed.products || parsed.coupons || parsed.quickReplies || parsed.kundali)) {
          const payload = parsed.data || parsed;
          const parsedMeta = parseAuraAiPayload(payload);
          finalData = { ...(finalData || {}), ...parsedMeta };
          if (onChunk && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
            onChunk("", customerSafeAiText(accumulatedRaw), finalData);
          }
        } else if (parsed.type === "final" && parsed.data) {
          finalData = { ...(finalData || {}), ...parseAuraAiPayload(parsed.data) };
        }
      } catch (_) {}
    };

    try {
      const token = await authClient.getToken();
      const guestSessionId = typeof auraChatStore.getGuestSessionId === "function" ? auraChatStore.getGuestSessionId() : "guest_session";
      const savedBirth = !clearBirthDetails && typeof auraChatStore.getVerifiedBirthDetails === "function" ? auraChatStore.getVerifiedBirthDetails() : null;
      const isAstroQuery = (
        mode === "panditji" ||
        /kundli|kundali|horoscope|birth chart|rashi|nakshatra|graha|dasha|mahadasha|antardasha|lagna|astrology|jyotish|dob|janma|milan|gun milan|ashtakoot|mulank|bhagyank|numerology|panchang|muhurat|rahu kaal|chakra|kaal sarp|pitra|kemadruma|sade sati|dhaiya|lal kitab|bhava|महादशा|अंतर्दशा|विंशोत्तरी|दशा|कुंडली|जन्मपत्रिका|राशि|नक्षत्र|लग्न|मांगलिक|साढ़े साती|साढ़े साती|ग्रह|दोष|भविष्य|विवाह योग|करियर योग|भाग्य|किस की महादशा|पंडित|पण्डित|शादी कब|नौकरी कब|विवाह|शनि|राहु|केतु|मंगल|गुरु|सूर्य|चंद्र|पंचांग|मुहूर्त|मिलान|गुण मिलान|मूलांक|भाग्यांक|अंक ज्योतिष|चक्र|कालसर्प|पितृ|केमद्रुम|नेपाली रुद्राक्ष|असली नकली|एक्स रे|प्राण प्रतिष्ठा|धारण विधि/i.test(message || "")
      );
      const targetMode = isAstroQuery ? "panditji" : (mode || "standard");
      const effectiveBirthDetails = targetMode === "panditji" ? (birthDetails || savedBirth || null) : null;

      if (thisController.signal.aborted || thisSeq !== activeStreamSeq) {
        return { aborted: true, text: "" };
      }

      const res = await fetch(`${API_BASE}/chat?stream=true`, {
        method: "POST",
        signal: thisController.signal,
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message,
          conversationId,
          guestSessionId,
          userEmail,
          userName,
          mode: targetMode,
          cartItems,
          history,
          birthDetails: effectiveBirthDetails,
          clearBirthDetails: Boolean(clearBirthDetails) && !effectiveBirthDetails,
          notesContext,
          isContinuation: Boolean(isContinuation),
          continuationTail: String(continuationTail || ""),
          panditPreferences: panditPreferences || null,
          ...(voiceCall ? { voiceCall: true } : {}),
          stream: true
        })
      });

      if (thisController.signal.aborted || thisSeq !== activeStreamSeq) {
        return { aborted: true, text: "" };
      }

      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let timedOutIdle = false;
        let idleTimer = null;

        const armIdleTimer = () => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            timedOutIdle = true;
            try { reader.cancel(); } catch (_) {}
          }, 36000);
        };

        armIdleTimer();
        try {
          while (true) {
            if (thisController.signal.aborted || thisSeq !== activeStreamSeq || timedOutIdle) {
              try { reader.cancel(); } catch (_) {}
              break;
            }
            const { done, value } = await reader.read();
            if (thisController.signal.aborted || thisSeq !== activeStreamSeq || timedOutIdle) {
              try { reader.cancel(); } catch (_) {}
              break;
            }
            if (value) {
              armIdleTimer();
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() || "";
              for (const line of lines) {
                if (thisController.signal.aborted || thisSeq !== activeStreamSeq) break;
                processLine(line);
              }
            }
            if (done) {
              // Flush remaining decoder buffer on stream end
              buffer += decoder.decode();
              if (buffer.trim()) {
                const lines = buffer.split(/\r?\n/);
                for (const line of lines) {
                  if (thisController.signal.aborted || thisSeq !== activeStreamSeq) break;
                  processLine(line);
                }
              }
              break;
            }
          }
        } finally {
          if (idleTimer) clearTimeout(idleTimer);
        }

        if (thisController.signal.aborted || thisSeq !== activeStreamSeq) {
          return {
            aborted: true,
            text: customerSafeAiText(accumulatedRaw),
            products: finalData?.products || [],
            coupons: finalData?.coupons || []
          };
        }

        let safeFinalText = finalData?.text ? customerSafeAiText(finalData.text) : "";
        let safeAccumulated = customerSafeAiText(accumulatedRaw);

        let resultText = safeFinalText || safeAccumulated;

        // If both empty, attempt non-streaming fallback request preserving mode and birth details
        if (!resultText.trim() && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
          try {
            const fallbackRes = await this.sendMessage({
              message,
              conversationId,
              userEmail,
              userName,
              mode: targetMode,
              cartItems,
              history,
              birthDetails: effectiveBirthDetails,
              clearBirthDetails: Boolean(clearBirthDetails) && !effectiveBirthDetails,
              notesContext,
              isContinuation,
              continuationTail,
              panditPreferences,
              voiceCall
            });
            if (fallbackRes && fallbackRes.text && fallbackRes.text.trim()) {
              finalData = fallbackRes;
              resultText = customerSafeAiText(fallbackRes.text);
            }
          } catch (_) {}
        }

        if (thisController.signal.aborted || thisSeq !== activeStreamSeq) {
          return {
            aborted: true,
            text: customerSafeAiText(accumulatedRaw),
            products: finalData?.products || [],
            coupons: finalData?.coupons || []
          };
        }

        // Final safety net message so output is NEVER blank
        if (!resultText.trim()) {
          resultText = mode === "panditji" 
            ? "प्रणाम 🙏 आपका संदेश प्राप्त हुआ। कृपया एक क्षण प्रतीक्षा करें, मैं आपकी सहायता कर रहा हूँ।"
            : "Namaste 🙏 Aapka sawaal samajh gaya. Ek moment dijiye, main aapki help karta hoon.";
        }

        const result = {
          text: resultText,
          products: finalData?.products || [],
          coupons: finalData?.coupons || [],
          kundali: finalData?.kundali || null,
          showBirthForm: Boolean(finalData?.showBirthForm),
          recommendedProductIds: finalData?.recommendedProductIds || [],
          couponCodes: finalData?.couponCodes || [],
          requiresHuman: Boolean(finalData?.requiresHuman),
          quickReplies: finalData?.quickReplies?.length ? finalData.quickReplies : (mode === "panditji" ? ["🕉️ Kundali Consultation", "📿 Mukhi Guide", "📦 Track Order"] : ["Talk to Support", "Today's Offers", "Help Me Choose"]),
          orderInfo: finalData?.orderInfo || null,
          conversationId: finalData?.conversationId || conversationId
        };

        if (onDone && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
          onDone(result);
        }
        return result;
      } else {
        const fallbackContentType = res.headers.get("content-type") || "";
        if (!fallbackContentType.includes("application/json")) {
          let textBody = "";
          try {
            textBody = await res.text();
            textBody = textBody.slice(0, 300);
          } catch (_) {}
          throw new Error(`Server returned HTML/Non-JSON content type: ${fallbackContentType || "unknown"}. Body start: ${textBody}`);
        }
        let data;
        try {
          data = await res.json();
        } catch (jsonErr) {
          throw new Error("Failed to parse JSON response: " + jsonErr.message);
        }
        const parsed = parseAuraAiPayload(data.data || data);
        let text = customerSafeAiText(parsed.text);
        if (!text.trim()) {
          text = "Namaste 🙏 Aapka sawaal samajh gaya. Ek moment dijiye, main aapki help karta hoon.";
        }
        const result = { ...parsed, text };
        if (onChunk && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
          onChunk(result.text, result.text, result);
        }
        if (onDone && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
          onDone(result);
        }
        return result;
      }
    } catch (err) {
      const wasAborted = thisController.signal.aborted || 
        thisSeq !== activeStreamSeq || 
        err?.name === "AbortError" || 
        String(err?.message || "").toLowerCase().includes("abort") ||
        String(err?.message || "").toLowerCase().includes("cancelled");

      if (wasAborted) {
        return { 
          aborted: true, 
          text: customerSafeAiText(accumulatedRaw),
          products: finalData?.products || [],
          coupons: finalData?.coupons || []
        };
      }
      console.warn("Aura AI streaming notice:", err?.message || err);

      // If chunks were already accumulated, gracefully finish with the accumulated text
      if (accumulatedRaw.trim()) {
        const partialResult = {
          text: customerSafeAiText(accumulatedRaw),
          products: finalData?.products || [],
          coupons: finalData?.coupons || [],
          kundali: finalData?.kundali || null,
          quickReplies: finalData?.quickReplies || [],
          requiresHuman: Boolean(finalData?.requiresHuman),
          conversationId
        };
        if (onDone && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
          onDone(partialResult);
        }
        return partialResult;
      }

      // If SSE failed before any chunk was received, attempt non-streaming JSON chat fallback before giving up
      try {
        const savedBirthFallback = typeof auraChatStore.getVerifiedBirthDetails === "function" ? auraChatStore.getVerifiedBirthDetails() : null;
        const recoveryRes = await this.sendMessage({
          message,
          conversationId,
          userEmail,
          userName,
          mode,
          cartItems,
          history,
          birthDetails: birthDetails || (mode === "panditji" ? savedBirthFallback : null),
          notesContext,
          isContinuation,
          continuationTail,
          panditPreferences,
          voiceCall,
          signal: thisController.signal
        });
        if (recoveryRes && recoveryRes.text && recoveryRes.text.trim() && !recoveryRes.isStaticFallback) {
          if (onChunk && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
            onChunk(recoveryRes.text, recoveryRes.text, recoveryRes);
          }
          if (onDone && !thisController.signal.aborted && thisSeq === activeStreamSeq) {
            onDone(recoveryRes);
          }
          return recoveryRes;
        }
      } catch (_) {}

      if (onError) onError(err);
      
      const preservedKundali = finalData?.kundali || null;
      let errorText = "Namaste 🙏 Aapka sawaal samajh gaya. Ek moment dijiye, main aapki help karta hoon.";
      if (preservedKundali) {
        errorText = "🙏 **प्रणाम! हर हर महादेव।**\n\nआपकी जन्म पत्रिका की खगोलीय गणना पूर्ण हो चुकी है (नीचे विवरण देखें)। AI पंडित जी का विस्तृत विश्लेषण वर्तमान में अनुपलब्ध है, परंतु आपके परिणाम नीचे सुरक्षित हैं।";
      } else {
        const errMsg = String(err?.message || "").toLowerCase();
        if (errMsg.includes("503") || errMsg.includes("database") || errMsg.includes("html") || errMsg.includes("json") || errMsg.includes("status")) {
          errorText = "Namaste! 🙏 Our digital temple is currently undergoing a brief Vedic alignment & routine maintenance. Our sevaks are working swiftly to restore full access. Please try again in a few moments or reach out to us on WhatsApp!";
        }
      }

      const fallbackResult = {
        text: errorText,
        isStaticFallback: true,
        products: finalData?.products || [],
        coupons: finalData?.coupons || [],
        kundali: preservedKundali,
        quickReplies: preservedKundali ? ["📿 Mukhi Guide", "🕉️ Kundali Consultation", "Talk to Support"] : ["Talk to Support", "Today's Offers", "Help Me Choose"],
        requiresHuman: true,
        conversationId
      };
      if (onDone) onDone(fallbackResult);
      return fallbackResult;
    } finally {
      signal?.removeEventListener("abort", cancel);
      if (activeStreamAbortController === thisController) {
        activeStreamAbortController = null;
      }
    }
  },

  // Send chat message to Aura AI (Standard Promise)
  async sendMessage({
    message,
    conversationId,
    userEmail,
    userName,
    mode = "standard",
    cartItems = [],
    history = [],
    birthDetails = null,
    clearBirthDetails = false,
    notesContext = "",
    isContinuation = false,
    continuationTail = "",
    panditPreferences = null,
    voiceCall = false,
    signal
  }) {
    try {
      const token = await authClient.getToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message,
          conversationId,
          guestSessionId,
          userEmail,
          userName,
          mode,
          cartItems,
          history,
          birthDetails,
          clearBirthDetails: Boolean(clearBirthDetails) && !birthDetails,
          notesContext,
          isContinuation: Boolean(isContinuation),
          continuationTail: String(continuationTail || ""),
          panditPreferences: panditPreferences || null,
          ...(voiceCall ? { voiceCall: true } : {})
        })
      });

      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }

      const contentType = res.headers?.get?.("content-type") || "";
      if (!contentType.includes("application/json")) {
        let textBody = "";
        try {
          textBody = await res.text();
          textBody = textBody.slice(0, 300);
        } catch (_) {}
        throw new Error(`Expected JSON response from server but received: ${contentType || "unknown"}. Body start: ${textBody}`);
      }

      let data;
      try {
        data = await res.json();
      } catch (jsonErr) {
        throw new Error("Failed to parse JSON response: " + jsonErr.message);
      }

      if (!data.success) {
        throw new Error(data.message || "Failed to communicate with Aura AI.");
      }
      return parseAuraAiPayload(data.data || data);
    } catch (err) {
      if (signal?.aborted) return null;
      console.warn("Aura AI API notice:", err?.message || err);
      return {
        text: `Aura AI abhi temporarily unavailable hai. 🙏\nAap hamari customer support team se directly contact kar sakte hain:\n\n📞 **Phone / WhatsApp:** +91 9672996531\n✉️ **Email:** aurarudrakshaofficial@gmail.com`,
        products: [],
        coupons: [],
        requiresHuman: true,
        isStaticFallback: true,
        quickReplies: ["Talk to Support", "Today's Offers", "Help Me Choose"],
        conversationId
      };
    }
  },

  // Get AI Configuration & Feature Toggles
  async getSettings() {
    try {
      const res = await fetch(`${API_BASE}/settings`);
      const data = await res.json();
      if (data.success && data.data) return data.data;
    } catch (_) {}
    return {
      enabled: true,
      showFloatingButton: true,
      showHeaderButton: true,
      language: "auto",
      tone: "polite_spiritual",
      greeting: "Namaste 🙏 Main Aura AI hoon — Aura Rudraksha ka personal shopping aur support assistant. Aaj main aapki kis cheez mein help karun?",
      recommendProducts: true,
      recommendOffers: true,
      cartActions: true,
      orderSupport: true,
      humanSupport: true,
      activeAiModel: "nvidia/llama-3.1-nemotron-70b-instruct",
      nemotronModel: "nvidia/llama-3.1-nemotron-70b-instruct",
      selectedNimModel: "nvidia/llama-3.1-nemotron-70b-instruct",
      nvidiaModel: "nvidia/llama-3.1-nemotron-70b-instruct"
    };
  },

  // Update AI Settings (Admin)
  async updateSettings(settings) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/settings`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(settings)
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Get Conversations (user history or admin overview)
  async getConversations() {
    try {
      const token = await getAuthToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/conversations?guestSessionId=${encodeURIComponent(guestSessionId)}`, {
        headers: {
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (data.success) return data.data || [];
    } catch (_) {}
    return [];
  },

  // Get Single Conversation
  async getConversationById(id) {
    try {
      const token = await getAuthToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/conversations/${id}?guestSessionId=${encodeURIComponent(guestSessionId)}`, {
        headers: {
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (data.success) return data.data;
    } catch (_) {}
    return null;
  },

  // Delete Conversation
  async deleteConversation(id) {
    try {
      const token = await getAuthToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      const res = await fetch(`${API_BASE}/conversations/${id}`, {
        method: "DELETE",
        headers: {
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Track product click or cart add from AI
  async trackAction({ conversationId, action, productId }) {
    try {
      const token = await getAuthToken();
      const guestSessionId = auraChatStore.getGuestSessionId();
      await fetch(`${API_BASE}/track`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-Session-ID": guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ conversationId, action, productId, guestSessionId })
      });
    } catch (_) {}
  },

  // Calculate Authentic Astronomical Kundali & Recommendations
  async calculateKundali({ dob, birthTime, birthPlace, name, gender, concern }) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/kundali`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ dob, birthTime, birthPlace, name, gender, concern })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || "Kundali calculation failed" };
      }
      return { success: true, data: json.data, kundali: json.data };
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Ashtakoota 36-Point Kundali Milan (Marriage Compatibility)
  async calculateKundaliMilan({ boy, girl }) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/kundali-milan`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ boy, girl })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || "Kundali Milan calculation failed" };
      }
      return { success: true, data: json.data };
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Vedic Numerology (Mulank, Bhagyank, Chaldean Namank & Lucky Rudraksha)
  async calculateNumerology({ dob, name = "" }) {
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/numerology`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ dob, name })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || "Numerology calculation failed" };
      }
      return { success: true, data: json.data };
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Daily Vedic Panchang, Muhurat, Rahu Kaal & Daily Rudraksha Mantra
  async getDailyPanchang(date = "", place = "Varanasi, India") {
    try {
      const params = new URLSearchParams();
      if (date) params.set("date", date);
      if (place) params.set("place", place);
      const res = await fetch(`${API_BASE}/panchang?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || "Panchang fetch failed" };
      }
      return { success: true, data: json.data };
    } catch (err) {
      return { success: false, message: err.message };
    }
  },

  // Get Admin AI Advanced Intelligence Report
  async getAdminIntelligence() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/admin-intelligence`, {
        signal: controller.signal,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (data.success && data.data) return data.data;
    } catch (_) {
    } finally {
      clearTimeout(timeoutId);
    }
    return null;
  },

  // Get Analytics (Admin)
  async getAnalytics() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE}/analytics`, {
        signal: controller.signal,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (data.success && data.data) return data.data;
    } catch (_) {
    } finally {
      clearTimeout(timeoutId);
    }
    return null;
  },

  // Get Public Store Trends & AI Knowledge Summary
  async getPublicTrends(refresh = false) {
    try {
      const res = await fetch(`${API_BASE}/public-trends${refresh ? "?refresh=true" : ""}`);
      const data = await res.json();
      if (data.success && data.data) return data.data;
    } catch (_) {}
    return null;
  }
};
