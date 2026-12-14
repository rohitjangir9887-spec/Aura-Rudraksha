import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { History, X, Trash2, MessageSquare, Clock, Plus, ArrowRight, Phone, ShieldAlert } from "lucide-react";
import { auraChatStore, formatMessageTime, getDateDividerLabel } from "../lib/auraChatStore";
import { auraAiClient } from "../lib/auraAiClient";
import { emitToast } from "../context/ToastContext";

function formatCallDuration(sec) {
  const total = Math.max(0, Number(sec || 0));
  if (!total) return "";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AuraAIChatHistoryModal({ isOpen, onClose, onSelectSession, currentMode = "panditji" }) {
  const [sessions, setSessions] = useState([]);
  const [activeConvId, setActiveConvId] = useState("");
  const [clearingMemory, setClearingMemory] = useState(false);

  const loadSessions = useCallback(() => {
    try {
      const convId = auraChatStore.getConversationId();
      setActiveConvId(convId);
      const uid = auraChatStore.getCurrentUserUid();
      const storageKey = `aura_ai_saved_sessions_${currentMode}_${uid}`;
      const raw = localStorage.getItem(storageKey);
      let list = [];
      if (raw) {
        list = JSON.parse(raw);
      }

      const activeMsgs = auraChatStore.getMessages(currentMode);
      const hasUserMsg = activeMsgs.some(m => m.sender === "user");
      if (hasUserMsg && !list.some(s => s.id === convId)) {
        const firstUserMsg = activeMsgs.find(m => m.sender === "user")?.text || "Vedic Consultation";
        const hasVoice = activeMsgs.some(m => m.channel === "voice");
        list.unshift({
          id: convId,
          title: firstUserMsg.slice(0, 45) + (firstUserMsg.length > 45 ? "..." : ""),
          timestamp: new Date().toISOString(),
          messageCount: activeMsgs.length,
          messages: activeMsgs,
          channel: hasVoice ? "voice" : "text"
        });
      }
      setSessions(Array.isArray(list) ? list : []);
    } catch (_) {
      setSessions([]);
    }
  }, [currentMode]);

  useEffect(() => {
    if (!isOpen) return;
    loadSessions();
    const owner = auraChatStore.getCurrentUserUid();
    const controller = new AbortController();
    const hiddenKey = `aura_voice_hidden_${owner}`;

    void auraAiClient.getVoiceHistory(controller.signal).then(cloud => {
      if (controller.signal.aborted || owner !== auraChatStore.getCurrentUserUid()) return;
      let hidden = new Set();
      try {
        hidden = new Set(JSON.parse(localStorage.getItem(hiddenKey) || "[]"));
      } catch (_) {}

      setSessions(local => {
        const byId = new Map(local.map(s => [s.id, s]));
        for (const session of cloud) {
          if (hidden.has(session.id)) continue;
          const existing = byId.get(session.id);
          const firstUser = session.messages?.find(m => m.sender === "user")?.text;
          const cloudEntry = {
            ...existing,
            ...session,
            cloudVoice: true,
            channel: "voice",
            callDurationSec: Number(session.durationSec || session.totalVoiceDurationSec || existing?.callDurationSec || 0),
            title: existing?.title || (firstUser ? firstUser.slice(0, 55) : "AI पंडितजी कॉल"),
            messageCount: Math.max(Number(existing?.messageCount || 0), Number(session.messages?.length || 0)),
            messages: session.messages?.length ? session.messages : (existing?.messages || [])
          };
          byId.set(session.id, cloudEntry);
        }
        return Array.from(byId.values()).sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
      });
    }).catch(() => {});

    return () => controller.abort();
  }, [isOpen, currentMode, loadSessions]);

  const handleSelect = (session) => {
    if (onSelectSession) {
      onSelectSession(session);
    }
    onClose();
  };

  const handleDelete = async (e, sessionId) => {
    e.stopPropagation();
    try {
      const uid = auraChatStore.getCurrentUserUid();
      const storageKey = `aura_ai_saved_sessions_${currentMode}_${uid}`;
      const updated = sessions.filter(s => s.id !== sessionId);
      localStorage.setItem(storageKey, JSON.stringify(updated.filter(s => !s.cloudVoice)));
      const hiddenKey = `aura_voice_hidden_${uid}`;
      const hidden = JSON.parse(localStorage.getItem(hiddenKey) || "[]");
      localStorage.setItem(hiddenKey, JSON.stringify([...new Set([...hidden, sessionId])].slice(-100)));
      setSessions(updated);
      void auraAiClient.deleteConversation(sessionId);
      emitToast("परामर्श सत्र हटा दिया गया (Chat Deleted)", "info");
    } catch (_) {}
  };

  const handleClearMemory = async () => {
    setClearingMemory(true);
    try {
      const res = await auraAiClient.clearUserMemories();
      if (res?.success) {
        emitToast("आपकी व्यक्तिगत AI स्मृति साफ़ कर दी गई", "success");
      } else {
        emitToast("स्मृति साफ़ करने में समस्या आई", "warning");
      }
    } finally {
      setClearingMemory(false);
    }
  };

  const handleNewChat = () => {
    const { newConvId, messages } = auraChatStore.startNewSession(currentMode);
    if (onSelectSession) {
      onSelectSession({ id: newConvId, messages });
    }
    emitToast("नया सत्र प्रारंभ हुआ (New Chat Started)", "success");
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="chat-history-modal-overlay"
          id="aura-ai-chat-history-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[20000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm aura-ai-modal"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) e.stopPropagation();
          }}
        >
          <motion.div
            key="chat-history-modal-dialog"
            id="aura-ai-chat-history-modal"
            initial={{ opacity: 0, scale: 0.93, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.93, y: 12 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="w-full max-w-md bg-[#fdfaf5] border border-[#dfcfbc] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] aura-ai-modal"
            style={{ boxShadow: "0 8px 36px rgba(74, 14, 23, 0.25)" }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-[#8c2b10] to-[#5c1c0a] text-white">
              <div className="flex items-center gap-2">
                <History size={16} className="text-amber-300" />
                <h3 className="text-sm font-bold tracking-wide">
                  {currentMode === "panditji" ? "परामर्श एवं कॉल इतिहास" : "चैट व वॉइस कॉल इतिहास"}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="चैट हिस्ट्री बंद करें"
                className="p-1 rounded-full hover:bg-white/10 transition-colors text-amber-100"
              >
                <X size={16} />
              </button>
            </div>

            {/* New Chat + Memory Clear Row */}
            <div className="p-3 bg-white border-b border-[#e5d2b8] flex flex-col gap-2">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full py-2 px-3 bg-[#8c2b10] hover:bg-[#6e220c] text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Plus size={14} />
                <span>नया परामर्श सत्र शुरू करें</span>
              </button>
              <button
                type="button"
                disabled={clearingMemory}
                onClick={handleClearMemory}
                className="w-full py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-[#5c3014] border border-[#e5d2b8] text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <ShieldAlert size={13} />
                <span>{clearingMemory ? "स्मृति साफ़ हो रही है..." : "पसंद व पुरानी AI स्मृति साफ़ करें"}</span>
              </button>
            </div>

            {/* Sessions List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[160px]">
              {sessions.length === 0 ? (
                <div className="text-center py-10 text-xs text-amber-900/60">
                  <MessageSquare size={28} className="mx-auto mb-2 text-amber-800/30" />
                  <p className="font-medium">कोई पिछला परामर्श या कॉल सत्र नहीं मिला।</p>
                  <p className="text-[11px] mt-1 text-stone-500">नया प्रश्न पूछने या कॉल करने पर आपका इतिहास यहाँ सुरक्षित रहेगा।</p>
                </div>
              ) : (
                sessions.map((s, idx) => {
                  const isActive = s.id === activeConvId;
                  const isVoice = s.channel === "voice" || s.cloudVoice || Number(s.callDurationSec || s.durationSec || 0) > 0;
                  const durationStr = formatCallDuration(s.callDurationSec || s.durationSec);
                  return (
                    <div
                      key={s.id || idx}
                      onClick={() => handleSelect(s)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isActive
                          ? "bg-amber-50/80 border-[#c47a3a] shadow-sm"
                          : "bg-white border-[#ebdccb] hover:border-[#c47a3a]/60 hover:bg-stone-50/70"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isVoice ? (
                            <Phone size={12} className="text-[#8c2b10] shrink-0" />
                          ) : (
                            <MessageSquare size={13} className={isActive ? "text-[#8c2b10] shrink-0" : "text-stone-400 shrink-0"} />
                          )}
                          <h4 className="text-xs font-bold text-[#2b1408] truncate max-w-[190px]">
                            {s.title || "वैदिक परामर्श"}
                          </h4>
                          {isVoice && (
                            <span className="text-[9.5px] bg-[#f4cc7b] text-[#472414] px-1.5 py-0.5 rounded font-bold">
                              AI कॉल{durationStr ? ` · ${durationStr}` : ""}
                            </span>
                          )}
                          {isActive && (
                            <span className="text-[9.5px] bg-[#8c2b10] text-white px-1.5 py-0.5 rounded font-bold">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10.5px] text-stone-500">
                          <span className="flex items-center gap-0.5">
                            <Clock size={10} /> {getDateDividerLabel(s.timestamp)} ({formatMessageTime(s.timestamp)})
                          </span>
                          {s.messageCount > 0 && (
                            <span>• {s.messageCount} संदेश</span>
                          )}
                        </div>
                        {isVoice && (
                          <div className="mt-1 text-[10px] font-semibold text-[#8c2b10]">
                            टेक्स्ट में जारी रखें →
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, s.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="सत्र हटाएं"
                          aria-label="सत्र हटाएं"
                        >
                          <Trash2 size={13} />
                        </button>
                        <span className="text-stone-400">
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-[#f4ebd9] border-t border-[#e5d2b8] text-[11px] text-[#5c3014] text-center">
              🔒 आपका चैट व कॉल इतिहास केवल आपके खाते/ब्राउज़र सत्र से जुड़ा रहता है।
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
