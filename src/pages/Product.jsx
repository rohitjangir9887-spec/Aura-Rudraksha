import { getProductPrimaryImage, getProductGalleryImages, getOptimizedImageUrl } from "../lib/imageUtils";
import { getProductRoute, getProductRouteId, areProductAndTargetCompatible, isProductSlugHealthy, cleanProductDisplayName, getNormalizedProductCategory } from "../lib/routes";
import { safePrice } from "../lib/productHelper";
import React, { useState, useEffect, useRef } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  Star, Share2, AlertCircle, ChevronRight, ChevronLeft, Sparkles, ArrowRight, Loader2,
  MessageCircle, Copy, Check, ShieldCheck
} from "lucide-react";
import { Shell } from "../components/Shell";
import { useCart } from "../hooks/useCart";
import { useWishlist } from "../hooks/useWishlist";
import { emitToast } from "../context/ToastContext";
import { money, pct } from "../data";
import { db, onStoreUpdate, isPublicProduct } from "../lib/db";
import { authClient } from "../lib/authClient";
import { ProductCard } from "../components/ProductCard";
import { ProductReviews } from "../components/ProductReviews";
import { useSeo } from "../hooks/useSeo";
import { addRecentlyViewedProduct } from "../lib/recentlyViewed";
import { trackMetaViewContent, trackMetaAddToCart } from "../lib/metaPixel";

// Dedicated Modular PDP Components
import { ProductGallery } from "../components/product/ProductGallery";
import { ProductTrustBadges } from "../components/product/ProductTrustBadges";
import { ProductPricing } from "../components/product/ProductPricing";
import { ProductOfferCard } from "../components/product/ProductOfferCard";
import { ProductVariantSelector } from "../components/product/ProductVariantSelector";
import { ProductDeliveryChecker } from "../components/product/ProductDeliveryChecker";
import { ProductPurchaseActions } from "../components/product/ProductPurchaseActions";
import { ProductInfoTabs } from "../components/product/ProductInfoTabs";
import { FrequentlyBoughtTogether } from "../components/product/FrequentlyBoughtTogether";

import "../components/product/ProductPage.css";
import "../components/RichTextEditor.css";

function formatCleanSpiritualSummary(product) {
  const rawHighlight = String(product?.highlight || "").trim();
  const rawDesc = String(product?.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const isTruncated = /(?:\.{2,}|…)$/.test(rawHighlight);

  if (rawHighlight && !isTruncated) {
    return rawHighlight;
  }

  if (rawDesc) {
    const firstSentenceMatch = rawDesc.match(/^(.{30,220}?[.।!?])(?:\s|$)/);
    if (firstSentenceMatch && firstSentenceMatch[1]) {
      return firstSentenceMatch[1].trim();
    }
    if (rawDesc.length <= 220) {
      return rawDesc;
    }
    const wordSafe = rawDesc.slice(0, 200).replace(/\s+\S*$/, "").replace(/[,;:\-–—]+$/, "");
    if (wordSafe.length >= 25) {
      return `${wordSafe}.`;
    }
  }

  if (rawHighlight) {
    const cleaned = rawHighlight
      .replace(/(?:\.{2,}|…)+$/, "")
      .replace(/\s+\S{1,4}$/, "")
      .replace(/[,;:\-–—]+$/, "")
      .trim();
    return cleaned ? `${cleaned}.` : "";
  }

  return "";
}

export function Product() {
  const { id } = useParams();
  return <ProductDetail key={id} id={id} />;
}

function ProductDetail({ id }) {
  const navigate = useNavigate();
  const { add, addBatch, buyNow, totals } = useCart();
  const shipThreshold = totals?.freeShippingThreshold ?? (db.getSettings()?.freeShippingThreshold ?? 0);
  const { isWishlisted, toggleWishlist } = useWishlist();

  const location = useLocation();
  const routeStateProduct = location.state?.product;

  // Core product state - check location state and immediate synchronous cache to render instantly without lag
  const initialProduct = React.useMemo(() => {
    if (routeStateProduct && areProductAndTargetCompatible(routeStateProduct, id)) {
      const targetClean = String(id || "").toLowerCase().replace(/^(product-card-|product-)/, "");
      const rId = String(routeStateProduct.id || "").toLowerCase();
      const rMongoId = String(routeStateProduct._id || "").toLowerCase();
      const rSlug = isProductSlugHealthy(routeStateProduct) ? String(routeStateProduct.slug || "").toLowerCase() : "";
      const match = 
        rId === String(id).toLowerCase() || rId === targetClean ||
        rMongoId === String(id).toLowerCase() || rMongoId === targetClean ||
        (rSlug && (rSlug === String(id).toLowerCase() || rSlug === targetClean));
      if (match) return routeStateProduct;
    }
    return db.getProduct(id);
  }, [id, routeStateProduct]);

  const [product, setProduct] = useState(initialProduct);
  const [allProducts, setAllProducts] = useState(() => db.getProducts().filter(isPublicProduct));
  const [coupons, setCoupons] = useState(() => db.getCoupons().filter(c => c.status === "Active"));
  const [reviews, setReviews] = useState(() => initialProduct ? db.getReviews(initialProduct.id || initialProduct._id) : []);
  const [loading, setLoading] = useState(!initialProduct);

  // User purchase selections
  const [qty, setQty] = useState(1);
  const [selectedOrigin, setSelectedOrigin] = useState("Nepal"); // Default Nepali as requested
  const [selectedVariant, setSelectedVariant] = useState(() => {
    if (initialProduct?.variants && initialProduct.variants.length > 0) {
      const firstV = initialProduct.variants[0];
      return typeof firstV === "string" ? firstV : (firstV.name || firstV.label || "");
    }
    return "";
  });
  const [selectedSize, setSelectedSize] = useState(() => {
    if (initialProduct?.sizes && Array.isArray(initialProduct.sizes) && initialProduct.sizes.length > 0) {
      const defaultS = initialProduct.sizes.find(s => typeof s === "object" && s.isDefault);
      if (defaultS) return defaultS.size || defaultS.name || defaultS.label || "";
      const firstS = initialProduct.sizes[0];
      return typeof firstS === "string" ? firstS : (firstS?.size || firstS?.name || firstS?.label || "");
    }
    return initialProduct?.size || "Standard";
  });
  const [added, setAdded] = useState(false);

  // Keep selectedSize aligned if product loaded has specific custom sizes
  useEffect(() => {
    if (product?.sizes && Array.isArray(product.sizes) && product.sizes.length > 0) {
      const defaultS = product.sizes.find(s => typeof s === "object" && s.isDefault);
      const validNames = product.sizes.map(s => typeof s === "string" ? s : (s?.size || s?.name || s?.label || ""));
      if (defaultS && !selectedSize) {
        setSelectedSize(defaultS.size || defaultS.name || defaultS.label || validNames[0]);
      } else if (validNames.length > 0 && !validNames.includes(selectedSize)) {
        const fallbackName = (defaultS && (defaultS.size || defaultS.name || defaultS.label)) || validNames[0];
        setSelectedSize(fallbackName);
      }
    }
  }, [product?.sizes, selectedSize]);

  // Share dropdown state
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const shareMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShareOpen(false);
      }
    };
    if (shareOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [shareOpen]);

  // Load and subscribe to database updates
  const loadData = async (silent = true, targetRouteId = id) => {
    const syncMatch = initialProduct || db.getProduct(targetRouteId);
    const isSilent = silent && Boolean(syncMatch);
    if (!isSilent) setLoading(true);

    try {
      let found = await db.getProductAsync(targetRouteId);
      if (!found) {
        // Fallback: Refresh full product catalog in cache and re-query
        await db.fetchProducts(true);
        found = db.getProduct(targetRouteId);
      }

      const isDraft = found && (
        found.status === 'Draft' || 
        found.status === 'draft' || 
        found.status === 'Inactive' || 
        found.status === 'inactive' || 
        found.status === 'Archived'
      );
      const isAdmin = authClient.isAdmin && authClient.isAdmin();
      const validProduct = (isDraft && !isAdmin) ? null : found;

      if (validProduct) {
        setProduct(validProduct);
        setReviews(db.getReviews(validProduct.id || validProduct._id));
        if (validProduct.variants && validProduct.variants.length > 0) {
          const firstV = validProduct.variants[0];
          setSelectedVariant(typeof firstV === "string" ? firstV : (firstV.name || firstV.label || ""));
        }
      } else {
        setProduct(null);
      }

      setLoading(false);

      // Load related products & active coupons; ensure live Admin catalog syncs on direct visits
      if (!db.isBackendSynced()) {
        db.fetchProducts().catch(() => {});
      }
      const prods = db.getProducts().filter(isPublicProduct);
      setAllProducts(prods);
      setCoupons(db.getCoupons().filter(c => c.status === "Active"));
    } catch (err) {
      console.error("[Product Page] Failed to load product:", err);
      setLoading(false);
    }
  };

  // Immediate load & state synchronization on product ID change
  useEffect(() => {
    // Reset and synchronously populate product from cache if available (0ms response)
    const syncProduct = initialProduct || db.getProduct(id);
    if (syncProduct) {
      setProduct(syncProduct);
      setReviews(db.getReviews(syncProduct.id || syncProduct._id));
      setLoading(false);
      if (syncProduct.variants && syncProduct.variants.length > 0) {
        const firstV = syncProduct.variants[0];
        setSelectedVariant(typeof firstV === "string" ? firstV : (firstV.name || firstV.label || ""));
      } else {
        setSelectedVariant("");
      }
    } else {
      setProduct(null);
      setReviews([]);
      setLoading(true);
    }

    if (window.location.hash !== "#write-review") {
      window.scrollTo(0, 0);
    } else {
      setTimeout(() => {
        const el = document.getElementById("reviews-section");
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 300);
    }

    // Defer non-critical internal analytics so product render and Meta Pixel fire with zero network contention
    const analyticsTimer = setTimeout(() => {
      const currentProd = db.getProduct(id);
      const currentPath = typeof window !== "undefined" ? window.location.pathname : `/product/${id}`;
      db.logVisit({ path: currentPath, title: currentProd?.name || "" });
      db.logProductView({
        path: currentPath,
        productId: String(currentProd?.id || currentProd?._id || id || ""),
        productName: currentProd?.name || ""
      });
    }, 1200);
    
    // Reset origin to default Nepal on new product
    setSelectedOrigin("Nepal");

    // Load fresh data silently if we already have the product in cache
    loadData(Boolean(syncProduct), id);

    const unsub = onStoreUpdate((eventOrType, maybePayload) => {
      const type = typeof eventOrType === "string"
        ? eventOrType
        : (eventOrType?.detail?.action || eventOrType?.type || "");
      const payload = maybePayload !== undefined
        ? maybePayload
        : (eventOrType?.detail?.data ?? eventOrType?.payload);

      if (type === "product:saved" || type === "product:updated" || type === "products:synced" || type === "product:synced") {
        const updatedInMem = db.getProduct(id);
        const targetId = String(id || "").toLowerCase();
        const matchesTarget =
          type === "products:synced" ||
          !payload ||
          String(payload.id || "").toLowerCase() === targetId ||
          String(payload._id || "").toLowerCase() === targetId ||
          (isProductSlugHealthy(payload) && String(payload.slug || "").toLowerCase() === targetId) ||
          (updatedInMem && (
            String(updatedInMem.id || "").toLowerCase() === String(payload.id || "").toLowerCase() ||
            (payload._id && String(updatedInMem._id || "").toLowerCase() === String(payload._id).toLowerCase())
          ));

        if (matchesTarget) {
          if (updatedInMem) {
            setProduct(updatedInMem);
            setReviews(db.getReviews(updatedInMem.id || updatedInMem._id));
          }
          setAllProducts(db.getProducts().filter(isPublicProduct));
        }
      } else if (type === "reviews:synced" || type.startsWith("review:")) {
        const currentProd = db.getProduct(id);
        if (currentProd) {
          setReviews(db.getReviews(currentProd.id || currentProd._id));
        }
      }
    });

    return () => {
      clearTimeout(analyticsTimer);
      unsub();
    };
  }, [id]);

  useEffect(() => {
    if (product?.id || product?._id) {
      addRecentlyViewedProduct(product.id || product._id || product.slug);
      trackMetaViewContent(product);
    }
  }, [product?.id, product?._id, product?.slug]);

  const rawP = product;

  // Dynamic Product derivation based on active Origin or Variant selection
  const isIndonesianActive = selectedOrigin === "Indonesia" && rawP && (!!rawP.hasIndonesianVariant || Number(rawP.indonesianPrice) > 0);
  
  // Find currently selected variant object if present
  const activeVariantObj = React.useMemo(() => {
    if (!rawP?.variants || !Array.isArray(rawP.variants) || rawP.variants.length === 0) return null;
    return rawP.variants.find(v => {
      const vName = typeof v === "string" ? v : (v.name || v.label || "");
      return vName === selectedVariant;
    }) || null;
  }, [rawP?.variants, selectedVariant]);

  // Find currently selected size object if present
  const activeSizeObj = React.useMemo(() => {
    if (!rawP?.sizes || !Array.isArray(rawP.sizes) || rawP.sizes.length === 0) return null;
    return rawP.sizes.find(s => {
      const sName = typeof s === "string" ? s : (s?.size || s?.name || s?.label || "");
      return sName === selectedSize;
    }) || null;
  }, [rawP?.sizes, selectedSize]);

  const p = React.useMemo(() => {
    if (!rawP) return null;
    
    if (isIndonesianActive) {
      const indoImages = (Array.isArray(rawP.indonesianImages) && rawP.indonesianImages.length > 0)
        ? rawP.indonesianImages
        : (rawP.indonesianImg ? [rawP.indonesianImg] : rawP.images);

      return {
        ...rawP,
        name: rawP.indonesianTitle || `${rawP.name} (Indonesian / Java Origin)`,
        price: Number(rawP.indonesianPrice) || rawP.price,
        mrp: Number(rawP.indonesianMrp) || Number(rawP.indonesianPrice) || rawP.mrp,
        stock: rawP.indonesianStock !== undefined ? Number(rawP.indonesianStock) : rawP.stock,
        images: indoImages,
        img: rawP.indonesianImg || (indoImages && indoImages[0]) || rawP.img,
        origin: "Java / Indonesia",
        highlight: rawP.indonesianHighlight || rawP.highlight || "Authentic Java Rudraksha bead consecrated according to Vedic traditions.",
        size: rawP.indonesianSize || "Small Java Bead (10–14 mm)"
      };
    }

    // When a custom variant with specific price is selected
    if (activeVariantObj && typeof activeVariantObj === "object") {
      const vPrice = Number(activeVariantObj.price);
      const vMrp = Number(activeVariantObj.mrp);
      const vStock = activeVariantObj.stock !== undefined && activeVariantObj.stock !== "" ? Number(activeVariantObj.stock) : undefined;
      return {
        ...rawP,
        price: (vPrice && vPrice > 0) ? vPrice : rawP.price,
        mrp: (vMrp && vMrp > 0) ? vMrp : ((vPrice && vPrice > 0 && (!rawP.mrp || rawP.mrp < vPrice)) ? vPrice : rawP.mrp),
        ...(vStock !== undefined && !isNaN(vStock) ? { stock: vStock } : {})
      };
    }

    // When a custom size with specific price is selected
    if (activeSizeObj && typeof activeSizeObj === "object" && Number(activeSizeObj.price) > 0) {
      const sPrice = Number(activeSizeObj.price);
      const sMrp = Number(activeSizeObj.mrp);
      const sStock = activeSizeObj.stock !== undefined && activeSizeObj.stock !== "" ? Number(activeSizeObj.stock) : undefined;
      return {
        ...rawP,
        price: sPrice,
        mrp: (sMrp && sMrp > 0) ? sMrp : ((sPrice > 0 && (!rawP.mrp || rawP.mrp < sPrice)) ? sPrice : rawP.mrp),
        size: activeSizeObj.size || activeSizeObj.name || activeSizeObj.label || selectedSize,
        ...(sStock !== undefined && !isNaN(sStock) ? { stock: sStock } : {})
      };
    }

    return rawP;
  }, [rawP, isIndonesianActive, activeVariantObj, activeSizeObj, selectedSize]);

  // Rating & review summary from real approved devotee reviews in MongoDB
  const realReviewsForRating = reviews.filter(r => {
    if (!r) return false;
    const status = (r.status || "Approved").toLowerCase();
    return status === "approved" || status === "published";
  });
  const reviewsCount = realReviewsForRating.length;
  const totalRatingSum = realReviewsForRating.reduce((sum, r) => sum + (Number(r.rating) || 5), 0);
  const averageRating = realReviewsForRating.length > 0 
    ? (totalRatingSum / realReviewsForRating.length).toFixed(1) 
    : (p?.rating ? Number(p.rating).toFixed(1) : "5.0");

  const stockLimit = p?.stock !== undefined ? Number(p.stock) : (p?.status === "Out of Stock" ? 0 : 50);
  const isOutOfStock = stockLimit <= 0 || p?.status === "Out of Stock";
  const isFav = p ? isWishlisted(rawP?.id || rawP?._id || p.id || p._id) : false;

  // Dynamic SEO & OpenGraph Meta Tag Synchronization for Social Sharing Previews
  const rawPrimaryImg = p?.img || (Array.isArray(p?.images) && p?.images[0]) || "https://i.ibb.co/Q3C3gZTd/file-00000000fb188211907f8ce113ccb17a.png";
  const primaryImg = typeof rawPrimaryImg === "string" ? rawPrimaryImg : String(rawPrimaryImg?.url || "https://i.ibb.co/Q3C3gZTd/file-00000000fb188211907f8ce113ccb17a.png");
  const siteOrigin = (typeof window !== "undefined" && window.location.origin) ? window.location.origin : "https://aurarudraksha.bond";
  const ogImgUrl = primaryImg.startsWith("http") 
    ? primaryImg 
    : `${siteOrigin}${primaryImg.startsWith("/") ? "" : "/"}${primaryImg}`;
  const resolvedRouteId = p ? (getProductRouteId(rawP || p) || id) : id;
  const canonicalUrl = p ? `https://aurarudraksha.bond/product/${resolvedRouteId}` : undefined;

  const productSchemas = React.useMemo(() => {
    if (!p) return [];
    const schemas = [
      {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": String(p.name || "Aura Rudraksha"),
        "image": ogImgUrl,
        "description": String(p.highlight || p.description || "").replace(/<[^>]*>/g, " ").slice(0, 300),
        "sku": String(p.id || id || ""),
        "brand": {
          "@type": "Brand",
          "name": "Aura Rudraksha"
        },
        "offers": {
          "@type": "Offer",
          "url": canonicalUrl,
          "priceCurrency": "INR",
          "price": Number(p.price) || 0,
          "availability": isOutOfStock ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
          "itemCondition": "https://schema.org/NewCondition",
          "seller": {
            "@type": "Organization",
            "name": "Aura Rudraksha"
          }
        }
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://aurarudraksha.bond/" },
          { "@type": "ListItem", "position": 2, "name": p.category || "Rudraksha", "item": `https://aurarudraksha.bond/rudraksha` },
          { "@type": "ListItem", "position": 3, "name": p.name, "item": canonicalUrl }
        ]
      }
    ];

    if (realReviewsForRating.length > 0 && schemas.length > 0 && schemas[0]) {
      schemas[0].aggregateRating = {
        "@type": "AggregateRating",
        "ratingValue": averageRating,
        "reviewCount": realReviewsForRating.length
      };
    }

    return schemas;
  }, [p, canonicalUrl, ogImgUrl, isOutOfStock, realReviewsForRating, averageRating]);

  useSeo({
    title: p ? (p.metaTitle || `${p.name} — Authentic Lab Certified | Aura Rudraksha`) : "Aura Rudraksha",
    description: p ? (p.metaDescription || (p.highlight || p.description || "").slice(0, 160)) : undefined,
    canonical: canonicalUrl,
    ogImage: ogImgUrl,
    ogType: "product",
    schemas: productSchemas
  });

  // Cart & Buy Handlers
  const handleAddToCart = () => {
    if (!p || isOutOfStock) return;
    const cartItemId = isIndonesianActive ? `${rawP.id}-indo` : rawP.id;
    const finalVariantStr = isIndonesianActive
      ? `Indonesian Origin (${p.size || '10-14mm'})`
      : ([selectedVariant, selectedSize].filter(Boolean).join(" • ") || "Authentic Consecrated");

    add({
      id: cartItemId,
      productId: rawP.id,
      name: p.name,
      price: p.price,
      mrp: p.mrp,
      img: p.img,
      variant: finalVariantStr,
      isIndonesian: isIndonesianActive
    }, qty);
    setAdded(true);
    emitToast(`${p.name} added to your cart ❤️`, "success");
    setTimeout(() => setAdded(false), 2000);
  };

  const handleBuyNow = () => {
    if (!p || isOutOfStock) return;
    const cartItemId = isIndonesianActive ? `${rawP.id}-indo` : rawP.id;
    const finalVariantStr = isIndonesianActive
      ? `Indonesian Origin (${p.size || '10-14mm'})`
      : ([selectedVariant, selectedSize].filter(Boolean).join(" • ") || "Authentic Consecrated");

    if (buyNow) {
      buyNow({
        id: cartItemId,
        productId: rawP.id,
        name: p.name,
        price: p.price,
        mrp: p.mrp,
        img: p.img,
        variant: finalVariantStr,
        isIndonesian: isIndonesianActive
      }, qty);
    } else {
      trackMetaAddToCart(p, qty);
      try {
        sessionStorage.setItem("aura_buy_now_intent", JSON.stringify([{ id: String(cartItemId), qty }]));
      } catch (_) {}
    }
    emitToast(`Proceeding to checkout with ${p.name}`, "info");
    navigate('/checkout');
  };

  const getProductShareUrl = () => {
    const stableId = rawP?.id || rawP?._id || resolvedRouteId;
    return new URL(`/product/${encodeURIComponent(stableId)}`, "https://aurarudraksha.bond").href;
  };

  const handleWhatsAppOrder = () => {
    if (!p || isOutOfStock) return;
    const settings = db.getSettings();
    const supportPhone = settings.supportPhone || "+91 9672996531";
    const waCleanPhone = supportPhone.replace(/[^0-9]/g, "");
    const price = Number(p.price) || 0;
    const productUrl = getProductShareUrl();
    const message = `Namaste Aura Rudraksha,\n\nI would like to order:\n\n*Product:* ${p.name}\n*Variant:* ${selectedVariant || selectedSize}\n*Quantity:* ${qty}\n*Total Price:* ${money(price * qty)}\n*Link:* ${productUrl}\n\nPlease confirm availability and dispatch details.\n\nDhanyawad!`;
    const waUrl = `https://wa.me/${waCleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

  const handleCopyLink = async () => {
    if (!p) return;
    const shareUrl = getProductShareUrl();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      emitToast("Product link copied! Live image preview ready for WhatsApp ❤️", "success");
      setTimeout(() => setCopiedLink(false), 2500);
      setShareOpen(false);
    } catch (_) {
      emitToast("Link copied", "info");
    }
  };

  const handleShareWhatsApp = () => {
    if (!p) return;
    const shareUrl = getProductShareUrl();
    const priceStr = p.price ? `₹${Number(p.price).toLocaleString("en-IN")}` : "";
    const text = `🌸 *${p.name}* ${priceStr ? `(${priceStr})` : ""}\n100% Authentic Lab Certified Rudraksha from Aura Rudraksha.\n\n👇 *View Consecrated Product & Certificate:* \n${shareUrl}`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    setShareOpen(false);
  };

  const handleNativeShare = async () => {
    if (!p) return;
    const shareUrl = getProductShareUrl();
    const priceStr = p.price ? ` (₹${Number(p.price).toLocaleString("en-IN")})` : "";
    const shareTitle = `${p.name}${priceStr} | Aura Rudraksha`;
    const shareText = `Explore authentic lab-certified ${p.name} at Aura Rudraksha.\n${shareUrl}`;

    // 1. Attempt Native Web Share API with High-Resolution Image File Attachment
    const primaryImgUrl = p.img || (Array.isArray(p.images) && p.images[0]) || "";
    if (primaryImgUrl && typeof fetch === "function" && typeof navigator !== "undefined" && navigator.canShare) {
      try {
        const fullImgUrl = primaryImgUrl.startsWith("http")
          ? getOptimizedImageUrl(primaryImgUrl, { width: 1600, quality: 95 })
          : `${window.location.origin}${primaryImgUrl.startsWith("/") ? "" : "/"}${primaryImgUrl}`;

        const res = await fetch(fullImgUrl, { mode: "cors" });
        if (res.ok) {
          const blob = await res.blob();
          const mimeType = blob.type || "image/jpeg";
          const ext = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : "jpg";
          const sanitizedName = (p.name || "aura-rudraksha").replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
          const imageFile = new File([blob], `${sanitizedName}-certified.${ext}`, { type: mimeType });

          const sharePayload = {
            title: shareTitle,
            text: `🌸 *${p.name}*${priceStr}\n100% Authentic Lab Certified Rudraksha from Aura Rudraksha.\n\n👇 *View Product & Certificate:*\n${shareUrl}`,
            url: shareUrl,
            files: [imageFile]
          };

          if (navigator.canShare(sharePayload)) {
            await navigator.share(sharePayload);
            setShareOpen(false);
            return;
          }
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        // Downfall to standard text/URL Web Share API
      }
    }

    // 2. Standard Native Web Share API (Link & Text Preview)
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: `Explore authentic 100% lab-certified ${p.name} at Aura Rudraksha.\n\n${shareUrl}`,
          url: shareUrl,
        });
        setShareOpen(false);
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    // 3. Desktop/Unsupported Browser Fallback (Copy Link)
    await handleCopyLink();
  };

  const handleShareProduct = () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      handleNativeShare();
    } else {
      setShareOpen(prev => !prev);
    }
  };

  const handleAddBundle = (items) => {
    if (!Array.isArray(items) || items.length === 0) return;
    if (typeof addBatch === "function") {
      addBatch(items);
    } else {
      add(items);
    }
  };

  const scrollToReviews = () => {
    const el = document.getElementById("reviews-section");
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Loading state with clean skeleton
  if (loading) {
    return (
      <Shell>
        <div className="aura-pdp-container" style={{ padding: "60px 16px", textAlign: "center" }}>
          <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: "14px" }}>
            <Loader2 size={32} className="animate-spin" color="#c88a3d" />
            <p style={{ color: "#4a2715", fontWeight: "600", fontSize: "15px" }}>
              Loading Sacred Bead Details...
            </p>
          </div>
        </div>
      </Shell>
    );
  }

  // Not Found State
  if ((!product || !p) && !loading) {
    return (
      <Shell>
        <main className="aura-pdp-container" style={{ textAlign: "center", padding: "80px 16px" }}>
          <AlertCircle size={48} color="#8c2b10" style={{ margin: "0 auto 16px" }} />
          <h2 style={{ fontFamily: "Playfair Display, serif", fontSize: "30px", color: "#2a160d" }}>
            Sacred Product Not Found
          </h2>
          <p style={{ color: "#6b5e55", marginBottom: "24px", maxWidth: "420px", margin: "0 auto 24px auto" }}>
            The sacred item you are looking for may have been consecrated, reserved, or updated in our catalog.
          </p>
          <Link to="/shop" className="aura-btn-buy-now" style={{ display: "inline-flex", textDecoration: "none" }}>
            Explore Sacred Catalog <ArrowRight size={16} />
          </Link>
        </main>
      </Shell>
    );
  }

  const suggestedProducts = p ? allProducts.filter(x => String(x.id || x._id) !== String(p.id || p._id)).slice(0, 4) : [];

  const handleBack = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (typeof window !== "undefined") {
      window.__auraLastBackNavTime = Date.now();
      window.__auraLastRouteChangeTime = Date.now();
    }

    const fromPath = location.state?.from;
    if (fromPath && typeof fromPath === "string" && !fromPath.startsWith("/product/")) {
      navigate(fromPath);
      return;
    }

    if (window.history && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/shop");
    }
  };

  return (
    <Shell>
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="aura-pdp-container"
      >
        {/* 1. Breadcrumb Navigation Bar with Back Button */}
        <div className="aura-pdp-breadcrumb-bar">
          <div className="aura-breadcrumb-inner">
            <div className="aura-breadcrumb-left">
              <button
                type="button"
                onClick={handleBack}
                className="aura-pdp-back-btn"
                aria-label="Go back"
              >
                <ChevronLeft size={14} />
                <span>Back</span>
              </button>

              <nav className="aura-breadcrumb-links" aria-label="Breadcrumb">
                <Link to="/">Home</Link>
                <span className="aura-bc-sep">/</span>
                <Link to="/shop">Shop</Link>
                {getNormalizedProductCategory(p) && (
                  <span className="aura-bc-cat" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                    <span className="aura-bc-sep">/</span>
                    <Link to={`/shop?category=${encodeURIComponent(getNormalizedProductCategory(p))}`}>
                      {getNormalizedProductCategory(p)}
                    </Link>
                  </span>
                )}
                <span className="aura-bc-sep">/</span>
                <span className="aura-bc-current">{cleanProductDisplayName(p.name)}</span>
              </nav>
            </div>

            <div className="aura-pdp-share-wrap" ref={shareMenuRef}>
              <button
                type="button"
                className="aura-pdp-share-wa-pill"
                onClick={handleShareWhatsApp}
                aria-label="Share product on WhatsApp"
                title="Share on WhatsApp with Live Image Preview"
              >
                <MessageCircle size={13} />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                className="aura-pdp-share-btn"
                onClick={handleShareProduct}
                aria-label="Share product"
                aria-expanded={shareOpen}
              >
                <Share2 size={13} />
                <span>Share</span>
              </button>

              {shareOpen && (
                <div className="aura-pdp-share-dropdown" role="menu">
                  <button
                    type="button"
                    className="aura-pdp-share-menu-item wa"
                    onClick={handleShareWhatsApp}
                  >
                    <MessageCircle size={15} style={{ color: "#25d366" }} />
                    <span>Share on WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    className="aura-pdp-share-menu-item"
                    onClick={handleCopyLink}
                  >
                    {copiedLink ? <Check size={15} style={{ color: "#16a34a" }} /> : <Copy size={15} />}
                    <span>{copiedLink ? "Link Copied!" : "Copy Product Link"}</span>
                  </button>

                  {navigator?.share && (
                    <button
                      type="button"
                      className="aura-pdp-share-menu-item"
                      onClick={handleNativeShare}
                    >
                      <Share2 size={15} />
                      <span>More Apps (Native)</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. Main Product 2-Column Section */}
        <div className="aura-pdp-main-section">
          <div className="aura-pdp-grid">
            {/* LEFT COLUMN: Gallery */}
            <div className="aura-pdp-gallery-col">
              <ProductGallery
                product={p}
                isWishlisted={isFav}
                onToggleWishlist={toggleWishlist}
              />
            </div>

            {/* RIGHT COLUMN: Product Information & Purchase Controls */}
            <div className="aura-pdp-info-col">
              {/* Category / Sacred Bead Badge */}
              <div className="aura-pdp-category-tag">
                <Sparkles size={12} />
                <span>{getNormalizedProductCategory(p) || "Authentic Rudraksha"}</span>
              </div>

              {/* Product Title */}
              <h1 className="aura-pdp-title">{cleanProductDisplayName(p.name)}</h1>

              {/* Short Spiritual Summary / Highlight */}
              {formatCleanSpiritualSummary(p) && (
                <p className="aura-pdp-spiritual-summary">
                  {formatCleanSpiritualSummary(p)}
                </p>
              )}

              {/* Rating & SKU Bar */}
              <div className="aura-pdp-meta-row">
                <button
                  type="button"
                  className="aura-rating-trigger"
                  onClick={scrollToReviews}
                  title="View devotee reviews"
                >
                  {reviewsCount > 0 ? (
                    <>
                      <div className="aura-stars-row">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={14}
                            fill="#c88a3d"
                            color="#c88a3d"
                          />
                        ))}
                      </div>
                      <span className="aura-rating-score">{averageRating}</span>
                      <span className="aura-rating-count">({reviewsCount} {reviewsCount === 1 ? "Devotee Review" : "Devotee Reviews"})</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} color="#15803d" />
                      <span className="aura-rating-score" style={{ color: "#166534" }}>Lab Certified</span>
                      <span className="aura-rating-count">• Be the first to review</span>
                    </>
                  )}
                </button>

                <span className="aura-pdp-sku">
                  SKU: {p.sku || `AR-${p.id}`}
                </span>
              </div>

              {/* 4 Micro Trust Badges */}
              <ProductTrustBadges product={p} />

              {/* Price, Discount & Stock Block */}
              <ProductPricing product={p} />

              {/* Limited Period Coupon Offer Card */}
              <ProductOfferCard coupons={coupons} activeOffer={p.activeOffer || db.getActiveOffer()} />

              {/* Variant / Size / Dimension & Origin Selector */}
              <ProductVariantSelector
                product={rawP}
                selectedOrigin={selectedOrigin}
                onSelectOrigin={setSelectedOrigin}
                selectedVariant={selectedVariant}
                onSelectVariant={setSelectedVariant}
                selectedSize={selectedSize}
                onSelectSize={setSelectedSize}
              />

              {/* Quantity Selector, CTA Action Buttons & Secure Payment Guarantee */}
              <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
                <ProductPurchaseActions
                  product={p}
                  qty={qty}
                  setQty={setQty}
                  stockLimit={stockLimit}
                  isOutOfStock={isOutOfStock}
                  onAddToCart={handleAddToCart}
                  onBuyNow={handleBuyNow}
                  onWhatsAppOrder={handleWhatsAppOrder}
                  added={added}
                />
              </div>

              {/* Similar Product / Alternative Rudraksha Origin Card (नेपाल vs इंडोनेशियाई दाना) */}
              {rawP && (!!rawP.hasIndonesianVariant || Number(rawP.indonesianPrice) > 0) && (
                <div style={{
                  marginTop: '16px',
                  background: '#fffdfa',
                  border: '1.5px solid #fed7aa',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  boxShadow: '0 2px 8px rgba(140, 43, 16, 0.05)',
                  width: '100%',
                  maxWidth: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#7c2d12', display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                      <Sparkles size={14} style={{ color: '#c2410c', flexShrink: 0 }} />
                      <span>Similar Origin Option (रुद्राक्ष दाना विकल्प):</span>
                    </span>
                    <span style={{ fontSize: '11px', background: '#fef3c7', color: '#92400e', padding: '1px 6px', borderRadius: '4px', fontWeight: '700', flexShrink: 0 }}>
                      {isIndonesianActive ? "Nepal Available" : "Indonesia Available"}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', width: '100%', minWidth: 0 }}>
                    <img
                      src={isIndonesianActive
                        ? (rawP.images?.[0] || rawP.img || "/images/placeholder.svg")
                        : (rawP.indonesianImg || rawP.indonesianImages?.[0] || rawP.img || "/images/placeholder.svg")
                      }
                      alt="Similar Origin Bead"
                      style={{
                        width: '60px',
                        height: '60px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                        border: '1px solid #ebdccb',
                        background: '#f8fafc',
                        flexShrink: 0
                      }}
                    />

                    <div style={{ flex: 1, minWidth: '160px', maxWidth: '100%' }}>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: '#2b170d', wordBreak: 'break-word', lineHeight: 1.3 }}>
                        {isIndonesianActive
                          ? `🇳🇵 ${rawP.name} (Nepal Origin)`
                          : `🇮🇩 ${rawP.indonesianTitle || `${rawP.name} (Indonesian Java)`}`
                        }
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#78685c', margin: '3px 0', wordBreak: 'break-word' }}>
                        {isIndonesianActive
                          ? `Large Nepal Bead (${rawP.size || "18–22 mm"}) • Deep Mukhi Grooves`
                          : `Small Java Bead (${rawP.indonesianSize || "10–14 mm"}) • Budget Friendly`
                        }
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: isIndonesianActive ? '#8c2b10' : '#b45309' }}>
                          ₹{(isIndonesianActive ? Number(rawP.price || 0) : Number(rawP.indonesianPrice || 0)).toLocaleString("en-IN")}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrigin(isIndonesianActive ? "Nepal" : "Indonesia");
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          style={{
                            background: isIndonesianActive ? '#8c2b10' : '#d97706',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {isIndonesianActive ? "Switch to Nepali →" : "Switch to Indonesian →"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Indian Pincode Delivery & Saved Address Checker (Placed under Buy Now) */}
              <ProductDeliveryChecker
                freeShippingThreshold={shipThreshold}
                productShippingFee={p.shippingFee || 0}
              />
            </div>
          </div>

          {/* Product Information Tabs (Desktop Tabs & Mobile Accordions) */}
          <ProductInfoTabs
            product={p}
            reviewsCount={reviewsCount}
            averageRating={averageRating}
          />

          {/* Frequently Bought Together Bundle */}
          <FrequentlyBoughtTogether
            currentProduct={p}
            allProducts={allProducts}
            onAddBundle={handleAddBundle}
          />

          {/* Devotee Customer Reviews Section */}
          <div id="reviews-section" style={{ marginTop: "40px" }}>
            <ProductReviews product={p} />
          </div>

          {/* 9. Suggested Sacred Beads / Complementary Catalog */}
          {suggestedProducts.length > 0 && (
            <div className="aura-related-products-section" style={{ marginTop: "48px" }}>
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "20px",
                borderBottom: "1px solid var(--aura-border-light)",
                paddingBottom: "12px"
              }}>
                <div>
                  <h2 style={{
                    fontFamily: "Playfair Display, Georgia, serif",
                    fontSize: "22px",
                    fontWeight: "700",
                    color: "var(--aura-brown-dark)",
                    margin: 0
                  }}>
                    Explore More Sacred Beads
                  </h2>
                  <span style={{ fontSize: "12.5px", color: "var(--aura-text-muted)" }}>
                    Ethically gathered authentic Himalayan treasures
                  </span>
                </div>
                <Link
                  to="/shop"
                  style={{
                    fontSize: "13px",
                    fontWeight: "700",
                    color: "var(--aura-gold-bright)",
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  View All <ChevronRight size={14} />
                </Link>
              </div>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: "16px"
              }}>
                {suggestedProducts.map(prod => (
                  <ProductCard
                    key={prod.id}
                    p={prod}
                    onAdd={(prodId) => add(prodId, 1)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </Shell>
  );
}
export default Product;
