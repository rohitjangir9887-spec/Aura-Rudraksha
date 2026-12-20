import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bookmark, X, Trash2, Plus, User, Calendar, Clock, MapPin, Sparkles, Check, Pencil } from "lucide-react";
import { auraChatStore } from "../lib/auraChatStore";
import { emitToast } from "../context/ToastContext";

function normalizeDobIso(rawDob = "") {
  const s = String(rawDob || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parts = s.split(/[-/.]/).map(p => p.trim()).filter(Boolean);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }
    if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
  }
  return s;
}

const RELATION_OPTIONS = [
  { value: "Self", label: "स्वयं" },
  { value: "Spouse", label: "पति/पत्नी" },
  { value: "Child", label: "संतान" },
  { value: "Parent", label: "माता/पिता" },
  { value: "Sibling", label: "भाई/बहन" },
  { value: "Friend", label: "मित्र/अन्य" }
];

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
      dob: normalizeDobIso(profile.dob || ""),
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
        dob: normalizeDobIso(formData.dob) || formData.dob,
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
    const isoDob = normalizeDobIso(prof.dob || "") || prof.dob || "";
    const normalized = {
      ...prof,
      id: prof.id,
      name: cleanedName,
      dob: isoDob,
      birthTime: prof.birthTime || prof.time || "12:00",
      time: prof.time || prof.birthTime || "12:00",
      birthPlace: prof.birthPlace || prof.place || "India",
      place: prof.place || prof.birthPlace || "India",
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
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md bg-[#fffdf9]/95 backdrop-blur-xl border border-white/70 rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[86vh] aura-ai-modal"
            style={{ boxShadow: "0 20px 60px rgba(46, 20, 8, 0.28), 0 2px 10px rgba(46, 20, 8, 0.08)" }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-[#5c2612] via-[#7a3114] to-[#4b1c0c] text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner">
                <Bookmark size={15} className="text-amber-200" />
              </span>
              <div>
                <h3 className="text-[13.5px] font-bold tracking-tight leading-tight">
                  सुरक्षित जन्म कुंडलियाँ (Saved Kundalis)
                </h3>
                <p className="text-[10.5px] text-amber-100/80 leading-tight mt-0.5">
                  {profiles.length > 0 ? `${profiles.length} प्रोफाइल सुरक्षित · एक टैप में विश्लेषण` : "परिवार के सदस्यों की कुंडलियाँ सेव करें"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="सेव कुंडली बंद करें"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all text-amber-100 active:scale-95"
            >
              <X size={16} />
            </button>
          </div>

          {/* Add Profile Section / Toggle */}
          <div className="p-3.5 bg-white/80 border-b border-[#efe2d2]">
            {!showAddForm ? (
              <button
                type="button"
                onClick={handleStartNew}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-[#9c3e16] to-[#74290d] hover:from-[#893511] hover:to-[#63220a] text-white text-xs font-bold rounded-full transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.98]"
              >
                <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                  <Plus size={13} />
                </span>
                <span>नई जन्म कुंडली सेव करें (Save New Kundali)</span>
              </button>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#6e2a10]">
                    {editingId ? "कुंडली विवरण संपादित करें" : "नई कुंडली विवरण दर्ज करें"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelForm}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 transition-colors"
                  >
                    रद्द करें
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">नाम (Name) *</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. राहुल शर्मा"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-[#e3d2bd] rounded-xl bg-[#fffaf3] outline-none focus:border-[#9c3e16] focus:ring-2 focus:ring-[#9c3e16]/15 transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">जन्म स्थान (City) *</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. जयपुर, राजस्थान"
                      value={formData.birthPlace}
                      onChange={(e) => setFormData({ ...formData, birthPlace: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-[#e3d2bd] rounded-xl bg-[#fffaf3] outline-none focus:border-[#9c3e16] focus:ring-2 focus:ring-[#9c3e16]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">संबंध (Relation)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {RELATION_OPTIONS.map((opt) => {
                      const active = formData.relation === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFormData({ ...formData, relation: opt.value })}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all active:scale-95 ${
                            active
                              ? "bg-[#8c3211] text-white border-[#8c3211] shadow-sm"
                              : "bg-[#fffaf3] text-[#5e3a24] border-[#e3d2bd] hover:border-[#c47a3a]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">जन्म तिथि (DOB) *</label>
                    <input
                      type="date"
                      required
                      value={formData.dob}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-[#e3d2bd] rounded-xl bg-[#fffaf3] outline-none focus:border-[#9c3e16] focus:ring-2 focus:ring-[#9c3e16]/15 transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">जन्म समय (Time)</label>
                    <input
                      type="time"
                      value={formData.birthTime}
                      onChange={(e) => setFormData({ ...formData, birthTime: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-[#e3d2bd] rounded-xl bg-[#fffaf3] outline-none focus:border-[#9c3e16] focus:ring-2 focus:ring-[#9c3e16]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-[#4a2614] block mb-1">मुख्य विषय (Concern)</label>
                  <select
                    value={formData.concern}
                    onChange={(e) => setFormData({ ...formData, concern: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#e3d2bd] rounded-xl bg-[#fffaf3] outline-none focus:border-[#9c3e16] focus:ring-2 focus:ring-[#9c3e16]/15 transition-all"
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

                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-[#9c3e16] to-[#74290d] hover:from-[#893511] hover:to-[#63220a] text-white text-xs font-bold rounded-full transition-all flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98]"
                >
                  <Check size={14} />
                  <span>{editingId ? "बदलाव सुरक्षित करें (Update Kundali)" : "कुंडली सुरक्षित करें (Save Profile)"}</span>
                </button>
              </form>
            )}
          </div>

          {/* Profiles List */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 min-h-[160px] bg-gradient-to-b from-[#fffaf3] to-[#f8efe3]">
            {profiles.length === 0 ? (
              <div className="text-center py-10 px-4 text-xs text-amber-900/60">
                <div className="w-12 h-12 rounded-full bg-amber-100/80 border border-amber-200/80 flex items-center justify-center mx-auto mb-3">
                  <Bookmark size={22} className="text-[#8c3211]/70" />
                </div>
                <p className="font-bold text-[#4a2614]">कोई सुरक्षित कुंडली प्रोफाइल नहीं है।</p>
                <p className="text-[11px] mt-1 text-stone-500">आप अपनी या परिवार के सदस्यों की कुंडलियाँ यहाँ सेव कर सकते हैं।</p>
              </div>
            ) : (
              profiles.map((p, idx) => (
                <div
                  key={p.id || idx}
                  className="p-3 rounded-2xl border border-[#eadbc7] bg-white/95 hover:border-[#c47a3a] hover:shadow-md transition-all flex items-center justify-between gap-2.5"
                >
                  <div
                    onClick={() => handleSelect(p)}
                    className="flex-1 min-w-0 cursor-pointer flex items-start gap-2.5"
                  >
                    <span className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-100 to-orange-100 border border-amber-200/80 flex items-center justify-center shrink-0 text-[#8c3211] mt-0.5">
                      <User size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-[12.5px] font-bold text-[#2b1408] truncate">
                          {p.name}
                        </h4>
                        {p.relation && (
                          <span className="text-[10px] bg-amber-100/90 text-[#8c2b10] px-2 py-0.5 rounded-full font-semibold">
                            {p.relation}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[10.5px] text-stone-600">
                        <span className="flex items-center gap-1">
                          <Calendar size={11} className="text-[#a06332]" /> {p.dob}
                        </span>
                        {p.birthTime && (
                          <span className="flex items-center gap-1">
                            <Clock size={11} className="text-[#a06332]" /> {p.birthTime}
                          </span>
                        )}
                        {p.birthPlace && (
                          <span className="flex items-center gap-1 truncate max-w-[140px]">
                            <MapPin size={11} className="text-[#a06332] shrink-0" /> {p.birthPlace}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => handleStartEdit(e, p)}
                      className="w-8 h-8 rounded-full text-[#8c2b10] bg-amber-50 hover:bg-amber-100 border border-[#e5d2b8] transition-all flex items-center justify-center active:scale-95"
                      title="Edit profile"
                      aria-label={`Edit ${p.name || "profile"}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => handleDeleteProfile(e, p, idx)}
                      className="w-8 h-8 rounded-full text-red-600 bg-red-50 hover:bg-red-100 border border-red-200/80 transition-all flex items-center justify-center active:scale-95"
                      title="Delete profile"
                      aria-label={`Delete ${p.name || "profile"}`}
                    >
                      <Trash2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(p);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-[#9c3e16] to-[#74290d] text-white text-[11px] font-bold rounded-full hover:opacity-95 transition-all flex items-center gap-1 shadow-sm active:scale-95"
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
          <div className="px-4 py-2.5 bg-[#f4ebd9]/80 border-t border-[#e8d8c2] text-[11px] text-[#5c3014] text-center font-medium">
            प्रोफाइल पर क्लिक करते ही AI पंडित जी तुरंत संपूर्ण विश्लेषण शुरू करेंगे।
          </div>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
