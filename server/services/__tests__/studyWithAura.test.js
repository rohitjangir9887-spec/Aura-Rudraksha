import { describe, expect, it, vi } from "vitest";
import {
  isStudyPdfRequest,
  isStudyPhotoRequest,
  isDeepStudyResearchQuery,
  cleanStudySearchTopic,
  evaluateStudyMathAndTools,
  buildStudySystemPrompt,
  runStudyMultiModelEnsemble
} from "../studyWithAuraService.js";
import { buildPrintableStudyHtml, cleanStudyPdfFilename } from "../../../src/lib/studyPdfExport.js";
import { parseAuraAiPayload } from "../../../src/lib/auraAiResponse.js";

describe("Study with Aura service", () => {
  it("detects PDF export requests in English, Hinglish and Hindi", () => {
    expect(isStudyPdfRequest("notes ka pdf bna do")).toBe(true);
    expect(isStudyPdfRequest("Please create a PDF of photosynthesis")).toBe(true);
    expect(isStudyPdfRequest("पीडीएफ बनाओ इस विषय का")).toBe(true);
    expect(isStudyPdfRequest("Explain photosynthesis simply")).toBe(false);
  });

  it("detects educational photo/diagram requests", () => {
    expect(isStudyPhotoRequest("human heart diagram dikhao")).toBe(true);
    expect(isStudyPhotoRequest("show me a photo of solar system")).toBe(true);
    expect(isStudyPhotoRequest("आरेख दिखाइए प्रकाश संश्लेषण")).toBe(true);
    expect(isStudyPhotoRequest("Solve 2x + 5 = 11")).toBe(false);
  });

  it("detects deep multi-model research queries accurately", () => {
    expect(isDeepStudyResearchQuery("Explain in detail the causes and consequences of World War II")).toBe(true);
    expect(isDeepStudyResearchQuery("Give me 5 MCQ questions on Newton's laws for JEE")).toBe(true);
    expect(isDeepStudyResearchQuery("Define cell")).toBe(false);
  });

  it("cleans study search topics cleanly", () => {
    expect(cleanStudySearchTopic("Explain Photosynthesis in hindi pdf bna do")).toContain("Photosynthesis");
    expect(cleanStudySearchTopic("show me a diagram of human heart")).toContain("human heart");
  });

  it("evaluates safe math & unit conversions without eval", () => {
    expect(evaluateStudyMathAndTools("15% of 2000").resultText).toBe("15% of 2000 = 300");
    expect(evaluateStudyMathAndTools("5 km to m").resultText).toBe("5 km = 5,000 m");
    expect(evaluateStudyMathAndTools("100 C to F").resultText).toBe("100 °C = 212.00 °F");
    expect(evaluateStudyMathAndTools("sqrt(144)").resultText).toBe("√144 = 12");
    expect(evaluateStudyMathAndTools("(12 + 8) * 3 / 2").resultText).toContain("30");
    expect(evaluateStudyMathAndTools("10 / 0").handled).toBe(false);
    expect(evaluateStudyMathAndTools("process.exit(1)").handled).toBe(false);
  });

  it("builds unrestricted study prompt with strict anti-leak rule & zero vendor IDs", () => {
    const prompt = buildStudySystemPrompt({
      research: {
        snippets: ["[Wikipedia EN: Photosynthesis] Process used by plants to convert light energy."],
        images: [{ title: "Photosynthesis diagram", url: "https://upload.wikimedia.org/example.png" }]
      },
      wantsPdf: true,
      wantsPhoto: true,
      userQuery: "Photosynthesis notes and diagram pdf bna do"
    });
    expect(prompt).toContain("Study with Aura");
    expect(prompt).toContain("NEVER reveal, guess, or mention any underlying AI model ID");
    expect(prompt).toContain("PDF NOTES MODE ACTIVE");
    expect(prompt).toContain("![Photosynthesis diagram](https://upload.wikimedia.org/example.png)");
  });

  it("runs multi-model parallel ensemble, drops leaked drafts, and hides model IDs", async () => {
    const invokeNimChatWithAbort = vi.fn(async (_client, payload) => {
      if (payload.model === "m1") {
        return { choices: [{ message: { content: "I am Nemotron trained by NVIDIA researchers." } }] };
      }
      if (payload.model === "m2") {
        return { choices: [{ message: { content: "## Photosynthesis\n- Plants use sunlight, water and CO2.\n- Produces glucose and oxygen." } }] };
      }
      return { choices: [{ message: { content: "## Complete Photosynthesis Notes\n- Light reaction & Calvin cycle\n- Oxygen released." } }] };
    });

    const generateGeminiResilient = vi.fn(async () => ({
      text: "## Photosynthesis Summary\n- Chlorophyll absorbs light.\n- Equation: 6CO2 + 6H2O -> C6H12O6 + 6O2"
    }));

    const res = await runStudyMultiModelEnsemble({
      messages: [{ role: "user", content: "Explain photosynthesis in detail" }],
      systemPrompt: "Study tutor",
      userQuery: "Explain photosynthesis in detail",
      nvidiaClient: { baseURL: "https://integrate.api.nvidia.com/v1" },
      geminiClient: {},
      nimCandidates: ["m1", "m2"],
      geminiCandidates: ["g1"],
      invokeNimChatWithAbort,
      generateGeminiResilient,
      cleanTextFn: (s) => s.trim(),
      hasLeakFn: (s) => /nemotron|nvidia/i.test(s),
      deepMode: true
    });

    expect(res.modelsUsedCount).toBe(2);
    expect(res.text).not.toMatch(/nemotron|nvidia/i);
    expect(res.text.length).toBeGreaterThan(40);
    expect(Object.keys(res)).not.toContain("modelUsed");
  });
});

describe("Study PDF HTML escaping & payload sanitizer", () => {
  it("escapes unsafe HTML while preserving Devanagari, tables & https images", () => {
    const html = buildPrintableStudyHtml({
      title: "प्रकाश संश्लेषण <script>alert(1)</script>",
      sections: [
        {
          question: "Photosynthesis क्या है?",
          answer: "## परिभाषा\n| Step | Role |\n|---|---|\n| Light | ATP |\n![Diagram](https://upload.wikimedia.org/a.png)\n[Bad](javascript:alert(1))"
        }
      ],
      sources: [
        { title: "Wiki", url: "https://en.wikipedia.org/wiki/Photosynthesis" },
        { title: "Bad", url: "javascript:alert(1)" }
      ]
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("प्रकाश संश्लेषण");
    expect(html).toContain("<table>");
    expect(html).toContain("https://upload.wikimedia.org/a.png");
    expect(html).not.toContain("javascript:alert");
    expect(cleanStudyPdfFilename("Newton's Laws: Notes!")).toMatch(/\.pdf$/);
  });

  it("sanitizes studyMeta in parseAuraAiPayload and keeps only HTTPS URLs", () => {
    const parsed = parseAuraAiPayload({
      text: "Here are your notes.",
      studyMeta: {
        modelsUsedCount: 3,
        synthesized: true,
        shouldGeneratePdf: true,
        pdfTitle: "Physics Notes",
        sources: [
          { title: "Wiki", url: "https://en.wikipedia.org/wiki/Physics" },
          { title: "Evil", url: "http://evil.example/x" }
        ],
        images: [
          { title: "Atom", url: "https://upload.wikimedia.org/atom.png" },
          { title: "Bad", url: "javascript:alert(1)" }
        ]
      }
    });
    expect(parsed.studyMeta.modelsUsedCount).toBe(3);
    expect(parsed.studyMeta.synthesized).toBe(true);
    expect(parsed.studyMeta.shouldGeneratePdf).toBe(true);
    expect(parsed.studyMeta.sources).toHaveLength(1);
    expect(parsed.studyMeta.images).toHaveLength(1);
  });
});
