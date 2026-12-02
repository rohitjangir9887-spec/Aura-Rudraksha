import React, { useRef, useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db, onStoreUpdate, isPublicProduct } from "../lib/db";
import { getNormalizedProductCategory } from "../lib/routes";
import { getOptimizedImageUrl, markProxyFailed } from "../lib/imageUtils";
import { OptimizedImage } from "./OptimizedImage";

const DEFAULT_CATEGORIES = [
  {
    id: "rudraksha",
    name: "Rudraksha",
    desc: "Authentic Nepal beads",
    image: "/images/placeholder.svg",
    fallback: "/images/placeholder.svg",
    link: "/shop?category=Rudraksha"
  },
  {
    id: "malas",
    name: "Malas",
    desc: "108+1 Japa malas",
    image: "/images/placeholder.svg",
    fallback: "/images/placeholder.svg",
    link: "/shop?category=Malas"
  },
  {
    id: "bracelets",
    name: "Bracelets",
    desc: "Energized wristbands",
    image: "/images/placeholder.svg",
    fallback: "/images/placeholder.svg",
    link: "/shop?category=Bracelets"
  },
  {
    id: "yantra",
    name: "Yantras & Idols",
    desc: "Sacred yantras & consecrated idols",
    image: "/images/placeholder.svg",
    fallback: "/images/placeholder.svg",
    link: "/shop?category=Yantra"
  }
];

function isDemoImagePath(url) {
  if (!url || typeof url !== "string") return true;
  const clean = url.trim();
  return !clean || clean.includes("placeholder.svg") || /^\/images\/product-/i.test(clean);
}

function productMatchesCategory(p, catName) {
  const lowerCatName = String(catName || "").toLowerCase();
  const pCat = getNormalizedProductCategory(p).toLowerCase();
  const pSub = String(p.subCategory || "").toLowerCase();
  const pName = String(p.name || "").toLowerCase();

  if (lowerCatName.includes("bracelet")) {
    return pCat.includes("bracelet") || /\b(bracelet|wristlet|kada|bangle)\b/i.test(pName);
  }
  if (lowerCatName.includes("mala")) {
    if (pCat.includes("bracelet") || /\b(bracelet|wristlet|kada|bangle)\b/i.test(pName)) return false;
    return pCat.includes("mala") || pSub.includes("mala") || /\b(mala|kantha|108)\b/i.test(pName);
  }
  if (lowerCatName.includes("puja") || lowerCatName.includes("samagri")) {
    return pCat.includes("puja") || pCat.includes("samagri") || /\b(camphor|kapoor|dhoop|agarbatti|incense|samagri|gangajal|vibhuti)\b/i.test(pName);
  }
  if (lowerCatName.includes("yantra") || lowerCatName.includes("idol")) {
    return pCat.includes("yantra") || pCat.includes("idol") || pCat.includes("god") || /\b(yantra|idol|murti|statue|shivling|shaligram)\b/i.test(pName);
  }
  const catKeyword = lowerCatName.replace(/s$/, "");
  return pCat.includes(catKeyword) || pSub.includes(catKeyword) || pName.includes(catKeyword);
}

function getResolvedCategories() {
  const settings = db.getSettings();
  const rawCategories = (settings.shopCategories && settings.shopCategories.length > 0) ? settings.shopCategories : DEFAULT_CATEGORIES;
  const allProducts = (db.getProducts() || []).filter(isPublicProduct);

  // Deduplicate "God Idols" when "Yantras & Idols" is also present
  const hasYantrasAndIdols = rawCategories.some((c) => /yantra/i.test(String(c.name || c.id || "")));
  const dedupedCategories = rawCategories.filter((c) => {
    const label = String(c.name || c.id || "").toLowerCase();
    if (hasYantrasAndIdols && (label === "god idols" || label === "god-idols")) {
      return false;
    }
    return true;
  });

  const mapped = dedupedCategories.map((cat) => {
    const catName = cat.name || cat.id || "Category";
    let cleanLink = cat.link;
    if (!cleanLink || cleanLink === "#" || cleanLink.includes("?q=")) {
      cleanLink = `/shop?category=${encodeURIComponent(catName)}`;
    }

    const matchingProducts = allProducts.filter((p) => productMatchesCategory(p, catName));
    const matchedProd = matchingProducts[0];

    const customImg = cat.customImage || cat.image;
    const hasCustomImg = customImg && !isDemoImagePath(customImg);

    let liveImg = hasCustomImg ? customImg : "";

    if (!liveImg && matchedProd) {
      const prodImg = (Array.isArray(matchedProd.images) && matchedProd.images[0]) ? matchedProd.images[0] : (matchedProd.img || matchedProd.image || "");
      if (prodImg && !isDemoImagePath(prodImg)) {
        liveImg = prodImg;
      }
    }

    const safeFallback = (cat.fallback && !isDemoImagePath(cat.fallback)) ? cat.fallback : "/images/placeholder.svg";

    return {
      ...cat,
      link: cleanLink,
      image: liveImg || safeFallback,
      productCount: matchingProducts.length
    };
  });

  // Hide empty categories once products are loaded so Home never promotes an empty catalog
  if (allProducts.length > 0) {
    const nonEmpty = mapped.filter((cat) => cat.productCount > 0);
    if (nonEmpty.length > 0) return nonEmpty;
  }

  return mapped;
}

export function ShopByCategory() {
  const scrollRef = useRef(null);
  const location = useLocation();
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const [categories, setCategories] = useState(() => getResolvedCategories());

  useEffect(() => {
    const updateCategories = () => {
      setCategories(getResolvedCategories());
    };
    updateCategories();
    const unsub = onStoreUpdate(updateCategories);
    return () => unsub();
  }, [location.pathname]);

  const tickingRef = useRef(false);
  const checkScrollButtons = () => {
    if (!tickingRef.current) {
      window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
          setCanScrollLeft(scrollLeft > 10);
          setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 10);
        }
        tickingRef.current = false;
      });
      tickingRef.current = true;
    }
  };

  const scroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = direction === "left" ? -260 : 260;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  return (
    <section 
      className="aura-shop-by-category"
      style={{
        padding: "16px 4% 12px",
        background: "#fcf9f4",
        borderTop: "1px solid #ebdccb",
        borderBottom: "1px solid #ebdccb",
        position: "relative"
      }}
      aria-label="Shop by Category"
    >
      <div style={{ maxWidth: "1320px", margin: "0 auto", position: "relative" }}>
        
        {/* Section Header */}
        <div style={{ 
          display: "flex", 
          alignItems: "flex-end", 
          justifyContent: "space-between",
          marginBottom: "12px" 
        }}>
          <div>
            <span style={{ 
              display: "block", 
              fontSize: "9.5px", 
              fontWeight: 700, 
              letterSpacing: "1.5px", 
              color: "#a54d2b", 
              textTransform: "uppercase",
              marginBottom: "2px" 
            }}>
              COLLECTIONS
            </span>
            <h2 style={{ 
              fontFamily: "'Cormorant Garamond', Georgia, serif", 
              fontSize: "21px", 
              fontWeight: 600, 
              color: "#2b170d", 
              margin: 0,
              lineHeight: 1.15
            }}>
              Shop by Category
            </h2>
            <p style={{ 
              color: "#806f62", 
              fontSize: "11.5px", 
              margin: "2px 0 0 0",
              letterSpacing: "0.2px"
            }}>
              Explore our spiritual essentials
            </p>
          </div>

          {/* Desktop Navigation Arrows (hidden on small mobile) */}
          <div className="cat-carousel-controls" style={{ display: "flex", gap: "8px" }}>
            <button
              onClick={() => scroll("left")}
              disabled={!canScrollLeft}
              aria-label="Previous categories"
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "1px solid #e0d2c3",
                background: canScrollLeft ? "#fffdf9" : "#f5efe6",
                color: canScrollLeft ? "#4a3828" : "#b8a99b",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: canScrollLeft ? "pointer" : "default",
                transition: "all 0.2s ease",
                opacity: canScrollLeft ? 1 : 0.4
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => scroll("right")}
              disabled={!canScrollRight}
              aria-label="Next categories"
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "1px solid #e0d2c3",
                background: canScrollRight ? "#fffdf9" : "#f5efe6",
                color: canScrollRight ? "#4a3828" : "#b8a99b",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: canScrollRight ? "pointer" : "default",
                transition: "all 0.2s ease",
                opacity: canScrollRight ? 1 : 0.4
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Categories Carousel */}
        <div
          ref={scrollRef}
          onScroll={checkScrollButtons}
          className="aura-cat-carousel"
          style={{
            display: "flex",
            gap: "12px",
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            WebkitOverflowScrolling: "touch",
            padding: "4px 2px 10px 2px",
            msOverflowStyle: "none",
            scrollbarWidth: "none"
          }}
        >
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={cat.link}
              className="aura-cat-card group"
              id={`cat-card-${cat.id}`}
              style={{
                flex: "0 0 calc(42% - 8px)",
                minWidth: "135px",
                maxWidth: "200px",
                scrollSnapAlign: "start",
                background: "#fffdf9",
                border: "1px solid #ebdccb",
                borderRadius: "12px",
                overflow: "hidden",
                textDecoration: "none",
                boxShadow: "0 2px 8px rgba(43, 23, 13, 0.04)",
                transition: "transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease",
                display: "flex",
                flexDirection: "column"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-3px)";
                e.currentTarget.style.borderColor = "#c89b3c";
                e.currentTarget.style.boxShadow = "0 6px 16px rgba(43, 23, 13, 0.08)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.borderColor = "#ebdccb";
                e.currentTarget.style.boxShadow = "0 2px 8px rgba(43, 23, 13, 0.04)";
              }}
            >
              {/* Product Image Box */}
              <div 
                style={{ 
                  width: "100%", 
                  aspectRatio: "1 / 1", 
                  overflow: "hidden",
                  background: "#f4eee6",
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}
              >
                <OptimizedImage
                  src={cat.image}
                  alt={cat.name}
                  width={360}
                  quality={80}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    display: "block",
                    padding: "6px",
                    boxSizing: "border-box",
                    transition: "transform 0.35s ease"
                  }}
                />
              </div>

              {/* Card Bottom Text */}
              <div style={{ 
                padding: "8px 6px 9px", 
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                gap: "2px"
              }}>
                <span style={{ 
                  fontSize: "12px", 
                  fontWeight: 600, 
                  color: "#2b170d",
                  lineHeight: 1.2,
                  letterSpacing: "0.1px"
                }}>
                  {cat.name}
                </span>
                <span style={{ 
                  fontSize: "10px", 
                  color: "#806f62",
                  lineHeight: 1.15,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis"
                }}>
                  {cat.desc}
                </span>
              </div>
            </Link>
          ))}
        </div>

      </div>

      <style>{`
        .aura-cat-carousel::-webkit-scrollbar {
          display: none;
        }
        @media (min-width: 640px) {
          .aura-cat-card {
            flex: 0 0 calc(28% - 10px) !important;
            max-width: 190px !important;
          }
        }
        @media (min-width: 1024px) {
          .aura-cat-card {
            flex: 1 1 0 !important;
            min-width: 0 !important;
            max-width: none !important;
          }
          .cat-carousel-controls {
            display: none !important;
          }
        }
      `}</style>
    </section>
  );
}
