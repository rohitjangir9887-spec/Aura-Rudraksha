import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { 
  Headphones, PackageSearch, RefreshCcw, 
  Instagram, Facebook, Youtube, Send, ArrowRight,
  ShieldCheck, Beaker, Truck, Phone
} from "lucide-react";
import { db, onStoreUpdate } from "../lib/db";
import { getOptimizedImageUrl, markProxyFailed } from "../lib/imageUtils";
import { motion } from "framer-motion";

export function FooterHelpStrip() {
  return (
    <div className="n-footer-help-strip">
      <Link to="/contact" className="nf-help-item" style={{ textDecoration: 'none', color: 'inherit' }}>
        <Headphones size={22} strokeWidth={1.5} className="nf-icon" />
        <div className="nf-help-text">
          <b>Happy to help</b>
          <span>Chat or email</span>
        </div>
      </Link>
      <Link to="/track-order" className="nf-help-item" style={{ textDecoration: 'none', color: 'inherit' }}>
        <PackageSearch size={22} strokeWidth={1.5} className="nf-icon" />
        <div className="nf-help-text">
          <b>Check order status</b>
          <span>Updates & tracking</span>
        </div>
      </Link>
      <Link to="/return-policy" className="nf-help-item" style={{ textDecoration: 'none', color: 'inherit' }}>
        <RefreshCcw size={22} strokeWidth={1.5} className="nf-icon" />
        <div className="nf-help-text">
          <b>Returns & exchanges</b>
          <span>Quick & hassle-free</span>
        </div>
      </Link>
    </div>
  );
}

export function Footer() {
  const [settings, setSettings] = useState(() => db.getSettings());
  const location = useLocation();

  useEffect(() => {
    setSettings(db.getSettings());
    const unsub = onStoreUpdate(() => {
      setSettings(db.getSettings());
    });
    return () => unsub();
  }, [location.pathname]);

  const supportPhone = settings.supportPhone || "+91 9672996531";
  const supportEmail = settings.supportEmail || "aurarudrakshaofficial@gmail.com";
  const cleanPhone = supportPhone.replace(/[^0-9]/g, "");
  const shippingThreshold = Number(settings.freeShippingThreshold) || 0;

  const instagramUrl = settings.instagramUrl || "https://instagram.com/aurarudraksha";
  const facebookUrl = settings.facebookUrl || "https://facebook.com/aurarudraksha";
  const youtubeUrl = settings.youtubeUrl || "https://youtube.com/@aurarudraksha";
  const whatsappUrl = "https://wa.me/91" + (cleanPhone.startsWith('91') ? cleanPhone.substring(2) : cleanPhone);

  return (
    <footer id="contact" className="n-footer-root">
      <FooterHelpStrip />
      
      <div className="n-footer-main">
        {/* 2. Brand Section */}
        <div className="n-footer-brand">
          <img 
            src={getOptimizedImageUrl("https://i.ibb.co/Q3C3gZTd/file-00000000fb188211907f8ce113ccb17a.png", { width: 360, quality: 85 })} 
            alt="Aura Rudraksha Logo" 
            className="nf-logo"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => { 
              const raw = "https://i.ibb.co/Q3C3gZTd/file-00000000fb188211907f8ce113ccb17a.png";
              markProxyFailed(raw);
              const target = e.currentTarget;
              if (target.src.includes("wsrv.nl")) {
                target.src = raw;
              } else if (!target.src.includes("logo-header-horizontal.png")) { 
                target.src = "/logo-header-horizontal.png"; 
              } 
            }}
          />
          <h3 className="nf-tagline">Sacred. Natural. Powerful.</h3>
          <p className="nf-desc">
            Carefully selected, lab-tested and energised Rudraksha for your spiritual journey. Bringing balance, peace and positivity into your life.
          </p>
          <div className="nf-socials">
            <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={16} strokeWidth={2} /></a>
            <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook"><Facebook size={16} strokeWidth={2} /></a>
            <a href={whatsappUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Send size={16} strokeWidth={2} /></a>
            <a href={youtubeUrl} target="_blank" rel="noreferrer" aria-label="YouTube"><Youtube size={16} strokeWidth={2} /></a>
          </div>
        </div>

        {/* 3. Link Columns */}
        <div className="n-footer-links-grid">
          <div className="nf-links-col">
            <h4>SACRED BEADS</h4>
            <Link to="/rudraksha/1-mukhi">1 Mukhi (Ek Mukhi)</Link>
            <Link to="/rudraksha/5-mukhi">5 Mukhi (Panch Mukhi)</Link>
            <Link to="/rudraksha/7-mukhi">7 Mukhi (Mahalakshmi)</Link>
            <Link to="/rudraksha/gauri-shankar">Gauri Shankar</Link>
            <Link to="/rudraksha/ganesh-rudraksha">Ganesh Rudraksha</Link>
            <Link to="/rudraksha/nepali">Nepali Rudraksha</Link>
            <Link to="/rudraksha">All Sacred Beads</Link>
          </div>
          <div className="nf-links-col">
            <h4>VEDIC GUIDES</h4>
            <Link to="/japa" style={{ color: "#d97706", fontWeight: 700 }}>📿 108 Daily Japa Mala</Link>
            <Link to="/compare" style={{ color: "#d97706", fontWeight: 700 }}>⚖️ Rudraksha Comparison</Link>
            <Link to="/pran-pratishtha" style={{ color: "#d97706", fontWeight: 700 }}>📜 Pran Pratishtha Vidhi</Link>
            <Link to="/how-to-wear-rudraksha">How to Wear Rudraksha</Link>
            <Link to="/rudraksha-benefits">Rudraksha Benefits</Link>
            <Link to="/rudraksha-authenticity">Authenticity &amp; Testing</Link>
            <Link to="/rudraksha-care">Care &amp; Cleaning Guide</Link>
            <Link to="/rudraksha-calculator">Rudraksha Calculator</Link>
            <Link to="/rudraksha-for-rashi">Rudraksha by Rashi</Link>
            <Link to="/aura-ai">Aura AI Pandit Ji</Link>
          </div>
          <div className="nf-links-col">
            <h4>QUICK LINKS</h4>
            <Link to="/about">About Us</Link>
            <Link to="/track-order">Track Order</Link>
            <Link to="/shop">All Products</Link>
            <Link to="/categories">Categories</Link>
            <Link to="/wholesale">Bulk / Wholesale</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/terms">Terms &amp; Conditions</Link>
          </div>
          <div className="nf-links-col">
            <h4>POLICIES</h4>
            <Link to="/return-policy">Refund &amp; Return Policy</Link>
            <Link to="/shipping-policy">Shipping Policy</Link>
            <Link to="/privacy-policy">Privacy Policy</Link>
            <Link to="/terms">Terms of Service</Link>
            <Link to="/cancellation">Cancellation Policy</Link>
            <Link to="/secure-payment">Secure Payment</Link>
          </div>
        </div>

        {/* 4. Get in Touch */}
        <div className="n-footer-contact">
          <h4>GET IN TOUCH</h4>
          <a href={`tel:${cleanPhone}`}>{supportPhone}</a>
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          <p>Aura Rudraksha, Sikar, Rajasthan - 332001</p>
        </div>

        {/* 5. Newsletter */}
        <div className="n-footer-newsletter">
          <h4>NEWSLETTER</h4>
          <p>Subscribe to get special offers, free giveaways, and once-in-a-lifetime deals.</p>
          <form className="nf-newsletter-form" onSubmit={(e) => e.preventDefault()}>
            <input type="email" placeholder="Your email address" required />
            <button type="submit" aria-label="Subscribe"><ArrowRight size={18} /></button>
          </form>
        </div>
      </div>

      {/* 6. Service Benefits Strip */}
      <div className="n-footer-benefits">
        <div className="nf-benefit-item">
          <div className="nf-b-icon"><ShieldCheck size={20} strokeWidth={2} /></div>
          <div className="nf-b-text">
            <b>100% Authentic</b>
            <span>Lab Tested & Certified</span>
          </div>
        </div>
        <div className="nf-benefit-item">
          <div className="nf-b-icon"><Beaker size={20} strokeWidth={2} /></div>
          <div className="nf-b-text">
            <b>Lab Tested</b>
            <span>Purity You Can Trust</span>
          </div>
        </div>
        <div className="nf-benefit-item">
          <div className="nf-b-icon"><Truck size={20} strokeWidth={2} /></div>
          <div className="nf-b-text">
            <b>{shippingThreshold > 0 ? "Free Shipping" : "Delivery Options"}</b>
            <span>{shippingThreshold > 0 ? `Eligible orders from ₹${shippingThreshold.toLocaleString("en-IN")}` : "Shown at checkout"}</span>
          </div>
        </div>
        <div className="nf-benefit-item">
          <div className="nf-b-icon"><Phone size={20} strokeWidth={2} /></div>
          <div className="nf-b-text">
            <b>Support 24/7</b>
            <span>We're Always Here</span>
          </div>
        </div>
      </div>

      {/* 7. Bottom Copyright */}
      <div className="n-footer-copyright">
        <p>© {new Date().getFullYear()} Aura Rudraksha. All Rights Reserved.</p>
        <p>Made with ❤️ for your spiritual journey.</p>
      </div>
      
      {/* Spacer for fixed bottom nav */}
      <div style={{ height: '64px' }}></div>
    </footer>
  );
}
