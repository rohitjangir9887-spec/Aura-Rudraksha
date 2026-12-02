/**
 * Production SEO Engine & Metadata Generator for Aura Rudraksha
 * 
 * Features:
 * - Dynamic XML Sitemap (/sitemap.xml)
 * - Google Merchant Center Product Feed (/google-merchant-feed.xml)
 * - Strict Crawler Directives (/robots.txt)
 * - Full Server-Side Metadata & JSON-LD injection for initial HTML
 * - Schema.org Product, Offer, BreadcrumbList, WebSite, Organization, FAQPage, CollectionPage
 * - Absolute HTTPS OpenGraph & Twitter cards for WhatsApp / Social previews
 */

import fs from "fs";
import path from "path";

const currentDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();
import { connectDB, isDbConnected } from "../config/db.js";
import { Product } from "../models/Product.js";
import { Setting } from "../models/Setting.js";
import { Review } from "../models/Review.js";
import { VEDIC_BEADS_KNOWLEDGE } from "./vedicKnowledgeService.js";
import { getSiteBaseUrl } from "./indexNowService.js";
import { inMemoryStore } from "../data/inMemoryStore.js";

// Canonical Organization & Brand Details
export const SEO_BRAND = {
  name: "Aura Rudraksha",
  legalName: "Aura Rudraksha Enterprises",
  logo: "https://aurarudraksha.bond/icon-512.png",
  defaultImage: "https://aurarudraksha.bond/og-image.jpg",
  supportEmail: "aurarudrakshaofficial@gmail.com",
  supportPhone: "+91 9672996531",
  address: {
    streetAddress: "Aura Rudraksha Kendra, Station Road",
    addressLocality: "Sikar",
    addressRegion: "Rajasthan",
    postalCode: "332001",
    addressCountry: "IN"
  },
  socials: [
    "https://instagram.com/aurarudraksha",
    "https://facebook.com/aurarudraksha",
    "https://youtube.com/@aurarudraksha"
  ]
};

// Rich Vedic Categories & Search Intent Landing Page Definitions
export const CATEGORIES_SEO_REGISTRY = {
  "/rudraksha": {
    h1: "Authentic Sacred Rudraksha Beads & Japa Malas",
    title: "Sacred Rudraksha Beads (1 to 21 Mukhi) & Japa Malas | Aura Rudraksha",
    description: "Buy 100% genuine lab-certified Nepali and Indonesian Rudraksha beads (1-21 Mukhi), energized 108+1 Japa Malas, and protective wristlets. Free nationwide shipping.",
    categoryName: "All Rudraksha",
    changefreq: "daily",
    priority: "0.9",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Sacred Rudraksha", path: "/rudraksha" }
    ],
    intro: "Explore our consecrated collection of natural Nepali and Indonesian Rudraksha beads. Every sacred bead is energized with Vedic rituals and tested for internal seed chambers and authenticity.",
    faqs: [
      { q: "What makes Aura Rudraksha beads authentic?", a: "All our Rudraksha beads are naturally harvested from authentic trees in Nepal and Java (Indonesia). Each bead undergoes rigorous X-ray density and laboratory testing to verify unbroken mukhi lines and internal seed compartments." },
      { q: "How are the Rudraksha beads energized before dispatch?", a: "Each sacred item is consecrated through traditional Vedic Prana Pratishtha rituals using holy Ganga jal, raw cow milk, sandalwood paste, and Beej mantra chanting by learned Vedic scholars." },
      { q: "Can anyone wear a Rudraksha bead?", a: "Yes. Ancient Vedic texts such as the Shiva Purana and Padma Purana state that Rudraksha can be worn by anyone regardless of gender, age, religion, or background with faith and reverence." }
    ]
  },
  "/rudraksha/nepali": {
    h1: "Authentic Nepali Rudraksha Beads (Himalayan Origin)",
    title: "Nepali Rudraksha Beads — Authentic Himalayan Origin | Aura Rudraksha",
    description: "Buy authentic, large-sized Nepali Rudraksha beads directly harvested from Himalayan foothills with distinct natural mukhi lines and lab certificate.",
    categoryName: "Nepali Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Nepali Origin", path: "/rudraksha/nepali" }
    ],
    intro: "Nepali Rudraksha beads grow naturally in the high altitudes of the Himalayan foothills. Revered in Vedic scriptures for their prominent size, deep natural grooves, and sacred energy.",
    faqs: [
      { q: "Why are Nepali Rudraksha beads considered special in Vedic tradition?", a: "Nepali beads have naturally larger sizes (18mm to 28mm), pronounced thorny surfaces, and clearly formed internal seed chambers that symbolize sacred Shiva energy in ancient texts." },
      { q: "Do Nepali Rudraksha beads come with authenticity certificates?", a: "Yes. Every single Nepali Rudraksha bead from Aura Rudraksha is tested and certified by independent gemological laboratories." }
    ]
  },
  "/rudraksha/indonesian": {
    h1: "Indonesian Java Rudraksha Beads (Small & Smooth)",
    title: "Indonesian Java Rudraksha Beads — Sacred Spiritual Beads | Aura Rudraksha",
    description: "Explore genuine Indonesian / Java Rudraksha beads. Lightweight, smooth-textured, comfortable for daily wear and ideal for 108+1 Japa meditation malas.",
    categoryName: "Indonesian Rudraksha",
    changefreq: "weekly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Indonesian Origin", path: "/rudraksha/indonesian" }
    ],
    intro: "Java beads originate from Indonesia. Characterized by a smoother texture, compact diameter (6mm to 12mm), and subtle spiritual elegance, they are especially comfortable for daily wear and Japa malas.",
    faqs: [
      { q: "Are Indonesian Rudraksha beads genuine?", a: "Yes. Elaeocarpus ganitrus trees growing in Java, Indonesia produce naturally formed Rudraksha beads with authentic mukhi lines and seed chambers." }
    ]
  },
  "/rudraksha/mala": {
    h1: "Sacred 108+1 Rudraksha Japa Malas & Kanthas",
    title: "Authentic 108+1 Rudraksha Japa Malas & Kanthas | Aura Rudraksha",
    description: "Handcrafted 108+1 Rudraksha Japa Malas consecrated for daily mantra chanting, Shiva sadhana, and dhyana meditation. Knotted in pure silk with Sumeru bead.",
    categoryName: "Japa Malas",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Japa Malas", path: "/rudraksha/mala" }
    ],
    intro: "A sacred 108+1 Rudraksha Mala is the traditional rosary for Vedic chanting and mental stillness. The 108 beads represent the sacred cosmic cycle, guided by the 1 Sumeru bead.",
    faqs: [
      { q: "Why are there 108+1 beads in a Rudraksha Mala?", a: "The 108 beads signify the sacred repetition of divine mantras and cosmic harmony. The 109th bead is the Bindu or Sumeru, symbolizing gratitude and spiritual completion." }
    ]
  },
  "/rudraksha/bracelets": {
    h1: "Consecrated Rudraksha Bracelets & Silver Wristlets",
    title: "Consecrated Rudraksha Bracelets & Wristlets | Aura Rudraksha",
    description: "Sacred Rudraksha bracelets crafted in sterling silver capping, Panchdhatu, and natural beads for daily spiritual grounding and peace.",
    categoryName: "Bracelets",
    changefreq: "weekly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Bracelets", path: "/rudraksha/bracelets" }
    ],
    intro: "Wearing Rudraksha on the wrist is a revered Vedic practice for maintaining continuous spiritual remembrance, peace of mind, and personal positive aura."
  },
  "/rudraksha/gauri-shankar": {
    h1: "Gauri Shankar Rudraksha — Sacred Shiva & Parvati Union",
    title: "Gauri Shankar Rudraksha — Sacred Shiva & Parvati Union | Aura Rudraksha",
    description: "Naturally conjoined twin beads symbolizing the eternal union of Lord Shiva and Goddess Parvati. Revered for marital harmony, emotional healing, and family peace.",
    categoryName: "Gauri Shankar",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Gauri Shankar", path: "/rudraksha/gauri-shankar" }
    ],
    intro: "Gauri Shankar Rudraksha is an extraordinary miracle of nature where two naturally grown Rudraksha beads fuse seamlessly on the tree. It harmonizes the Yin and Yang, masculine and feminine energies.",
    faqs: [
      { q: "Who should wear a Gauri Shankar Rudraksha?", a: "Devotees seeking marital harmony, finding an ideal life partner, overcoming relationship conflicts, or establishing domestic bliss in their family." }
    ]
  },
  "/rudraksha/ganesh-rudraksha": {
    h1: "Ganesh Rudraksha — Lord Vighnaharta Blessing Bead",
    title: "Ganesh Rudraksha — Remover of Obstacles & Wisdom | Aura Rudraksha",
    description: "Natural Rudraksha bead featuring a sacred trunk-like elevation blessed by Lord Ganesha. Awakens intellect, clears financial hurdles, and brings auspicious beginnings.",
    categoryName: "Ganesh Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: "Ganesh Rudraksha", path: "/rudraksha/ganesh-rudraksha" }
    ],
    intro: "Ganesh Rudraksha bears a natural trunk-like protrusion resembling Lord Ganesha. It is venerated for eliminating hindrances (Vighna Nivaran), enhancing memory, and blessing businesses.",
    faqs: [
      { q: "What are the key benefits of wearing Ganesh Rudraksha?", a: "It removes sudden hurdles, helps students excel in complex studies, and brings luck in business and official ventures." }
    ]
  },
  "/rudraksha/1-mukhi": {
    h1: "1 Mukhi Rudraksha (Ek Mukhi) — Lord Shiva Supreme Bead",
    title: "1 Mukhi Rudraksha (Ek Mukhi) — Authentic Lab Certified | Aura Rudraksha",
    description: "Buy authentic 1 Mukhi Rudraksha (Ek Mukhi) blessed by Lord Shiva & Surya Dev. Awakens Sahasrara chakra, removes sins & brings divine leadership.",
    categoryName: "1 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "1 Mukhi", path: "/rudraksha/1-mukhi" }],
    intro: "The 1 Mukhi Rudraksha is revered as the physical manifestation of Lord Shiva Himself. Blessed by Surya Dev (the Sun), it eliminates past negative karma and awakens supreme mental clarity."
  },
  "/rudraksha/2-mukhi": {
    h1: "2 Mukhi Rudraksha (Do Mukhi) — Ardhanarishvara Unity Bead",
    title: "2 Mukhi Rudraksha (Do Mukhi) — Marital Harmony & Moon | Aura Rudraksha",
    description: "Authentic 2 Mukhi Rudraksha blessed by Lord Ardhanarishvara (Shiva & Parvati) and Moon (Chandra). Fosters relationship harmony and emotional peace.",
    categoryName: "2 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "2 Mukhi", path: "/rudraksha/2-mukhi" }],
    intro: "Symbolizing Lord Ardhanarishvara, the 2 Mukhi Rudraksha heals strained relationships, fosters deep domestic peace, and calms emotional turbulence caused by Chandra dosha."
  },
  "/rudraksha/3-mukhi": {
    h1: "3 Mukhi Rudraksha (Teen Mukhi) — Agni Dev Purification Bead",
    title: "3 Mukhi Rudraksha (Teen Mukhi) — Vitality & Mars | Aura Rudraksha",
    description: "Buy genuine 3 Mukhi Rudraksha blessed by Agni Dev and Mars (Mangal). Cleanses past emotional baggage, boosts confidence and removes laziness.",
    categoryName: "3 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "3 Mukhi", path: "/rudraksha/3-mukhi" }],
    intro: "Governed by Agni Devta, the 3 Mukhi burns past sins, overcomes inferiority complexes, dissolves chronic laziness, and infuses dynamic vitality."
  },
  "/rudraksha/4-mukhi": {
    h1: "4 Mukhi Rudraksha (Chaar Mukhi) — Lord Brahma & Saraswati Bead",
    title: "4 Mukhi Rudraksha (Chaar Mukhi) — Intellect & Mercury | Aura Rudraksha",
    description: "Authentic 4 Mukhi Rudraksha representing four heads of Lord Brahma and Goddess Saraswati. Enhances memory, communication and logical thinking.",
    categoryName: "4 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "4 Mukhi", path: "/rudraksha/4-mukhi" }],
    intro: "Blessed by Lord Brahma and Goddess Saraswati, the 4 Mukhi Rudraksha stimulates intellectual prowess, public speaking, and focus for students and researchers."
  },
  "/rudraksha/5-mukhi": {
    h1: "5 Mukhi Rudraksha (Paanch Mukhi) — Kalagni Rudra Universal Bead",
    title: "5 Mukhi Rudraksha (Paanch Mukhi) — Peace & Jupiter | Aura Rudraksha",
    description: "Buy consecrated 5 Mukhi Rudraksha beads & Japa Malas blessed by Kalagni Rudra. Universally auspicious for peace, health, and Jupiter alignment.",
    categoryName: "5 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "5 Mukhi", path: "/rudraksha/5-mukhi" }],
    intro: "The most sacred and universally worn bead, representing the five forms of Lord Shiva. It destroys negative thought patterns and brings calm mental serenity."
  },
  "/rudraksha/6-mukhi": {
    h1: "6 Mukhi Rudraksha (Chhah Mukhi) — Lord Kartikeya Willpower Bead",
    title: "6 Mukhi Rudraksha (Chhah Mukhi) — Courage & Venus | Aura Rudraksha",
    description: "Genuine 6 Mukhi Rudraksha blessed by Lord Kartikeya and Venus (Shukra). Bestows focus, grounding energy, artistic talent, and attraction.",
    categoryName: "6 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "6 Mukhi", path: "/rudraksha/6-mukhi" }],
    intro: "Blessed by Lord Kartikeya, the commander of divine forces, 6 Mukhi bestows courage, focus, stability, and pacifies Venus (Shukra) afflictions."
  },
  "/rudraksha/7-mukhi": {
    h1: "7 Mukhi Rudraksha (Saat Mukhi) — Mahalakshmi Prosperity Bead",
    title: "7 Mukhi Rudraksha (Saat Mukhi) — Wealth & Saturn | Aura Rudraksha",
    description: "Buy authentic 7 Mukhi Rudraksha blessed by Goddess Mahalakshmi & Saturn (Shani). Removes financial constraints and Shani Sade Sati obstacles.",
    categoryName: "7 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "7 Mukhi", path: "/rudraksha/7-mukhi" }],
    intro: "Blessed by Goddess Mahalakshmi and Seven Divine Mothers, 7 Mukhi attracts wealth, business growth, and mitigates Saturn (Shani) transits."
  },
  "/rudraksha/8-mukhi": {
    h1: "8 Mukhi Rudraksha (Aath Mukhi) — Lord Ganesha Vighnaharta Bead",
    title: "8 Mukhi Rudraksha (Aath Mukhi) — Obstacle Removal & Rahu | Aura Rudraksha",
    description: "Authentic 8 Mukhi Rudraksha blessed by Lord Ganesha and Rahu. Clears sudden obstacles, bestows wisdom, and protects against negativity.",
    categoryName: "8 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "8 Mukhi", path: "/rudraksha/8-mukhi" }],
    intro: "Blessed by Lord Ganesha, the remover of hurdles, 8 Mukhi eliminates unexpected delays, grants analytical wisdom, and harmonizes Rahu."
  },
  "/rudraksha/9-mukhi": {
    h1: "9 Mukhi Rudraksha (Nau Mukhi) — Goddess Durga Shakti Bead",
    title: "9 Mukhi Rudraksha (Nau Mukhi) — Power & Ketu | Aura Rudraksha",
    description: "Buy 9 Mukhi Rudraksha blessed by Navadurga and Ketu. Instills fearlessness, physical protection, energy, and spiritual power.",
    categoryName: "9 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "9 Mukhi", path: "/rudraksha/9-mukhi" }],
    intro: "Blessed by Goddess Durga's nine forms (Navadurga), 9 Mukhi confers fearlessness, destroys inner phobias, and shields against psychic disturbances."
  },
  "/rudraksha/10-mukhi": {
    h1: "10 Mukhi Rudraksha (Das Mukhi) — Lord Vishnu Protection Bead",
    title: "10 Mukhi Rudraksha (Das Mukhi) — Universal Shield | Aura Rudraksha",
    description: "Authentic 10 Mukhi Rudraksha blessed by Lord Vishnu and 10 Mahavidyas. Shields from black magic, evil eye, and directional doshas.",
    categoryName: "10 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "10 Mukhi", path: "/rudraksha/10-mukhi" }],
    intro: "Representing Lord Vishnu's ten avatars, 10 Mukhi forms a cosmic protective armor around the wearer, neutralizing evil eye and negative influences."
  },
  "/rudraksha/11-mukhi": {
    h1: "11 Mukhi Rudraksha (Ekadash Mukhi) — Lord Hanuman Rudra Bead",
    title: "11 Mukhi Rudraksha (Ekadash) — High Energy & Courage | Aura Rudraksha",
    description: "Buy 11 Mukhi Rudraksha blessed by 11 Rudras & Lord Hanuman. Enhances yogic focus, courage, decision-making, and physical stamina.",
    categoryName: "11 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "11 Mukhi", path: "/rudraksha/11-mukhi" }],
    intro: "Blessed by the 11 forms of Lord Rudra and Lord Hanuman, 11 Mukhi grants unshakeable conviction, sharp judgment, and physical protection."
  },
  "/rudraksha/12-mukhi": {
    h1: "12 Mukhi Rudraksha (Barah Mukhi) — Surya Tejas Authority Bead",
    title: "12 Mukhi Rudraksha (Barah Mukhi) — Leadership & Sun | Aura Rudraksha",
    description: "Authentic 12 Mukhi Rudraksha blessed by Surya Dev (Sun). Bestows radiance, executive leadership, high vitality, and social fame.",
    categoryName: "12 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "12 Mukhi", path: "/rudraksha/12-mukhi" }],
    intro: "Blessed by the 12 Adityas (Sun God), 12 Mukhi fills the wearer with magnetic tejas (radiance), authority, administrative brilliance, and vitality."
  },
  "/rudraksha/13-mukhi": {
    h1: "13 Mukhi Rudraksha (Terah Mukhi) — Lord Kamadeva Attraction Bead",
    title: "13 Mukhi Rudraksha (Terah Mukhi) — Charisma & Venus | Aura Rudraksha",
    description: "Buy 13 Mukhi Rudraksha blessed by Lord Kamadeva & King Indra. Bestows hypnotic charisma, persuasion, artistic fame, and worldly success.",
    categoryName: "13 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "13 Mukhi", path: "/rudraksha/13-mukhi" }],
    intro: "Blessed by Lord Kamadeva and Lord Indra, 13 Mukhi bestows captivating magnetism, oratorical eloquence, fulfillment of desires, and success."
  },
  "/rudraksha/14-mukhi": {
    h1: "14 Mukhi Rudraksha (Chaudah Mukhi) — Deva Mani Ajna Chakra Bead",
    title: "14 Mukhi Rudraksha (Chaudah Mukhi) — Deva Mani & Intuition | Aura Rudraksha",
    description: "Rare 14 Mukhi Rudraksha (Deva Mani) blessed by Lord Shiva & Lord Hanuman. Awakens third eye intuition, bestows fearlessness, and clears Shani dosha.",
    categoryName: "14 Mukhi Rudraksha",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [{ name: "Home", path: "/" }, { name: "Rudraksha", path: "/rudraksha" }, { name: "14 Mukhi", path: "/rudraksha/14-mukhi" }],
    intro: "Revered in Shiva Purana as Deva Mani (divine gem), 14 Mukhi directly awakens the Ajna Chakra (third eye), conferring supreme intuitive vision and decision-making power."
  },
  "/rudraksha-for-rashi": {
    h1: "Rudraksha for Your Rashi & Zodiac Sign — Vedic Astrology Guide",
    title: "Rudraksha for Your Rashi & Zodiac Sign — Vedic Guide | Aura Rudraksha",
    description: "Find the ideal Mukhi Rudraksha according to your Janma Rashi (Moon Sign), ruling planet, and Nakshatra based on authentic Vedic astrological scriptures.",
    categoryName: "Astrology & Rashi",
    changefreq: "weekly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Astrology Guide", path: "/rudraksha-for-rashi" }
    ],
    intro: "In Jyotish Shastra, each Mukhi Rudraksha is governed by a specific planetary deity that balances planetary doshas, pacifies afflictions (Shani Sade Sati, Rahu/Ketu transit), and amplifies benefic yogas.",
    faqs: [
      { q: "How is a Rudraksha matched to my Rashi?", a: "By identifying your Janma Rashi (Moon sign) and its ruling planet (e.g., Mesh/Scorpio ruled by Mars matches 3 Mukhi; Vrishabh/Tula ruled by Venus matches 6 Mukhi)." },
      { q: "Can I wear 5 Mukhi even if I don't know my birth time?", a: "Yes. 5 Mukhi (Panch Mukhi) is governed by Kalagni Rudra and Jupiter, making it universally auspicious for every zodiac sign without any planetary conflict." }
    ]
  },
  "/rudraksha-calculator": {
    h1: "Vedic Rudraksha Recommendation Calculator",
    title: "Vedic Rudraksha Recommendation Calculator | Aura Rudraksha",
    description: "Calculate your ideal Mukhi Rudraksha based on birth date, zodiac sign, chakra alignment, and personal life goals. Authentic Vedic recommendation system.",
    categoryName: "Calculator",
    changefreq: "monthly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Recommendation Calculator", path: "/rudraksha-calculator" }
    ],
    intro: "Use our interactive Vedic astrological calculator to discover the sacred Mukhi beads specifically aligned with your birth date, planetary vibrations, and current spiritual or career focus."
  },
  "/rudraksha-recommendation": {
    h1: "Free Vedic Rudraksha Recommendation & Astrological Consultation",
    title: "Free Vedic Rudraksha Recommendation — Rashi & Horoscope Matching | Aura Rudraksha",
    description: "Get personalized authentic Rudraksha recommendations matched to your Janma Rashi, birth Nakshatra, and current life goals by Vedic astrology principles.",
    categoryName: "Astrology Recommendation",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha Recommendation", path: "/rudraksha-recommendation" }
    ],
    intro: "Discover the exact Rudraksha beads aligned with your horoscope, planetary periods (Dasha), and spiritual growth with our 100% free Vedic recommendation system."
  },
  "/how-to-wear-rudraksha": {
    h1: "How to Wear Rudraksha — Consecration, Mantras & Rules",
    title: "How to Wear Rudraksha — Consecration, Mantras & Rules | Aura Rudraksha",
    description: "Complete Vedic guide on wearing Rudraksha: auspicious days (Monday, Pradosh, Shivratri), Prana Pratishtha purification ritual, Beej mantras, and daily guidelines.",
    categoryName: "Spiritual Guide",
    changefreq: "monthly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Sacred Guides", path: "/how-to-wear-rudraksha" }
    ],
    intro: "Proper consecration and respectful wearing of Rudraksha aligns with sacred Vedic tradition. Follow this authentic step-by-step guide for purification, mantra chanting, and daily care.",
    faqs: [
      { q: "Which day is best to wear Rudraksha for the first time?", a: "Monday morning during Brahma Muhurta, or on auspicious lunar days like Pradosh, Masik Shivratri, or Shravan month Mondays." },
      { q: "Can we wear Rudraksha while sleeping or bathing?", a: "It is recommended to remove Rudraksha before sleeping or taking a soap/chemical bath to prevent bead damage and maintain physical purity." }
    ]
  },
  "/rudraksha-benefits": {
    h1: "Rudraksha Benefits — Sacred Spiritual Significance & Vedic Lore",
    title: "Rudraksha Benefits — Spiritual Significance & Vedic Lore | Aura Rudraksha",
    description: "Discover the spiritual, meditative, and astrological significance of wearing Rudraksha according to Shiva Purana, Padma Purana, and Vedic traditions.",
    categoryName: "Spiritual Guide",
    changefreq: "monthly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha Benefits", path: "/rudraksha-benefits" }
    ],
    intro: "In ancient Vedic scriptures like the Shiva Purana and Srimad Devi Bhagavatam, Rudraksha is celebrated as a divine gift of Lord Shiva, providing mental calmness, focus during meditation, and positive aura.",
    faqs: [
      { q: "What are the spiritual benefits of wearing Rudraksha according to scriptures?", a: "Vedic texts state that wearing authentic Rudraksha assists in spiritual discipline, deepens meditation, pacifies mental restlessness, and helps balance planetary influences." }
    ]
  },
  "/rudraksha-authenticity": {
    h1: "Rudraksha Authenticity & Lab Testing Guide — Real vs Fake",
    title: "Rudraksha Authenticity & Lab Testing Guide — Real vs Fake | Aura Rudraksha",
    description: "How to identify genuine Rudraksha: laboratory X-ray radiography, internal seed compartments, natural mukhi continuity, and ISO gemological certification.",
    categoryName: "Authenticity Guide",
    changefreq: "monthly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Authenticity Guide", path: "/rudraksha-authenticity" }
    ],
    intro: "With the rise of carved wooden beads and glued artificial lines, authentic verification is crucial. Learn why laboratory X-ray radiography is the definitive proof of genuine Rudraksha.",
    faqs: [
      { q: "Is the copper coin rotation test reliable?", a: "No. Copper coin rotation happens due to surface moisture and slight hand tremors, not the bead's authenticity. Only laboratory X-ray radiography is scientific proof of internal seed chambers." },
      { q: "How does Aura Rudraksha guarantee purity?", a: "We test every rare bead in recognized gemological laboratories. Customers receive verifiable physical certificate cards with lab report numbers and QR codes." }
    ]
  },
  "/rudraksha-care": {
    h1: "Rudraksha Care, Cleaning & Oiling Guide",
    title: "Rudraksha Care, Cleaning & Oiling Guide | Aura Rudraksha",
    description: "How to maintain, clean, oil, and store your sacred Rudraksha beads. Proper methods using Gangajal, natural mustard/sandalwood oil, and soft bristle cleaning.",
    categoryName: "Care Guide",
    changefreq: "monthly",
    priority: "0.75",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Care Guide", path: "/rudraksha-care" }
    ],
    intro: "Rudraksha seeds are natural organic structures that absorb sweat and dust over time. Periodic cleaning with lukewarm water and pure sandalwood or mustard oil keeps them vibrant for generations."
  },
  "/about": {
    h1: "About Aura Rudraksha — Sacred Vedic Heritage",
    title: "About Aura Rudraksha — 100% Authentic Nepal & Indonesian Rudraksha",
    description: "Learn about Aura Rudraksha: our commitment to sacred authenticity, direct Himalayan sourcing, Vedic energization, and laboratory testing for spiritual seekers worldwide.",
    categoryName: "About Us",
    changefreq: "monthly",
    priority: "0.7",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "About Us", path: "/about" }
    ]
  },
  "/contact": {
    h1: "Contact Aura Rudraksha — Devotee Support & Spiritual Guidance",
    title: "Contact Aura Rudraksha — Support, Inquiries & Store Location",
    description: "Get in touch with Aura Rudraksha support team via WhatsApp, email, or telephone for order assistance, authenticity verification, and personalized Mukhi consultation.",
    categoryName: "Contact Us",
    changefreq: "monthly",
    priority: "0.7",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Contact Us", path: "/contact" }
    ]
  },
  "/shipping-policy": {
    h1: "Shipping & Delivery Policy — Aura Rudraksha",
    title: "Shipping & Delivery Policy | Aura Rudraksha",
    description: "Free nationwide shipping on orders across India. Orders dispatched within 24–48 hours with live tracking and insured sacred packaging.",
    categoryName: "Policy",
    changefreq: "monthly",
    priority: "0.5",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Shipping Policy", path: "/shipping-policy" }
    ]
  },
  "/return-policy": {
    h1: "Refund & 7-Day Return Policy — Aura Rudraksha",
    title: "Refund & 7-Day Return Policy | Aura Rudraksha",
    description: "7-day hassle-free return policy for damaged or mismatched orders. 100% authenticity guarantee with full refund into original payment method.",
    categoryName: "Policy",
    changefreq: "monthly",
    priority: "0.5",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Return Policy", path: "/return-policy" }
    ]
  },
  "/privacy-policy": {
    h1: "Privacy Policy — Aura Rudraksha",
    title: "Privacy Policy | Aura Rudraksha",
    description: "Read our privacy policy detailing secure data encryption, customer confidentiality, and zero third-party data sharing.",
    categoryName: "Policy",
    changefreq: "monthly",
    priority: "0.4",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Privacy Policy", path: "/privacy-policy" }
    ]
  },
  "/terms": {
    h1: "Terms of Service & Spiritual Use — Aura Rudraksha",
    title: "Terms & Conditions of Service | Aura Rudraksha",
    description: "Official terms and conditions governing purchases, authenticity certifications, and spiritual item care at Aura Rudraksha.",
    categoryName: "Policy",
    changefreq: "monthly",
    priority: "0.4",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Terms of Service", path: "/terms" }
    ]
  },
  "/cancellation": {
    h1: "Cancellation Policy — Aura Rudraksha",
    title: "Cancellation Policy | Aura Rudraksha",
    description: "Order cancellation policy for Aura Rudraksha: easy pre-dispatch cancellation via WhatsApp or support ticket.",
    categoryName: "Policy",
    changefreq: "monthly",
    priority: "0.4",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Cancellation Policy", path: "/cancellation" }
    ]
  },
  "/secure-payment": {
    h1: "100% Secure Payment Guarantee — Aura Rudraksha",
    title: "Secure Payment Guarantee | Aura Rudraksha",
    description: "256-bit encrypted checkout supporting UPI, Google Pay, PhonePe, credit/debit cards, and netbanking via RBI-authorized payment gateways.",
    categoryName: "Security",
    changefreq: "monthly",
    priority: "0.5",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Secure Payment", path: "/secure-payment" }
    ]
  },
  "/track-order": {
    h1: "Live Sacred Parcel Tracking — Aura Rudraksha",
    title: "Track Your Sacred Order | Aura Rudraksha",
    description: "Track the real-time shipping status and delivery ETA of your consecrated Rudraksha order using your Order ID or phone number.",
    categoryName: "Order Tracking",
    changefreq: "monthly",
    priority: "0.6",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Track Order", path: "/track-order" }
    ]
  },
  "/shop": {
    h1: "Authentic Sacred Rudraksha Beads & Consecrated Malas Store",
    title: "Shop Authentic Rudraksha Beads & Japa Malas — Lab Certified | Aura Rudraksha",
    description: "Browse our complete catalog of 100% genuine lab-certified Nepali and Indonesian Rudraksha beads (1 to 21 Mukhi), Japa Malas, and protective wristlets.",
    categoryName: "Shop Catalog",
    changefreq: "daily",
    priority: "0.95",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Shop", path: "/shop" }
    ]
  },
  "/categories": {
    h1: "Sacred Rudraksha Categories & Vedic Bead Types",
    title: "Rudraksha Categories & Mukhi Varieties — Aura Rudraksha",
    description: "Explore all sacred Rudraksha categories: 1 to 21 Mukhi beads, rare Gauri Shankar, Ganesh Rudraksha, Nepali vs Indonesian varieties, and 108+1 Japa Malas.",
    categoryName: "Categories",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Categories", path: "/categories" }
    ]
  },
  "/verify-certificate": {
    h1: "Verify Rudraksha Lab Authenticity Certificate Online",
    title: "Verify Lab Certificate Online — 100% Authentic Rudraksha | Aura Rudraksha",
    description: "Verify the authenticity and gemological lab certificate of your Aura Rudraksha bead or Japa Mala online using your Certificate ID or Order ID.",
    categoryName: "Lab Verification",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Verify Certificate", path: "/verify-certificate" }
    ]
  },
  "/japa": {
    h1: "Sacred Vedic 108 Mantra Japa Counter & Beej Mantra Sadhana",
    title: "Free Online 108 Japa Mala Counter & Rudraksha Beej Mantras | Aura Rudraksha",
    description: "Chant Om Namah Shivaya and sacred Rudraksha Beej Mantras with our free interactive 108-bead digital Japa Mala counter for daily sadhana.",
    categoryName: "Spiritual Tool",
    changefreq: "weekly",
    priority: "0.75",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "108 Japa Counter", path: "/japa" }
    ]
  },
  "/compare": {
    h1: "Compare Nepali vs Indonesian Rudraksha & Mukhi Beads",
    title: "Compare Rudraksha Beads — Nepali vs Indonesian, Mukhi & Benefits | Aura Rudraksha",
    description: "Side-by-side comparison of 1 to 21 Mukhi Rudraksha beads: ruling deity, planet, Beej Mantra, origin, and spiritual benefits.",
    categoryName: "Comparison Guide",
    changefreq: "weekly",
    priority: "0.75",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Compare Rudraksha", path: "/compare" }
    ]
  },
  "/pran-pratishtha": {
    h1: "Vedic Pran Pratishtha & Rudraksha Energization Vidhi",
    title: "Rudraksha Pran Pratishtha & Energization Process | Aura Rudraksha",
    description: "Learn how every Aura Rudraksha bead is purified with Panchamrit, holy Ganga Jal, Bhasma, and 108 Vedic Beej Mantra recitations before dispatch.",
    categoryName: "Vedic Rituals",
    changefreq: "monthly",
    priority: "0.8",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Pran Pratishtha", path: "/pran-pratishtha" }
    ]
  },
  "/vedic-tools": {
    h1: "Free Vedic Astrology, Rashi & Rudraksha Spiritual Tools",
    title: "Free Vedic Rudraksha Tools — Rashi Calculator, Japa Counter & Certificate Check | Aura Rudraksha",
    description: "100% free public Vedic spiritual tools: Rashi & Nakshatra Rudraksha calculator, 108 Japa Mala counter, bead comparison, and lab certificate verification.",
    categoryName: "Vedic Tools",
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Vedic Tools", path: "/vedic-tools" }
    ]
  },
  "/wholesale": {
    h1: "Wholesale & Bulk Authentic Nepali Rudraksha Supply",
    title: "Wholesale Authentic Rudraksha & Temple Supply | Aura Rudraksha",
    description: "Bulk and wholesale lab-certified Nepali and Indonesian Rudraksha beads and 108+1 Japa Malas for temples, acharyas, astrologers, and spiritual stores.",
    categoryName: "Wholesale",
    changefreq: "monthly",
    priority: "0.7",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Wholesale", path: "/wholesale" }
    ]
  }
};

// Dynamically populate Mukhi beads from 1 to 21
for (let m = 1; m <= 21; m++) {
  const mKey = `/rudraksha/${m}-mukhi`;
  const kData = VEDIC_BEADS_KNOWLEDGE[String(m)] || {};
  const beadName = kData.name || `${m} Mukhi Rudraksha`;
  const deity = kData.deity || "Lord Shiva";
  const planet = kData.planet || "Navagraha";
  const beejMantra = kData.beejMantra || "Om Namah Shivaya";
  const element = kData.element || "Sacred Consciousness";

  CATEGORIES_SEO_REGISTRY[mKey] = {
    h1: `${m} Mukhi Rudraksha — Consecrated & Lab Certified`,
    title: `${m} Mukhi Rudraksha (${m} Face Bead) — ${deity} | Aura Rudraksha`,
    description: `Buy authentic ${m} Mukhi Rudraksha blessed by ${deity}, ruled by planet ${planet}. Beej Mantra: ${beejMantra}. Natural Nepal & Java origin with lab authenticity certificate.`,
    categoryName: `${m} Mukhi Rudraksha`,
    mukhiNumber: m,
    deity,
    planet,
    beejMantra,
    element,
    changefreq: "weekly",
    priority: "0.85",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Rudraksha", path: "/rudraksha" },
      { name: `${m} Mukhi`, path: mKey }
    ],
    intro: `The sacred ${m} Mukhi Rudraksha holds profound Vedic significance. Governed by deity ${deity} and ruling celestial body ${planet}, it channels powerful vibrations for inner balance, mental focus, and spiritual ascension.`,
    faqs: [
      { q: `What are the benefits of ${m} Mukhi Rudraksha?`, a: `In traditional Vedic scriptures, the ${m} Mukhi is associated with ${kData.primaryBenefits || "spiritual elevation, planetary peace, and positive energy amplification"}.` },
      { q: `What is the Beej Mantra for ${m} Mukhi?`, a: `The primary Beej Mantra is "${beejMantra}". Chanting this mantra 108 times during Dharan activates the bead's spiritual energy.` },
      { q: `Which day is best to wear ${m} Mukhi Rudraksha?`, a: `As per Vedic tradition, ${kData.bestDay || "Monday or Thursday morning during Brahma Muhurta"} is most auspicious.` }
    ]
  };
}

/**
 * Helper to escape XML special entities
 */
export function escapeXml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Fetch all active public products from MongoDB
 */
export async function getPublicProductsForSeo() {
  if (!isDbConnected()) {
    try {
      await connectDB();
    } catch (_) {}
  }
  if (isDbConnected()) {
    try {
      const products = await Product.find({
        $and: [
          {
            $or: [
              { status: { $in: ["Published", "published", "Active", "active"] } },
              { status: { $exists: false } },
              { status: null },
              { status: "" }
            ]
          },
          {
            status: { $nin: ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"] }
          }
        ]
      }).sort({ sortOrder: 1, homeOrder: 1, createdAt: -1 }).lean();
      if (products && products.length > 0) return products;
    } catch (err) {
      console.warn("[SEO] Notice fetching public products from MongoDB:", err.message);
    }
  }
  if (inMemoryStore?.isProductsSyncedFromDb && Array.isArray(inMemoryStore?.products)) {
    return inMemoryStore.products;
  }
  return [];
}

export function hasRealProductMedia(prod) {
  if (!prod) return false;
  const isRealUrl = (u) => {
    if (!u || typeof u !== "string") return false;
    const clean = u.trim().toLowerCase();
    if (!clean) return false;
    if (clean.includes("placeholder.svg") || /^\/images\/product-.*mukhi/i.test(clean) || /^\/images\/product-mala/i.test(clean)) {
      return false;
    }
    return true;
  };
  if (Array.isArray(prod.images) && prod.images.some(isRealUrl)) return true;
  if (isRealUrl(prod.img) || isRealUrl(prod.image)) return true;
  return false;
}

export function slugifyProductName(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function stripSeoSlugMarketingModifiers(slugStr) {
  let current = String(slugStr || "")
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .split("?")[0]
    .replace(/^(product-card-|product-)/, "");

  let prev = "";
  while (current !== prev) {
    prev = current;
    current = current
      .replace(/^(?:premium-|original-|buy-|authentic-|pure-|real-|nepali-)+/i, "")
      .replace(/(?:-authentic-lab-certified-aura-rudraksha|-lab-certified-aura-rudraksha|-aura-rudraksha|-nepali-online-lab-certified|-online-lab-certified|-lab-certified|-authentic|-supreme-bead|-deva-mani|-online)+$/gi, "");
  }
  return current.replace(/^-+|-+$/g, "");
}

export function extractMukhiNumbers(textOrProd) {
  const extractFromText = (rawText) => {
    const str = String(rawText || "").toLowerCase();
    if (!str) return [];
    const rangeMatch = str.match(/(?:^|[^0-9])([1-9]|1[0-9]|20|21)(?:[\s-]+to[\s-]+|\s*-\s*)([1-9]|1[0-9]|20|21)\s*-?\s*mukhi\b/i);
    if (rangeMatch && rangeMatch[1] && rangeMatch[2]) {
      return [parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10)];
    }
    const nums = [];
    const regex = /(?:^|[^0-9])([1-9]|1[0-9]|20|21)\s*-?\s*mukhi\b/gi;
    let m;
    while ((m = regex.exec(str)) !== null) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && !nums.includes(n)) nums.push(n);
    }
    return nums;
  };

  if (typeof textOrProd === "string" || typeof textOrProd === "number") {
    const s = String(textOrProd).trim().toLowerCase();
    const fromText = extractFromText(s);
    if (fromText.length > 0) return fromText;
    const pureNum = s.match(/^p?([1-9]|1[0-9]|20|21)$/i);
    if (pureNum && pureNum[1]) return [parseInt(pureNum[1], 10)];
    return [];
  }

  if (textOrProd && typeof textOrProd === "object") {
    const fromName = extractFromText(textOrProd.name);
    if (fromName.length > 0) return fromName;
    const fromMukhiField = extractFromText(textOrProd.mukhi);
    if (fromMukhiField.length > 0) return fromMukhiField;
    const rawMukhiExact = String(textOrProd.mukhi || "").trim().match(/^([1-9]|1[0-9]|20|21)$/);
    if (rawMukhiExact && rawMukhiExact[1]) return [parseInt(rawMukhiExact[1], 10)];
    const fromSlug = extractFromText(textOrProd.slug);
    if (fromSlug.length > 0) return fromSlug;
    const idExact = String(textOrProd.id || "").trim().match(/^p?([1-9]|1[0-9]|20|21)$/i);
    if (idExact && idExact[1]) return [parseInt(idExact[1], 10)];
  }
  return [];
}

export function detectProductKind(textOrProd) {
  let combined = "";
  if (typeof textOrProd === "string" || typeof textOrProd === "number") {
    combined = String(textOrProd).toLowerCase().replace(/[-_]+/g, " ");
  } else if (textOrProd && typeof textOrProd === "object") {
    // Prioritize authoritative name/category/subCategory/productType over potentially stale slug
    const primaryParts = [
      textOrProd.name,
      textOrProd.category,
      textOrProd.subCategory,
      textOrProd.productType
    ].filter(Boolean);
    combined = (primaryParts.length > 0 ? primaryParts.join(" ") : String(textOrProd.slug || textOrProd.id || ""))
      .toLowerCase()
      .replace(/[-_]+/g, " ");
  }

  if (!combined.trim()) return "general";

  if (/\b(mala|malas|kantha|rosary|japa|jaap)\b/i.test(combined) || /\b108\b/.test(combined)) {
    return "mala";
  }
  if (/\b(bracelet|bracelets|wristlet|wrist|kada|bangle)\b/i.test(combined)) {
    return "bracelet";
  }
  if (/\b(pendant|pendants|kavach|locket|amulet)\b/i.test(combined)) {
    return "pendant";
  }
  if (/\b(yantra|yantram|shri\s*yantra)\b/i.test(combined)) {
    return "yantra";
  }
  if (/\b(idol|idols|murti|statue|shivling|lingam|shaligram)\b/i.test(combined)) {
    return "idol";
  }
  if (/\b(camphor|kapoor|dhoop|agarbatti|incense|bhasma|vibhuti|attar|diya|ghee|samagri|gangajal|hawan)\b/i.test(combined)) {
    return "puja";
  }
  if (/\b(gauri\s*shankar|garbh\s*gauri|trijuti)\b/i.test(combined)) {
    return "gauri_shankar";
  }

  const mukhiNums = extractMukhiNumbers(textOrProd);
  if (mukhiNums.length > 1 || /\b(combo|combination|pack\s*of|pair\s*of)\b/i.test(combined)) {
    return "combo";
  }
  if (mukhiNums.length === 1) {
    return "single_bead";
  }
  if (/\b(ganesh|ganesha)\b/i.test(combined)) {
    return "ganesh";
  }
  return "general";
}

const DISTINCTIVE_VARIETY_TOKENS = [
  "karungali",
  "ebony",
  "tulsi",
  "sphatik",
  "quartz",
  "crystal",
  "vaijayanti",
  "chandan",
  "raktachandan",
  "sandalwood",
  "haldi",
  "turmeric",
  "kamalgatta",
  "hakik",
  "agate",
  "pyrite",
  "amethyst",
  "citrine",
  "lapis",
  "tiger",
  "parad",
  "siddha",
  "navratna",
  "gauri",
  "trijuti",
  "garbh",
  "savar",
  "bhadraksha",
  "kapoor",
  "camphor",
  "dhoop",
  "agarbatti",
  "bhasma",
  "vibhuti",
  "attar",
  "shivling",
  "shaligram",
  "mahakal",
  "trishul",
  "damru",
  "kalash",
  "shankh"
];

export function extractDistinctiveTokens(textOrProd) {
  let text = "";
  const kind = detectProductKind(textOrProd);
  if (typeof textOrProd === "string" || typeof textOrProd === "number") {
    text = String(textOrProd).toLowerCase().replace(/[-_]+/g, " ");
  } else if (textOrProd && typeof textOrProd === "object") {
    text = [textOrProd.name, textOrProd.category, textOrProd.subCategory]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .replace(/[-_]+/g, " ");
    if (!text) {
      text = String(textOrProd.slug || "").toLowerCase().replace(/[-_]+/g, " ");
    }
  }

  const found = [];
  for (const tok of DISTINCTIVE_VARIETY_TOKENS) {
    if (tok === "crystal") continue; // Handled below so "Sphatik Crystal" or "Pyrite Crystal" doesn't require "crystal" in slug
    if (new RegExp(`\\b${tok}\\b`, "i").test(text)) {
      const canonical =
        tok === "ebony" ? "karungali" :
        tok === "quartz" ? "sphatik" :
        tok === "turmeric" ? "haldi" :
        tok === "agate" ? "hakik" :
        tok === "camphor" ? "kapoor" :
        tok === "sandalwood" ? "chandan" :
        tok;
      if (!found.includes(canonical)) found.push(canonical);
    }
  }

  if (/\bcrystal\b/i.test(text)) {
    const hasSpecificStone = found.some((t) =>
      ["sphatik", "hakik", "pyrite", "amethyst", "citrine", "lapis", "tiger", "navratna"].includes(t)
    );
    if (!hasSpecificStone && !found.includes("crystal")) {
      found.push("crystal");
    }
  }

  // Only treat deity/style tokens like ganesh/hanuman/indra/chakra as distinctive identity tokens when NOT a numbered single Mukhi bead
  // (e.g. 8 Mukhi mentions Ganesh, 11/14 Mukhi mention Hanuman, 13 Mukhi mentions Indra)
  if (kind !== "single_bead") {
    if (/\b(ganesh|ganesha)\b/i.test(text) && !found.includes("ganesh")) {
      found.push("ganesh");
    }
    if (/\b(hanuman|bajrang)\b/i.test(text) && !found.includes("hanuman")) {
      found.push("hanuman");
    }
    if (/\bindra\b/i.test(text) && !found.includes("indra")) {
      found.push("indra");
    }
    if (/\bchakra\b/i.test(text) && !found.includes("chakra")) {
      found.push("chakra");
    }
  }

  return found;
}

export function isProductSlugHealthy(product) {
  if (!product || typeof product !== "object") return false;
  const rawSlug = String(product.slug || "").trim().toLowerCase();
  if (!rawSlug) return false;
  const rawName = String(product.name || "").trim();
  if (!rawName || rawSlug === slugifyProductName(rawName)) return true;

  const nameKind = detectProductKind({ name: rawName, category: product.category, subCategory: product.subCategory });
  const slugKind = detectProductKind(rawSlug);
  if (nameKind !== "general" && slugKind !== "general" && nameKind !== slugKind) {
    return false;
  }

  const nameMukhis = extractMukhiNumbers({ name: rawName, mukhi: product.mukhi });
  const slugMukhis = extractMukhiNumbers(rawSlug);
  if (nameMukhis.length > 0 && slugMukhis.length > 0 && nameMukhis.join(",") !== slugMukhis.join(",")) {
    return false;
  }
  if (nameKind === "single_bead" && nameMukhis.length === 1 && slugMukhis.length === 0) {
    return false;
  }

  const nameVarieties = extractDistinctiveTokens({ name: rawName, category: product.category, subCategory: product.subCategory });
  const slugVarieties = extractDistinctiveTokens(rawSlug);
  for (const v of nameVarieties) {
    if (!slugVarieties.includes(v)) return false;
  }
  for (const sv of slugVarieties) {
    if (!nameVarieties.includes(sv)) return false;
  }

  return true;
}

export function buildHealthyProductSlug(product, usedSlugs = new Set()) {
  if (!product) return "";
  const pId = String(product.id || product._id || "").trim();
  const currentSlug = String(product.slug || "").trim().toLowerCase();

  let baseSlug = "";
  if (currentSlug && isProductSlugHealthy(product)) {
    baseSlug = slugifyProductName(currentSlug);
  } else if (product.name) {
    baseSlug = slugifyProductName(product.name);
  } else {
    baseSlug = slugifyProductName(pId);
  }

  if (!baseSlug) baseSlug = slugifyProductName(pId) || `product-${Date.now()}`;

  if (!usedSlugs.has(baseSlug)) {
    usedSlugs.add(baseSlug);
    return baseSlug;
  }

  const idSuffix = slugifyProductName(pId);
  const candidateWithId = idSuffix && !baseSlug.endsWith(`-${idSuffix}`)
    ? `${baseSlug}-${idSuffix}`
    : `${baseSlug}-2`;

  if (!usedSlugs.has(candidateWithId)) {
    usedSlugs.add(candidateWithId);
    return candidateWithId;
  }

  let counter = 2;
  while (usedSlugs.has(`${baseSlug}-${counter}`)) {
    counter++;
  }
  const finalSlug = `${baseSlug}-${counter}`;
  usedSlugs.add(finalSlug);
  return finalSlug;
}

export function areProductAndTargetCompatible(product, targetRaw = "", strippedRaw = "") {
  if (!product) return false;
  const t = String(targetRaw || "").toLowerCase().trim();
  const s = String(strippedRaw || stripSeoSlugMarketingModifiers(t)).toLowerCase().trim();
  if (!t && !s) return true;
  if (t && t === String(product.slug || "").toLowerCase() && isProductSlugHealthy(product)) return true;

  const pId = String(product.id || "").toLowerCase().trim();
  const pMongoId = String(product._id || "").toLowerCase().trim();
  const cleanId = t.replace(/^(product-card-|product-)/, "");

  // 1. Direct ID or Mongo _id match is always authoritative
  if (
    (pId && (pId === t || pId === cleanId || (s && pId === s && /^[0-9a-f]{24}$|^prod-|^mala$|^ganesh$|^gauri-shankar$/i.test(pId)))) ||
    (pMongoId && (pMongoId === t || pMongoId === cleanId || pMongoId === s))
  ) {
    return true;
  }

  // 2. Numeric ID match (e.g. "/product/5" -> id: "5") ONLY when target is purely that ID or single_bead
  const targetKind = detectProductKind(t || s);
  const prodKind = detectProductKind(product);
  if (pId && (pId === s || `p${pId}` === s) && targetKind === prodKind) {
    return true;
  }

  // 3. Enforce strict Product Kind boundary (Mala vs Single Bead vs Bracelet vs Idol vs Yantra vs Puja)
  if (targetKind !== "general" && prodKind !== "general" && targetKind !== prodKind) {
    return false;
  }
  if (targetKind === "mala" && prodKind !== "mala") return false;
  if (prodKind === "mala" && targetKind !== "mala") return false;
  if (targetKind === "bracelet" && prodKind !== "bracelet") return false;
  if (prodKind === "bracelet" && targetKind !== "bracelet") return false;

  // 4. Enforce Distinctive Variety / Material Token compatibility (Karungali vs Tulsi vs Sphatik vs Siddha, etc.)
  const targetVarieties = extractDistinctiveTokens(t || s);
  const prodVarieties = extractDistinctiveTokens(product);

  if (targetVarieties.length > 0) {
    for (const tv of targetVarieties) {
      if (!prodVarieties.includes(tv)) return false;
    }
  }
  if (prodVarieties.length > 0) {
    for (const pv of prodVarieties) {
      if (!targetVarieties.includes(pv)) return false;
    }
  }

  // 5. Enforce Mukhi Number compatibility
  const targetMukhis = extractMukhiNumbers(t || s);
  const prodMukhis = extractMukhiNumbers(product);

  if (targetMukhis.length > 0) {
    if (prodMukhis.length === 0) return false;
    if (targetMukhis.join(",") !== prodMukhis.join(",")) return false;
  } else if (prodMukhis.length > 0) {
    // Target has NO Mukhi number (e.g. "karungali-mala", "siddha-mala", "ganesh-rudraksha", "rudraksha-mala-108-beads")
    // Never match a numbered single bead when target has no Mukhi number
    if (prodKind === "single_bead") {
      return false;
    }
    if (prodKind === "combo" && targetVarieties.length === 0) {
      return false;
    }
    // For generic Malas/Bracelets without a variety token or Mukhi number in the URL:
    // Only allow matching standard 5-Mukhi Mala, not a specific e.g. 7-Mukhi or 11-Mukhi Mala
    if (targetVarieties.length === 0 && (prodMukhis.length !== 1 || prodMukhis[0] !== 5)) {
      return false;
    }
  }

  return true;
}

function computeTokenOverlapScore(product, targetRaw, strippedRaw) {
  const stopWords = new Set([
    "the", "and", "for", "with", "from", "buy", "online", "original", "authentic",
    "pure", "real", "natural", "certified", "lab", "aura", "rudraksha", "nepali",
    "nepal", "bead", "beads", "sacred", "consecrated", "vedic", "energized"
  ]);
  const tokenize = (str) =>
    String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stopWords.has(w));

  const targetTokens = tokenize(strippedRaw || targetRaw);
  if (targetTokens.length === 0) return 0;

  const prodTokens = new Set([
    ...tokenize(product.name),
    ...tokenize(isProductSlugHealthy(product) ? product.slug : ""),
    ...tokenize(product.category),
    ...tokenize(product.subCategory)
  ]);

  let matched = 0;
  for (const tk of targetTokens) {
    if (prodTokens.has(tk)) matched++;
  }
  return matched * 150;
}

export function pickBestProductCandidate(candidates = [], targetRaw = "", strippedRaw = "") {
  const valid = (Array.isArray(candidates) ? candidates : []).filter(Boolean);
  if (valid.length === 0) return null;

  const t = String(targetRaw || "").toLowerCase().trim().replace(/^\/+|\/+$/g, "").split("?")[0];
  const s = String(strippedRaw || (t ? stripSeoSlugMarketingModifiers(t) : "")).toLowerCase().trim();

  // When no target is specified (e.g. generic candidate ranking), rank by media, stock, price, and recency
  if (!t && !s) {
    if (valid.length === 1) return valid[0];
    return [...valid].sort((a, b) => {
      const score = (p) => {
        let pts = 0;
        if (hasRealProductMedia(p)) pts += 1000;
        if (Number(p.stock ?? 1) > 0) pts += 50;
        if (Number(p.price) > 0) pts += 20;
        return pts;
      };
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      const timeA = a?.updatedAt ? new Date(a.updatedAt).getTime() : (a?.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b?.updatedAt ? new Date(b.updatedAt).getTime() : (b?.createdAt ? new Date(b.createdAt).getTime() : 0);
      return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
    })[0];
  }

  const compatible = valid.filter((p) => areProductAndTargetCompatible(p, t, s));
  if (compatible.length === 0) return null;
  if (compatible.length === 1) return compatible[0];

  const cleanId = t.replace(/^(product-card-|product-)/, "");

  return [...compatible].sort((a, b) => {
    const score = (p) => {
      let pts = 0;
      const pId = String(p.id || "").toLowerCase().trim();
      const pMongoId = String(p._id || "").toLowerCase().trim();
      const pSlug = isProductSlugHealthy(p) ? String(p.slug || "").toLowerCase().trim() : "";
      const pStrippedSlug = pSlug ? stripSeoSlugMarketingModifiers(pSlug) : "";
      const pNameSlug = slugifyProductName(p.name);
      const pStrippedNameSlug = stripSeoSlugMarketingModifiers(pNameSlug);

      if (pId === t || pId === cleanId || (pMongoId && (pMongoId === t || pMongoId === cleanId))) {
        pts += 5000;
      }
      if (pSlug && (pSlug === t || pSlug === cleanId)) {
        pts += 4000;
      } else if (pNameSlug && (pNameSlug === t || pNameSlug === cleanId)) {
        pts += 3500;
      } else if (s && ((pSlug && pSlug === s) || (pStrippedSlug && pStrippedSlug === s) || (pNameSlug && pNameSlug === s) || (pStrippedNameSlug && pStrippedNameSlug === s))) {
        pts += 2500;
      }

      pts += computeTokenOverlapScore(p, t, s);

      if (hasRealProductMedia(p)) pts += 1000;
      if (Number(p.stock ?? 1) > 0) pts += 50;
      if (Number(p.price) > 0) pts += 20;
      return pts;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    const timeA = a?.updatedAt ? new Date(a.updatedAt).getTime() : (a?.createdAt ? new Date(a.createdAt).getTime() : 0);
    const timeB = b?.updatedAt ? new Date(b.updatedAt).getTime() : (b?.createdAt ? new Date(b.createdAt).getTime() : 0);
    return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
  })[0];
}

/**
 * Resolves a product from an in-memory or seed catalog by ID, slug, or slugified name
 */
export function matchProductFromCatalog(catalog = [], idOrSlug) {
  if (!Array.isArray(catalog) || !idOrSlug) return null;
  let raw = String(idOrSlug).trim();
  try {
    raw = decodeURIComponent(raw);
  } catch (_) {}
  const target = raw.toLowerCase().replace(/^\/+|\/+$/g, "").split("?")[0];
  const cleanId = target.replace(/^(product-card-|product-)/, "");
  const strippedTarget = stripSeoSlugMarketingModifiers(target);

  const isPublicItem = (p) => {
    if (!p) return false;
    const s = String(p.status || "Published").toLowerCase();
    return s !== "draft" && s !== "inactive" && s !== "archived";
  };

  // 1. Direct exact match on id, _id, or healthy slug
  const exactMatches = catalog.filter(p => {
    if (!isPublicItem(p)) return false;
    const pId = String(p.id || "").toLowerCase();
    const pMongoId = String(p._id || "").toLowerCase();
    if (pId === target || pId === cleanId || (pMongoId && (pMongoId === target || pMongoId === cleanId))) {
      return true;
    }
    if (pId === strippedTarget && areProductAndTargetCompatible(p, target, strippedTarget)) {
      return true;
    }
    if (p.slug && isProductSlugHealthy(p)) {
      const pSlug = String(p.slug).toLowerCase();
      if (pSlug === target || pSlug === cleanId) return true;
      if ((pSlug === strippedTarget || stripSeoSlugMarketingModifiers(pSlug) === strippedTarget) && areProductAndTargetCompatible(p, target, strippedTarget)) {
        return true;
      }
    }
    return false;
  });
  if (exactMatches.length > 0) return pickBestProductCandidate(exactMatches, target, strippedTarget);

  // 2. Slugified name match (strictly validated by compatibility — no blind prefix collisions)
  const nameMatches = catalog.filter(p => {
    if (!isPublicItem(p) || !p.name) return false;
    if (!areProductAndTargetCompatible(p, target, strippedTarget)) return false;
    const slugName = slugifyProductName(p.name);
    const strippedName = stripSeoSlugMarketingModifiers(slugName);
    return (
      slugName === target ||
      slugName === strippedTarget ||
      (strippedName && strippedName === strippedTarget) ||
      (strippedTarget.length >= 6 && (slugName.startsWith(`${strippedTarget}-`) || strippedTarget.startsWith(`${slugName}-`)))
    );
  });
  if (nameMatches.length > 0) return pickBestProductCandidate(nameMatches, target, strippedTarget);

  // 3. Compatible Mukhi number match (e.g. "5-mukhi-rudraksha" or "5-mukhi-rudraksha-mala")
  const targetMukhis = extractMukhiNumbers(target);
  if (targetMukhis.length > 0) {
    const mukhiMatches = catalog.filter(p => {
      if (!isPublicItem(p)) return false;
      return areProductAndTargetCompatible(p, target, strippedTarget);
    });
    if (mukhiMatches.length > 0) return pickBestProductCandidate(mukhiMatches, target, strippedTarget);
  }

  // 4. Compatible category/variety match (Mala, Bracelet, Gauri Shankar, Ganesh, etc.)
  const compatiblePool = catalog.filter(p => isPublicItem(p) && areProductAndTargetCompatible(p, target, strippedTarget));
  if (compatiblePool.length > 0) {
    const targetKind = detectProductKind(target);
    const targetVarieties = extractDistinctiveTokens(target);
    if (targetKind !== "general" || targetVarieties.length > 0) {
      const filtered = compatiblePool.filter(p => {
        if (targetKind !== "general" && detectProductKind(p) !== targetKind) return false;
        if (computeTokenOverlapScore(p, target, strippedTarget) > 0) return true;
        if (targetKind === "mala" && targetVarieties.length === 0 && String(p.id).toLowerCase() === "mala") return true;
        return false;
      });
      if (filtered.length > 0) return pickBestProductCandidate(filtered, target, strippedTarget);
    }
  }

  return null;
}

// Fast in-memory SEO product lookup cache (30s TTL) to eliminate repeated MongoDB round-trips on Meta Ads traffic spikes
const seoProductCache = new Map();
const SEO_PRODUCT_CACHE_TTL_MS = 30 * 1000;

export function invalidateSeoProductCache(keyOrSlug = null) {
  if (!keyOrSlug) {
    seoProductCache.clear();
    return;
  }
  const clean = String(keyOrSlug).toLowerCase().trim();
  const stripped = stripSeoSlugMarketingModifiers(clean);
  seoProductCache.delete(clean);
  seoProductCache.delete(stripped);
}

/**
 * Find single product for SEO metadata by ID or Slug
 */
export async function findProductForSeo(idOrSlug) {
  if (!idOrSlug) return null;
  let raw = String(idOrSlug).trim();
  try {
    raw = decodeURIComponent(raw);
  } catch (_) {}
  const clean = raw.toLowerCase().replace(/^\/+|\/+$/g, "").split("?")[0];
  const cleanId = clean.replace(/^(product-card-|product-)/, "");
  const strippedSlug = stripSeoSlugMarketingModifiers(clean);

  const dbReady = isDbConnected();

  // 1. Check fast in-memory SEO product cache first (never serve placeholder from cache if DB is connected)
  const cachedEntry = seoProductCache.get(clean) || seoProductCache.get(strippedSlug);
  if (cachedEntry && Date.now() < cachedEntry.expiry && areProductAndTargetCompatible(cachedEntry.product, clean, strippedSlug)) {
    if (!dbReady || hasRealProductMedia(cachedEntry.product)) {
      return cachedEntry.product;
    }
  }

  // 2. Check live inMemoryStore.products ONLY when already synced from MongoDB
  if (inMemoryStore?.isProductsSyncedFromDb && Array.isArray(inMemoryStore?.products) && inMemoryStore.products.length > 0) {
    const fastMemMatch =
      matchProductFromCatalog(inMemoryStore.products, clean) ||
      matchProductFromCatalog(inMemoryStore.products, strippedSlug);
    if (fastMemMatch && (!dbReady || hasRealProductMedia(fastMemMatch))) {
      seoProductCache.set(clean, { product: fastMemMatch, expiry: Date.now() + SEO_PRODUCT_CACHE_TTL_MS });
      return fastMemMatch;
    }
  }

  if (!isDbConnected()) {
    try {
      await Promise.race([
        connectDB(),
        new Promise(resolve => setTimeout(resolve, 1500))
      ]);
    } catch (_) {}
  }

  const publicVisibilityFilter = {
    status: { $nin: ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"] }
  };

  if (isDbConnected()) {
    try {
      const isMongoId = /^[0-9a-fA-F]{24}$/.test(clean) || /^[0-9a-fA-F]{24}$/.test(cleanId) || /^[0-9a-fA-F]{24}$/.test(strippedSlug);
      const escapeForRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      // Strategy 1: Exact ID, Slug, or Mongo _id match
      let candidates = await Product.find({
        ...publicVisibilityFilter,
        $or: [
          { id: clean },
          { id: cleanId },
          { id: strippedSlug },
          { slug: clean },
          { slug: cleanId },
          { slug: strippedSlug },
          ...(strippedSlug ? [{ slug: { $regex: new RegExp(`^${escapeForRegex(strippedSlug)}$`, "i") } }] : []),
          ...(isMongoId ? [{ _id: clean }, { _id: cleanId }, { _id: strippedSlug }] : [])
        ]
      }).limit(20).lean();

      let product = pickBestProductCandidate(candidates, clean, strippedSlug);
      if (product) {
        seoProductCache.set(clean, { product, expiry: Date.now() + SEO_PRODUCT_CACHE_TTL_MS });
        return product;
      }

      // Strategy 2: Full published MongoDB catalog scan using strict matchProductFromCatalog
      const allDbPublicProds = await Product.find(publicVisibilityFilter).lean();
      if (Array.isArray(allDbPublicProds) && allDbPublicProds.length > 0) {
        inMemoryStore.products = allDbPublicProds;
        inMemoryStore.isProductsSyncedFromDb = true;
        product =
          matchProductFromCatalog(allDbPublicProds, clean) ||
          matchProductFromCatalog(allDbPublicProds, strippedSlug);
        if (product) {
          seoProductCache.set(clean, { product, expiry: Date.now() + SEO_PRODUCT_CACHE_TTL_MS });
          return product;
        }
      }
    } catch (err) {
      console.warn("[SEO] Notice in findProductForSeo DB query:", err?.message || err);
    }
  }

  // Only check synced in-memory DB catalog; NEVER inject demo defaultProducts into SSR HTML
  if (inMemoryStore?.isProductsSyncedFromDb && Array.isArray(inMemoryStore?.products) && inMemoryStore.products.length > 0) {
    const syncedMatch =
      matchProductFromCatalog(inMemoryStore.products, clean) ||
      matchProductFromCatalog(inMemoryStore.products, strippedSlug);
    if (syncedMatch) {
      seoProductCache.set(clean, { product: syncedMatch, expiry: Date.now() + SEO_PRODUCT_CACHE_TTL_MS });
      return syncedMatch;
    }
  }
  return null;
}

const LEGACY_LONG_PRODUCT_SLUGS = {
  "premium-1-mukhi-rudraksha-authentic-lab-certified-aura-rudraksha": "1-mukhi-rudraksha",
  "2-mukhi-rudraksha-authentic-lab-certified-bead-aura-rudraksha": "2-mukhi-rudraksha",
  "3-mukhi-rudraksha-nepali-original-3-mukhi-rudraksha": "3-mukhi-rudraksha",
  "4-mukhi-rudraksha-nepali-authentic-lab-certified-aura-rudraksha": "4-mukhi-rudraksha",
  "5-mukhi-rudraksha-nepali-original-lab-certified-buy-online": "5-mukhi-rudraksha",
  "buy-original-5-mukhi-rudraksha-nepali-online-lab-certified": "5-mukhi-rudraksha",
  "buy-original-6-mukhi-rudraksha-nepali-online-lab-certified": "6-mukhi-rudraksha",
  "buy-original-7-mukhi-rudraksha-nepali-online-lab-certified": "7-mukhi-rudraksha",
  "buy-original-8-mukhi-rudraksha-nepali-online-lab-certified": "8-mukhi-rudraksha",
  "buy-original-9-mukhi-rudraksha-nepali-online-lab-certified": "9-mukhi-rudraksha",
  "buy-original-10-mukhi-rudraksha-nepali-online-lab-certified": "10-mukhi-rudraksha",
  "buy-original-11-mukhi-rudraksha-nepali-online-lab-certified": "11-mukhi-rudraksha",
  "buy-original-12-mukhi-rudraksha-nepali-online-lab-certified": "12-mukhi-rudraksha",
  "buy-original-13-mukhi-rudraksha-nepali-online-lab-certified": "13-mukhi-rudraksha",
  "buy-original-14-mukhi-rudraksha-nepali-online-lab-certified": "14-mukhi-rudraksha"
};

/**
 * Resolve clean, short canonical product slug (eliminates canonical redirect loops)
 */
export function getCanonicalProductSlug(product) {
  if (!product) return "";
  const rawSlug = String(product.slug || "").trim().toLowerCase();
  if (rawSlug && LEGACY_LONG_PRODUCT_SLUGS[rawSlug]) {
    return LEGACY_LONG_PRODUCT_SLUGS[rawSlug];
  }
  if (rawSlug) {
    // Strip common SEO marketing tails so canonical always matches short clean URL
    const cleaned = rawSlug
      .replace(/^(?:buy-original-|buy-authentic-|buy-|premium-)+/i, "")
      .replace(/(?:-nepali-original-lab-certified-buy-online|-nepali-online-lab-certified|-authentic-lab-certified-bead-aura-rudraksha|-nepali-authentic-lab-certified-aura-rudraksha|-authentic-lab-certified-aura-rudraksha|-lab-certified-buy-online|-buy-online|-online-lab-certified|-aura-rudraksha)+$/i, "")
      .replace(/^-+|-+$/g, "");
    if (cleaned) return cleaned;
  }
  return String(product.id || product._id || "").trim();
}

/**
 * Strip SEO marketing suffixes like "| Buy Online" from display titles/H1s
 */
export function cleanProductDisplayName(name) {
  const raw = String(name || "").trim();
  if (!raw) return "Authentic Sacred Rudraksha";
  if (/^\d{1,2}$/.test(raw)) return `${raw} Mukhi Rudraksha`;
  return raw
    .replace(/\s*\|\s*(?:buy\s+online|online|aura\s+rudraksha|lab\s+certified|best\s+price).*$/i, "")
    .replace(/\s*[-—–]\s*buy\s+online.*$/i, "")
    .trim();
}

/**
 * Strictly format a date into W3C ISO-8601 (YYYY-MM-DD) for XML sitemaps
 */
export function formatW3cSitemapDate(value) {
  const fallback = new Date().toISOString().slice(0, 10);
  if (!value) return fallback;
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const str = String(value).trim();
  const isoMatch = str.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return fallback;
}

/**
 * Generate XML Sitemap string
 */
export async function generateSitemapXml(req) {
  const baseUrl = getSiteBaseUrl(req);
  const now = formatW3cSitemapDate(new Date());
  const products = await getPublicProductsForSeo();

  // Compute live published Mukhi numbers so sitemap only emits Mukhi categories with live products
  const liveMukhis = new Set();
  for (const p of (products || [])) {
    if (!p) continue;
    const mukhiText = `${p.mukhi || ""} ${p.name || ""} ${p.slug || ""}`;
    const match = mukhiText.match(/(?:^|[^0-9])([1-9]|1[0-9]|20|21)\s*-?\s*mukhi\b/i);
    if (match) liveMukhis.add(Number(match[1]));
  }

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n';
  xml += '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n';

  // 1. Homepage
  xml += '  <url>\n';
  xml += `    <loc>${baseUrl}/</loc>\n`;
  xml += `    <lastmod>${now}</lastmod>\n`;
  xml += '    <changefreq>daily</changefreq>\n';
  xml += '    <priority>1.0</priority>\n';
  xml += '  </url>\n';

  const effectiveMukhis = liveMukhis.size > 0
    ? liveMukhis
    : new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);

  // 2. High-Intent Category & Sacred Guide Landing Pages
  for (const [routePath, meta] of Object.entries(CATEGORIES_SEO_REGISTRY)) {
    const mukhiRouteMatch = routePath.match(/^\/rudraksha\/([1-9]|1[0-9]|20|21)-mukhi$/i);
    if (mukhiRouteMatch && !effectiveMukhis.has(Number(mukhiRouteMatch[1]))) {
      continue;
    }
    xml += '  <url>\n';
    xml += `    <loc>${baseUrl}${routePath}</loc>\n`;
    xml += `    <lastmod>${now}</lastmod>\n`;
    xml += `    <changefreq>${meta.changefreq || "weekly"}</changefreq>\n`;
    xml += `    <priority>${meta.priority || "0.8"}</priority>\n`;
    xml += '  </url>\n';
  }

  // 3. Dynamic Published Products from MongoDB / Catalog (using clean canonical short slugs)
  const seenProdUrls = new Set();
  for (const p of (products || [])) {
    if (!p) continue;
    const rawName = String(p.name || "").trim();
    if (/^\d{1,2}$/.test(rawName)) continue; // Skip malformed placeholder numeric-only entries
    const canonicalSlug = getCanonicalProductSlug(p);
    if (!canonicalSlug) continue;
    const prodUrl = `${baseUrl}/product/${canonicalSlug}`;
    if (seenProdUrls.has(prodUrl)) continue;
    seenProdUrls.add(prodUrl);

    const lastMod = formatW3cSitemapDate(p.updatedAt);
    const rawImgList = (Array.isArray(p.images) && p.images.length > 0) ? p.images : [p.img || SEO_BRAND.defaultImage];
    const rasterImgs = rawImgList.filter(url => typeof url === "string" && url && !url.toLowerCase().endsWith(".svg") && !url.includes("placeholder.svg"));
    const imgUrl = rasterImgs[0] || SEO_BRAND.defaultImage;
    const fullImgUrl = imgUrl.startsWith("http") ? imgUrl : `${baseUrl}${imgUrl.startsWith("/") ? "" : "/"}${imgUrl}`;

    xml += '  <url>\n';
    xml += `    <loc>${escapeXml(prodUrl)}</loc>\n`;
    xml += `    <lastmod>${lastMod}</lastmod>\n`;
    xml += '    <changefreq>daily</changefreq>\n';
    xml += '    <priority>0.9</priority>\n';
    if (fullImgUrl) {
      xml += '    <image:image>\n';
      xml += `      <image:loc>${escapeXml(fullImgUrl)}</image:loc>\n`;
      xml += `      <image:title>${escapeXml(cleanProductDisplayName(p.name))}</image:title>\n`;
      xml += '    </image:image>\n';
    }
    xml += '  </url>\n';
  }

  xml += '</urlset>';
  return xml;
}

/**
 * Generate Google Merchant Center Product Feed XML (RSS 2.0 with g: namespace)
 * Complies with Google Merchant Center feed specifications for Free Listings & Shopping Ads
 */
export async function generateMerchantFeedXml(req) {
  const baseUrl = getSiteBaseUrl(req);
  const products = await getPublicProductsForSeo();

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n';
  xml += '  <channel>\n';
  xml += '    <title>Aura Rudraksha — Authentic Lab Certified Rudraksha &amp; Malas</title>\n';
  xml += `    <link>${baseUrl}</link>\n`;
  xml += '    <description>100% Genuine Lab-Certified Nepali and Indonesian Rudraksha Beads, Consecrated Japa Malas, and Sacred Spiritual Items</description>\n';

  for (const p of products) {
    if (!p) continue;
    const slugOrId = getCanonicalProductSlug(p);
    if (!slugOrId) continue;
    const prodUrl = `${baseUrl}/product/${slugOrId}`;
    const rawImgList = (Array.isArray(p.images) && p.images.length > 0) ? p.images : [p.img || SEO_BRAND.defaultImage];
    const rasterImgs = rawImgList.filter(url => typeof url === "string" && url && !url.toLowerCase().endsWith(".svg") && !url.includes("placeholder.svg"));
    const imgList = rasterImgs.length > 0 ? rasterImgs : [SEO_BRAND.defaultImage];
    const primaryImg = imgList[0];
    const fullPrimaryImg = primaryImg.startsWith("http") ? primaryImg : `${baseUrl}${primaryImg.startsWith("/") ? "" : "/"}${primaryImg}`;
    const inStock = (p.stock === undefined || Number(p.stock) > 0) && p.status !== "Out of Stock";
    
    const priceVal = Number(p.price) || 0;
    const mrpVal = Number(p.mrp || p.comparePrice) || 0;
    const hasDiscount = mrpVal > priceVal;

    const prodName = p.name || "Authentic Rudraksha Bead";
    const desc = p.description || p.highlight || `${prodName} - 100% authentic energized sacred Rudraksha bead with lab certificate. Consecrated with holy Ganga Jal and Vedic Beej Mantras.`;
    const cleanDesc = desc.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

    // Clean, natural title for Google Shopping
    const title = prodName.includes("Aura") ? prodName : `${prodName} — Authentic Lab Certified`;
    const itemId = String(p.id || p._id || p.slug);

    xml += '    <item>\n';
    xml += `      <g:id>${escapeXml(itemId)}</g:id>\n`;
    xml += `      <g:title>${escapeXml(title.slice(0, 150))}</g:title>\n`;
    xml += `      <g:description>${escapeXml(cleanDesc.slice(0, 5000))}</g:description>\n`;
    xml += `      <g:link>${escapeXml(prodUrl)}</g:link>\n`;
    xml += `      <g:image_link>${escapeXml(fullPrimaryImg)}</g:image_link>\n`;

    // Additional gallery images
    if (imgList.length > 1) {
      for (let i = 1; i < Math.min(imgList.length, 6); i++) {
        const extraImg = imgList[i];
        if (extraImg) {
          const fullExtraImg = extraImg.startsWith("http") ? extraImg : `${baseUrl}${extraImg.startsWith("/") ? "" : "/"}${extraImg}`;
          xml += `      <g:additional_image_link>${escapeXml(fullExtraImg)}</g:additional_image_link>\n`;
        }
      }
    }

    xml += `      <g:condition>new</g:condition>\n`;
    xml += `      <g:availability>${inStock ? "in_stock" : "out_of_stock"}</g:availability>\n`;

    // Show strike-through compare price if discount exists
    if (hasDiscount) {
      xml += `      <g:price>${mrpVal.toFixed(2)} INR</g:price>\n`;
      xml += `      <g:sale_price>${priceVal.toFixed(2)} INR</g:sale_price>\n`;
    } else {
      xml += `      <g:price>${priceVal.toFixed(2)} INR</g:price>\n`;
    }

    xml += `      <g:brand>${escapeXml(SEO_BRAND.name)}</g:brand>\n`;
    xml += `      <g:checkout_link_template>${escapeXml(`${baseUrl}/checkout?productId=${itemId}`)}</g:checkout_link_template>\n`;
    xml += `      <g:google_product_category>505374</g:google_product_category>\n`;
    xml += `      <g:product_type>Religious &amp; Ceremonial &gt; Religious Items &gt; Rudraksha Beads</g:product_type>\n`;
    xml += `      <g:identifier_exists>no</g:identifier_exists>\n`;
    xml += `      <g:material>Natural Sacred Rudraksha Seed</g:material>\n`;
    xml += `      <g:country_of_origin>${p.origin?.toLowerCase().includes("indonesia") ? "ID" : "NP"}</g:country_of_origin>\n`;
    xml += '      <g:shipping>\n';
    xml += '        <g:country>IN</g:country>\n';
    xml += '        <g:service>Insured Express Delivery</g:service>\n';
    xml += '        <g:price>0.00 INR</g:price>\n';
    xml += '      </g:shipping>\n';
    xml += '    </item>\n';
  }

  xml += '  </channel>\n';
  xml += '</rss>';
  return xml;
}

/**
 * Generate Robots.txt content
 */
export function generateRobotsTxt(req) {
  const baseUrl = getSiteBaseUrl(req);
  const lines = [
    "# Aura Rudraksha — Search engine and ad crawler directives",
    "User-agent: *",
    "User-agent: AdsBot-Google",
    "User-agent: AdsBot-Google-Mobile",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /account",
    "Disallow: /checkout",
    "Disallow: /cart",
    "Disallow: /orders",
    "Disallow: /order/",
    "Disallow: /my-orders",
    "Disallow: /payment",
    "Disallow: /login",
    "Disallow: /register",
    "Disallow: /signup",
    "Disallow: /sign-up",
    "Disallow: /forgot-password",
    "Disallow: /reset-password",
    "Disallow: /verify-email",
    "Disallow: /auth/",
    "Disallow: /profile",
    "Disallow: /wishlist",
    "Disallow: /customer",
    "Disallow: /api/",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    ""
  ];
  return lines.join("\n");
}

// React routes that use the generic storefront metadata rather than a category entry.
const GENERIC_STOREFRONT_PATHS = new Set([
  "/shop", "/shipping-policy", "/return-policy", "/privacy-policy", "/terms",
  "/cancellation", "/secure-payment", "/about", "/track-order", "/categories",
  "/wholesale", "/contact", "/aura-ai", "/mobile-design", "/rudraksha",
  "/rudraksha-calculator", "/rudraksha-recommendation", "/recommendation",
  "/rudraksha-for-rashi", "/how-to-wear-rudraksha", "/rudraksha-benefits",
  "/rudraksha-authenticity", "/rudraksha-care", "/verify-certificate", "/verify",
  "/japa", "/japa-counter", "/japa-mala", "/compare", "/rudraksha-compare",
  "/comparison", "/pran-pratishtha", "/pranpratishtha", "/dharan-vidhi",
  "/vedic-tools", "/tools", "/spiritual-tools", "/about-us", "/contact-us",
  "/track", "/refund-policy", "/terms-and-conditions", "/terms-of-service",
  "/faq", "/faqs"
]);

// Route-specific metadata & unique H1s for storefront pages
const STOREFRONT_ROUTE_META = {
  "/shop": {
    title: "Shop Authentic Lab-Certified Rudraksha & Sacred Malas | Aura Rudraksha",
    description: "Browse 100% genuine lab-certified Nepali & Indonesian Rudraksha beads (1–14 Mukhi), 108+1 Japa Malas, and sacred Vedic bracelets.",
    h1: "Shop Sacred Rudraksha & Vedic Malas"
  },
  "/categories": {
    title: "Explore Rudraksha Categories & Vedic Collections | Aura Rudraksha",
    description: "Browse sacred collections by Mukhi face, 108 Japa Malas, Rudraksha bracelets, and consecrated spiritual accessories.",
    h1: "Explore Sacred Rudraksha Categories"
  },
  "/about": {
    title: "About Aura Rudraksha — Authentic Himalayan Lineage & Lab Certification",
    description: "Learn how Aura Rudraksha sources genuine Nepal and Java Rudraksha beads, certifies every seed via X-ray lab testing, and performs Vedic Prana Pratishtha.",
    h1: "About Aura Rudraksha"
  },
  "/about-us": {
    title: "About Aura Rudraksha — Authentic Himalayan Lineage & Lab Certification",
    description: "Learn how Aura Rudraksha sources genuine Nepal and Java Rudraksha beads, certifies every seed via X-ray lab testing, and performs Vedic Prana Pratishtha.",
    h1: "About Aura Rudraksha"
  },
  "/contact": {
    title: "Contact Aura Rudraksha — Vedic Consultation & Customer Support",
    description: "Reach Aura Rudraksha customer care and Vedic Rudraksha specialists via phone, WhatsApp, or email for sizing, certification, and order support.",
    h1: "Contact Aura Rudraksha"
  },
  "/contact-us": {
    title: "Contact Aura Rudraksha — Vedic Consultation & Customer Support",
    description: "Reach Aura Rudraksha customer care and Vedic Rudraksha specialists via phone, WhatsApp, or email for sizing, certification, and order support.",
    h1: "Contact Aura Rudraksha"
  },
  "/track-order": {
    title: "Track Your Order — Live Insured Delivery Status | Aura Rudraksha",
    description: "Track your Aura Rudraksha parcel in real time using your order ID or registered phone number.",
    h1: "Track Your Sacred Order"
  },
  "/track": {
    title: "Track Your Order — Live Insured Delivery Status | Aura Rudraksha",
    description: "Track your Aura Rudraksha parcel in real time using your order ID or registered phone number.",
    h1: "Track Your Sacred Order"
  },
  "/verify-certificate": {
    title: "Verify Rudraksha Lab Certificate Online | Aura Rudraksha",
    description: "Verify the authenticity of your Aura Rudraksha government-approved laboratory certificate online by certificate number.",
    h1: "Verify Your Lab Certificate"
  },
  "/verify": {
    title: "Verify Rudraksha Lab Certificate Online | Aura Rudraksha",
    description: "Verify the authenticity of your Aura Rudraksha government-approved laboratory certificate online by certificate number.",
    h1: "Verify Your Lab Certificate"
  },
  "/aura-ai": {
    title: "Aura AI Pandit Ji — Free Vedic Rudraksha & Kundli Guidance",
    description: "Consult Aura AI Pandit Ji for personalized Mukhi Rudraksha suggestions based on your Rashi, Nakshatra, and birth chart.",
    h1: "Aura AI Pandit Ji — Vedic Rudraksha Guide"
  },
  "/vedic-tools": {
    title: "Free Vedic Spiritual Tools — Japa Counter, Mukhi Finder & Kundli | Aura Rudraksha",
    description: "Explore free devotional tools including the 108 Japa Counter, Rashi Rudraksha Finder, Mukhi Comparison, and Prana Pratishtha Vidhi.",
    h1: "Sacred Vedic Spiritual Tools"
  },
  "/japa": {
    title: "Digital 108 Rudraksha Japa Mala Counter | Aura Rudraksha",
    description: "Chant Om Namah Shivaya and track 108-bead mantra cycles with our tranquil digital Rudraksha Japa counter.",
    h1: "108 Rudraksha Japa Mala Counter"
  },
  "/compare": {
    title: "Compare Rudraksha Beads Side-by-Side (1–14 Mukhi) | Aura Rudraksha",
    description: "Compare ruling deities, planets, origins, and spiritual properties of different Mukhi Rudraksha beads side by side.",
    h1: "Compare Sacred Rudraksha Beads"
  },
  "/pran-pratishtha": {
    title: "Rudraksha Wearing Guide & Prana Pratishtha Vidhi | Aura Rudraksha",
    description: "Step-by-step Vedic wearing procedure, Beej Mantras, auspicious days, and care rules for consecrating your Rudraksha.",
    h1: "Prana Pratishtha & Wearing Guide"
  },
  "/wholesale": {
    title: "Wholesale Authentic Nepali Rudraksha & Malas | Aura Rudraksha",
    description: "Partner with Aura Rudraksha for lab-certified bulk Nepali Rudraksha beads, temple malas, and institutional spiritual supplies.",
    h1: "Wholesale Rudraksha & Bulk Inquiries"
  },
  "/shipping-policy": {
    title: "Shipping Policy — Free Insured Delivery Across India | Aura Rudraksha",
    description: "Read Aura Rudraksha's insured express shipping, dispatch timelines, and Cash on Delivery policy across India.",
    h1: "Shipping & Delivery Policy"
  },
  "/return-policy": {
    title: "7-Day Return & Exchange Policy | Aura Rudraksha",
    description: "Review our transparent 7-day return, replacement, and refund policy for lab-certified Rudraksha orders.",
    h1: "Return & Refund Policy"
  },
  "/privacy-policy": {
    title: "Privacy Policy | Aura Rudraksha",
    description: "Learn how Aura Rudraksha protects your personal, order, and payment information.",
    h1: "Privacy Policy"
  },
  "/terms": {
    title: "Terms & Conditions | Aura Rudraksha",
    description: "Terms of service governing purchases, certification guarantees, and storefront usage at Aura Rudraksha.",
    h1: "Terms & Conditions"
  },
  "/cancellation": {
    title: "Order Cancellation Policy | Aura Rudraksha",
    description: "Guidelines for cancelling an order before dispatch at Aura Rudraksha.",
    h1: "Order Cancellation Policy"
  },
  "/secure-payment": {
    title: "100% Secure Payments — UPI, Cards & COD | Aura Rudraksha",
    description: "Details on 256-bit SSL encrypted UPI, Credit/Debit Card, NetBanking, and Cash on Delivery payments at Aura Rudraksha.",
    h1: "Secure Payment Guarantee"
  }
};

/**
 * Resolve full SEO metadata for a requested path
 */
export async function resolveSeoData(pathname, req) {
  const baseUrl = getSiteBaseUrl(req);
  const cleanPath = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  // Redirect bare /product or /product/ to /shop with 301
  if (cleanPath.toLowerCase() === "/product") {
    return {
      status: 301,
      redirectUrl: "/shop",
      title: "Shop Sacred Rudraksha | Aura Rudraksha",
      description: "Browse authentic lab-certified Rudraksha beads and sacred malas.",
      canonical: `${baseUrl}/shop`,
      h1: "Shop Sacred Rudraksha & Vedic Malas"
    };
  }

  // Check if private route requiring noindex, nofollow
  if (
    cleanPath.startsWith("/admin") ||
    cleanPath.startsWith("/account") ||
    cleanPath.startsWith("/cart") ||
    cleanPath.startsWith("/checkout") ||
    cleanPath.startsWith("/payment") ||
    cleanPath.startsWith("/orders") ||
    cleanPath.startsWith("/order/") ||
    cleanPath === "/my-orders" ||
    cleanPath.startsWith("/profile") ||
    cleanPath.startsWith("/wishlist") ||
    cleanPath.startsWith("/customer") ||
    cleanPath.startsWith("/aura-control-8740") ||
    cleanPath === "/login" ||
    cleanPath === "/register" ||
    cleanPath === "/signup" ||
    cleanPath === "/sign-up" ||
    cleanPath === "/forgot-password" ||
    cleanPath === "/reset-password" ||
    cleanPath === "/verify-email" ||
    cleanPath.startsWith("/auth/")
  ) {
    const privateTitles = {
      "/cart": { title: "Your Shopping Bag | Aura Rudraksha", h1: "Your Shopping Bag" },
      "/checkout": { title: "Secure Checkout | Aura Rudraksha", h1: "Secure Checkout" },
      "/wishlist": { title: "Saved Sacred Wishlist | Aura Rudraksha", h1: "Your Saved Wishlist" },
      "/login": { title: "Sign In | Aura Rudraksha", h1: "Sign In to Aura Rudraksha" },
      "/signup": { title: "Create Account | Aura Rudraksha", h1: "Create Your Account" }
    };
    const privateMeta = privateTitles[cleanPath.toLowerCase()] || {
      title: "Aura Rudraksha — Customer & Admin Portal",
      h1: "Aura Rudraksha Portal"
    };
    return {
      noindex: true,
      title: privateMeta.title,
      h1: privateMeta.h1,
      description: "Secure customer and administrative portal.",
      canonical: `${baseUrl}${cleanPath}`
    };
  }

  // 1. Homepage
  if (cleanPath === "/") {
    const schemas = [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "@id": `${baseUrl}/#website`,
        "name": SEO_BRAND.name,
        "alternateName": "Aura Rudraksha Official Store",
        "url": `${baseUrl}/`,
        "potentialAction": {
          "@type": "SearchAction",
          "target": `${baseUrl}/shop?search={search_term_string}`,
          "query-input": "required name=search_term_string"
        }
      },
      {
        "@context": "https://schema.org",
        "@type": ["Organization", "OnlineStore"],
        "@id": `${baseUrl}/#organization`,
        "name": SEO_BRAND.name,
        "legalName": SEO_BRAND.legalName,
        "url": `${baseUrl}/`,
        "logo": SEO_BRAND.logo,
        "image": SEO_BRAND.defaultImage,
        "description": SEO_BRAND.description,
        "telephone": SEO_BRAND.supportPhone,
        "email": SEO_BRAND.supportEmail,
        "priceRange": "₹299 - ₹85,000",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Near Kalyan Circle, Station Road",
          "addressLocality": "Sikar",
          "addressRegion": "Rajasthan",
          "postalCode": "332001",
          "addressCountry": "IN"
        },
        "contactPoint": {
          "@type": "ContactPoint",
          "telephone": SEO_BRAND.supportPhone,
          "contactType": "customer service",
          "areaServed": "IN",
          "availableLanguage": ["en", "hi"]
        },
        "sameAs": SEO_BRAND.socials
      }
    ];

    return {
      title: "Aura Rudraksha — 100% Authentic Nepal & Indonesian Rudraksha | Lab Certified",
      description: "Discover genuine lab-tested Nepali Rudraksha beads (1 to 21 Mukhi), consecrated 108+1 Japa Malas, and protective Vedic wristlets. Free nationwide shipping & authentic certificates.",
      canonical: `${baseUrl}/`,
      ogImage: SEO_BRAND.defaultImage,
      ogType: "website",
      schemas,
      h1: "Authentic Sacred Nepali & Indonesian Rudraksha",
      leadText: "Consecrated Himalayan power seeds and Vedic Japa Malas, energized for peace, health, and spiritual protection."
    };
  }

  // 2. Product Route (/product/:id or /product/:slug)
  if (/^\/product\/[^/]+(?:\/view)?$/i.test(cleanPath)) {
    const slugOrId = cleanPath.replace("/product/", "").split("/")[0];
    const product = await findProductForSeo(slugOrId);

    if (product) {
      const isDraftOrInactive = ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"].includes(product.status);
      if (isDraftOrInactive) {
        return {
          noindex: true,
          status: 404,
          title: "Product Unavailable | Aura Rudraksha",
          description: "This product is currently inactive or unavailable.",
          canonical: `${baseUrl}/product/${product.slug || product.id}`
        };
      }

      const canonicalSlug = getCanonicalProductSlug(product);
      const displayName = cleanProductDisplayName(product.name);
      const canonical = `${baseUrl}/product/${canonicalSlug}`;
      const rawImgs = (Array.isArray(product.images) && product.images.length > 0)
        ? product.images
        : [product.img || SEO_BRAND.defaultImage];
      // Filter out SVG placeholders and removed demo images for social crawlers (WhatsApp/Facebook require raster JPEG/PNG for og:image)
      const rasterImgs = rawImgs.filter(
        (img) =>
          typeof img === "string" &&
          img.trim() &&
          !img.endsWith(".svg") &&
          !img.includes("/images/product-")
      );
      const effectiveImgs = rasterImgs.length > 0 ? rasterImgs : [SEO_BRAND.defaultImage];
      const imageArray = effectiveImgs.map(img => img.startsWith("http") ? img : `${baseUrl}${img.startsWith("/") ? "" : "/"}${img}`);
      const ogImage = imageArray[0] || SEO_BRAND.defaultImage;
      const inStock = (product.stock === undefined || Number(product.stock) > 0) && product.status !== "Out of Stock";
      const rawPrice = product.price !== undefined && product.price !== null ? Number(product.price) : null;
      const hasValidPrice = typeof rawPrice === "number" && !isNaN(rawPrice) && rawPrice > 0;

      const title = product.metaTitle || `${displayName} — Authentic Lab Certified | Aura Rudraksha`;
      const cleanHighlight = (product.highlight || product.description || "100% authentic Nepali Rudraksha bead consecrated according to Vedic traditions with authentic government approved lab testing certification.")
        .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      const description = product.metaDescription || `${cleanHighlight.slice(0, 160)} 100% genuine lab certificate & free insured shipping across India.`;

      // Full Google Merchant Listing Product Structured Data
      const offersObj = {
        "@type": "Offer",
        "url": canonical,
        "priceCurrency": "INR",
        "price": hasValidPrice ? rawPrice : 0,
        "priceValidUntil": "2027-12-31",
        "availability": inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        "itemCondition": "https://schema.org/NewCondition",
        "seller": {
          "@type": "Organization",
          "name": SEO_BRAND.name,
          "url": baseUrl
        },
        "hasMerchantReturnPolicy": {
          "@type": "MerchantReturnPolicy",
          "applicableCountry": "IN",
          "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
          "merchantReturnDays": 7,
          "returnMethod": "https://schema.org/ReturnByMail",
          "returnFees": "https://schema.org/FreeReturn"
        },
        "shippingDetails": {
          "@type": "OfferShippingDetails",
          "shippingRate": {
            "@type": "MonetaryAmount",
            "value": 0,
            "currency": "INR"
          },
          "shippingDestination": {
            "@type": "DefinedRegion",
            "addressCountry": "IN"
          },
          "deliveryTime": {
            "@type": "ShippingDeliveryTime",
            "handlingTime": {
              "@type": "QuantitativeValue",
              "minValue": 1,
              "maxValue": 2,
              "unitCode": "d"
            },
            "transitTime": {
              "@type": "QuantitativeValue",
              "minValue": 3,
              "maxValue": 5,
              "unitCode": "d"
            }
          }
        }
      };

      const productSchema = {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": displayName,
        "image": imageArray,
        "description": cleanHighlight.slice(0, 1000),
        "sku": String(product.id || product._id || canonicalSlug),
        "mpn": String(product.id || product._id || canonicalSlug),
        "brand": {
          "@type": "Brand",
          "name": SEO_BRAND.name
        },
        "category": product.category || "Religious & Ceremonial Goods > Religious Items > Rudraksha",
        "offers": offersObj
      };

      // Only attach aggregateRating if real devotee reviews exist
      if (product.reviewCount && Number(product.reviewCount) > 0 && product.rating) {
        productSchema.aggregateRating = {
          "@type": "AggregateRating",
          "ratingValue": Number(product.rating).toFixed(1),
          "reviewCount": Number(product.reviewCount)
        };
      }

      // BreadcrumbList (uses clean short canonical URL)
      const breadcrumbsSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": `${baseUrl}/` },
          { "@type": "ListItem", "position": 2, "name": product.category || "Rudraksha", "item": `${baseUrl}/shop` },
          { "@type": "ListItem", "position": 3, "name": displayName, "item": canonical }
        ]
      };

      return {
        title,
        description,
        canonical,
        ogImage,
        ogType: "product",
        schemas: [productSchema, breadcrumbsSchema],
        h1: displayName,
        leadText: cleanHighlight,
        product
      };
    } else {
      // Soft-404 prevention: non-existent product URLs must return HTTP 404 + noindex
      return {
        status: 404,
        noindex: true,
        title: "Product Not Found | Aura Rudraksha",
        description: "The requested Rudraksha product could not be found. Browse our complete catalog of lab-certified sacred beads.",
        canonical: `${baseUrl}/shop`,
        ogImage: SEO_BRAND.defaultImage,
        ogType: "website",
        schemas: [],
        h1: "Product Not Found",
        leadText: "This sacred item is unavailable or the link may be outdated."
      };
    }
  }

  // 3. Category & Guide Route in registry
  if (CATEGORIES_SEO_REGISTRY[cleanPath]) {
    const meta = CATEGORIES_SEO_REGISTRY[cleanPath];
    const canonical = `${baseUrl}${cleanPath}`;
    const schemas = [];

    // Breadcrumbs
    if (meta.breadcrumbs && meta.breadcrumbs.length > 0) {
      schemas.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": meta.breadcrumbs.map((b, idx) => ({
          "@type": "ListItem",
          "position": idx + 1,
          "name": b.name,
          "item": `${baseUrl}${b.path}`
        }))
      });
    }

    // FAQ Page Schema
    if (meta.faqs && meta.faqs.length > 0) {
      schemas.push({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": meta.faqs.map(f => ({
          "@type": "Question",
          "name": f.q,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": f.a
          }
        }))
      });
    }

    // Collection / ItemList Schema
    schemas.push({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "name": meta.h1,
      "description": meta.description,
      "url": canonical,
      "publisher": {
        "@type": "Organization",
        "name": SEO_BRAND.name,
        "logo": SEO_BRAND.logo
      }
    });

    return {
      title: meta.title,
      description: meta.description,
      canonical,
      ogImage: SEO_BRAND.defaultImage,
      ogType: "website",
      schemas,
      h1: meta.h1,
      leadText: meta.intro,
      faqs: meta.faqs
    };
  }

  if (!GENERIC_STOREFRONT_PATHS.has(cleanPath.toLowerCase()) && !/^\/rudraksha\/[^/]+$/i.test(cleanPath)) {
    return {
      status: 404,
      noindex: true,
      title: "Page Not Found | Aura Rudraksha",
      description: "The requested page could not be found.",
      h1: "Page Not Found"
    };
  }

  // Per-route storefront metadata with unique H1 for every page
  const routeSpecific = STOREFRONT_ROUTE_META[cleanPath.toLowerCase()];
  const dynamicSlugHeading = /^\/rudraksha\/([^/]+)$/i.test(cleanPath)
    ? cleanPath.replace(/^\/rudraksha\//i, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) + " Rudraksha"
    : null;

  return {
    title: routeSpecific?.title || (dynamicSlugHeading ? `${dynamicSlugHeading} — Lab Certified | Aura Rudraksha` : "Aura Rudraksha — 100% Authentic Nepal & Indonesian Rudraksha"),
    description: routeSpecific?.description || "Discover genuine lab-tested Nepali Rudraksha beads (1 to 14 Mukhi), consecrated 108+1 Japa Malas, and protective Vedic wristlets.",
    canonical: `${baseUrl}${cleanPath}`,
    ogImage: SEO_BRAND.defaultImage,
    ogType: "website",
    schemas: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": SEO_BRAND.name,
        "url": baseUrl
      }
    ],
    h1: routeSpecific?.h1 || dynamicSlugHeading || "Sacred Rudraksha Collection",
    leadText: routeSpecific?.description || "100% Authentic Lab Certified Rudraksha Beads from Nepal and Indonesia."
  };
}

/**
 * Server-Side HTML Metadata Injection
 * Replaces placeholder metadata in template with dynamic route-specific metadata and JSON-LD
 */
export async function injectSeoIntoHtml(templateHtml, pathname, req, resolvedSeo = null) {
  const seo = resolvedSeo || await resolveSeoData(pathname, req);
  const baseUrl = getSiteBaseUrl(req);
  const googleSiteVerification = process.env.GOOGLE_SITE_VERIFICATION || "";
  let metaDomainVerification = process.env.META_DOMAIN_VERIFICATION || "";
  if (!metaDomainVerification && isDbConnected()) {
    try {
      const storeSettings = await Setting.findOne({ id: "STORE_SETTINGS" }).select("metaDomainVerification").lean();
      if (storeSettings?.metaDomainVerification) {
        metaDomainVerification = String(storeSettings.metaDomainVerification).trim();
      }
    } catch (_) {}
  }
  if (!metaDomainVerification) {
    metaDomainVerification = "1d24m9buiji2m2y1f8gq19abou79rk";
  }

  let result = templateHtml;

  // 1. Title Tag
  const titleTag = `<title>${escapeXml(seo.title)}</title>`;
  if (result.includes("<title>")) {
    result = result.replace(/<title>[\s\S]*?<\/title>/i, titleTag);
  } else {
    result = result.replace("</head>", `  ${titleTag}\n</head>`);
  }

  // 2. Head Tags Builder
  let headInjections = "";

  if (seo.noindex) {
    headInjections += `  <meta name="robots" content="noindex, nofollow" />\n`;
  } else {
    headInjections += `  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />\n`;
  }

  if (seo.canonical) {
    headInjections += `  <link rel="canonical" href="${escapeXml(seo.canonical)}" />\n`;
  }
  headInjections += `  <link rel="sitemap" type="application/xml" title="Sitemap" href="${escapeXml(baseUrl)}/sitemap.xml" />\n`;

  if (googleSiteVerification) {
    headInjections += `  <meta name="google-site-verification" content="${escapeXml(googleSiteVerification)}" />\n`;
  }
  if (metaDomainVerification) {
    headInjections += `  <meta name="facebook-domain-verification" content="${escapeXml(metaDomainVerification)}" />\n`;
  }

  // OpenGraph Tags formatted for WhatsApp, Facebook, Instagram, Telegram, iMessage
  let rawOgImage = seo.ogImage || SEO_BRAND.defaultImage;
  if (rawOgImage && !rawOgImage.startsWith("http")) {
    rawOgImage = `${baseUrl}${rawOgImage.startsWith("/") ? "" : "/"}${rawOgImage}`;
  }
  const safeOgImage = escapeXml(rawOgImage || SEO_BRAND.defaultImage);
  const isPng = safeOgImage.toLowerCase().endsWith(".png");
  const imageMimeType = isPng ? "image/png" : "image/jpeg";

  headInjections += `  <meta property="og:site_name" content="${escapeXml(SEO_BRAND.name)}" />\n`;
  headInjections += `  <meta property="og:type" content="${escapeXml(seo.ogType || "website")}" />\n`;
  headInjections += `  <meta property="og:title" content="${escapeXml(seo.title)}" />\n`;
  headInjections += `  <meta property="og:description" content="${escapeXml(seo.description)}" />\n`;
  headInjections += `  <meta property="og:url" content="${escapeXml(seo.canonical || baseUrl)}" />\n`;
  headInjections += `  <meta property="og:image" content="${safeOgImage}" />\n`;
  headInjections += `  <meta property="og:image:secure_url" content="${safeOgImage}" />\n`;
  headInjections += `  <meta property="og:image:type" content="${imageMimeType}" />\n`;
  headInjections += `  <meta property="og:image:width" content="1200" />\n`;
  headInjections += `  <meta property="og:image:height" content="630" />\n`;
  headInjections += `  <meta property="og:image:alt" content="${escapeXml(seo.title)}" />\n`;
  headInjections += `  <link rel="image_src" href="${safeOgImage}" />\n`;
  headInjections += `  <meta itemprop="name" content="${escapeXml(seo.title)}" />\n`;
  headInjections += `  <meta itemprop="description" content="${escapeXml(seo.description)}" />\n`;
  headInjections += `  <meta itemprop="image" content="${safeOgImage}" />\n`;

  // Twitter Tags
  headInjections += `  <meta name="twitter:card" content="summary_large_image" />\n`;
  headInjections += `  <meta name="twitter:site" content="@aurarudraksha" />\n`;
  headInjections += `  <meta name="twitter:title" content="${escapeXml(seo.title)}" />\n`;
  headInjections += `  <meta name="twitter:description" content="${escapeXml(seo.description)}" />\n`;
  headInjections += `  <meta name="twitter:image" content="${safeOgImage}" />\n`;

  // Rich Product Meta Tags for WhatsApp / Facebook / Instagram Commerce Catalog Preview
  if (seo.product) {
    const prodPrice = Number(seo.product.price || 0);
    const prodInStock = (seo.product.stock === undefined || Number(seo.product.stock) > 0) && seo.product.status !== "Out of Stock";
    const retailerId = String(seo.product.id || seo.product._id || seo.product.slug || "");
    if (retailerId) {
      headInjections += `  <meta property="product:retailer_item_id" content="${escapeXml(retailerId)}" />\n`;
    }
    if (prodPrice > 0) {
      headInjections += `  <meta property="product:price:amount" content="${escapeXml(String(prodPrice))}" />\n`;
      headInjections += `  <meta property="product:price:currency" content="INR" />\n`;
    }
    headInjections += `  <meta property="product:availability" content="${prodInStock ? "in stock" : "out of stock"}" />\n`;
    headInjections += `  <meta property="product:brand" content="${escapeXml(SEO_BRAND.name)}" />\n`;
    headInjections += `  <meta property="product:condition" content="new" />\n`;
    try {
      const normalizedSsrProduct = {
        ...seo.product,
        slug: getCanonicalProductSlug(seo.product) || seo.product.slug,
        name: cleanProductDisplayName(seo.product.name) || seo.product.name,
      };
      const safeSsrProductJson = JSON.stringify(normalizedSsrProduct)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026");
      headInjections += `  <script>window.__SSR_PRODUCT__ = ${safeSsrProductJson};</script>\n`;
    } catch (_) {}
  }

  // Structured Data (JSON-LD)
  if (seo.schemas && seo.schemas.length > 0) {
    for (const schema of seo.schemas) {
      headInjections += `  <script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n  </script>\n`;
    }
  }

  // Replace existing generic meta description, robots, google-site-verification (if overridden), og tags, domain verification duplicates, and static template JSON-LD
  result = result.replace(/<meta\s+name=["']description["'][^>]*>/gi, `<meta name="description" content="${escapeXml(seo.description)}" />`);
  result = result.replace(/<meta\s+name=["'](?:robots|googlebot|bingbot)["'][^>]*>/gi, "");
  if (googleSiteVerification) {
    result = result.replace(/<meta\s+name=["']google-site-verification["'][^>]*>/gi, "");
  }
  result = result.replace(/<meta\s+name=["']facebook-domain-verification["'][^>]*>/gi, "");
  result = result.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, "");
  result = result.replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, "");
  result = result.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");
  result = result.replace(/<link\s+rel=["']sitemap["'][^>]*>/gi, "");
  result = result.replace(/<link\s+rel=["']image_src["'][^>]*>/gi, "");
  result = result.replace(/<meta\s+itemprop=["']image["'][^>]*>/gi, "");
  result = result.replace(/<script\s+type=["']application\/ld\+json["']>[\s\S]*?<\/script>/gi, "");

  // Inject assembled tags near the top of <head> right after viewport for fast crawler ingestion
  if (result.includes('name="viewport"')) {
    result = result.replace(/(<meta\s+name=["']viewport["'][^>]*>)/i, `$1\n${headInjections}`);
  } else {
    result = result.replace("<head>", `<head>\n${headInjections}`);
  }

  // 3. Pre-render Crawlable Semantic HTML inside <div id="root"></div> for search & social crawlers
  // Covers Googlebot, Brave Search, Bingbot, DuckDuckBot, Applebot, Yandex, Yahoo Slurp, Meta/Instagram/Facebook Ads crawlers, etc.
  const userAgent = (req?.headers?.["user-agent"] || "").toLowerCase();
  const isBot = /bot|crawl|spider|facebookexternalhit|meta-externalagent|facebot|instagram|whatsapp|telegram|twitter|slack|linkedin|bing|google|brave|duckduck|slurp|yandex|baidu|applebot|pinterest|adsbot|mediapartners|inspectiontool|lighthouse|pagespeed/i.test(userAgent);

  if (isBot && seo.h1 && !seo.noindex) {
    let crawlableHtml = `<div id="root">\n  <main style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:960px;margin:30px auto;padding:0 24px;color:#1a100b;line-height:1.6;">\n`;
    
    // Breadcrumbs nav
    crawlableHtml += `    <nav aria-label="Breadcrumb" style="font-size:14px;color:#786254;margin-bottom:20px;">\n`;
    crawlableHtml += `      <a href="${baseUrl}/" style="color:#8c3e1e;text-decoration:none;">Home</a> &gt; \n`;
    if (seo.product) {
      crawlableHtml += `      <a href="${baseUrl}/shop" style="color:#8c3e1e;text-decoration:none;">Rudraksha</a> &gt; \n`;
      crawlableHtml += `      <span>${escapeXml(seo.product.name)}</span>\n`;
    } else {
      crawlableHtml += `      <span>${escapeXml(seo.h1)}</span>\n`;
    }
    crawlableHtml += `    </nav>\n`;

    crawlableHtml += `    <header style="margin-bottom:24px;">\n`;
    crawlableHtml += `      <p style="text-transform:uppercase;font-size:12px;font-weight:700;color:#8c3e1e;letter-spacing:1.5px;margin-bottom:6px;">${escapeXml(SEO_BRAND.name)} — 100% Genuine Lab Certified</p>\n`;
    crawlableHtml += `      <h1 style="font-size:32px;font-weight:700;margin:0 0 12px 0;line-height:1.25;color:#2a160d;">${escapeXml(seo.h1)}</h1>\n`;
    if (seo.leadText) {
      crawlableHtml += `      <p style="font-size:16px;color:#4a3b32;margin:0;">${escapeXml(seo.leadText)}</p>\n`;
    }
    crawlableHtml += `    </header>\n`;

    if (seo.product) {
      const p = seo.product;
      const rawP = p.price !== undefined && p.price !== null ? Number(p.price) : null;
      const hasP = typeof rawP === "number" && !isNaN(rawP) && rawP > 0;
      const rawMrp = Number(p.mrp || p.comparePrice) || 0;
      const inStock = (p.stock === undefined || Number(p.stock) > 0) && p.status !== "Out of Stock";
      const primaryImg = (p.images && p.images[0]) || p.img || SEO_BRAND.defaultImage;
      const fullImg = primaryImg.startsWith("http") ? primaryImg : `${baseUrl}${primaryImg.startsWith("/") ? "" : "/"}${primaryImg}`;

      crawlableHtml += `    <div style="display:flex;flex-wrap:wrap;gap:32px;margin:28px 0;background:#fff9f4;border:1px solid #ebdccb;border-radius:12px;padding:24px;">\n`;
      crawlableHtml += `      <div style="flex:1;min-width:280px;text-align:center;">\n`;
      crawlableHtml += `        <img src="${escapeXml(fullImg)}" alt="${escapeXml(p.name)}" width="360" height="360" style="max-width:100%;height:auto;border-radius:8px;object-fit:cover;box-shadow:0 4px 12px rgba(0,0,0,0.08);" />\n`;
      crawlableHtml += `      </div>\n`;

      crawlableHtml += `      <div style="flex:1.2;min-width:280px;">\n`;
      if (hasP) {
        crawlableHtml += `        <div style="margin-bottom:16px;">\n`;
        crawlableHtml += `          <span style="font-size:28px;font-weight:700;color:#1e4620;">₹${rawP.toLocaleString('en-IN')}</span>\n`;
        if (rawMrp > rawP) {
          crawlableHtml += `          <span style="text-decoration:line-through;color:#888;font-size:18px;margin-left:10px;">₹${rawMrp.toLocaleString('en-IN')}</span>\n`;
          crawlableHtml += `          <span style="background:#dc2626;color:#fff;font-size:12px;font-weight:700;padding:2px 8px;border-radius:4px;margin-left:10px;">${Math.round((rawMrp - rawP) / rawMrp * 100)}% OFF</span>\n`;
        }
        crawlableHtml += `        </div>\n`;
      }

      crawlableHtml += `        <p style="margin:8px 0;color:${inStock ? '#166534' : '#991b1b'};font-weight:600;">\n`;
      crawlableHtml += `          ● ${inStock ? 'In Stock — Dispatched within 24 Hours with Insurance (COD & Online Available)' : 'Currently Out of Stock'}\n`;
      crawlableHtml += `        </p>\n`;

      crawlableHtml += `        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">\n`;
      crawlableHtml += `          <tbody>\n`;
      if (p.mukhi) {
        crawlableHtml += `            <tr style="border-bottom:1px solid #ebdccb;"><td style="padding:6px 0;font-weight:600;color:#5c493d;">Mukhi / Face:</td><td style="padding:6px 0;">${escapeXml(p.mukhi)}</td></tr>\n`;
      }
      if (p.deity) {
        crawlableHtml += `            <tr style="border-bottom:1px solid #ebdccb;"><td style="padding:6px 0;font-weight:600;color:#5c493d;">Ruling Deity:</td><td style="padding:6px 0;">${escapeXml(p.deity)}</td></tr>\n`;
      }
      if (p.rulingPlanet) {
        crawlableHtml += `            <tr style="border-bottom:1px solid #ebdccb;"><td style="padding:6px 0;font-weight:600;color:#5c493d;">Ruling Planet:</td><td style="padding:6px 0;">${escapeXml(p.rulingPlanet)}</td></tr>\n`;
      }
      crawlableHtml += `            <tr style="border-bottom:1px solid #ebdccb;"><td style="padding:6px 0;font-weight:600;color:#5c493d;">Origin:</td><td style="padding:6px 0;">${escapeXml(p.origin || "100% Original Nepali")}</td></tr>\n`;
      crawlableHtml += `            <tr style="border-bottom:1px solid #ebdccb;"><td style="padding:6px 0;font-weight:600;color:#5c493d;">Authenticity:</td><td style="padding:6px 0;">Govt Approved Lab Tested &amp; Certified</td></tr>\n`;
      crawlableHtml += `            <tr><td style="padding:6px 0;font-weight:600;color:#5c493d;">Energization:</td><td style="padding:6px 0;">Pran Pratishtha with Ganga Jal &amp; Vedic Mantras</td></tr>\n`;
      crawlableHtml += `          </tbody>\n`;
      crawlableHtml += `        </table>\n`;

      crawlableHtml += `        <div style="margin-top:20px;">\n`;
      crawlableHtml += `          <a href="${escapeXml(seo.canonical || baseUrl)}" style="display:inline-block;background:#8c3e1e;color:#fff;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:15px;">Order Authentic Bead Online</a>\n`;
      crawlableHtml += `          <a href="https://wa.me/919672996531?text=Jai%20Shree%20Ram%20I%20want%20to%20know%20about%20${encodeURIComponent(p.name)}" style="display:inline-block;margin-left:12px;background:#25d366;color:#fff;font-weight:700;padding:12px 20px;border-radius:6px;text-decoration:none;font-size:15px;">WhatsApp Consultation</a>\n`;
      crawlableHtml += `        </div>\n`;

      crawlableHtml += `      </div>\n`;
      crawlableHtml += `    </div>\n`;

      crawlableHtml += `    <section style="margin-top:32px;">\n`;
      crawlableHtml += `      <h2 style="font-size:22px;font-weight:700;color:#2a160d;border-bottom:2px solid #8c3e1e;padding-bottom:6px;margin-bottom:12px;">Product Details &amp; Sacred Vedic Benefits</h2>\n`;
      crawlableHtml += `      <p style="font-size:15px;line-height:1.7;color:#3d2f26;">${escapeXml(p.description || p.highlight || "Every Rudraksha from Aura Rudraksha is personally hand-selected from high-altitude Himalayan regions, verified under gemological testing, and energized according to authentic Vedic rituals.")}</p>\n`;
      crawlableHtml += `    </section>\n`;

      crawlableHtml += `    <section style="margin-top:28px;background:#f8f9fa;border:1px solid #e5e7eb;border-radius:8px;padding:18px;">\n`;
      crawlableHtml += `      <h3 style="font-size:16px;font-weight:700;color:#1f2937;margin:0 0 8px 0;">🛡️ Aura Rudraksha Trust &amp; Shipping Guarantee</h3>\n`;
      crawlableHtml += `      <p style="font-size:14px;color:#4b5563;margin:0 0 6px 0;">✓ <strong>Free Express Shipping:</strong> Fast insured delivery across India within 3–5 business days (Cash on Delivery &amp; Prepaid UPI/Cards).</p>\n`;
      crawlableHtml += `      <p style="font-size:14px;color:#4b5563;margin:0 0 6px 0;">✓ <strong>Authenticity Lab Certificate:</strong> Physical identification card verifying bead density, natural seed lines, and purity.</p>\n`;
      crawlableHtml += `      <p style="font-size:14px;color:#4b5563;margin:0;">✓ <strong>7-Day Sacred Return Policy:</strong> 100% money-back guarantee if unsatisfied with the sanctified bead.</p>\n`;
      crawlableHtml += `    </section>\n`;
    } else {
      // Render complete crawlable product catalog & category internal links for Google, Brave, Bing, DuckDuckGo & Meta crawlers
      const publicProducts = await getPublicProductsForSeo();
      crawlableHtml += `    <section style="margin-top:28px;">\n`;
      crawlableHtml += `      <h2 style="font-size:22px;font-weight:700;color:#2a160d;border-bottom:2px solid #8c3e1e;padding-bottom:6px;margin-bottom:16px;">Authentic Lab-Certified Rudraksha &amp; Sacred Mala Catalog</h2>\n`;
      crawlableHtml += `      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;">\n`;
      for (const item of (publicProducts || []).slice(0, 40)) {
        if (!item) continue;
        const itemSlug = item.slug || item.id || item._id;
        if (!itemSlug) continue;
        const itemUrl = `${baseUrl}/product/${itemSlug}`;
        const itemPrice = Number(item.price) || 0;
        crawlableHtml += `        <article style="background:#fff9f4;border:1px solid #ebdccb;border-radius:10px;padding:14px;">\n`;
        crawlableHtml += `          <h3 style="font-size:16px;margin:0 0 6px 0;"><a href="${escapeXml(itemUrl)}" style="color:#8c3e1e;text-decoration:none;">${escapeXml(item.name || "Sacred Rudraksha")}</a></h3>\n`;
        if (itemPrice > 0) {
          crawlableHtml += `          <p style="font-weight:700;color:#1e4620;margin:0 0 6px 0;">₹${itemPrice.toLocaleString("en-IN")} — Lab Certified</p>\n`;
        }
        crawlableHtml += `          <p style="font-size:13px;color:#4a3b32;margin:0;">${escapeXml(String(item.highlight || item.description || "100% Genuine Lab-Certified Nepali Rudraksha").slice(0, 140))}</p>\n`;
        crawlableHtml += `        </article>\n`;
      }
      crawlableHtml += `      </div>\n`;
      crawlableHtml += `    </section>\n`;

      crawlableHtml += `    <section style="margin-top:32px;">\n`;
      crawlableHtml += `      <h2 style="font-size:20px;font-weight:700;color:#2a160d;margin-bottom:12px;">Explore 1 to 21 Mukhi Rudraksha &amp; Vedic Guides</h2>\n`;
      crawlableHtml += `      <ul style="columns:2;gap:24px;padding-left:20px;font-size:14px;">\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/shop">Shop All Authentic Rudraksha Beads</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/rudraksha">Complete 1–21 Mukhi Rudraksha Guide</a></li>\n`;
      for (let m = 1; m <= 21; m++) {
        crawlableHtml += `        <li><a href="${baseUrl}/rudraksha/${m}-mukhi">${m} Mukhi Rudraksha — Benefits, Mantra &amp; Price</a></li>\n`;
      }
      crawlableHtml += `        <li><a href="${baseUrl}/rudraksha/gauri-shankar">Gauri Shankar Rudraksha</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/rudraksha/ganesh-rudraksha">Ganesh Rudraksha</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/rudraksha/mala">108+1 Japa Malas &amp; Siddha Malas</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/verify-certificate">Verify Lab Certificate Online</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/rudraksha-recommendation">Free Rashi &amp; Nakshatra Rudraksha Recommendation</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/about">About Aura Rudraksha</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/contact">Contact Customer Care (+91 9672996531)</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/shipping-policy">Free Insured Shipping Policy</a></li>\n`;
      crawlableHtml += `        <li><a href="${baseUrl}/return-policy">7-Day Sacred Return Policy</a></li>\n`;
      crawlableHtml += `      </ul>\n`;
      crawlableHtml += `    </section>\n`;
    }

    if (seo.faqs && seo.faqs.length > 0) {
      crawlableHtml += `    <section style="margin-top:36px;">\n      <h2 style="font-size:22px;font-weight:700;border-bottom:2px solid #8c3e1e;padding-bottom:6px;color:#2a160d;">Frequently Asked Vedic Questions</h2>\n`;
      for (const faq of seo.faqs) {
        crawlableHtml += `      <article style="margin:16px 0;">\n        <h3 style="font-size:16px;color:#8c3e1e;margin-bottom:4px;">${escapeXml(faq.q)}</h3>\n        <p style="font-size:14px;color:#4a3b32;line-height:1.6;margin:0;">${escapeXml(faq.a)}</p>\n      </article>\n`;
      }
      crawlableHtml += `    </section>\n`;
    }

    crawlableHtml += `  </main>\n</div>`;
    result = result.replace(/<div\s+id=["']root["']>[\s\S]*?<\/div>/i, crawlableHtml);
  }

  // Always update server-rendered fallback <noscript> <h1> so every page has its own unique SSR H1 (not the generic homepage H1)
  if (seo.h1) {
    if (/<noscript>[\s\S]*?<h1[^>]*>[\s\S]*?<\/h1>/i.test(result)) {
      result = result.replace(
        /(<noscript>[\s\S]*?<h1[^>]*>)[\s\S]*?(<\/h1>)/i,
        `$1${escapeXml(seo.h1)}$2`
      );
    } else if (!/<h1[^>]*>/i.test(result)) {
      result = result.replace(
        /(<div\s+id=["']root["']>)/i,
        `$1<noscript><main><h1>${escapeXml(seo.h1)}</h1></main></noscript>`
      );
    }
  }

  return result;
}

/**
 * Scan for built assets in dist/assets to replace dev /src/main.jsx when serving production HTML
 */
function resolveProductionAssetTags(htmlContent) {
  if (!htmlContent || typeof htmlContent !== "string") return htmlContent;
  if (!htmlContent.includes("/src/main.jsx")) return htmlContent;

  const assetDirCandidates = [
    path.join(process.cwd(), "dist", "assets"),
    path.resolve("./dist/assets"),
    path.join(currentDir, "..", "..", "dist", "assets"),
    path.join(currentDir, "..", "dist", "assets")
  ];

  for (const dir of assetDirCandidates) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        const jsFile = files.find(f => f.startsWith("index-") && f.endsWith(".js") && !f.endsWith(".map"));
        const cssFile = files.find(f => f.startsWith("index-") && f.endsWith(".css") && !f.endsWith(".map"));
        if (jsFile) {
          let assetInjections = "";
          if (cssFile) {
            assetInjections += `<link rel="stylesheet" crossorigin href="/assets/${cssFile}">\n    `;
          }
          assetInjections += `<script type="module" crossorigin src="/assets/${jsFile}"></script>`;
          return htmlContent.replace(/<script\s+type=["']module["']\s+src=["']\/src\/main\.jsx["']><\/script>/i, assetInjections);
        }
      }
    } catch (_) {}
  }

  return htmlContent;
}

let cachedTemplate = "";

/**
 * Load HTML template from filesystem (dist/index.html or index.html) with embedded fallback
 */
export function getHtmlTemplate() {
  if (cachedTemplate && !cachedTemplate.includes("aura-initial-loader")) return cachedTemplate;

  const candidatePaths = [
    path.join(process.cwd(), "dist", "index.html"),
    path.resolve("./dist/index.html"),
    path.join(currentDir, "..", "..", "dist", "index.html"),
    path.join(currentDir, "..", "dist", "index.html"),
    path.join(process.cwd(), "index.html"),
    path.resolve("./index.html"),
    path.join(currentDir, "..", "..", "index.html"),
    path.join(currentDir, "..", "index.html")
  ];

  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        let content = fs.readFileSync(p, "utf-8");
        if (content && (content.includes('id="root"') || content.includes("id='root'"))) {
          content = resolveProductionAssetTags(content);
          cachedTemplate = content;
          return cachedTemplate;
        }
      }
    } catch (_) {}
  }

  // Fallback base HTML if filesystem is not directly accessible
  const fallback = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- Meta Pixel Code -->
    <script>
    (function() {
      var p = (window.location.pathname || '/').toLowerCase();
      var blocked = ['/admin','/login','/register','/reset-password','/verify-email','/account','/verify-certificate'];
      for (var i = 0; i < blocked.length; i++) {
        if (p === blocked[i] || p.indexOf(blocked[i] + '/') === 0) return;
      }
      !function(f,b,e,v,n,t,s)
      {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)}(window, document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');
      fbq('dataProcessingOptions', []);
      fbq('init', '1485640013424198');
      if (p !== '/payment-result' && !/[?&](guestToken|guest_token|txnid|txnId|oobCode|apiKey|email|phone|search|q|reason|error)=/i.test(window.location.search || '')) {
        fbq('track', 'PageView');
      }
    })();
    </script>
    <!-- End Meta Pixel Code -->
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=GT-NNMVH4H8"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'GT-NNMVH4H8');
    </script>
    <meta name="theme-color" content="#6f3518" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico?v=2" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=2" />
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=2" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=2" />
    <link rel="manifest" href="/manifest.json?v=2" />
    <title>Aura Rudraksha — 100% Authentic Nepal &amp; Indonesian Rudraksha | Lab Certified</title>
  </head>
  <body>
    <noscript><img height="1" width="1" style="display:none"
    src="https://www.facebook.com/tr?id=1485640013424198&ev=PageView&noscript=1"
    /></noscript>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>`;

  cachedTemplate = resolveProductionAssetTags(fallback);
  return cachedTemplate;
}

export function setHtmlTemplate(html) {
  if (html && typeof html === "string") {
    cachedTemplate = html;
  }
}

/**
 * High-level SSR Renderer that returns injected HTML and proper HTTP status
 */
export async function renderSsrHtml(pathname, req, customTemplate = null) {
  const seo = await resolveSeoData(pathname, req);
  if (seo.status === 301 && seo.redirectUrl) {
    return { html: "", status: 301, redirectUrl: seo.redirectUrl, seo };
  }
  const template = customTemplate || getHtmlTemplate();
  const finalHtml = await injectSeoIntoHtml(template, pathname, req, seo);
  const status = seo.status || 200;
  return { html: finalHtml, status, seo };
}

