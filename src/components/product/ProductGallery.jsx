import { getProductPrimaryImage, getProductGalleryImages, getOptimizedImageUrl, markProxyFailed } from "../../lib/imageUtils";
import { OptimizedImage } from "../OptimizedImage";
import { getProductRoute } from "../../lib/routes";
import React, { useState, useEffect, useRef } from "react";
import { 
  ChevronLeft, ChevronRight, Heart, ZoomIn, X, Play, Volume2, Sparkles, Award
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { OfferBadge } from "../OfferBadge";
import { pct } from "../../data";

const GALLERY_SLIDE_VARIANTS = {
  enter: (dir) => ({
    x: dir > 0 ? "100%" : "-100%",
    opacity: 0.25,
    scale: 0.96
  }),
  center: {
    x: "0%",
    opacity: 1,
    scale: 1
  },
  exit: (dir) => ({
    x: dir > 0 ? "-38%" : "38%",
    opacity: 0,
    scale: 0.96
  })
};

const LIGHTBOX_SLIDE_VARIANTS = {
  enter: (dir) => ({
    x: dir > 0 ? 72 : -72,
    opacity: 0,
    scale: 0.96
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1
  },
  exit: (dir) => ({
    x: dir > 0 ? -72 : 72,
    opacity: 0,
    scale: 0.96
  })
};

export function ProductGallery({ product, isWishlisted, onToggleWishlist }) {
  if (!product) return null;

  const imagesSignature = Array.isArray(product.images) ? product.images.join("|") : "";
  // Unique list of valid image URLs - memoized to prevent infinite preload loops and recompute on fresh product hydration
  const images = React.useMemo(() => {
    const valid = getProductGalleryImages(product);
    return valid.length > 0 ? valid : ["/images/placeholder.svg"];
  }, [product?.id, product?._id, product?.img, product?.image, imagesSignature]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [heroFallbackMode, setHeroFallbackMode] = useState("optimized");

  // Desktop hover zoom state
  const [isHoverZooming, setIsHoverZooming] = useState(false);
  const [zoomTransform, setZoomTransform] = useState({ originX: "50%", originY: "50%", scale: 1 });

  // Touch gesture refs for mobile swipe
  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  // Track product ID to only reset index when transitioning to a different product
  const prevProductIdRef = useRef(product?.id || product?._id);
  useEffect(() => {
    const currentId = product?.id || product?._id;
    if (currentId && currentId !== prevProductIdRef.current) {
      prevProductIdRef.current = currentId;
      setActiveIdx(0);
    }
  }, [product?.id, product?._id]);

  // Safe active index bounded to current images array length
  const safeIdx = (activeIdx >= 0 && activeIdx < images.length) ? activeIdx : 0;
  const currentImg = images[safeIdx] || images[0] || "/images/placeholder.svg";
  const optimizedHeroUrl = getOptimizedImageUrl(currentImg, { width: 800, quality: 84 });
  const resolvedHeroSrc =
    heroFallbackMode === "placeholder"
      ? "/images/placeholder.svg"
      : (heroFallbackMode === "raw" || !optimizedHeroUrl || optimizedHeroUrl === currentImg)
      ? currentImg
      : optimizedHeroUrl;
  const activeIndex = safeIdx;
  const discountPct = pct(product);

  useEffect(() => {
    setHeroFallbackMode("optimized");
  }, [currentImg]);

  // Preload all gallery images immediately so switching or scrolling to 5th/6th tiles never shows blank
  useEffect(() => {
    if (!images || images.length <= 1 || typeof Image === "undefined") return;
    images.forEach((src) => {
      if (src && typeof src === "string") {
        const optUrl = getOptimizedImageUrl(src, { width: 800, quality: 84 });
        const img = new Image();
        img.src = optUrl || src;
        if (optUrl && optUrl !== src) {
          const thumb = new Image();
          thumb.src = getOptimizedImageUrl(src, { width: 160, quality: 75 }) || src;
        }
      }
    });
  }, [images]);

  const handlePrev = (e) => {
    if (e) e.stopPropagation();
    if (images.length <= 1) return;
    setSlideDirection(-1);
    setActiveIdx(prev => (prev - 1 + images.length) % images.length);
  };

  const handleNext = (e) => {
    if (e) e.stopPropagation();
    if (images.length <= 1) return;
    setSlideDirection(1);
    setActiveIdx(prev => (prev + 1) % images.length);
  };

  const handleSelectThumbnail = (idx) => {
    if (idx === safeIdx) return;
    setSlideDirection(idx > safeIdx ? 1 : -1);
    setActiveIdx(idx);
  };

  // Touch handlers for mobile swipe
  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    if (e.changedTouches && e.changedTouches[0]) {
      const diffX = touchStartX.current - e.changedTouches[0].clientX;
      const diffY = touchStartY.current - e.changedTouches[0].clientY;
      if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 40) {
        if (diffX > 0) handleNext();
        else handlePrev();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // Hover zoom for desktop
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomTransform({
      originX: `${x}%`,
      originY: `${y}%`,
      scale: 2.2
    });
    setIsHoverZooming(true);
  };

  const handleMouseLeave = () => {
    setZoomTransform({ originX: "50%", originY: "50%", scale: 1 });
    setIsHoverZooming(false);
  };

  // Keyboard navigation for zoom modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isZoomOpen) {
        if (e.key === "Escape") setIsZoomOpen(false);
        if (e.key === "ArrowLeft") handlePrev();
        if (e.key === "ArrowRight") handleNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isZoomOpen, activeIndex, images]);

  const hasVideo = Boolean(product.videoUrl || product.video);

  return (
    <div className="aura-product-gallery-wrapper">
      {/* Badges Bar placed cleanly above image frame so ribbons never cover product seals */}
      {(discountPct > 0 || (product.badge && !product.customOffer)) && (
        <div className="aura-gallery-badges-bar">
          {product.badge && !product.customOffer && (
            <span className="aura-gallery-badge primary">
              <Sparkles size={11} /> {product.badge}
            </span>
          )}
          {discountPct > 0 && (
            <span className="aura-gallery-badge discount">
              {discountPct}% OFF
            </span>
          )}
          <OfferBadge product={product} variant="image" />
        </div>
      )}

      {/* Main Image Frame */}
      <div 
        className="aura-gallery-main-frame"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        id="aura-main-image-frame"
      >

        {/* Wishlist Button */}
        <button
          type="button"
          className={`aura-gallery-wishlist-btn ${isWishlisted ? "active" : ""}`}
          onClick={() => onToggleWishlist(product.id, product.name)}
          aria-label={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
        >
          <Heart 
            size={19} 
            fill={isWishlisted ? "#8c2b10" : "none"} 
            color={isWishlisted ? "#8c2b10" : "#5a3a29"} 
          />
        </button>

        {/* Previous & Next Navigation Arrows */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              className="aura-gallery-arrow prev"
              onClick={handlePrev}
              aria-label="Previous Image"
            >
              <ChevronLeft size={22} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              className="aura-gallery-arrow next"
              onClick={handleNext}
              aria-label="Next Image"
            >
              <ChevronRight size={22} strokeWidth={2.4} />
            </button>
          </>
        )}

        {/* Counter Chip */}
        {images.length > 1 && (
          <div className="aura-gallery-counter">
            {activeIndex + 1} / {images.length}
          </div>
        )}

        {/* Zoom Lightbox Trigger */}
        <button
          type="button"
          className="aura-gallery-zoom-trigger"
          onClick={() => setIsZoomOpen(true)}
          title="Zoom full image"
          aria-label="Zoom image"
        >
          <ZoomIn size={17} />
        </button>

        {/* Video Trigger (if video exists) */}
        {hasVideo && (
          <button
            type="button"
            className="aura-gallery-video-trigger"
            onClick={() => setIsVideoModalOpen(true)}
            title="Watch Sacred Video"
          >
            <Play size={15} fill="currentColor" />
            <span>Watch Bead Video</span>
          </button>
        )}

        {/* Viewport for Desktop Hover Zoom & Animated Photo Sliding */}
        <div 
          className="aura-gallery-viewport"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <AnimatePresence initial={false} custom={slideDirection}>
            <motion.div
              key={`slide-${safeIdx}-${currentImg}`}
              className="aura-gallery-slide-layer"
              custom={slideDirection}
              variants={GALLERY_SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            >
              <img
                src={resolvedHeroSrc}
                alt={`${product.name} - Sacred View ${activeIndex + 1}`}
                className="aura-gallery-hero-img"
                loading="eager"
                decoding="async"
                fetchpriority="high"
                style={{
                  transformOrigin: `${zoomTransform.originX} ${zoomTransform.originY}`,
                  transform: isHoverZooming ? `scale(${zoomTransform.scale})` : "scale(1)",
                  transition: isHoverZooming ? "transform 0.06s ease-out" : "transform 0.25s ease-out"
                }}
                onError={(e) => {
                  if (heroFallbackMode === "optimized" && optimizedHeroUrl !== currentImg && currentImg && !currentImg.includes("placeholder.svg")) {
                    markProxyFailed(currentImg);
                    setHeroFallbackMode("raw");
                  } else if (heroFallbackMode !== "placeholder" && !String(e.target.src || "").includes("placeholder.svg")) {
                    setHeroFallbackMode("placeholder");
                  }
                }}
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Thumbnails Row */}
      {images.length > 1 && (
        <div className="aura-gallery-thumbs-row" role="tablist" aria-label="Product thumbnails">
          {images.map((imgUrl, idx) => {
            const isActive = safeIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`View photo ${idx + 1}`}
                className={`aura-thumb-btn ${isActive ? "active" : ""}`}
                onClick={() => handleSelectThumbnail(idx)}
              >
                <OptimizedImage
                  src={imgUrl}
                  alt={`${product.name} thumbnail ${idx + 1}`}
                  width={160}
                  quality={75}
                  priority={true}
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Zoom Modal */}
      <AnimatePresence>
        {isZoomOpen && (
          <motion.div
            className="aura-lightbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsZoomOpen(false)}
          >
            <div className="aura-lightbox-box" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="aura-lightbox-close-btn"
                onClick={() => setIsZoomOpen(false)}
                aria-label="Close modal"
              >
                <X size={22} />
              </button>

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    className="aura-lightbox-arrow prev"
                    onClick={handlePrev}
                    aria-label="Previous Image"
                  >
                    <ChevronLeft size={28} />
                  </button>
                  <button
                    type="button"
                    className="aura-lightbox-arrow next"
                    onClick={handleNext}
                    aria-label="Next Image"
                  >
                    <ChevronRight size={28} />
                  </button>
                </>
              )}

              <div className="aura-lightbox-stage">
                <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
                  <motion.img
                    key={`lb-${safeIdx}-${currentImg}`}
                    src={currentImg}
                    alt={product.name}
                    className="aura-lightbox-image"
                    decoding="async"
                    custom={slideDirection}
                    variants={LIGHTBOX_SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    onError={(e) => {
                      if (!String(e.target.src || "").includes("placeholder.svg")) {
                        e.target.src = "/images/placeholder.svg";
                      }
                    }}
                  />
                </AnimatePresence>
              </div>

              <div className="aura-lightbox-footer">
                <span className="aura-lb-title">{product.name}</span>
                <span className="aura-lb-step">
                  {activeIndex + 1} of {images.length}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Video Modal */}
      <AnimatePresence>
        {isVideoModalOpen && hasVideo && (
          <motion.div
            className="aura-lightbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsVideoModalOpen(false)}
          >
            <div className="aura-video-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="aura-video-modal-header">
                <h3>Sacred Consecration Video • {product.name}</h3>
                <button
                  type="button"
                  className="aura-lightbox-close-btn"
                  onClick={() => setIsVideoModalOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="aura-video-viewport">
                <iframe
                  src={product.videoUrl || product.video}
                  title="Product Video"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="aura-video-iframe"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
