"use client";

import { useState, useRef, useEffect } from "react";
import type { PatientData, Prescription } from "@/lib/types";

const COMORBIDITY_OPTIONS = [
  "Hypertension",
  "Diabetes Mellitus",
  "Osteoarthritis",
  "Osteoporosis",
  "Parkinson's Disease",
  "Stroke (CVA)",
  "Heart Failure",
  "COPD",
  "Peripheral Neuropathy",
  "Depression",
  "Dementia / MCI",
  "Chronic Kidney Disease",
  "Visual Impairment",
  "Vestibular Disorder",
];

const MEDICATION_OPTIONS = [
  "Benzodiazepines",
  "Antihypertensives",
  "Diuretics",
  "SSRIs / Antidepressants",
  "Anticholinergics",
  "Opioids",
  "Antipsychotics",
  "Anticonvulsants",
  "Sedative-Hypnotics",
  "Muscle Relaxants",
];

const defaultPatient: PatientData = {
  name: "",
  age: 72,
  sex: "female",
  bmi: 24.5,
  bbs: 40,
  tug: 14,
  fesi: undefined,
  abc: undefined,
  fallHistory: 1,
  comorbidities: [],
  medications: [],
  cognitiveStatus: "normal",
  mobilityAid: "none",
  prescriptionTarget: "rehab_professional",
  exerciseSetting: "clinical",
  notes: "",
};

export default function Home() {
  const [patient, setPatient] = useState<PatientData>(defaultPatient);
  const [prescription, setPrescription] = useState<Prescription | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  // Stats counter
  const [stats, setStats] = useState({ pageViews: 0, reportsGenerated: 0 });

  useEffect(() => {
    // Record page view & fetch stats
    fetch("/api/stats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "pageView" }) })
      .then(() => fetch("/api/stats"))
      .then(r => r.json())
      .then(setStats)
      .catch(() => {});
  }, []);

  // Video gait analysis state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoFrames, setVideoFrames] = useState<string[]>([]);
  const [viewAngles, setViewAngles] = useState<("lateral" | "frontal")[]>([]);
  const [walkingPattern, setWalkingPattern] = useState<("straight" | "tug")[]>([]);
  const [extracting, setExtracting] = useState(false);

  const handleChange = (
    field: keyof PatientData,
    value: string | number | string[]
  ) => {
    setPatient((prev) => ({ ...prev, [field]: value }));
  };

  const toggleArrayItem = (field: "comorbidities" | "medications", item: string) => {
    setPatient((prev) => {
      const arr = prev[field];
      return {
        ...prev,
        [field]: arr.includes(item)
          ? arr.filter((x) => x !== item)
          : [...arr, item],
      };
    });
  };

  const toggleViewAngle = (angle: "lateral" | "frontal") => {
    setViewAngles((prev) =>
      prev.includes(angle) ? prev.filter((a) => a !== angle) : [...prev, angle]
    );
  };

  const toggleWalkingPattern = (pattern: "straight" | "tug") => {
    setWalkingPattern((prev) =>
      prev.includes(pattern)
        ? prev.filter((p) => p !== pattern)
        : [...prev, pattern]
    );
  };

  const extractFrames = async (file: File): Promise<string[]> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas not supported"));
        return;
      }

      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";

      video.onloadedmetadata = () => {
        const duration = video.duration;
        const maxFrames = 10;
        const interval = Math.max(duration / maxFrames, 0.5);
        const frames: string[] = [];
        let currentTime = 0;

        // Scale down to max 512px on longest side
        const scale = Math.min(
          512 / video.videoWidth,
          512 / video.videoHeight,
          1
        );
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);

        const captureFrame = () => {
          if (currentTime >= duration || frames.length >= maxFrames) {
            URL.revokeObjectURL(video.src);
            resolve(frames);
            return;
          }
          video.currentTime = currentTime;
        };

        video.onseeked = () => {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
          frames.push(dataUrl.split(",")[1]);
          currentTime += interval;
          captureFrame();
        };

        captureFrame();
      };

      video.onerror = () => {
        URL.revokeObjectURL(video.src);
        reject(new Error("Failed to load video"));
      };

      video.src = URL.createObjectURL(file);
    });
  };

  const handleVideoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setVideoFile(file);
    setVideoFrames([]);
    setExtracting(true);

    try {
      const frames = await extractFrames(file);
      setVideoFrames(frames);
    } catch (err) {
      console.error("Frame extraction failed:", err);
      setError("Failed to extract frames from video. Please try a different file.");
    } finally {
      setExtracting(false);
    }
  };

  const clearVideo = () => {
    setVideoFile(null);
    setVideoFrames([]);
    setViewAngles([]);
    setWalkingPattern([]);
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    setPrescription(null);
    try {
      const body: Record<string, unknown> = { ...patient };

      if (videoFrames.length > 0 && viewAngles.length > 0 && walkingPattern.length > 0) {
        body.video = {
          frames: videoFrames,
          viewAngles,
          walkingPattern,
        };
      }

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        try {
          const errData = JSON.parse(errText);
          throw new Error(errData.error || "Request failed");
        } catch {
          throw new Error(errText.slice(0, 300) || "Request failed");
        }
      }

      // Read streamed response
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");
      const decoder = new TextDecoder();
      let accumulated = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
      }

      // Check for streaming error
      if (accumulated.includes("__ERROR__:")) {
        const errMsg = accumulated.split("__ERROR__:")[1];
        throw new Error(errMsg || "AI generation failed");
      }

      // Extract JSON — try complete object first, then treat as truncated
      let jsonStr: string;
      const jsonMatch = accumulated.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      } else {
        // No closing brace — response was truncated, take from first {
        const firstBrace = accumulated.indexOf("{");
        if (firstBrace === -1) {
          throw new Error("No valid response received. Please try again.");
        }
        jsonStr = accumulated.slice(firstBrace);
      }

      // Robust JSON repair using state machine
      const repairJSON = (raw: string): string => {
        // State-machine scan to find the last valid position
        let inStr = false;
        let esc = false;
        const stack: string[] = []; // tracks open { and [
        let lastSafePos = 0; // last position after a complete value

        for (let i = 0; i < raw.length; i++) {
          const ch = raw[i];
          if (esc) { esc = false; continue; }
          if (inStr) {
            if (ch === "\\") { esc = true; continue; }
            if (ch === '"') { inStr = false; lastSafePos = i + 1; }
            continue;
          }
          // Outside string
          if (ch === '"') { inStr = true; continue; }
          if (ch === "{" || ch === "[") { stack.push(ch); continue; }
          if (ch === "}" || ch === "]") { stack.pop(); lastSafePos = i + 1; continue; }
          if (ch === ":" || ch === ",") { continue; }
        }

        // If we ended inside a string, truncate to before the opening quote
        let repaired = raw;
        if (inStr) {
          // Find the opening quote of the unterminated string
          let quotePos = raw.lastIndexOf('"', raw.length - 1);
          // Walk back to find the actual opening quote (not escaped)
          // The lastIndexOf gives us the last quote, which is the opening one since we're still inStr
          // But we need to be more careful — scan backwards for unescaped quote
          let searchFrom = raw.length - 1;
          while (searchFrom >= 0) {
            quotePos = raw.lastIndexOf('"', searchFrom);
            if (quotePos <= 0) break;
            // Check if this quote is escaped
            let backslashes = 0;
            for (let j = quotePos - 1; j >= 0 && raw[j] === "\\"; j--) backslashes++;
            if (backslashes % 2 === 0) break; // unescaped quote found
            searchFrom = quotePos - 1;
          }
          // Close the string at the end by adding a quote
          repaired = raw.slice(0, raw.length) + '"';
          // Re-scan to get correct stack state after closing the string
          const stack2: string[] = [];
          let inStr2 = false, esc2 = false;
          for (let i = 0; i < repaired.length; i++) {
            const c = repaired[i];
            if (esc2) { esc2 = false; continue; }
            if (inStr2) {
              if (c === "\\") { esc2 = true; continue; }
              if (c === '"') { inStr2 = false; }
              continue;
            }
            if (c === '"') { inStr2 = true; continue; }
            if (c === "{" || c === "[") stack2.push(c);
            if (c === "}" || c === "]") stack2.pop();
          }
          // Clean up trailing comma or colon
          repaired = repaired.replace(/[,:]\s*$/, "");
          // Close all open delimiters
          for (let i = stack2.length - 1; i >= 0; i--) {
            repaired += stack2[i] === "{" ? "}" : "]";
          }
        } else if (stack.length > 0) {
          // Not in string but unclosed brackets — truncated between values
          repaired = raw.slice(0, lastSafePos);
          repaired = repaired.replace(/,\s*$/, "");
          // Re-scan for accurate stack
          const stack2: string[] = [];
          let inStr2 = false, esc2 = false;
          for (let i = 0; i < repaired.length; i++) {
            const c = repaired[i];
            if (esc2) { esc2 = false; continue; }
            if (inStr2) {
              if (c === "\\") { esc2 = true; continue; }
              if (c === '"') { inStr2 = false; }
              continue;
            }
            if (c === '"') { inStr2 = true; continue; }
            if (c === "{" || c === "[") stack2.push(c);
            if (c === "}" || c === "]") stack2.pop();
          }
          for (let i = stack2.length - 1; i >= 0; i--) {
            repaired += stack2[i] === "{" ? "}" : "]";
          }
        }

        return repaired;
      };

      // Try parsing, repair if needed, then fix missing commas
      let data;
      try {
        data = JSON.parse(jsonStr);
      } catch {
        jsonStr = repairJSON(jsonStr);
        // Iterative fix for missing commas
        let commaAttempts = 0;
        while (commaAttempts < 10) {
          try {
            data = JSON.parse(jsonStr);
            break;
          } catch (e2) {
            if (e2 instanceof SyntaxError && e2.message.includes("Expected ','")) {
              const m = e2.message.match(/position (\d+)/);
              if (m) {
                const pos = parseInt(m[1]);
                jsonStr = jsonStr.slice(0, pos) + "," + jsonStr.slice(pos);
                commaAttempts++;
                continue;
              }
            }
            throw e2;
          }
        }
      }
      if (!data) throw new Error("Failed to parse AI response");
      data.generatedAt = new Date().toISOString();
      setPrescription(data);
      // Increment report counter
      fetch("/api/stats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "report" }) })
        .then(() => fetch("/api/stats"))
        .then(r => r.json())
        .then(setStats)
        .catch(() => {});
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => window.print();

  const riskColor = (level: string) => {
    if (level === "low") return "bg-green-100 text-green-800 border-green-300";
    if (level === "medium") return "bg-yellow-100 text-yellow-800 border-yellow-300";
    return "bg-red-100 text-red-800 border-red-300";
  };

  const riskBadge = (level: string) => {
    if (level === "low") return "bg-green-500";
    if (level === "medium") return "bg-yellow-500";
    return "bg-red-500";
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="bg-gradient-to-r from-teal-700 to-teal-600 text-white no-print">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center text-xl font-bold">
              Rx
            </div>
            <h1 className="text-3xl font-bold tracking-tight">FallRx</h1>
          </div>
          <p className="text-teal-100 text-lg">
            AI-Powered Fall Prevention Prescription Generator
          </p>
          <p className="text-teal-200 text-sm mt-1">
            Evidence-based smart rehabilitation exercise prescription system
          </p>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* Patient Input Form */}
        <section className="no-print">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 flex items-center gap-2">
            <span className="w-8 h-8 bg-teal-100 text-teal-700 rounded-full flex items-center justify-center text-sm font-bold">
              1
            </span>
            Patient Assessment
          </h2>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
            {/* Basic Info */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Patient Name
                </label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.name}
                  onChange={(e) => handleChange("name", e.target.value)}
                  placeholder="e.g., Wang Da-Ming"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Age
                </label>
                <input
                  type="number"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.age}
                  onChange={(e) => handleChange("age", +e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sex
                </label>
                <select
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.sex}
                  onChange={(e) => handleChange("sex", e.target.value)}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  BMI
                </label>
                <input
                  type="number"
                  step="0.1"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.bmi}
                  onChange={(e) => handleChange("bmi", +e.target.value)}
                />
              </div>
            </div>

            {/* Clinical Scores */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
                Clinical Assessment Scores
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    BBS (0-56)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={56}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.bbs}
                    onChange={(e) => handleChange("bbs", +e.target.value)}
                  />
                  <p className="text-xs text-gray-400 mt-1">Berg Balance Scale</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    TUG (seconds)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.tug}
                    onChange={(e) => handleChange("tug", +e.target.value)}
                  />
                  <p className="text-xs text-gray-400 mt-1">Timed Up and Go</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    FES-I (16-64)
                    <span className="text-xs text-gray-400 ml-1">Optional</span>
                  </label>
                  <input
                    type="number"
                    min={16}
                    max={64}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.fesi ?? ""}
                    onChange={(e) => handleChange("fesi", e.target.value === "" ? "" : +e.target.value)}
                    placeholder="—"
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Falls Efficacy Scale-Intl
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    ABC (0-100%)
                    <span className="text-xs text-gray-400 ml-1">Optional</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.abc ?? ""}
                    onChange={(e) => handleChange("abc", e.target.value === "" ? "" : +e.target.value)}
                    placeholder="—"
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Activities-specific Balance Confidence
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Falls (past 12 mo)
                  </label>
                  <input
                    type="number"
                    min={0}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.fallHistory}
                    onChange={(e) => handleChange("fallHistory", +e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Functional Status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cognitive Status
                </label>
                <select
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.cognitiveStatus}
                  onChange={(e) => handleChange("cognitiveStatus", e.target.value)}
                >
                  <option value="normal">Normal</option>
                  <option value="mci">Mild Cognitive Impairment (MCI)</option>
                  <option value="dementia">Dementia</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mobility Aid
                </label>
                <select
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  value={patient.mobilityAid}
                  onChange={(e) => handleChange("mobilityAid", e.target.value)}
                >
                  <option value="none">None</option>
                  <option value="cane">Cane</option>
                  <option value="walker">Walker</option>
                  <option value="wheelchair">Wheelchair</option>
                </select>
              </div>
            </div>

            {/* Comorbidities */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
                Comorbidities
              </h3>
              <div className="flex flex-wrap gap-2">
                {COMORBIDITY_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleArrayItem("comorbidities", c)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                      patient.comorbidities.includes(c)
                        ? "bg-teal-100 border-teal-400 text-teal-800"
                        : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {patient.comorbidities.includes(c) ? "✓ " : ""}
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Medications */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
                Fall-Risk Increasing Drugs (FRIDs)
              </h3>
              <div className="flex flex-wrap gap-2">
                {MEDICATION_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleArrayItem("medications", m)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                      patient.medications.includes(m)
                        ? "bg-orange-100 border-orange-400 text-orange-800"
                        : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {patient.medications.includes(m) ? "✓ " : ""}
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Prescription Target & Exercise Setting */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
                Prescription Settings
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Target Audience
                  </label>
                  <select
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.prescriptionTarget}
                    onChange={(e) => handleChange("prescriptionTarget", e.target.value)}
                  >
                    <option value="rehab_professional">Rehabilitation Professional (PT/OT)</option>
                    <option value="general_medical">General Medical Staff (Nurse/Aide)</option>
                    <option value="patient_home">Patient / Caregiver (Home Program)</option>
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    Adjusts language complexity and detail level
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Exercise Setting
                  </label>
                  <select
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    value={patient.exerciseSetting}
                    onChange={(e) => handleChange("exerciseSetting", e.target.value)}
                  >
                    <option value="clinical">Clinical / Outpatient Rehab</option>
                    <option value="home">Home-Based Program</option>
                    <option value="community">Community / Group Program</option>
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    Adjusts equipment availability and supervision level
                  </p>
                </div>
              </div>
            </div>

            {/* Notes — Enhanced */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Patient Clinical Description
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Describe the patient&apos;s condition in your own words — diagnoses, functional
                limitations, gait observations, rehab history, goals, etc. The AI will
                analyze this alongside the structured data above.
              </p>
              <textarea
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                rows={5}
                value={patient.notes}
                onChange={(e) => handleChange("notes", e.target.value)}
                placeholder={"e.g., 73 y/o female s/p right hip ORIF 3 months ago, progressing well but still hesitant with turning. Mild sarcopenia noted. Goal: return to independent community ambulation and Tai Chi class. Currently on amlodipine and metformin..."}
              />
            </div>

            {/* Video Gait Analysis */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-3">
                Video Gait Analysis (Optional)
              </h3>
              <p className="text-xs text-gray-500 mb-3">
                Upload a 10-20 second video of the patient walking for
                AI-powered gait analysis. Select the camera angle and walking
                pattern before uploading.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Camera View Angle
                  </label>
                  <div className="flex flex-col gap-2">
                    {(["lateral", "frontal"] as const).map((angle) => (
                      <label
                        key={angle}
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={viewAngles.includes(angle)}
                          onChange={() => toggleViewAngle(angle)}
                          className="w-4 h-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
                        />
                        <span className="text-sm text-gray-700">
                          {angle === "lateral"
                            ? "Lateral (Side View) — Sagittal Plane"
                            : "Frontal (Front View) — Coronal Plane"}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Walking Pattern
                  </label>
                  <div className="flex flex-col gap-2">
                    {(["straight", "tug"] as const).map((pattern) => (
                      <label
                        key={pattern}
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={walkingPattern.includes(pattern)}
                          onChange={() => toggleWalkingPattern(pattern)}
                          className="w-4 h-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
                        />
                        <span className="text-sm text-gray-700">
                          {pattern === "straight"
                            ? "Straight-line Walking"
                            : "TUG (Sit \u2192 Walk \u2192 Turn \u2192 Walk \u2192 Sit)"}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
                  />
                  {videoFile && (
                    <button
                      type="button"
                      onClick={clearVideo}
                      className="text-xs text-red-500 hover:text-red-700 whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {extracting && (
                  <p className="text-sm text-teal-600 mt-3 flex items-center gap-2">
                    <svg
                      className="animate-spin h-4 w-4"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                    Extracting frames from video...
                  </p>
                )}

                {videoFrames.length > 0 && !extracting && (
                  <div className="mt-3">
                    <p className="text-sm text-green-600 font-medium mb-2">
                      {videoFrames.length} frames extracted
                      {videoFile && ` from ${videoFile.name}`}
                    </p>
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {videoFrames.map((frame, i) => (
                        <img
                          key={i}
                          src={`data:image/jpeg;base64,${frame}`}
                          alt={`Frame ${i + 1}`}
                          className="h-16 w-auto rounded border border-gray-200 flex-shrink-0"
                        />
                      ))}
                    </div>
                    {(viewAngles.length === 0 || walkingPattern.length === 0) && (
                      <p className="text-xs text-amber-600 mt-2">
                        Please select at least one camera view angle and one
                        walking pattern above to enable video analysis.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Submit */}
            <div className="pt-2">
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="w-full md:w-auto px-8 py-3 bg-teal-600 text-white font-semibold rounded-lg
                  hover:bg-teal-700 focus:ring-4 focus:ring-teal-200 transition-all
                  disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Generating Prescription...
                  </>
                ) : (
                  "Generate Fall Prevention Prescription"
                )}
              </button>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>
        </section>

        {/* Prescription Result */}
        {prescription && (
          <section ref={resultRef} className="mt-10">
            <div className="flex items-center justify-between mb-6 no-print">
              <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                <span className="w-8 h-8 bg-teal-100 text-teal-700 rounded-full flex items-center justify-center text-sm font-bold">
                  2
                </span>
                Generated Prescription
              </h2>
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm font-medium transition-colors"
              >
                Print / Save PDF
              </button>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
              {/* Header for print */}
              <div className="text-center border-b border-gray-200 pb-4">
                <h3 className="text-2xl font-bold text-teal-700">
                  FallRx — Fall Prevention Prescription
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  AI-Generated Evidence-Based Prescription | {patient.name || "Patient"} |{" "}
                  {new Date(prescription.generatedAt).toLocaleDateString()}
                </p>
              </div>

              {/* Risk Level */}
              <div
                className={`rounded-lg border-2 p-4 flex items-center justify-between ${riskColor(
                  prescription.riskLevel
                )}`}
              >
                <div>
                  <p className="text-sm font-medium uppercase tracking-wider">
                    Fall Risk Classification
                  </p>
                  <p className="text-2xl font-bold mt-1 capitalize">
                    {prescription.riskLevel} Risk
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">Risk Score</p>
                  <p className="text-3xl font-bold">{prescription.riskScore}</p>
                  <p className="text-xs">/100</p>
                </div>
              </div>

              {/* Summary */}
              <div>
                <h4 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-2">
                  Clinical Summary
                </h4>
                <p className="text-gray-700 leading-relaxed">
                  {prescription.summary}
                </p>
              </div>

              {/* Assessment */}
              <div>
                <h4 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-2">
                  Detailed Risk Assessment
                </h4>
                <p className="text-gray-700 leading-relaxed text-sm">
                  {prescription.assessment}
                </p>
              </div>

              {/* Gait Analysis */}
              {prescription.gaitAnalysis && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-2">
                    Video Gait Analysis
                  </h4>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <p className="text-sm text-gray-700 whitespace-pre-line">
                      {prescription.gaitAnalysis}
                    </p>
                  </div>
                </div>
              )}

              {/* Safety Alerts */}
              {prescription.safetyAlerts?.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <h4 className="text-sm font-semibold text-amber-800 uppercase tracking-wider mb-2">
                    Safety Alerts
                  </h4>
                  <ul className="space-y-1">
                    {prescription.safetyAlerts.map((alert, i) => (
                      <li key={i} className="text-sm text-amber-700 flex items-start gap-2">
                        <span className="mt-0.5">&#9888;</span>
                        {alert}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Medication Alerts */}
              {prescription.medications?.length > 0 && (
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                  <h4 className="text-sm font-semibold text-orange-800 uppercase tracking-wider mb-2">
                    Medication Review (FRIDs)
                  </h4>
                  <ul className="space-y-1">
                    {prescription.medications.map((med, i) => (
                      <li key={i} className="text-sm text-orange-700 flex items-start gap-2">
                        <span className="mt-0.5">&#128138;</span>
                        {med}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Training Plan */}
              <div>
                <h4 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-4">
                  Personalized Training Plan
                </h4>
                <div className="space-y-4">
                  {prescription.trainingPlan?.map((phase, i) => (
                    <div
                      key={i}
                      className="border border-gray-200 rounded-lg overflow-hidden"
                    >
                      <div
                        className={`px-4 py-2 text-white text-sm font-semibold ${
                          i === 0
                            ? "bg-teal-500"
                            : i === 1
                            ? "bg-teal-600"
                            : "bg-teal-700"
                        }`}
                      >
                        {phase.phase} — {phase.duration}
                      </div>
                      <div className="p-4 space-y-3 text-sm">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          <div className="bg-blue-50 rounded-lg p-3">
                            <span className="font-medium text-blue-700 text-xs uppercase tracking-wider">
                              Balance Training
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.balanceTraining}
                            </p>
                          </div>
                          <div className="bg-red-50 rounded-lg p-3">
                            <span className="font-medium text-red-700 text-xs uppercase tracking-wider">
                              Resistance Training
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.resistanceTraining}
                            </p>
                          </div>
                          <div className="bg-green-50 rounded-lg p-3">
                            <span className="font-medium text-green-700 text-xs uppercase tracking-wider">
                              Aerobic Training
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.aerobicTraining}
                            </p>
                          </div>
                          <div className="bg-purple-50 rounded-lg p-3">
                            <span className="font-medium text-purple-700 text-xs uppercase tracking-wider">
                              Flexibility Training
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.flexibilityTraining}
                            </p>
                          </div>
                          <div className="bg-orange-50 rounded-lg p-3">
                            <span className="font-medium text-orange-700 text-xs uppercase tracking-wider">
                              Functional Training
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.functionalTraining}
                            </p>
                          </div>
                          <div className="bg-indigo-50 rounded-lg p-3">
                            <span className="font-medium text-indigo-700 text-xs uppercase tracking-wider">
                              Cognitive / Dual-Task
                            </span>
                            <p className="text-gray-800 mt-1">
                              {phase.cognitiveTask}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                          <div>
                            <span className="font-medium text-gray-600">
                              Dosage:
                            </span>
                            <p className="text-gray-800 mt-0.5">{phase.dosage}</p>
                          </div>
                          <div>
                            <span className="font-medium text-gray-600">
                              Technology / Equipment:
                            </span>
                            <p className="text-gray-800 mt-0.5">
                              {phase.technology}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* References */}
              {prescription.references?.length > 0 && (
                <div className="border-t border-gray-200 pt-4">
                  <h4 className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-2">
                    Evidence References
                  </h4>
                  <ol className="space-y-1 list-decimal list-inside">
                    {prescription.references.map((ref, i) => (
                      <li key={i} className="text-xs text-gray-500">
                        {ref}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Disclaimer */}
              <div className="border-t border-gray-200 pt-4 text-xs text-gray-400 text-center">
                <p>
                  This prescription was generated by FallRx, an AI clinical
                  decision support system. It is intended to assist, not replace,
                  clinical judgment. All recommendations should be reviewed and
                  approved by the treating physician.
                </p>
                <p className="mt-1">
                  Developed by Prof. Che-Wei Lin, Dept. of Biomedical
                  Engineering, National Cheng Kung University
                </p>
                <p className="mt-1 flex items-center justify-center gap-1">
                  <span className={`inline-block w-2 h-2 rounded-full ${riskBadge(prescription.riskLevel)}`} />
                  Risk Level: {prescription.riskLevel.toUpperCase()} | Score: {prescription.riskScore}/100
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-gray-200 mt-12 py-6 text-center text-sm text-gray-400">
        <p>
          FallRx v1.0 | Smart Rehabilitation: Technology-Assisted Active Fall
          Prevention Training
        </p>
        <p className="mt-1">
          2026 Taiwan Academy of Physical Medicine and Rehabilitation Annual
          Meeting
        </p>
        <p className="mt-2 text-gray-500">
          Contact: NCKU BME Prof. Che-Wei Lin &lt;<a href="mailto:lincw@mail.ncku.edu.tw" className="text-blue-500 hover:underline">lincw@mail.ncku.edu.tw</a>&gt;
        </p>
        <div className="mt-3 flex justify-center gap-6 text-xs text-gray-400">
          <span>Page Views: {stats.pageViews.toLocaleString()}</span>
          <span>Reports Generated: {stats.reportsGenerated.toLocaleString()}</span>
        </div>
      </footer>
    </div>
  );
}
