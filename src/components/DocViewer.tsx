import React, { useState, useRef, DragEvent, ChangeEvent } from "react";
import { StudyDocument, Flashcard } from "../types";
import { 
  FileText, 
  Upload, 
  Trash2, 
  Sparkles, 
  BookOpen, 
  Send, 
  ChevronRight, 
  Loader2,
  HelpCircle,
  Clock,
  WifiOff,
  Camera,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X
} from "lucide-react";
import GlassButton from "./GlassButton";

interface DocViewerProps {
  documents: StudyDocument[];
  selectedDoc: StudyDocument | null;
  onSelectDoc: (doc: StudyDocument | null) => void;
  onUploadDoc: (name: string, content: string) => Promise<StudyDocument>;
  onDeleteDoc: (id: string) => void;
  onAddGeneratedCards: (documentId: string, cards: Omit<Flashcard, "id" | "userId" | "documentId" | "easiness" | "interval" | "repetitions" | "nextReview" | "createdAt" | "updatedAt">[]) => void;
  isOnline: boolean;
}

export default function DocViewer({
  documents,
  selectedDoc,
  onSelectDoc,
  onUploadDoc,
  onDeleteDoc,
  onAddGeneratedCards,
  isOnline,
}: DocViewerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatAnswer, setChatAnswer] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Scanner state variables
  const [uploadMode, setUploadMode] = useState<"file" | "scan">("file");
  const [scannedImage, setScannedImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStep, setScanStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanFileInputRef = useRef<HTMLInputElement>(null);

  // Client side PDF Loader from CDN
  const loadPdfJs = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      if ((window as any).pdfjsLib) {
        resolve((window as any).pdfjsLib);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        const pdfjsLib = (window as any).pdfjsLib;
        pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(pdfjsLib);
      };
      script.onerror = () => {
        reject(new Error("Failed to load PDF.js text extractor. Please check internet connection."));
      };
      document.head.appendChild(script);
    });
  };

  const extractTextFromPdf = async (file: File): Promise<string> => {
    const pdfjsLib = await loadPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    let fullText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(" ");
      fullText += pageText + "\n";
    }
    return fullText.trim();
  };

  const handleFileProcess = async (file: File) => {
    setIsUploading(true);
    try {
      let textContent = "";
      if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
        // PDF parser call
        textContent = await extractTextFromPdf(file);
      } else {
        // Text / markdown parser call
        textContent = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve((e.target?.result as string) || "");
          reader.readAsText(file);
        });
      }

      if (!textContent || textContent.trim().length === 0) {
        alert("The document appears to be empty or unscannable.");
        setIsUploading(false);
        return;
      }

      // Sync and add document
      const newDoc = await onUploadDoc(file.name, textContent);
      // Auto-trigger summarize
      triggerSummarize(newDoc);
    } catch (err: any) {
      console.error("File processing failed:", err);
      alert(err.message || "Trouble parsing file. Ensure it is a standard .txt, .md, or readable .pdf document.");
    } finally {
      setIsUploading(false);
    }
  };

  // Camera handler
  const startCamera = async () => {
    if (!isOnline) {
      alert("Scanner requires online connection to initialize the vision model.");
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      setCameraStream(mediaStream);
      setCameraActive(true);
      // Wait for React to render video element, then attach stream
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      }, 100);
    } catch (err) {
      console.error("Camera capture denied/failed:", err);
      alert("Could not trigger camera stream. Please use 'Upload Image' file option instead to snap standard documents.");
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setCameraActive(false);
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement("canvas");
      // Adjust size for scanning high-def text
      canvas.width = videoRef.current.videoWidth || 1080;
      canvas.height = videoRef.current.videoHeight || 1440;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        setScannedImage(dataUrl);
      }
      stopCamera();
    }
  };

  const handleScanImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        setScannedImage((event.target?.result as string) || null);
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerScanFileClick = () => {
    scanFileInputRef.current?.click();
  };

  const processScanAndCards = async () => {
    if (!scannedImage || !isOnline) return;
    setIsScanning(true);
    setScanStep(1);

    // Step 1: Pixel analysis & handwritten notes classification
    const interval1 = setInterval(() => setScanStep((prev) => (prev < 2 ? 2 : prev)) as any, 2000);
    // Step 2: Extracting active recall math/formulas
    const interval2 = setInterval(() => setScanStep((prev) => (prev < 3 ? 3 : prev)) as any, 4500);
    // Step 3: Structuring logical educational notes
    const interval3 = setInterval(() => setScanStep((prev) => (prev < 4 ? 4 : prev)) as any, 7500);

    try {
      const response = await fetch("/api/scan-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: scannedImage }),
      });

      clearInterval(interval1);
      clearInterval(interval2);
      clearInterval(interval3);

      if (!response.ok) {
        throw new Error("Scanner server returned bad status: " + response.status);
      }

      const scannedData = await response.json();
      setScanStep(4); // Step 4: Compiling card deck Anki components
      
      if (!scannedData.content || !scannedData.title) {
        throw new Error("Transcribed notes were blank. Scan a page with clearer text.");
      }

      // Step 5: Finalizing study records
      setScanStep(5);
      await new Promise((r) => setTimeout(r, 1500));

      // 1. Upload synthesized document and save to local state/Firestore
      const newDoc = await onUploadDoc(scannedData.title, scannedData.content);
      
      // 2. Select document automatically
      onSelectDoc(newDoc);

      // 3. Populate cards
      if (scannedData.cards && scannedData.cards.length > 0) {
        await onAddGeneratedCards(newDoc.id, scannedData.cards);
        alert(`Scan matching Complete! Added scanned document "${scannedData.title}" and auto-created ${scannedData.cards.length} flashcards in your active deck.`);
      } else {
        alert(`Scanned document "${scannedData.title}" successfully, but no reliable flashcards could be isolated.`);
      }

      // Reset scanner view
      setScannedImage(null);
      setUploadMode("file");
    } catch (err: any) {
      console.error("Scanning pipeline failure:", err);
      alert("Multimodal Scanner Error: " + (err.message || "Please make sure your internet is stable and try again."));
    } finally {
      clearInterval(interval1);
      clearInterval(interval2);
      clearInterval(interval3);
      setIsScanning(false);
      setScanStep(1);
    }
  };

  // Click file selection triggers
  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileProcess(files[0]);
    }
  };

  // Drag and drop triggers as per Usability guidelines
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileProcess(files[0]);
    }
  };

  // AI summarizing trigger using Express backend
  const triggerSummarize = async (targetDoc: StudyDocument) => {
    if (!isOnline) return;
    setIsSummarizing(true);
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: targetDoc.content, docName: targetDoc.name }),
      });
      const data = await res.json();
      if (data.summary) {
        targetDoc.summary = data.summary;
        // Re-add to sync/update list
        await onUploadDoc(targetDoc.name, targetDoc.content);
        // Force refresh ui selection
        onSelectDoc({ ...targetDoc });
      }
    } catch (err) {
      console.error("Summary processing error:", err);
    } finally {
      setIsSummarizing(false);
    }
  };

  // Generate cards trigger
  const triggerGenerateCards = async () => {
    if (!selectedDoc) return;
    if (!isOnline) {
      alert("Flashcard generation requires online connectivity to consult the Gemini agent.");
      return;
    }
    setIsGeneratingCards(true);
    try {
      const res = await fetch("/api/generate-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: selectedDoc.content, docName: selectedDoc.name }),
      });
      const data = await res.json();
      if (data.cards && data.cards.length > 0) {
        onAddGeneratedCards(selectedDoc.id, data.cards);
        alert(`Successfully generated ${data.cards.length} concise & detailed study flashcards inspired by this document!`);
      } else {
        alert("Could not extract any clear study concepts from this text. Ensure the text is sufficiently explanatory.");
      }
    } catch (err: any) {
      console.error("Flashcard generation error:", err);
      alert("Error contacting the card constructor agent: " + (err.message || "Please retry."));
    } finally {
      setIsGeneratingCards(false);
    }
  };

  // Consult chat on specific context
  const handleChatSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatQuestion.trim() || !selectedDoc) return;
    if (!isOnline) {
      alert("Consulting the study agent requires online connectivity.");
      return;
    }
    setIsChatLoading(true);
    setChatAnswer("");
    try {
      const res = await fetch("/api/ask-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          content: selectedDoc.content, 
          question: chatQuestion, 
          docName: selectedDoc.name 
        }),
      });
      const data = await res.json();
      if (data.answer) {
        setChatAnswer(data.answer);
      } else {
        setChatAnswer("No answer could be retrieved.");
      }
    } catch (err: any) {
      console.error("Chat dialogue failed:", err);
      setChatAnswer("The study agent experienced issues reviewing the facts: " + err.message);
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      
      {/* 1. LEFT SIDE: DOCUMENTS SELECTION LIST */}
      <div className="md:col-span-4 flex flex-col gap-4">
        
        {/* Title */}
        <div className="flex justify-between items-center px-1">
          <h2 className="text-xs font-bold uppercase tracking-widest text-gray-500">
            Study Material ({documents.length})
          </h2>
          {!isOnline && (
            <span className="text-[10px] bg-rose-50 text-rose-600 border border-rose-200 px-2 py-0.5 rounded-full flex items-center gap-1 font-medium">
              <WifiOff className="w-2.5 h-2.5" /> Offline
            </span>
          )}
        </div>

        {/* Toggle between standard import and smart scanner */}
        <div className="flex bg-gray-200/50 p-1.5 rounded-2xl border border-white/50 backdrop-blur-sm shadow-inner mt-1">
          <button
            type="button"
            onClick={() => setUploadMode("file")}
            className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer ${
              uploadMode === "file"
                ? "bg-white text-gray-950 shadow-xs"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> File Upload
          </button>
          <button
            type="button"
            onClick={() => setUploadMode("scan")}
            className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer ${
              uploadMode === "scan"
                ? "bg-white text-gray-950 shadow-xs"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <Camera className="w-3.5 h-3.5" /> AI Scanner
          </button>
        </div>

        {uploadMode === "file" ? (
          /* Drag and Drop Container */
          <div
            onClick={handleFileClick}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`cursor-pointer group flex flex-col items-center justify-center border border-dashed rounded-3xl p-6 transition-all duration-300 ${
              isDragging
                ? "border-gray-800 bg-white scale-[0.98] shadow-sm"
                : "border-gray-300 bg-white/40 hover:bg-white/60 hover:border-gray-400"
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".txt,.md,.pdf"
              className="hidden"
            />
            {isUploading ? (
              <Loader2 className="w-8 h-8 text-gray-800 animate-spin" />
            ) : (
              <Upload className="w-8 h-8 text-gray-400 group-hover:scale-110 transition-transform duration-300" />
            )}
            <span className="text-xs font-semibold text-gray-700 mt-3 text-center">
              {isUploading ? "Reading document..." : "Drag & drop files or click to upload"}
            </span>
            <span className="text-[10px] text-gray-400 mt-1">
              Supports PDF, TXT, MD
            </span>
          </div>
        ) : (
          /* Smart Scanner Container */
          <div className="bg-white/40 border border-white/50 rounded-3xl p-5 flex flex-col gap-4 backdrop-blur-md shadow-xs animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-gray-800" /> AI Photo Scanner
              </h3>
              {isOnline ? (
                <span className="text-[9px] bg-emerald-50 text-emerald-600 border border-emerald-200 px-1.5 py-0.5 rounded-full font-bold">
                  Vision Active
                </span>
              ) : (
                <span className="text-[9px] bg-rose-50 text-rose-600 border border-rose-200 px-1.5 py-0.5 rounded-full font-bold">
                  Online Required
                </span>
              )}
            </div>
            
            {!scannedImage ? (
              <div className="flex flex-col gap-2.5">
                {/* Take Photo Widget */}
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={!isOnline}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gray-900 hover:bg-gray-800 disabled:opacity-40 text-white rounded-2xl font-bold text-xs shadow-md active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> Snap Photo with Camera
                </button>
                
                {/* Upload Image alternative */}
                <button
                  type="button"
                  onClick={triggerScanFileClick}
                  disabled={!isOnline}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-white/60 hover:bg-white text-gray-700 border border-white/80 rounded-2xl font-bold text-xs shadow-xs active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-gray-500" /> Upload Image / Notes File
                </button>
                <input
                  type="file"
                  ref={scanFileInputRef}
                  onChange={handleScanImageSelect}
                  accept="image/*"
                  className="hidden"
                />
                
                <span className="text-[9px] text-gray-400 text-center leading-relaxed">
                  Support text snapshots of notebook paper, chalkboards, slides, or textbook pages!
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {/* Image preview with sweep scanning bar */}
                <div className="relative overflow-hidden rounded-2xl border border-gray-200 aspect-[4/3] bg-gray-900 flex items-center justify-center shadow-inner">
                  <img
                    src={scannedImage}
                    alt="Document preview"
                    className="max-h-full max-w-full object-contain"
                  />
                  
                  {/* Sweep bar animation */}
                  {isScanning && (
                    <>
                      <div className="absolute left-0 right-0 h-1 bg-indigo-500 shadow-[0_0_15px_#6366f1] animate-scan-laser" />
                      <div className="absolute inset-0 bg-indigo-500/5 animate-pulse" />
                    </>
                  )}
                </div>

                {isScanning ? (
                  /* Staggered progress stepper */
                  <div className="flex flex-col gap-2 bg-gray-50/50 p-3 rounded-2xl border border-gray-150 text-[11px] font-medium leading-none">
                    <div className="flex items-center gap-2">
                      {scanStep >= 1 ? (
                        scanStep > 1 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                        )
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span className={scanStep === 1 ? "text-gray-950 font-bold animate-pulse" : "text-gray-400"}>
                        📸 Pre-processing image pixels...
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {scanStep >= 2 ? (
                        scanStep > 2 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                        )
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span className={scanStep === 2 ? "text-gray-950 font-bold animate-pulse" : "text-gray-400"}>
                        🧠 Resolving complex handwritten text (AI OCR)...
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {scanStep >= 3 ? (
                        scanStep > 3 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                        )
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span className={scanStep === 3 ? "text-gray-950 font-bold animate-pulse" : "text-gray-400"}>
                        📓 Reconstructing scholastic Markdown content...
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {scanStep >= 4 ? (
                        scanStep > 4 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                        )
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span className={scanStep === 4 ? "text-gray-950 font-bold animate-pulse" : "text-gray-400"}>
                        🗃️ Formulating interactive Anki study cards...
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {scanStep >= 5 ? (
                        <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span className={scanStep === 5 ? "text-gray-950 font-bold animate-pulse" : "text-gray-400"}>
                        🚀 Saving study material with cloud sync...
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={processScanAndCards}
                      className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl shadow-md active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 border border-indigo-500"
                    >
                      <Sparkles className="w-4 h-4 animate-pulse" /> Digest & Create Cards
                    </button>
                    <button
                      type="button"
                      onClick={() => setScannedImage(null)}
                      className="p-3 text-gray-500 hover:text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-2xl cursor-pointer"
                      title="Choose another image"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Live device webcam modal overlay */}
        {cameraActive && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gray-950/95 backdrop-blur-md p-4 animate-fade-in">
            <div className="relative w-full max-w-sm bg-gray-900 rounded-3xl border border-gray-800 p-5 flex flex-col gap-4 shadow-2xl">
              
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span className="text-[10px] font-bold tracking-widest text-gray-400 uppercase">
                    MnemoCard Digital Lens
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Camera Stream Frame */}
              <div className="relative overflow-hidden rounded-2xl border-2 border-gray-800 aspect-[3/4] bg-neutral-950 shadow-inner flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                
                {/* Guidelines frame overlay */}
                <div className="absolute inset-4 border border-dashed border-white/20 rounded-xl pointer-events-none flex flex-col justify-between p-4">
                  <div className="flex justify-between">
                    <div className="w-3 h-3 border-t-2 border-l-2 border-white/80" />
                    <div className="w-3 h-3 border-t-2 border-r-2 border-white/80" />
                  </div>
                  <div className="text-[9px] font-bold text-center text-white/60 bg-black/50 px-2 py-1 rounded-md self-center">
                    Align text or sheet pages within borders
                  </div>
                  <div className="flex justify-between">
                    <div className="w-3 h-3 border-b-2 border-l-2 border-white/80" />
                    <div className="w-3 h-3 border-b-2 border-r-2 border-white/80" />
                  </div>
                </div>
              </div>

              {/* Bottom capture actions */}
              <div className="flex gap-3 mt-1">
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="flex-1 py-3 px-5 bg-white hover:bg-neutral-150 text-gray-950 font-black text-xs rounded-2xl shadow-md active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-4.5 h-4.5 text-gray-800" /> Capture Scan
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="py-3 px-4 bg-neutral-800 hover:bg-neutral-750 text-neutral-300 font-bold text-xs rounded-2xl border border-neutral-700 cursor-pointer active:scale-95 transition-all"
                >
                  Cancel
                </button>
              </div>

            </div>
          </div>
        )}

        {/* List of uploaded documents */}
        <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto pr-1">
          {documents.map((docItem) => {
            const isSelected = selectedDoc?.id === docItem.id;
            return (
              <div
                key={docItem.id}
                onClick={() => {
                  setChatAnswer("");
                  setChatQuestion("");
                  onSelectDoc(docItem);
                }}
                className={`group flex items-center justify-between p-3.5 rounded-2xl cursor-pointer border transition-all duration-300 ${
                  isSelected
                    ? "bg-white border-transparent text-gray-950 shadow-sm font-semibold"
                    : "bg-white/40 border-white/40 hover:bg-white/60 text-gray-700"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-xl scale-90 ${isSelected ? "bg-gray-100" : "bg-white/60"}`}>
                    <FileText className="w-4 h-4 text-gray-800" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate pr-2">{docItem.name}</p>
                    <span className="text-[9px] text-gray-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-2.5 h-2.5" /> 
                      {new Date(docItem.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isSelected) onSelectDoc(null);
                    onDeleteDoc(docItem.id);
                  }}
                  className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl hover:scale-105 transition-all outline-none cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {documents.length === 0 && (
            <div className="text-center py-6 text-xs text-gray-400 bg-white/30 border border-white/50 rounded-2xl font-medium">
              No files uploaded yet. Upload study guides to begin!
            </div>
          )}
        </div>

      </div>

      {/* 2. RIGHT SIDE: SELECTED DOCUMENT SUMMARY & QUESTION CONFLICT AREA */}
      <div className="md:col-span-8">
        {selectedDoc ? (
          <div className="flex flex-col gap-6 animate-fade-in">
            
            {/* Header info bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white/40 border border-white/50 rounded-3xl backdrop-blur-md shadow-sm">
              <div className="flex items-center gap-3">
                <BookOpen className="w-5 h-5 text-gray-800" />
                <div>
                  <h3 className="text-sm font-bold text-gray-800 leading-none">
                    {selectedDoc.name}
                  </h3>
                  <span className="text-[10px] text-gray-400 font-medium">
                    Words: {selectedDoc.content.split(/\s+/).filter(Boolean).length}
                  </span>
                </div>
              </div>

              {/* Study helper buttons */}
              <div className="flex items-center gap-2">
                <GlassButton
                  onClick={triggerGenerateCards}
                  disabled={isGeneratingCards || !isOnline}
                  variant="success"
                  className="!px-3 !py-1.5 !text-xs"
                >
                  {isGeneratingCards ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-800" /> Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-gray-800" /> Generate Flashcards
                    </>
                  )}
                </GlassButton>
              </div>
            </div>

            {/* Document detailed panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Summary panel */}
              <div className="bg-white/40 border border-white/50 rounded-3xl p-6 flex flex-col gap-3 backdrop-blur-md shadow-sm max-h-[460px] overflow-y-auto">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Document Summary
                </h4>
                
                {isSummarizing ? (
                  <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
                    <Loader2 className="w-8 h-8 text-gray-800 animate-spin" />
                    <span className="text-xs font-semibold animate-pulse">AI Agent compiling synopsis...</span>
                  </div>
                ) : selectedDoc.summary ? (
                  <div className="text-xs text-gray-700 leading-relaxed whitespace-pre-line prose max-w-none font-medium">
                    {selectedDoc.summary}
                  </div>
                ) : (
                  <div className="text-center py-12 flex flex-col items-center gap-4 text-gray-400">
                    <p className="text-xs font-medium">No summary generated.</p>
                    <GlassButton 
                      onClick={() => triggerSummarize(selectedDoc)} 
                      disabled={!isOnline}
                      variant="primary"
                    >
                      Summarize Now
                    </GlassButton>
                  </div>
                )}
              </div>

              {/* Ask specific study questions (AI Agent) */}
              <div className="bg-white/40 border border-white/50 rounded-3xl p-6 flex flex-col justify-between backdrop-blur-md shadow-sm min-h-[300px]">
                <div className="flex flex-col gap-3 flex-1 overflow-y-auto max-h-[350px]">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" /> Ask Mnemo AI Agent
                  </h4>
                  <p className="text-[10px] text-gray-400 font-medium">
                    Question the AI engine on specific facts in this file. Responses adhere strictly to your text.
                  </p>

                  <div className="flex flex-col gap-3 mt-2 pr-1">
                    {chatQuestion && (
                      <div className="self-end bg-gray-100 text-gray-800 text-xs px-3.5 py-2.5 rounded-2xl border border-gray-200 max-w-[90%] font-semibold">
                        Q: {chatQuestion}
                      </div>
                    )}
                    {isChatLoading && (
                      <div className="self-start text-xs flex items-center gap-2 text-gray-400 font-medium animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin text-gray-800" /> Study agent auditing document...
                      </div>
                    )}
                    {chatAnswer && (
                      <div className="self-start bg-white/60 text-gray-800 text-xs px-4 py-3 rounded-2xl border border-white/50 max-w-[90%] leading-relaxed whitespace-pre-wrap font-medium shadow-sm">
                        {chatAnswer}
                      </div>
                    )}
                  </div>
                </div>

                {/* Form dialog box */}
                <form onSubmit={handleChatSend} className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={chatQuestion}
                    onChange={(e) => setChatQuestion(e.target.value)}
                    placeholder="Ask standard questions on this guide..."
                    disabled={isChatLoading || !isOnline}
                    className="flex-1 px-4 py-3 text-xs bg-white/60 text-gray-800 rounded-xl border border-white/50 focus:outline-none focus:border-gray-400 backdrop-blur-sm shadow-sm"
                  />
                  <button
                    type="submit"
                    disabled={isChatLoading || !chatQuestion.trim() || !isOnline}
                    className="p-3 bg-gray-900 hover:bg-gray-800 disabled:opacity-40 disabled:hover:bg-gray-900 text-white rounded-xl cursor-pointer shadow-md transition-all active:scale-95 flex items-center justify-center outline-none"
                  >
                    <Send className="w-4.5 h-4.5" />
                  </button>
                </form>
              </div>

            </div>

          </div>
        ) : (
          <div className="h-80 flex flex-col items-center justify-center text-center p-6 border border-white/50 bg-white/40 backdrop-blur-md rounded-3xl shadow-sm">
            <FileText className="w-14 h-14 text-gray-400 opacity-80 mb-3" />
            <h3 className="text-sm font-bold text-gray-800">Workspace Blank</h3>
            <p className="text-xs text-gray-400 max-w-sm mt-1 leading-relaxed font-medium">
              Select or import notes from the left panel to review synopsis, generate Anki cards, and converse with the study assistant!
            </p>
          </div>
        )}
      </div>

    </div>
  );
}
