import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Shell } from "../components/Shell";
import { db, onStoreUpdate, isPublicProduct } from "../lib/db";
import { searchAndRankProducts } from "../lib/searchUtils";
import { ProductCard, ProductCardSkeleton } from "../components/ProductCard";
import { ShopOfferBanner } from "../components/ShopOfferBanner";
import { useCart } from "../hooks/useCart";
import { sortProductsByCatalogOrder, interleaveCatalogProducts } from "../lib/productHelper";
import { getNormalizedProductCategory } from "../lib/routes";
import { useSeo } from "../hooks/useSeo";
import { 
  ChevronLeft, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Filter, 
  ShieldCheck, 
  Award, 
  Flame, 
  Truck, 
  HelpCircle, 
  MessageCircle, 
  Compass, 
  ArrowRight,
  Search,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import "./Shop.css";

const CATEGORY_CHIPS = [
  { id: "all", label: "All Items" },
  { id: "mukhi", label: "1 to 14 Mukhi" },
  { id: "gauri", label: "Gauri Shankar" },
  { id: "mala", label: "Malas & Bracelets" },
  { id: "puja", label: "Puja Samagri" },
  { id: "offers", label: "Special Offers" },
];

const SHOP_FAQS = [
  {
    q: "How can I verify that my Rudraksha from Aura is 100% genuine?",
    a: "Every Aura Rudraksha is sourced directly from certified high-altitude Himalayan groves in Nepal and undergoes rigorous X-ray and density testing. Each bead comes sealed with a government-recognized Lab Authenticity Certificate with a verifiable QR code."
  },
  {
    q: "Do I need to consecrate (Prana Pratishtha) my Rudraksha before wearing?",
    a: "No extra puja is needed! Aura Rudrakshas undergo a complete Vedic consecration (Prana Pratishtha) performed by seasoned temple priests using Gangajal, raw milk, sandalwood, and Beej Mantras right before being dispatched to you."
  },
  {
    q: "Can anyone wear Rudraksha regardless of zodiac sign, age, or gender?",
    a: "Yes! Ancient Shiva Purana and Shrimad Devi Bhagavatam texts explicitly state that sacred Rudrakshas bless all human beings equally. Certain Mukhis (like 5 Mukhi or Gauri Shankar) can be worn by anyone, while specific Mukhis can be chosen for targeted planetary benefits."
  },
  {
    q: "How should I maintain and care for my Rudraksha over time?",
    a: "Keep your Rudraksha clean by washing it with clean water once a month, allowing it to air dry, and gently conditioning it with pure sandalwood or almond oil. Avoid exposing it to chemical soaps, shampoos, or chlorine pools."
  }
];

const MUKHI_GUIDE = [
  {
    mukhi: "1 Mukhi (Eka Mukhi)",
    deity: "Lord Shiva",
    planet: "Sun (Surya)",
    benefit: "Enhances supreme consciousness, leadership, deep meditation & spiritual liberation.",
    chipTarget: "mukhi"
  },
  {
    mukhi: "5 Mukhi (Pancha Mukhi)",
    deity: "Kalagni Rudra",
    planet: "Jupiter (Guru)",
    benefit: "Traditionally worn for mental peace, inner calm, wisdom, and spiritual protection.",
    chipTarget: "mukhi"
  },
  {
    mukhi: "7 Mukhi (Sapta Mukhi)",
    deity: "Goddess Mahalakshmi",
    planet: "Venus / Saturn",
    benefit: "Attracts immense wealth, career growth, financial stability and removes Saturnian hurdles.",
    chipTarget: "mukhi"
  },
  {
    mukhi: "Gauri Shankar",
    deity: "Shiva & Parvati",
    planet: "Moon (Chandra)",
    benefit: "Strengthens marital harmony, relationship peace, family unity and emotional fulfillment.",
    chipTarget: "gauri"
  },
  {
    mukhi: "108+1 Japa Mala",
    deity: "Maha Rudra",
    planet: "All 9 Planets",
    benefit: "Ideal for daily mantra japa, deep dhyana, auric shielding and complete nervous system calm.",
    chipTarget: "mala"
  }
];

export function Shop() {
  const [products, setProducts] = useState(() => {
    try {
      return db.getProducts().filter(isPublicProduct);
    } catch {
      return [];
    }
  });
  const [isLoading, setIsLoading] = useState(() => {
    try {
      const cached = typeof localStorage !== "undefined" && localStorage.getItem("aura_products_cache");
      return !cached;
    } catch {
      return true;
    }
  });
  const [filter, setFilter] = useState("featured");
  const [priceRange, setPriceRange] = useState("all");
  const [openFaq, setOpenFaq] = useState(0);
  const { add } = useCart();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawQ = params.get("q") || params.get("search") || params.get("query") || params.get("searchQuery") || "";
  const q = rawQ.toLowerCase().trim();
  const [searchInput, setSearchInput] = useState(rawQ);
  const categoryParam = (params.get("category") || params.get("cat") || "").toLowerCase().trim();
  const chipParam = (params.get("chip") || "").toLowerCase().trim();
  const isOfferQuery = params.get("offer") === "1";
  const isWishlistQuery = params.get("wishlist") === "1";

  useEffect(() => {
    setSearchInput(rawQ);
  }, [rawQ]);

  const handleShopSearchSubmit = (e) => {
    e.preventDefault();
    const term = searchInput.trim();
    if (!term) {
      navigate("/shop");
      return;
    }
    navigate(`/shop?q=${encodeURIComponent(term)}`);
  };

  const [chip, setChip] = useState(() => {
    const combined = (chipParam || categoryParam).toLowerCase().trim();
    if (combined.includes("mala") || combined.includes("kantha") || combined.includes("string") || combined.includes("japa")) return "mala";
    if (combined.includes("gauri")) return "gauri";
    if (combined.includes("mukhi") || combined.includes("bead")) return "mukhi";
    if (combined.includes("puja") || combined.includes("samagri")) return "puja";
    if (combined.includes("idol") || combined.includes("statue") || combined.includes("god")) return "idol";
    if (combined.includes("yantra")) return "yantra";
    if (combined.includes("offer")) return "offers";
    if (categoryParam && categoryParam !== "all") return categoryParam;
    return "all";
  });

  const shopSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": "https://aurarudraksha.bond/shop#collection",
        "name": "Sacred Rudraksha Store — Nepal & Indonesian Certified Beads",
        "url": "https://aurarudraksha.bond/shop",
        "description": "Explore lab-certified 100% genuine Nepali Rudraksha beads (1 to 21 Mukhi), Gauri Shankar, energized Japa Malas, Siddha Malas & sterling silver capped jewelry."
      },
      {
        "@type": "BreadcrumbList",
        "@id": "https://aurarudraksha.bond/shop#breadcrumb",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://aurarudraksha.bond/"
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": "Shop All Sacred Beads",
            "item": "https://aurarudraksha.bond/shop"
          }
        ]
      },
      {
        "@type": "FAQPage",
        "@id": "https://aurarudraksha.bond/shop#faq",
        "mainEntity": SHOP_FAQS.map(faq => ({
          "@type": "Question",
          "name": faq.q,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": faq.a
          }
        }))
      }
    ]
  };

  useSeo({
    title: q ? `Search Results for "${q}" | Aura Rudraksha Shop` : "Sacred Rudraksha Shop - Authentic Nepali Rudraksha, Malas & Silver Capped Beads | Aura Rudraksha",
    description: "Explore lab-certified 100% genuine Nepali Rudraksha beads (1 to 21 Mukhi), Gauri Shankar, energized Japa Malas, Siddha Malas & sterling silver capped jewelry.",
    canonical: "https://aurarudraksha.bond/shop",
    schema: shopSchema
  });

  const [layoutIds, setLayoutIds] = useState(() => db.getSettings()?.homeProductLayout?.live || []);

  const updateProductsState = () => {
    const freshProducts = db.getProducts().filter(isPublicProduct);
    setProducts(freshProducts);
    setLayoutIds(db.getSettings()?.homeProductLayout?.live || []);
    if (freshProducts.length > 0) {
      setIsLoading(false);
    }
  };

  const loadProducts = async () => {
    // 1. Display cached products if available
    updateProductsState();

    // 2. Revalidate products with force=true right away from MongoDB
    db.revalidateProducts(true).then(() => {
      updateProductsState();
      setIsLoading(false);
      if (db.getProducts().filter(isPublicProduct).length === 0) {
        setTimeout(() => {
          db.revalidateProducts(true).then(() => updateProductsState()).catch(() => {});
        }, 2200);
      }
    }).catch(() => {
      setIsLoading(false);
      setTimeout(() => {
        db.revalidateProducts(true).then(() => updateProductsState()).catch(() => {});
      }, 2200);
    });

    // 3. Background fetch for settings and active offers
    db.fetchHomeData(true).catch(() => {});
  };

  useEffect(() => {
    loadProducts();
    const loadingSafetyTimer = setTimeout(() => {
      setIsLoading(false);
    }, 4500);
    const shopVisitTimer = setTimeout(() => {
      db.logVisit({ path: typeof window !== "undefined" ? window.location.pathname : "/shop" });
    }, 1500);

    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        db.revalidateProducts().catch(() => {});
      }
    }, 60000);

    const handleFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        db.revalidateProducts().catch(() => {});
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    const unsub = onStoreUpdate(() => {
      updateProductsState();
    });

    return () => {
      clearTimeout(loadingSafetyTimer);
      clearTimeout(shopVisitTimer);
      clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (isWishlistQuery) {
      navigate('/wishlist', { replace: true });
    }
  }, [isWishlistQuery, navigate]);

  useEffect(() => {
    if (isOfferQuery) {
      setChip("offers");
    }
  }, [isOfferQuery]);

  // Whenever a user searches for a product (?q=...), reset category chip & price filter so the searched product is never hidden
  useEffect(() => {
    if (q && !chipParam && !categoryParam) {
      setChip("all");
      setPriceRange("all");
    }
  }, [q, chipParam, categoryParam]);

  // Scope counts to search-filtered products when a search query is active
  const searchScopedProducts = useMemo(() => {
    if (!q) return products;
    return searchAndRankProducts(products, q);
  }, [products, q]);

  // Compute category counts for chips over the active search scope
  const chipCounts = useMemo(() => {
    const counts = { all: searchScopedProducts.length, mukhi: 0, gauri: 0, mala: 0, puja: 0, offers: 0 };
    searchScopedProducts.forEach(p => {
      const name = (p?.name || "").toLowerCase();
      const cat = getNormalizedProductCategory(p).toLowerCase();
      const subCat = (p?.subCategory || "").toLowerCase();
      const isSingleBead = (/^\d+\s*mukhi/i.test(name) || /^original\s*\d+\s*mukhi/i.test(name)) && !name.includes("mala") && !name.includes("kantha") && !name.includes("bracelet") && !name.includes("108");
      const isMalaOrBracelet = cat.includes("mala") || cat.includes("bracelet") || subCat.includes("mala") || subCat.includes("bracelet") || name.includes("mala") || name.includes("kantha") || name.includes("bracelet") || name.includes("wristlet") || name.includes("japa") || name.includes("108");

      if (isSingleBead) counts.mukhi++;
      else if (/mukhi/i.test(name) || /mukhi|rudraksha/i.test(cat)) counts.mukhi++;

      if (/gauri/i.test(name) || /gauri/i.test(cat)) counts.gauri++;
      if (isMalaOrBracelet && !isSingleBead) counts.mala++;
      if (/puja|samagri|camphor|kapoor|dhoop|agarbatti|hawan|chandan|ghee|diya/i.test(name) || /puja|samagri|essential/i.test(cat)) counts.puja++;
      if ((p?.discountPercent && p.discountPercent > 0) || (p?.mrp && p.mrp > p.price) || p?.customOffer?.enabled) {
        counts.offers++;
      }
    });
    return counts;
  }, [searchScopedProducts]);

  // Filtered and Sorted list
  const list = useMemo(() => {
    let next = [...products];

    // If chip is active (or matched from category param), let chip take priority over loose text matching
    if (chip === "mukhi") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = (p?.category || "").toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        const isPureMala = (cat.includes("mala") || subCat.includes("mala") || name.includes("japa mala") || name.includes("108")) && !(/^\d+\s*mukhi/i.test(name) && !name.includes("japa mala"));
        if (isPureMala) return false;
        return /mukhi/i.test(name) || (p?.mukhi && p.mukhi.trim().length > 0) || /mukhi|rudraksha/i.test(cat);
      });
    } else if (chip === "gauri") {
      next = next.filter(p => /gauri/i.test(p?.name || "") || (p?.mukhi && /gauri/i.test(p.mukhi)) || (p?.category && /gauri/i.test(p.category)));
    } else if (chip === "mala") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = (p?.category || "").toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        const isSingleBead = (/^\d+\s*mukhi/i.test(name) || /^original\s*\d+\s*mukhi/i.test(name)) && !name.includes("mala") && !name.includes("kantha") && !name.includes("bracelet") && !name.includes("108");
        const isMalaOrBracelet = cat.includes("mala") || cat.includes("bracelet") || subCat.includes("mala") || subCat.includes("bracelet") || name.includes("mala") || name.includes("kantha") || name.includes("bracelet") || name.includes("wristlet") || name.includes("japa") || name.includes("108");
        if (isSingleBead) return false;
        return isMalaOrBracelet;
      });
    } else if (chip === "puja") {
      next = next.filter(p => /puja|samagri|camphor|kapoor|dhoop|agarbatti|hawan|chandan|ghee|diya/i.test(p?.name || "") || (p?.category && /puja|samagri|essential/i.test(p.category)));
    } else if (chip === "idol") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = (p?.category || "").toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        return cat.includes("idol") || cat.includes("god") || cat.includes("statue") || cat.includes("murti") || subCat.includes("idol") || name.includes("idol") || name.includes("statue") || name.includes("murti");
      });
    } else if (chip === "yantra") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = (p?.category || "").toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        return cat.includes("yantra") || subCat.includes("yantra") || name.includes("yantra");
      });
    } else if (chip === "offers") {
      next = next.filter(p => 
        (p?.discountPercent && p.discountPercent > 0) || 
        (p?.mrp && p.mrp > p.price) ||
        p?.customOffer?.enabled
      );
    } else if (chip && chip !== "all") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = getNormalizedProductCategory(p).toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        const target = chip.toLowerCase().trim();
        return cat.includes(target) || subCat.includes(target) || name.includes(target);
      });
    } else if (categoryParam && categoryParam !== "all") {
      next = next.filter(p => {
        const name = (p?.name || "").toLowerCase();
        const cat = getNormalizedProductCategory(p).toLowerCase();
        const subCat = (p?.subCategory || "").toLowerCase();
        const target = categoryParam.toLowerCase().trim();
        if (target.includes("bracelet")) {
          return cat.includes("bracelet") || /\b(bracelet|wristlet|kada|bangle)\b/i.test(name);
        }
        if (target.includes("mala") || target.includes("kantha")) {
          const isSingleBead = (/^\d+\s*mukhi/i.test(name) || /^original\s*\d+\s*mukhi/i.test(name)) && !name.includes("mala") && !name.includes("kantha") && !name.includes("bracelet") && !name.includes("108");
          if (isSingleBead || cat.includes("bracelet")) return false;
          return cat.includes("mala") || cat.includes("kantha") || subCat.includes("mala") || name.includes("mala") || name.includes("kantha") || name.includes("108");
        }
        return cat.includes(target) || subCat.includes(target) || name.includes(target);
      });
    }

    // Filter by specific price range categories
    if (priceRange === "under-2k") {
      next = next.filter(p => (Number(p.price) || 0) < 2000);
    } else if (priceRange === "2k-5k") {
      next = next.filter(p => (Number(p.price) || 0) >= 2000 && (Number(p.price) || 0) <= 5000);
    } else if (priceRange === "5k-10k") {
      next = next.filter(p => (Number(p.price) || 0) >= 5000 && (Number(p.price) || 0) <= 10000);
    } else if (priceRange === "over-10k") {
      next = next.filter(p => (Number(p.price) || 0) > 10000);
    }

    // Filter and Rank by search query if present
    if (q) {
      next = searchAndRankProducts(next, q);
    }

    if (filter === "price-low") {
      next.sort((a,b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (filter === "price-high") {
      next.sort((a,b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (filter === "rating") {
      next.sort((a,b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    } else if (filter === "popular") {
      next.sort((a,b) => (Number(b.reviews) || 0) - (Number(a.reviews) || 0));
    } else if (!q) {
      // Default: strictly respect admin sequence (#1, #2, #3...) followed by Mukhi / category ordering
      next = sortProductsByCatalogOrder(next, layoutIds);
    }
    
    return next;
  }, [products, filter, chip, priceRange, q, categoryParam, layoutIds]);

  return (
    <Shell>
      <main className="shop-page-wrapper" id="shop-catalog-main">
        {/* 1. Back to Home Navigation */}
        <motion.button 
          className="shop-back-btn" 
          onClick={() => navigate('/')}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          whileTap={{ scale: 0.96 }}
          id="shop-back-to-home-btn"
        >
          <ChevronLeft size={16} strokeWidth={2.4} />
          <span>Back to Home</span>
        </motion.button>
        
        {/* 2. Top Limited-Time Offer Area */}
        <ShopOfferBanner />

        {/* 3. Shop Header & Sort Tool */}
        <div className="shop-header-container">
          <motion.div 
            className="shop-heading-group"
            initial={{ opacity: 0, y: -10 }} 
            animate={{ opacity: 1, y: 0 }}
          >
            <h1>Shop Catalog</h1>
            <p style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              {q ? (
                <>
                  <span>Showing authentic beads matching <b style={{ color: "#2b170d" }}>"{q}"</b> ({list.length})</span>
                  <button
                    type="button"
                    onClick={() => { setChip("all"); navigate("/shop"); }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      background: "#f4ebe2",
                      color: "#7a320c",
                      border: "1px solid #dcc8b8",
                      borderRadius: "14px",
                      padding: "2px 8px",
                      fontSize: "11.5px",
                      fontWeight: "600",
                      cursor: "pointer",
                      lineHeight: "1.3"
                    }}
                  >
                    <span>✕ Clear Search</span>
                  </button>
                </>
              ) : (
                "Discover our full collection of authentic, energized beads."
              )}
            </p>
          </motion.div>
          
          <motion.div 
            className="shop-sort-box" 
            initial={{ opacity: 0, x: 10 }} 
            animate={{ opacity: 1, x: 0 }}
            style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}
          >
            <form
              onSubmit={handleShopSearchSubmit}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "#ffffff",
                border: "1px solid #e0cdb8",
                borderRadius: "10px",
                padding: "0 10px",
                height: "38px",
                minWidth: "200px"
              }}
            >
              <Search size={14} color="#8c431f" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search Rudraksha, Mala..."
                aria-label="Search shop catalog"
                style={{
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  fontSize: "12.5px",
                  color: "#2b170d",
                  width: "145px"
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setChip("all");
                    navigate("/shop");
                  }}
                  aria-label="Clear search query"
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#806f62",
                    cursor: "pointer",
                    display: "inline-flex",
                    padding: "2px"
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </form>
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <select 
                className="shop-sort-select" 
                value={filter} 
                onChange={e => setFilter(e.target.value)}
                aria-label="Sort catalog products"
                id="shop-sort-select"
              >
                <option value="featured">Sort By: Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
                <option value="popular">Most Popular</option>
              </select>
              <ChevronDown size={14} className="shop-sort-icon" />
            </div>
          </motion.div>
        </div>
        
        {/* 4. Horizontal Category Chips */}
        <div className="shop-chips-scroll" id="shop-category-chips">
          {CATEGORY_CHIPS.filter((c) => c.id === "all" || chip === c.id || (chipCounts[c.id] || 0) > 0).map((c, i) => {
            const isActive = chip === c.id;
            const count = chipCounts[c.id];
            return (
              <motion.button 
                key={c.id} 
                className={`shop-chip-btn ${isActive ? "active" : ""}`}
                initial={{ opacity: 0, scale: 0.9 }} 
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => setChip(c.id)}
                whileTap={{ scale: 0.95 }}
                id={`shop-chip-${c.id}`}
                type="button"
              >
                <span>{c.label}</span>
                {count > 0 && <span className="shop-chip-count">{count}</span>}
              </motion.button>
            );
          })}
        </div>

        {/* Price Range Filters */}
        <div 
          className="shop-price-filters-container" 
          id="shop-price-range-filters" 
          style={{ 
            display: "flex", 
            alignItems: "center",
            gap: "10px", 
            overflowX: "auto", 
            padding: "8px 4px 14px 4px", 
            marginBottom: "16px", 
            borderBottom: "1px dashed #eadecd",
            scrollbarWidth: "none",
            WebkitOverflowScrolling: "touch" 
          }}
        >
          <span 
            className="price-filter-label"
            style={{ 
              fontSize: "12px", 
              fontWeight: "700", 
              color: "#7a320c", 
              display: "flex", 
              alignItems: "center", 
              gap: "4px", 
              whiteSpace: "nowrap",
              textTransform: "uppercase",
              letterSpacing: "0.5px"
            }}
          >
            <Filter size={12} />
            Price Range:
          </span>
          <div style={{ display: "flex", gap: "8px" }}>
            {[
              { id: "all", label: "All Prices" },
              { id: "under-2k", label: "Under ₹2,000" },
              { id: "2k-5k", label: "₹2,000 - ₹5,000" },
              { id: "5k-10k", label: "₹5,000 - ₹10,000" },
              { id: "over-10k", label: "Over ₹10,000" },
            ].map((r) => {
              const isActive = priceRange === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`price-range-btn ${isActive ? "active" : ""}`}
                  onClick={() => setPriceRange(r.id)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "20px",
                    fontSize: "11.5px",
                    fontWeight: isActive ? "700" : "500",
                    background: isActive ? "#7a320c" : "#ffffff",
                    color: isActive ? "#ffffff" : "#5c4a3f",
                    border: isActive ? "1px solid #7a320c" : "1px solid #eadecd",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    boxShadow: isActive ? "0 2px 6px rgba(122, 50, 12, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
                    transition: "all 0.15s ease",
                  }}
                  id={`price-filter-${r.id}`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Responsive Product Grid */}
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div 
              key="loading"
              className="shop-products-grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </motion.div>
          ) : list.length === 0 ? (
            <motion.div 
              key="empty"
              className="shop-empty-state"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              id="shop-empty-state"
            >
              <h3 className="shop-empty-title">No matching sacred beads found</h3>
              <p className="shop-empty-desc">
                {q 
                  ? `We could not find any items matching "${q}". Try clearing the search or exploring other categories.`
                  : "No items currently available in this selection."}
              </p>
              <button 
                type="button"
                className="shop-chip-btn active"
                onClick={() => { setChip("all"); navigate("/shop"); }}
                style={{ margin: "0 auto" }}
              >
                View All Items
              </button>
            </motion.div>
          ) : (
            <motion.div 
              key={chip + filter + q}
              className="shop-products-grid"
              initial="hidden"
              animate="show"
              variants={{
                hidden: { opacity: 0 },
                show: { opacity: 1, transition: { staggerChildren: 0.05 } }
              }}
              id="shop-products-grid"
            >
              {list.map((p) => (
                <motion.div 
                  key={p.id} 
                  variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }}
                  transition={{ duration: 0.25 }}
                >
                  <ProductCard p={p} onAdd={add} isShop={true} />
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 6. Extended Luxury Sections (Compact & Ultra-Premium) */}
        <div className="shop-extended-sections" id="shop-extended-sections">
          
          {/* A. Sacred Trust 4-Pillars Horizontal Strip */}
          <div className="shop-trust-grid" id="shop-trust-pillars">
            <div className="shop-trust-card">
              <div className="shop-trust-icon-box">
                <ShieldCheck size={18} />
              </div>
              <div className="shop-trust-info">
                <h4>100% Nepali Origin</h4>
                <p>Direct from high-altitude Himalayan groves</p>
              </div>
            </div>

            <div className="shop-trust-card">
              <div className="shop-trust-icon-box">
                <Award size={18} />
              </div>
              <div className="shop-trust-info">
                <h4>Lab Tested & Certified</h4>
                <p>Individual X-ray report & QR card</p>
              </div>
            </div>

            <div className="shop-trust-card">
              <div className="shop-trust-icon-box">
                <Flame size={18} />
              </div>
              <div className="shop-trust-info">
                <h4>Vedic Prana Pratishtha</h4>
                <p>Consecrated with Gangajal & Beej Mantras</p>
              </div>
            </div>

            <div className="shop-trust-card">
              <div className="shop-trust-icon-box">
                <Truck size={18} />
              </div>
              <div className="shop-trust-info">
                <h4>Insured Free Express</h4>
                <p>Velvet pouch & sacred wearing manual</p>
              </div>
            </div>
          </div>

          {/* B. Vedic Mukhi Energy & Selection Guide (Compact Grid) */}
          <section className="shop-guide-section" id="shop-mukhi-guide">
            <div className="shop-section-header compact">
              <span className="shop-section-tag">
                <Sparkles size={12} /> SACRED ENERGIES
              </span>
              <h3>Quick Mukhi Selection Guide</h3>
              <p>Find the bead aligned with your planetary chakra and spiritual intent</p>
            </div>

            <div className="shop-mukhi-cards-grid compact">
              {MUKHI_GUIDE.map((m, idx) => (
                <div key={idx} className="shop-mukhi-card compact">
                  <div className="shop-mukhi-top">
                    <span className="shop-mukhi-badge">{m.mukhi}</span>{" "}
                    <span className="shop-mukhi-planet">• {m.planet}</span>
                  </div>
                  <div className="shop-mukhi-body">
                    <h4>Deity: <span>{m.deity}</span></h4>
                    <p>{m.benefit}</p>
                  </div>
                  <button 
                    type="button"
                    className="shop-mukhi-btn"
                    onClick={() => {
                      setChip(m.chipTarget);
                      window.scrollTo({ top: 220, behavior: "smooth" });
                    }}
                  >
                    Filter Collection <ArrowRight size={12} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* C. Temple Consecration Protocol (Compact Luxury Flow) */}
          <div className="shop-consecration-card compact" id="shop-consecration-protocol">
            <div className="shop-section-header compact" style={{ color: "#faebd7" }}>
              <span className="shop-section-tag" style={{ color: "#f7dfa5" }}>
                <Flame size={12} /> SACRED TRADITION
              </span>
              <h3 style={{ color: "#ffffff" }}>The Himalayan Consecration Protocol</h3>
              <p style={{ color: "#e8dac9" }}>Authentic Shastric energization performed before dispatch</p>
            </div>

            <div className="shop-consecration-steps compact">
              <div className="shop-step-box compact">
                <div className="shop-step-num">1</div>
                <h5>Gangajal Shuddhi</h5>
                <p>Holy Gangajal & natural herb purification</p>
              </div>

              <div className="shop-step-box compact">
                <div className="shop-step-num">2</div>
                <h5>Beej Mantras</h5>
                <p>1,008 Vedic chant recitations by priests</p>
              </div>

              <div className="shop-step-box compact">
                <div className="shop-step-num">3</div>
                <h5>Chandan Anointing</h5>
                <p>Natural sandalwood conditioning</p>
              </div>

              <div className="shop-step-box compact">
                <div className="shop-step-num">4</div>
                <h5>Sealed Delivery</h5>
                <p>Lab card & sanctified sacred pouch</p>
              </div>
            </div>
          </div>

          {/* D. Frequently Asked Questions (Compact Accordion) */}
          <section className="shop-faq-section compact" id="shop-faqs">
            <div className="shop-section-header compact">
              <span className="shop-section-tag">
                <HelpCircle size={12} /> SPIRITUAL GUIDANCE
              </span>
              <h3>Frequently Asked Questions</h3>
            </div>

            <div className="shop-faq-list compact">
              {SHOP_FAQS.map((faq, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={i} className={`shop-faq-item compact ${isOpen ? "open" : ""}`}>
                    <button 
                      type="button" 
                      className="shop-faq-question compact"
                      onClick={() => setOpenFaq(isOpen ? -1 : i)}
                      aria-expanded={isOpen}
                    >
                      <span>{faq.q}</span>
                      {isOpen ? <ChevronUp size={16} color="#a54d2b" /> : <ChevronDown size={16} color="#806f62" />}
                    </button>
                    {isOpen && (
                      <motion.div 
                        className="shop-faq-answer compact"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        {faq.a}
                      </motion.div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* E. Astrological Consultation CTA (Compact Luxury Bar) */}
          <div className="shop-consult-cta compact" id="shop-consultation-banner">
            <div className="shop-consult-text compact">
              <h4>Need Personalized Astrological Guidance?</h4>
              <p>Our Vedic astrologers & AI Spiritual Assistant analyze your Kundali & life goals.</p>
            </div>
            <div className="shop-consult-actions compact">
              <Link to="/aura-ai" className="shop-consult-btn primary compact">
                <Compass size={14} /> Consult Aura AI
              </Link>
              <a 
                href="https://wa.me/919672996531?text=Namaste%20I%20need%20assistance%20choosing%20the%20right%20Rudraksha" 
                target="_blank" 
                rel="noreferrer" 
                className="shop-consult-btn secondary compact"
              >
                <MessageCircle size={14} color="#20a95a" /> WhatsApp Astrologer
              </a>
            </div>
          </div>

        </div>
      </main>
    </Shell>
  );
}

export default Shop;
