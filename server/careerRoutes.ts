import express, { Response } from "express";
import mammoth from "mammoth";
import { GoogleGenAI, Type } from "@google/genai";
import { AuthedRequest } from "./interviewAuth.ts";
import {
  clampScore,
  DEFAULT_FALLBACK_GEMINI_MODEL,
  generateContentWithFallback,
  isSafeExternalHttpsUrl,
  isTimeoutError,
  parseGeminiJsonSafe,
  safeNum,
  sanitizePublicErrorMessage,
  UNTRUSTED_DATA_SYSTEM_RULE,
  validateDocxUpload,
  validatePdfUpload,
  wrapUntrustedBlock,
} from "./interviewSecurity.ts";

export interface CareerRouterDeps {
  geminiModel: string;
  fallbackGeminiModel?: string;
  getGeminiClient: () => GoogleGenAI;
  consumeDailyQuotaOrRespond: (req: AuthedRequest, res: Response) => boolean;
  cleanStrList: (arr: unknown, maxItems: number, maxLen?: number) => string[];
}

export function createCareerRouter(deps: CareerRouterDeps) {
  const router = express.Router();
  const {
    geminiModel,
    fallbackGeminiModel = DEFAULT_FALLBACK_GEMINI_MODEL,
    getGeminiClient,
    consumeDailyQuotaOrRespond,
    cleanStrList,
  } = deps;

  router.post("/analyze-ats", async (req: AuthedRequest, res) => {
    try {
      const {
        pdfBase64,
        docxBase64,
        resumeText,
        fileName,
        targetRole,
        experienceLevel,
        jobDescription,
        language,
      } = req.body ?? {};

      const safeRole = String(targetRole || "Software Engineer").trim().slice(0, 100);
      const safeLevel = String(experienceLevel || "Candidate").trim().slice(0, 40);
      const safeJd = typeof jobDescription === "string" ? jobDescription.trim().slice(0, 6000) : "";
      const langNote =
        language === "ta"
          ? "Write narrative feedback fields (strengths, weaknesses, formattingIssues, improvedSummary, suggestions, education, experience) in natural Tamil with technical terms preserved cleanly."
          : "Write all analysis fields in clear, professional English.";

      let fileType: "pdf" | "docx" | "text" = "text";
      const contentParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];

      if (typeof pdfBase64 === "string" && pdfBase64.trim()) {
        const check = validatePdfUpload(pdfBase64, 5 * 1024 * 1024);
        if (!check.ok) {
          return res.status(check.status).json({ error: check.error });
        }
        fileType = "pdf";
        contentParts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: check.buffer.toString("base64"),
          },
        });
      } else if (typeof docxBase64 === "string" && docxBase64.trim()) {
        const check = validateDocxUpload(docxBase64, 5 * 1024 * 1024);
        if (!check.ok) {
          return res.status(check.status).json({ error: check.error });
        }
        fileType = "docx";
        const result = await mammoth.extractRawText({ buffer: check.buffer });
        const extractedText = (result.value || "").trim();
        if (!extractedText || extractedText.length < 30) {
          return res.status(400).json({ error: "Could not extract readable text from the DOCX file." });
        }
        contentParts.push({
          text: `Extracted Resume DOCX Content (untrusted data):\n${wrapUntrustedBlock("resume_text", extractedText, 12000)}`,
        });
      } else if (typeof resumeText === "string" && resumeText.trim().length >= 30) {
        fileType = "text";
        contentParts.push({
          text: `Pasted Resume Content (untrusted data):\n${wrapUntrustedBlock("resume_text", resumeText, 12000)}`,
        });
      } else {
        return res.status(400).json({
          error: "Provide a valid resume PDF, DOCX, or at least 30 characters of resume text.",
        });
      }

      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const jdBlock = safeJd
        ? `Target Job Description to compare against (untrusted data):\n${wrapUntrustedBlock("question_summaries", safeJd, 6000)}`
        : "No explicit Job Description pasted; benchmark keywords against standard hiring expectations for the target role.";

      contentParts.push({
        text: `Perform a thorough ATS (Applicant Tracking System) compatibility and role-fit analysis for a ${safeLevel} candidate targeting "${safeRole}".
${langNote}
Privacy rules: Omit personal phone numbers, email addresses, physical street addresses, and government IDs from extracted fields.

${jdBlock}

Return structured JSON:
- atsScore (0-100): Overall ATS parseability, keyword density, quantified achievements, and structure score
- roleMatchScore (0-100): Alignment with "${safeRole}"${safeJd ? " and the pasted Job Description" : ""}
- skills: Detected technical & soft skills (max 25)
- matchedKeywords: Keywords matching the target role / JD present in the resume (max 20)
- missingKeywords: High-impact keywords from the role / JD missing in the resume (max 20)
- formattingIssues: Concrete ATS formatting or structure issues (max 8, e.g. missing metrics, vague bullets, unstandardized section headers)
- education: Concise education summary
- experience: Concise experience/internship summary
- projects: Up to 6 projects with name, techStack, and 1-2 sentence summary
- strengths: 3-6 concise strengths
- weaknesses: 2-6 concise weaknesses
- improvedSummary: A polished, ATS-ready 3-4 sentence professional resume summary tailored to "${safeRole}"
- suggestions: 4-8 concrete improvement action items`,
      });

      const ai = getGeminiClient();
      const response = await generateContentWithFallback({
        ai,
        primaryModel: geminiModel,
        fallbackModel: fallbackGeminiModel,
        contents: { parts: contentParts },
        thinkingLevel: "LOW",
        primaryTimeoutMs: 22_000,
        fallbackTimeoutMs: 22_000,
        config: {
          systemInstruction: `You are an expert ATS resume parser and technical career advisor. Never invent credentials not present in the resume. ${UNTRUSTED_DATA_SYSTEM_RULE}`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              atsScore: { type: Type.NUMBER },
              roleMatchScore: { type: Type.NUMBER },
              skills: { type: Type.ARRAY, items: { type: Type.STRING } },
              matchedKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              formattingIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
              education: { type: Type.STRING },
              experience: { type: Type.STRING },
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
                    summary: { type: Type.STRING },
                  },
                  required: ["name", "techStack", "summary"],
                },
              },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvedSummary: { type: Type.STRING },
              suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              "atsScore",
              "roleMatchScore",
              "skills",
              "matchedKeywords",
              "missingKeywords",
              "formattingIssues",
              "education",
              "experience",
              "projects",
              "strengths",
              "weaknesses",
              "improvedSummary",
              "suggestions",
            ],
          },
          maxOutputTokens: 3200,
        },
      });

      const parsed = parseGeminiJsonSafe<Record<string, unknown>>(response.text ?? "{}", {});
      const projects = Array.isArray(parsed.projects)
        ? parsed.projects.slice(0, 6).map((p: Record<string, unknown>) => ({
            name: String(p?.name || "Project").trim().slice(0, 100),
            techStack: cleanStrList(p?.techStack, 10, 40),
            summary: String(p?.summary || "").trim().slice(0, 300),
          }))
        : [];

      const outSkills = cleanStrList(parsed.skills, 25, 50);
      const outMatched = cleanStrList(parsed.matchedKeywords, 20, 60);
      const outMissing = cleanStrList(parsed.missingKeywords, 20, 60);
      const outStrengths = cleanStrList(parsed.strengths, 6, 200);
      const outWeaknesses = cleanStrList(parsed.weaknesses, 6, 200);
      const outSummary = String(parsed.improvedSummary || "").trim().slice(0, 1200);
      const outSuggestions = cleanStrList(parsed.suggestions, 8, 220);

      if (
        outSkills.length === 0 &&
        outMatched.length === 0 &&
        outMissing.length === 0 &&
        outStrengths.length === 0 &&
        !outSummary
      ) {
        return res.status(502).json({
          error: "AI returned an incomplete resume ATS report. Please try scanning again.",
          code: "EMPTY_AI_RESPONSE",
        });
      }

      res.json({
        fileName:
          typeof fileName === "string" && fileName.trim()
            ? fileName.trim().slice(0, 120)
            : `resume.${fileType === "text" ? "txt" : fileType}`,
        fileType,
        targetRole: safeRole,
        jobDescriptionSnippet: safeJd.slice(0, 400),
        atsScore: clampScore(parsed.atsScore, 0, 100),
        roleMatchScore: clampScore(parsed.roleMatchScore, 0, 100),
        skills: outSkills,
        matchedKeywords: outMatched,
        missingKeywords: outMissing,
        formattingIssues: cleanStrList(parsed.formattingIssues, 8, 220),
        education: String(parsed.education || "").trim().slice(0, 350),
        experience: String(parsed.experience || "").trim().slice(0, 500),
        projects,
        strengths: outStrengths,
        weaknesses: outWeaknesses,
        improvedSummary: outSummary,
        suggestions: outSuggestions,
      });
    } catch (err: unknown) {
      console.error("Analyze ATS error:", err);
      res.status(isTimeoutError(err) ? 504 : 500).json({
        error: sanitizePublicErrorMessage(err, "Failed to analyze resume ATS alignment."),
      });
    }
  });

  router.post("/generate-roadmap", async (req: AuthedRequest, res) => {
    try {
      const {
        targetRole,
        currentEducation,
        currentSkills,
        experienceLevel,
        careerInterests,
        durationWeeks,
        language,
      } = req.body ?? {};

      const safeRole = String(targetRole || "").trim().slice(0, 100);
      if (safeRole.length < 2) {
        return res.status(400).json({ error: "Please specify a valid target role." });
      }
      const safeWeeks = Math.round(safeNum(durationWeeks, 4, 2, 12));
      const safeEdu = String(currentEducation || "").trim().slice(0, 200);
      const safeInterests = String(careerInterests || "").trim().slice(0, 400);
      const safeLevel = String(experienceLevel || "Student").trim().slice(0, 40);
      const skillsList = cleanStrList(currentSkills, 20, 50);

      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const langNote =
        language === "ta"
          ? "Write overview, week titles, tasks, projectTask, interviewTask, and recommendedProjects in natural Tamil with standard technical terms preserved in English."
          : "Write in clear, actionable English.";

      const prompt = `
Create a personalized ${safeWeeks}-week career preparation and interview readiness roadmap for a candidate:
- Target Role: ${safeRole}
- Experience Level: ${safeLevel}
- Current Education: ${safeEdu || "Not specified"}
- Current Skills (untrusted input): ${wrapUntrustedBlock("resume_text", skillsList.join(", ") || "Foundational", 1200)}
- Career Interests (untrusted input): ${wrapUntrustedBlock("previous_prompts", safeInterests || safeRole, 800)}
${langNote}

Generate exactly ${safeWeeks} weekly milestones. For each week provide:
- weekNumber (1..${safeWeeks})
- title (concise focus theme)
- focusSkills (2-5 concrete skills)
- tasks (3-4 actionable daily/study checklist items)
- projectTask (1 concrete portfolio build deliverable for that week)
- interviewTask (1 mock interview or coding practice assignment for that week)
Also include:
- overview (2-3 sentence strategy tailored to their background)
- recommendedProjects (3-4 capstone/portfolio project ideas relevant to ${safeRole})`;

      const ai = getGeminiClient();
      const response = await generateContentWithFallback({
        ai,
        primaryModel: geminiModel,
        fallbackModel: fallbackGeminiModel,
        contents: prompt,
        thinkingLevel: "LOW",
        primaryTimeoutMs: 22_000,
        fallbackTimeoutMs: 22_000,
        config: {
          systemInstruction: `You are a senior engineering mentor creating structured, realistic study roadmaps. ${UNTRUSTED_DATA_SYSTEM_RULE}`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overview: { type: Type.STRING },
              recommendedProjects: { type: Type.ARRAY, items: { type: Type.STRING } },
              weeks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    weekNumber: { type: Type.NUMBER },
                    title: { type: Type.STRING },
                    focusSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    tasks: { type: Type.ARRAY, items: { type: Type.STRING } },
                    projectTask: { type: Type.STRING },
                    interviewTask: { type: Type.STRING },
                  },
                  required: ["weekNumber", "title", "focusSkills", "tasks", "projectTask", "interviewTask"],
                },
              },
            },
            required: ["overview", "recommendedProjects", "weeks"],
          },
          maxOutputTokens: 3600,
        },
      });

      const parsed = parseGeminiJsonSafe<Record<string, unknown>>(response.text ?? "{}", {});
      const rawWeeks = Array.isArray(parsed.weeks) ? parsed.weeks.slice(0, safeWeeks) : [];
      const weeks = rawWeeks.map((w: Record<string, unknown>, idx: number) => ({
        weekNumber: idx + 1,
        title: String(w?.title || `Week ${idx + 1} Milestone`).trim().slice(0, 120),
        focusSkills: cleanStrList(w?.focusSkills, 6, 50),
        tasks: cleanStrList(w?.tasks, 6, 200),
        projectTask: String(w?.projectTask || "").trim().slice(0, 260),
        interviewTask: String(w?.interviewTask || "").trim().slice(0, 260),
        completedTasks: [] as string[],
      }));

      if (weeks.length === 0) {
        return res.status(502).json({
          error: "AI returned an incomplete roadmap without weekly milestones. Please try again.",
          code: "EMPTY_AI_RESPONSE",
        });
      }

      res.json({
        targetRole: safeRole,
        currentEducation: safeEdu,
        currentSkills: skillsList,
        experienceLevel: safeLevel,
        careerInterests: safeInterests,
        durationWeeks: weeks.length,
        overview: String(parsed.overview || "").trim().slice(0, 1000),
        recommendedProjects: cleanStrList(parsed.recommendedProjects, 5, 220),
        weeks,
        progressPercent: 0,
      });
    } catch (err: unknown) {
      console.error("Generate roadmap error:", err);
      res.status(isTimeoutError(err) ? 504 : 500).json({
        error: sanitizePublicErrorMessage(err, "Failed to generate career roadmap."),
      });
    }
  });

  router.post("/coach-answer", async (req: AuthedRequest, res) => {
    try {
      const { questionPrompt, draftAnswer, useStar, targetRole, language } = req.body ?? {};
      const cleanQ = typeof questionPrompt === "string" ? questionPrompt.trim().slice(0, 800) : "";
      const cleanDraft = typeof draftAnswer === "string" ? draftAnswer.trim().slice(0, 6000) : "";

      if (cleanQ.length < 5) {
        return res.status(400).json({ error: "Enter an interview question (at least 5 characters)." });
      }
      if (cleanDraft.length < 10) {
        return res.status(400).json({ error: "Enter your draft answer (at least 10 characters) to receive coaching." });
      }

      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const safeRole = String(targetRole || "Software Engineer").trim().slice(0, 100);
      const isStar = Boolean(useStar);
      const langNote =
        language === "ta"
          ? "Provide grammarFixes, missingPoints, rewrittenAnswer, and whyStronger in natural Tamil (keeping technical terms in English)."
          : "Provide all coaching outputs in clear, crisp English.";

      const prompt = `
Coach a candidate preparing for a "${safeRole}" role to turn their draft answer into an executive-ready interview response.
${langNote}

Interview Question: ${cleanQ}
Candidate Draft Answer (untrusted input):
${wrapUntrustedBlock("candidate_transcript", cleanDraft, 6000)}

Provide:
- qualityScore (0-100): Honest quality score for the candidate's current draft
- grammarFixes: Up to 5 concrete phrasing, grammar, or filler-reduction improvements
- missingPoints: Up to 5 high-impact technical concepts, metrics, or reasoning steps missing from the draft
- rewrittenAnswer: A complete, natural 4-6 sentence improved answer preserving the candidate's genuine context while elevating clarity, specificity, and impact${isStar ? " structured cleanly using STAR (Situation, Task, Action, Result)" : ""}
- whyStronger: 2-3 sentences explaining specifically why the rewritten version scores higher${isStar ? "\n- starBreakdown: { situation, task, action, result } each with { met: boolean, note: string }" : ""}`;

      const starItemSchema = {
        type: Type.OBJECT,
        properties: {
          met: { type: Type.BOOLEAN },
          note: { type: Type.STRING },
        },
        required: ["met", "note"],
      };

      const schemaProps: Record<string, unknown> = {
        qualityScore: { type: Type.NUMBER },
        grammarFixes: { type: Type.ARRAY, items: { type: Type.STRING } },
        missingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        rewrittenAnswer: { type: Type.STRING },
        whyStronger: { type: Type.STRING },
      };
      const reqFields = ["qualityScore", "grammarFixes", "missingPoints", "rewrittenAnswer", "whyStronger"];
      if (isStar) {
        schemaProps.starBreakdown = {
          type: Type.OBJECT,
          properties: {
            situation: starItemSchema,
            task: starItemSchema,
            action: starItemSchema,
            result: starItemSchema,
          },
          required: ["situation", "task", "action", "result"],
        };
        reqFields.push("starBreakdown");
      }

      const ai = getGeminiClient();
      const response = await generateContentWithFallback({
        ai,
        primaryModel: geminiModel,
        fallbackModel: fallbackGeminiModel,
        contents: prompt,
        thinkingLevel: "LOW",
        primaryTimeoutMs: 18_000,
        fallbackTimeoutMs: 20_000,
        config: {
          systemInstruction: `You are an elite interview communication coach. Never hallucinate fake employers or metrics not hinted at by the candidate (use [X%] placeholders if recommending quantification). ${UNTRUSTED_DATA_SYSTEM_RULE}`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: schemaProps,
            required: reqFields,
          },
          maxOutputTokens: 2400,
        },
      });

      const parsed = parseGeminiJsonSafe<Record<string, unknown>>(response.text ?? "{}", {});
      const sanitizeStarItem = (item: unknown) => {
        const obj = (item && typeof item === "object" ? item : {}) as { met?: unknown; note?: unknown };
        return { met: Boolean(obj.met), note: String(obj.note || "").trim().slice(0, 300) };
      };
      const rawStar =
        parsed.starBreakdown && typeof parsed.starBreakdown === "object"
          ? (parsed.starBreakdown as Record<string, unknown>)
          : null;

      const rewrittenAnswer = String(parsed.rewrittenAnswer || "").trim().slice(0, 2400);
      if (!rewrittenAnswer) {
        return res.status(502).json({
          error: "AI returned an incomplete answer critique. Please retry.",
          code: "EMPTY_AI_RESPONSE",
        });
      }

      res.json({
        qualityScore: clampScore(parsed.qualityScore, 0, 100),
        grammarFixes: cleanStrList(parsed.grammarFixes, 5, 240),
        missingPoints: cleanStrList(parsed.missingPoints, 5, 240),
        rewrittenAnswer,
        whyStronger: String(parsed.whyStronger || "").trim().slice(0, 1000),
        starBreakdown:
          isStar && rawStar
            ? {
                situation: sanitizeStarItem(rawStar.situation),
                task: sanitizeStarItem(rawStar.task),
                action: sanitizeStarItem(rawStar.action),
                result: sanitizeStarItem(rawStar.result),
              }
            : null,
      });
    } catch (err: unknown) {
      console.error("Answer coach error:", err);
      res.status(isTimeoutError(err) ? 504 : 500).json({
        error: sanitizePublicErrorMessage(err, "Failed to coach interview answer."),
      });
    }
  });

  router.post("/coding-hint", async (req: AuthedRequest, res) => {
    try {
      const { questionPrompt, codeLanguage, submittedCode, hintLevel, language } = req.body ?? {};
      if (!questionPrompt || typeof questionPrompt !== "string") {
        return res.status(400).json({ error: "Missing questionPrompt." });
      }
      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const safeLang = ["python", "javascript", "java", "c", "cpp"].includes(codeLanguage)
        ? codeLanguage
        : "python";
      const level = clampScore(hintLevel ?? 1, 1, 3);
      const langNote = language === "ta" ? "Respond in natural Tamil with code identifiers in English." : "Respond in clear English.";

      const prompt = `
Provide hint level ${level} of 3 (1 = gentle algorithmic nudge, 2 = data structure & invariant, 3 = edge-case & complexity guide without giving full pasteable code).
${langNote}
Problem: ${questionPrompt.slice(0, 1000)}
Language: ${safeLang}
Candidate Current Code (untrusted):
${wrapUntrustedBlock("candidate_code", String(submittedCode || "// Empty"), 6000)}
`;

      const ai = getGeminiClient();
      const response = await generateContentWithFallback({
        ai,
        primaryModel: geminiModel,
        fallbackModel: fallbackGeminiModel,
        contents: prompt,
        thinkingLevel: "LOW",
        primaryTimeoutMs: 16_000,
        fallbackTimeoutMs: 18_000,
        config: {
          systemInstruction: `You are a helpful coding interview mentor giving progressive, concise hints (1-3 sentences) without spoiling the full solution code. ${UNTRUSTED_DATA_SYSTEM_RULE}`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hint: { type: Type.STRING },
              focusArea: { type: Type.STRING },
            },
            required: ["hint", "focusArea"],
          },
          maxOutputTokens: 1500,
        },
      });

      const parsed = parseGeminiJsonSafe<Record<string, unknown>>(response.text ?? "{}", {});
      const hintText = String(parsed.hint || "").trim().slice(0, 600);
      if (!hintText) {
        return res.status(502).json({
          error: "AI returned an empty coding hint. Please try again.",
          code: "EMPTY_AI_RESPONSE",
        });
      }

      res.json({
        hint: hintText,
        focusArea: String(parsed.focusArea || "Algorithm Strategy").trim().slice(0, 100),
      });
    } catch (err: unknown) {
      console.error("Coding hint error:", err);
      const status = isTimeoutError(err) ? 504 : 500;
      res.status(status).json({
        error: sanitizePublicErrorMessage(err, "Failed to generate coding hint."),
        code: status === 504 ? "AI_TIMEOUT" : "CODING_HINT_ERROR",
      });
    }
  });

  // Optional external sandbox proxy (never spawns shell commands inside Express server)
  router.post("/execute-code", async (req: AuthedRequest, res) => {
    try {
      const sandboxUrl = process.env.CODE_SANDBOX_API_URL?.trim();
      if (!sandboxUrl) {
        return res.json({
          sandboxConfigured: false,
          message:
            "External multi-language sandbox is not configured (set CODE_SANDBOX_API_URL on the server). JavaScript runs natively inside your isolated browser Web Worker; use AI Static Review for Python, Java, C, and C++.",
        });
      }

      if (!isSafeExternalHttpsUrl(sandboxUrl)) {
        return res.status(500).json({
          error: "CODE_SANDBOX_API_URL must be a valid public HTTPS endpoint.",
        });
      }

      const { language, sourceCode, stdin } = req.body ?? {};
      const safeLang = ["python", "javascript", "java", "c", "cpp"].includes(language) ? language : null;
      if (!safeLang) {
        return res.status(400).json({ error: "Unsupported coding language." });
      }
      if (typeof sourceCode !== "string" || !sourceCode.trim() || sourceCode.length > 12000) {
        return res.status(400).json({ error: "Provide sourceCode between 1 and 12000 characters." });
      }

      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const langIdMap: Record<string, number> = {
        c: 50, // GCC 9.2.0 (Judge0 CE standard IDs)
        cpp: 54, // G++ 9.2.0
        java: 62, // OpenJDK 13
        javascript: 63, // Node.js 12+
        python: 71, // Python 3.8+
      };

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (process.env.CODE_SANDBOX_API_KEY?.trim()) {
        headers["X-Auth-Token"] = process.env.CODE_SANDBOX_API_KEY.trim();
        headers["X-RapidAPI-Key"] = process.env.CODE_SANDBOX_API_KEY.trim();
      }

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 15_000);
      let upstreamRes: globalThis.Response;
      try {
        upstreamRes = await fetch(
          `${sandboxUrl.replace(/\/$/, "")}/submissions?base64_encoded=false&wait=true`,
          {
            method: "POST",
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              language_id: langIdMap[safeLang],
              source_code: sourceCode,
              stdin: typeof stdin === "string" ? stdin.slice(0, 4000) : "",
            }),
          }
        );
      } catch (fetchErr: unknown) {
        if ((fetchErr as { name?: string })?.name === "AbortError" || isTimeoutError(fetchErr)) {
          return res.status(504).json({
            error: "Code sandbox execution timed out after 15s.",
            code: "SANDBOX_TIMEOUT",
          });
        }
        throw fetchErr;
      } finally {
        clearTimeout(timeoutHandle);
      }

      if (!upstreamRes.ok) {
        const text = await upstreamRes.text().catch(() => "");
        return res.status(502).json({
          error: `External sandbox returned ${upstreamRes.status}: ${text.slice(0, 200)}`,
        });
      }

      const data = (await upstreamRes.json()) as {
        stdout?: string | null;
        stderr?: string | null;
        compile_output?: string | null;
        time?: string | null;
        memory?: number | null;
        status?: { id?: number; description?: string };
      };

      res.json({
        sandboxConfigured: true,
        stdout: data.stdout || "",
        stderr: data.stderr || data.compile_output || "",
        runtimeMs: data.time ? Math.round(parseFloat(data.time) * 1000) : undefined,
        memoryKb: typeof data.memory === "number" ? Math.round(data.memory) : undefined,
        statusDescription: data.status?.description || "Completed",
      });
    } catch (err: unknown) {
      console.error("Execute code proxy error:", err);
      const status = isTimeoutError(err) ? 504 : 500;
      res.status(status).json({
        error: sanitizePublicErrorMessage(err, "Code sandbox execution request failed."),
      });
    }
  });

  return router;
}
