import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bookmark, X, Trash2, Plus, User, Calendar, Clock, MapPin, Sparkles, Check, Pencil } from "lucide-react";
import { auraChatStore } from "../lib/auraChatStore";
import { emitToast } from "../context/ToastContext";

const EMPTY_FORM = {
  name: "",
  dob: "",
  birthTime: "",
  birthPlace: "",
  concern: "all",
  relation: "Self"
};

export function AuraAISavedKundaliModal({ isOpen, onClose, onSelectKundali, onSelectProfile, onProfilesUpdated }) {
  const [profiles, setProfiles] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const loadProfiles = () => {
    try {
      setProfiles(auraChatStore.getSavedKundalis());
    } catch (_) {
      setProfiles([]);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadProfiles();
    } else {
      setShowAddForm(false);
      setEditingId(null);
      setFormData(EMPTY_FORM);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleUpdated = () => {
      if (isOpen) {
        loadProfiles();
      }
    };
    window.addEventListener("aura_ai_saved_kundalis_updated", handleUpdated);
    return () => window.removeEventListener("aura_ai_saved_kundalis_updated", handleUpdated);
  }, [isOpen]);

  const handleStartNew = () => {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowAddForm(true);
  };

  const handleStartEdit = (e, profile) => {
    e.preventDefault();
    e.stopPropagation();
    if (!profile) return;
    setEditingId(profile.id || null);
    setFormData({
      name: profile.name || profile.devoteeName || "",
      dob: profile.dob || "",
      birthTime: profile.birthTime || profile.time || "12:00",
      birthPlace: profile.birthPlace || profile.place || "",
      concern: profile.concern || "all",
      relation: profile.relation || "Self"
    });
    setShowAddForm(true);
  };

  const handleCancelForm = () => {
    setShowAddForm(false);
    setEditingId(null);
    setFormData(EMPTY_FORM);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.dob || !formData.birthPlace.trim()) {
      emitToast("कृपया नाम, जन्म तिथि एवं स्थान भरें", "warning");
      return;
    }

    try {
      const cleanPayload = {
        ...formData,
        name: formData.name.trim(),
        birthTime: (formData.birthTime || "").trim() || "12:00",
        birthPlace: formData.birthPlace.trim()
      };
      const updated = editingId
        ? auraChatStore.updateSavedKundali(editingId, cleanPayload)
        : auraChatStore.addSavedKundali(cleanPayload);
      setProfiles(updated);
      setShowAddForm(false);
      setEditingId(null);
      setFormData(EMPTY_FORM);
      emitToast(
        editingId ? "✨ जन्म कुंडली प्रोफाइल अपडेट हो गई (Updated)" : "✨ जन्म कुंडली प्रोफाइल सुरक्षित हो गई (Saved)",
        "success"
      );
      if (onProfilesUpdated) onProfilesUpdated(updated.length);
    } catch (_) {}
  };

  const handleDeleteProfile = (e, profile, idx) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const updated = auraChatStore.deleteSavedKundali(profile?.id, idx, profile);
      setProfiles(updated);
      emitToast("कुंडली प्रोफाइल हटा दी गई", "info");
      if (onProfilesUpdated) onProfilesUpdated(updated.length);
    } catch (_) {}
  };

  const handleSelect = (prof) => {
    onClose();
    auraChatStore.setBirthDetailsCleared(false);
    const cleanedName = auraChatStore.cleanKundaliName(prof.name || prof.devoteeName || "Devotee") || "Devotee";
    const normalized = {
      ...prof,
      id: prof.id,
      name: cleanedName,
      dob: prof.dob || "",
      birthTime: prof.birthTime || prof.time || "12:00",
      time: prof.time || prof.birthTime || "12:00",
      birthPlace: prof.birthPlace || prof.place || "",
      place: prof.place || prof.birthPlace || "",
      concern: prof.concern || "all"
    };
    emitToast(`🙏 ${normalized.name} की जन्म कुंडली लोड हो गई`, "success");
    if (onSelectKundali) {
      onSelectKundali(normalized);
    } else if (onSelectProfile) {
      onSelectProfile(normalized);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="saved-kundali-modal-overlay"
          id="aura-ai-saved-kundali-modal-overlay"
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
            if (e.target === e.currentTarget) {
              e.stopPropagation();
            }
          }}
        >
          <motion.div
            key="saved-kundali-modal-dialog"
            id="aura-ai-saved-kundali-modal"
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
              <Bookmark size={16} className="text-amber-300" />
              <h3 className="text-sm font-bold tracking-wide">
                💾 सुरक्षित जन्म कुंडलियाँ (Saved Kundalis)
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="सेव कुंडली बंद करें"
              className="p-1 rounded-full hover:bg-white/10 transition-colors text-amber-100"
            >
              <X size={16} />
            </button>
          </div>

          {/* Add Profile Section / Toggle */}
          <div className="p-3 bg-white border-b border-[#e5d2b8]">
            {!showAddForm ? (
              <button
                type="button"
                onClick={handleStartNew}
                className="w-full py-2 px-3 bg-[#8c2b10] hover:bg-[#6e220c] text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Plus size={14} />
                <span>+ नई जन्म कुंडली सेव करें (Save New Kundali)</span>
              </button>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-2.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-[#8c2b10]">
                    {editingId ? "कुंडली विवरण संपादित करें:" : "नई कुंडली विवरण दर्ज करें:"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelForm}
                    className="text-[11px] text-stone-500 hover:text-stone-800"
                  >
                    रद्द करें
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">नाम (Name) *</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. राहुल शर्मा"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">संबंध (Relation)</label>
                    <select
                      value={formData.relation}
                      onChange={(e) => setFormData({ ...formData, relation: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    >
                      <option value="Self">स्वयं (Self)</option>
                      <option value="Spouse">पति / पत्नी (Spouse)</option>
                      <option value="Child">संतान (Child)</option>
                      <option value="Parent">माता / पिता (Parent)</option>
                      <option value="Sibling">भाई / बहन (Sibling)</option>
                      <option value="Friend">मित्र / अन्य (Friend)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">जन्म तिथि (DOB) *</label>
                    <input
                      type="date"
                      required
                      value={formData.dob}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">जन्म समय (Time)</label>
                    <input
                      type="time"
                      value={formData.birthTime}
                      onChange={(e) => setFormData({ ...formData, birthTime: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">जन्म स्थान (City / Place) *</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. जयपुर, राजस्थान"
                      value={formData.birthPlace}
                      onChange={(e) => setFormData({ ...formData, birthPlace: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a0e17] block mb-0.5">मुख्य विषय (Concern)</label>
                    <select
                      value={formData.concern}
                      onChange={(e) => setFormData({ ...formData, concern: e.target.value })}
                      className="w-full px-2 py-1 text-xs border border-[#dfcfbc] rounded bg-[#fcf8f2] outline-none focus:border-[#8c2b10]"
                    >
                      <option value="all">संपूर्ण जीवन मार्गदर्शन (All)</option>
                      <option value="career">नौकरी व करियर (Career)</option>
                      <option value="business">व्यापार वृद्धि (Business)</option>
                      <option value="finance">धन समृद्धि (Wealth)</option>
                      <option value="marriage">विवाह व परिवार (Marriage)</option>
                      <option value="health">स्वास्थ्य (Health)</option>
                      <option value="peace">मानसिक शांति (Peace)</option>
                      <option value="shani_dosha">शनि व ग्रह दोष शांति (Dosha)</option>
                      <option value="spiritual">आध्यात्मिक साधना (Spiritual)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-1.5 bg-[#8c2b10] hover:bg-[#6e220c] text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1 mt-1"
                >
                  <Check size={13} />
                  <span>{editingId ? "बदलाव सुरक्षित करें (Update Kundali)" : "कुंडली सुरक्षित करें (Save Profile)"}</span>
                </button>
              </form>
            )}
          </div>

          {/* Profiles List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[160px]">
            {profiles.length === 0 ? (
              <div className="text-center py-10 text-xs text-amber-900/60">
                <Bookmark size={28} className="mx-auto mb-2 text-amber-800/30" />
                <p className="font-medium">कोई सुरक्षित कुंडली प्रोफाइल नहीं है।</p>
                <p className="text-[11px] mt-1 text-stone-500">आप अपनी या परिवार के सदस्यों की कुंडलियाँ यहाँ सेव कर सकते हैं।</p>
              </div>
            ) : (
              profiles.map((p, idx) => (
                <div
                  key={p.id || idx}
                  className="p-3 rounded-xl border border-[#ebdccb] bg-white hover:border-[#c47a3a] hover:bg-amber-50/40 transition-all flex items-center justify-between gap-2 shadow-sm"
                >
                  <div
                    onClick={() => handleSelect(p)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <User size={13} className="text-[#8c2b10]" />
                      <h4 className="text-xs font-bold text-[#2b1408] truncate">
                        {p.name}
                      </h4>
                      {p.relation && (
                        <span className="text-[10px] bg-amber-100 text-[#8c2b10] px-1.5 py-0.2 rounded font-semibold">
                          {p.relation}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-stone-600">
                      <span className="flex items-center gap-0.5">
                        <Calendar size={11} className="text-stone-400" /> {p.dob}
                      </span>
                      {p.birthTime && (
                        <span className="flex items-center gap-0.5">
                          <Clock size={11} className="text-stone-400" /> {p.birthTime}
                        </span>
                      )}
                      {p.birthPlace && (
                        <span className="flex items-center gap-0.5">
                          <MapPin size={11} className="text-stone-400" /> {p.birthPlace}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => handleStartEdit(e, p)}
                      className="px-2 py-1 text-[11px] font-bold text-[#8c2b10] bg-amber-50 hover:bg-amber-100 border border-[#dfcfbc] rounded-lg transition-colors flex items-center gap-1"
                      title="Edit profile"
                      aria-label={`Edit ${p.name || "profile"}`}
                    >
                      <Pencil size={12} />
                      <span>संपादित करें</span>
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => handleDeleteProfile(e, p, idx)}
                      className="px-2 py-1 text-[11px] font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors flex items-center gap-1"
                      title="Delete profile"
                      aria-label={`Delete ${p.name || "profile"}`}
                    >
                      <Trash2 size={12} />
                      <span>हटाएं</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(p);
                      }}
                      className="px-2.5 py-1 bg-[#8c2b10] text-white text-[11px] font-bold rounded-lg hover:bg-[#6e220c] transition-colors flex items-center gap-1"
                    >
                      <Sparkles size={11} />
                      <span>लोड करें</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 bg-[#f4ebd9] border-t border-[#e5d2b8] text-[11px] text-[#5c3014] text-center">
            ✨ प्रोफाइल पर क्लिक करते ही AI पंडित जी तुरंत सटीक विश्लेषण शुरू करेंगे।
          </div>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
