import React, { useState, useEffect } from "react";
import { 
  StudyDocument, 
  Flashcard, 
  ReviewRating,
  DashboardStats 
} from "./types";
import { 
  validateConnection, 
  loginWithGoogle, 
  logoutUser, 
  auth,
  saveDocumentToFirestore,
  getDocumentsFromFirestore,
  deleteDocumentFromFirestore,
  saveCardToFirestore,
  getCardsFromFirestore,
  deleteCardFromFirestore
} from "./lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { calculateSM2, isCardDue, LocalCache } from "./utils/study";
import BrainLogo from "./components/BrainLogo";
import GlassButton from "./components/GlassButton";
import FlashcardItem from "./components/FlashcardItem";
import DocViewer from "./components/DocViewer";
import { 
  BookOpen, 
  Layers, 
  Plus, 
  LogOut, 
  Wifi, 
  WifiOff, 
  Library, 
  Flame, 
  Trophy, 
  Sparkles,
  Inbox,
  Lock,
  Moon,
  Trash2,
  FileText,
  Download
} from "lucide-react";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"docs" | "review" | "deck">("docs");
  
  // PWA installation states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  // Real-time synchronization states
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<StudyDocument | null>(null);

  // Studying current Session states
  const [dueCards, setDueCards] = useState<Flashcard[]>([]);
  const [currentStudyIndex, setCurrentStudyIndex] = useState(0);

  // New manual card entry states
  const [showManualForm, setShowManualForm] = useState(false);
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");
  const [newDocId, setNewDocId] = useState("");

  // Search filter inside Decks
  const [deckSearch, setDeckSearch] = useState("");

  // App startup offline connection checks
  useEffect(() => {
    // Check initial Firebase connection as mandated by firebase skill
    validateConnection();

    const handleOnline = () => {
      setIsOnline(true);
      // Trigger instant cloud synchronizations
      if (auth.currentUser) {
        triggerCloudSync(auth.currentUser.uid);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // Check if app is already running in standalone/safari display mode
    if (window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone) {
      setIsInstallable(false);
    }

    // Track Authentication state changed
    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        triggerCloudSync(firebaseUser.uid);
      } else {
        // Clear state if logged out
        setDocuments([]);
        setCards([]);
        setDueCards([]);
      }
    });

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      unsubscribeAuth();
    };
  }, []);

  // Recalculate study session roster when cards change
  useEffect(() => {
    const due = cards.filter(c => isCardDue(c));
    setDueCards(due);
    // Boundary safe checks
    if (currentStudyIndex >= due.length) {
      setCurrentStudyIndex(Math.max(0, due.length - 1));
    }
  }, [cards, currentStudyIndex]);

  /**
   * Cloud Synchronizer loop (Ensures full offline/online seamless access)
   */
  const triggerCloudSync = async (userId: string) => {
    // 1. Initial Local load so user sees cards instantly (Offline durability)
    const localDocs = LocalCache.getDocuments();
    const localCards = LocalCache.getCards();
    if (localDocs.length > 0) setDocuments(localDocs);
    if (localCards.length > 0) setCards(localCards);

    if (!navigator.onLine) {
      console.log("[MnemoCard Sync] App is offline. Initializing with local cache.");
      return;
    }

    try {
      console.log("[MnemoCard Sync] Initializing background cloud synchronization...");
      // Fetch latest from online database
      const dbDocs = await getDocumentsFromFirestore(userId);
      const dbCards = await getCardsFromFirestore(userId);

      // Merge algorithms:
      // A. Sync unsynced offline records to cloud
      const unsyncedCards = localCards.filter(c => c.synced === false);
      for (const card of unsyncedCards) {
        const existsInDb = dbCards.some(dbc => dbc.id === card.id);
        await saveCardToFirestore({ ...card, synced: true }, existsInDb);
      }

      // Re-fetch merges
      const mergedDocs = dbDocs.length > 0 ? dbDocs : localDocs;
      const mergedCards = dbCards.length > 0 ? dbCards : localCards;

      // Update states
      setDocuments(mergedDocs);
      setCards(mergedCards);

      // Save merged configurations back to local cache
      LocalCache.saveDocuments(mergedDocs);
      LocalCache.saveCards(mergedCards);
      console.log("[MnemoCard Sync] Cloud synchronization succeeded.");
    } catch (err) {
      console.error("[MnemoCard Sync] Back-sync cycle logged errors:", err);
    }
  };

  /**
   * Handle user upload of documents (Study materials)
   */
  const handleUploadDocument = async (name: string, content: string): Promise<StudyDocument> => {
    if (!user) throw new Error("Authentication required");

    const newDoc: StudyDocument = {
      id: "doc_" + Math.random().toString(36).substring(2, 11),
      name,
      content,
      summary: "",
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    const updatedDocs = [newDoc, ...documents];
    setDocuments(updatedDocs);
    LocalCache.saveDocuments(updatedDocs);

    if (isOnline) {
      await saveDocumentToFirestore(newDoc);
    }

    return newDoc;
  };

  /**
   * Handle Deleting document
   */
  const handleDeleteDocument = async (docId: string) => {
    const updatedDocs = documents.filter(d => d.id !== docId);
    setDocuments(updatedDocs);
    LocalCache.saveDocuments(updatedDocs);

    // Also delete any associated cards to keep relational integrity
    const updatedCards = cards.filter(c => c.documentId !== docId);
    setCards(updatedCards);
    LocalCache.saveCards(updatedCards);

    if (isOnline) {
      await deleteDocumentFromFirestore(docId);
      // Delete cards online
      const relatedCards = cards.filter(c => c.documentId === docId);
      for (const card of relatedCards) {
        await deleteCardFromFirestore(card.id);
      }
    }
  };

  /**
   * AI Generated Flashcards callback
   */
  const handleAddGeneratedCards = async (
    documentId: string, 
    newGenerated: Omit<Flashcard, "id" | "userId" | "documentId" | "easiness" | "interval" | "repetitions" | "nextReview" | "createdAt" | "updatedAt">[]
  ) => {
    if (!user) return;

    const addedCards: Flashcard[] = newGenerated.map((item) => ({
      id: "card_" + Math.random().toString(36).substring(2, 11),
      userId: user.uid,
      documentId,
      front: item.front,
      back: item.back,
      easiness: 2.5,
      interval: 0,
      repetitions: 0,
      nextReview: new Date().toISOString(), // due immediately
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      synced: isOnline,
    }));

    const finalCards = [...addedCards, ...cards];
    setCards(finalCards);
    LocalCache.saveCards(finalCards);

    if (isOnline) {
      for (const card of addedCards) {
        await saveCardToFirestore(card);
      }
    }
  };

  /**
   * Handle manual creation of cards
   */
  const handleCreateManualCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newFront.trim() || !newBack.trim()) return;

    const newCard: Flashcard = {
      id: "card_" + Math.random().toString(36).substring(2, 11),
      userId: user.uid,
      documentId: newDocId || "",
      front: newFront.trim(),
      back: newBack.trim(),
      easiness: 2.5,
      interval: 0,
      repetitions: 0,
      nextReview: new Date().toISOString(), // due immediately
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      synced: isOnline,
    };

    const finalCards = [newCard, ...cards];
    setCards(finalCards);
    LocalCache.saveCards(finalCards);

    if (isOnline) {
      await saveCardToFirestore(newCard);
    }

    setNewFront("");
    setNewBack("");
    setShowManualForm(false);
  };

  /**
   * Delete specific study card
   */
  const handleDeleteCard = async (cardId: string) => {
    const updatedCards = cards.filter(c => c.id !== cardId);
    setCards(updatedCards);
    LocalCache.saveCards(updatedCards);

    if (isOnline) {
      await deleteCardFromFirestore(cardId);
    }
  };

  /**
   * Spaced Repetition Study rating trigger (SM-2)
   */
  const handleRateCard = async (rating: ReviewRating) => {
    if (dueCards.length === 0) return;
    const activeCard = dueCards[currentStudyIndex];

    // Compute SM-2 spaced repetition changes
    const calculated = calculateSM2(
      rating,
      activeCard.interval,
      activeCard.repetitions,
      activeCard.easiness
    );

    const updatedCard: Flashcard = {
      ...activeCard,
      interval: calculated.interval,
      repetitions: calculated.repetitions,
      easiness: calculated.easiness,
      nextReview: calculated.nextReview,
      updatedAt: new Date().toISOString(),
      synced: isOnline,
    };

    // Replace in full collections
    const updatedCards = cards.map(c => c.id === activeCard.id ? updatedCard : c);
    setCards(updatedCards);
    LocalCache.saveCards(updatedCards);

    if (isOnline) {
      await saveCardToFirestore(updatedCard, true);
    }

    // Advanced in study array
    if (currentStudyIndex >= dueCards.length - 1) {
      setCurrentStudyIndex(0); // wrap around or let UI handle empty stack completed
    }
  };

  // Compute key stats for reporting
  const stats: DashboardStats = {
    totalDocs: documents.length,
    totalCards: cards.length,
    dueCardsCount: dueCards.length,
    masteryPercentage: cards.length > 0 
      ? Math.round((cards.filter(c => c.interval >= 14).length / cards.length) * 100)
      : 0
  };

  // Google Sign In trigger
  const handleLogin = async () => {
    try {
      const loggedUser = await loginWithGoogle();
      if (loggedUser) {
        setUser(loggedUser);
        triggerCloudSync(loggedUser.uid);
      }
    } catch (e) {
      console.error("Login popup failed to run:", e);
    }
  };

  // Logout trigger
  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser(null);
    } catch (e) {
      console.error("Logout failed:", e);
    }
  };

  // PWA app installation trigger helper
  const handleInstallApp = async () => {
    if (!deferredPrompt) {
      console.warn("[MnemoCard PWA] Install prompt not available yet.");
      return;
    }
    try {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`[MnemoCard PWA] User installation choice: ${outcome}`);
    } catch (err) {
      console.warn("[MnemoCard PWA] Interaction with deferredPrompt failed:", err);
    } finally {
      setDeferredPrompt(null);
      setIsInstallable(false);
    }
  };

  const filteredCards = cards.filter(card => {
    const searchLower = deckSearch.toLowerCase();
    return card.front.toLowerCase().includes(searchLower) || card.back.toLowerCase().includes(searchLower);
  });

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-[#d1d5db] via-[#e5e7eb] to-[#f3f4f6] text-gray-800 overflow-x-hidden font-sans flex flex-col justify-between">
      
      {/* Ambient glassmorphism gradients */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,rgba(147,197,253,0.3)_0%,transparent_50%),radial-gradient(circle_at_80%_70%,rgba(167,139,250,0.2)_0%,transparent_50%)] pointer-events-none" />

      {/* 1. APP NAVBAR HEADER */}
      <header className="sticky top-0 z-50 w-full px-4 pt-4 select-none animate-fade-in">
        <div className="max-w-6xl mx-auto flex items-center justify-between p-4 bg-white/40 border border-white/50 rounded-3xl backdrop-blur-xl shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center p-1">
              <BrainLogo className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-gray-900 leading-none">
                MnemoCard
              </h1>
              <p className="text-[9px] text-gray-500 font-bold mt-0.5 uppercase tracking-widest">
                AnkiRecall AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Connection Network status bar */}
            <div className={`text-[10px] flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold border transition-colors ${
              isOnline 
                ? "bg-emerald-50/70 text-emerald-700 border-emerald-200" 
                : "bg-rose-50/70 text-rose-700 border-rose-200"
            }`}>
              {isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Synced</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Offline</span>
                </>
              )}
            </div>

            {/* Install PWA Button */}
            {isInstallable && (
              <button
                onClick={handleInstallApp}
                className="text-[10px] flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-500 cursor-pointer shadow-xs transition-all animate-fade-in"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            {/* Profile Signout link */}
            {user && (
              <GlassButton 
                onClick={handleLogout} 
                variant="secondary" 
                className="!p-3 !rounded-2xl shrink-0 border border-white/50"
              >
                <LogOut className="w-4 h-4 text-gray-650" />
              </GlassButton>
            )}
          </div>
        </div>
      </header>

      {/* 2. AUTHENTICATION SHIELD */}
      {authLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-gray-500">
          <BrainLogo className="w-14 h-14" />
          <span className="text-xs font-semibold tracking-wider animate-pulse uppercase">Auditing Credentials...</span>
        </div>
      ) : !user ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-8 rounded-[2.5rem] bg-white/40 border border-white/50 backdrop-blur-2xl shadow-xl flex flex-col items-center gap-6 relative overflow-hidden animate-fade-in">
            
            <BrainLogo className="w-16 h-16" />
            
            <div className="text-center">
              <h2 className="text-2xl font-black tracking-tight text-gray-900 leading-tight">
                MnemoCard
              </h2>
              <p className="text-xs text-gray-600 font-medium px-4 mt-2 leading-relaxed">
                Permanent fact integration. Upload key documents, extract direct Spaced Flashcards, and study entirely offline with cloud persistence.
              </p>
            </div>

            <div className="w-full p-4 bg-white/30 border border-white/40 rounded-3xl flex items-center gap-3 shadow-2xs">
              <Lock className="w-5 h-5 text-gray-600 shrink-0" />
              <div className="text-left font-medium">
                <h4 className="text-xs font-bold text-gray-900 leading-none">
                  Google Auth Gateway
                </h4>
                <p className="text-[10px] text-gray-500 mt-1 leading-normal">
                  Google verification required for cross-device dataset persistence.
                </p>
              </div>
            </div>

            <GlassButton
              onClick={handleLogin}
              variant="primary"
              className="w-full h-14 !rounded-2xl font-bold"
            >
              Sign In with Google
            </GlassButton>

            <span className="text-[10px] text-gray-400 font-mono">
              v1.1 Minimalist Suite
            </span>
          </div>
        </main>
      ) : (
        /* 3. APPLICATION MAIN DASHBOARD */
        <main className="flex-1 max-w-6xl w-full mx-auto p-4 pb-28 flex flex-col gap-6 select-none">
          
          {/* A. Statistics HUD Panel cards */}
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-fade-in">
            
            {/* Total study docs */}
            <div className="p-4 bg-white/40 border border-white/50 rounded-3xl flex items-center gap-3 shadow-sm">
              <div className="p-3 rounded-2xl bg-gray-100 text-gray-800 shadow-2xs">
                <Library className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Materials</span>
                <p className="text-lg font-extrabold text-gray-950 leading-none mt-1">
                  {stats.totalDocs}
                </p>
              </div>
            </div>

            {/* Total Flash cards */}
            <div className="p-4 bg-white/40 border border-white/50 rounded-3xl flex items-center gap-3 shadow-sm">
              <div className="p-3 rounded-2xl bg-gray-100 text-gray-800 shadow-2xs">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Total Cards</span>
                <p className="text-lg font-extrabold text-gray-950 leading-none mt-1">
                  {stats.totalCards}
                </p>
              </div>
            </div>

            {/* Total Due today */}
            <div className="p-4 bg-white/40 border border-white/50 rounded-3xl flex items-center gap-3 shadow-sm">
              <div className="p-3 rounded-2xl bg-gray-100 text-gray-800 shadow-2xs">
                <Flame className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Due Review</span>
                <p className="text-lg font-extrabold text-gray-950 leading-none mt-1">
                  {stats.dueCardsCount}
                </p>
              </div>
            </div>

            {/* Memory Mastery */}
            <div className="p-4 bg-white/40 border border-white/50 rounded-3xl flex items-center gap-3 shadow-sm">
              <div className="p-3 rounded-2xl bg-gray-100 text-gray-800 shadow-2xs">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Mastery Rate</span>
                <p className="text-lg font-extrabold text-gray-950 leading-none mt-1">
                  {stats.masteryPercentage}%
                </p>
              </div>
            </div>

          </section>

          {/* B. TAB SECTION CONTENT DISPLAY */}
          <div className="flex-1">
            
            {/* VIEW TAB 1: DOCUMENTS STUDY WORKSPACE */}
            {activeTab === "docs" && (
              <div className="animate-fade-in">
                <DocViewer
                  documents={documents}
                  selectedDoc={selectedDoc}
                  onSelectDoc={setSelectedDoc}
                  onUploadDoc={handleUploadDocument}
                  onDeleteDoc={handleDeleteDocument}
                  onAddGeneratedCards={handleAddGeneratedCards}
                  isOnline={isOnline}
                />
              </div>
            )}

            {/* VIEW TAB 2: ACTIVE RECOLLECTION SESSION (ANKI MODE) */}
            {activeTab === "review" && (
              <div className="max-w-md mx-auto py-4 animate-fade-in flex flex-col gap-6">
                
                <div className="text-center">
                  <h2 className="text-base font-extrabold tracking-tight text-gray-900">
                    Active Study Deck
                  </h2>
                  <p className="text-xs text-gray-450 font-semibold mt-1">
                    Anki Spaced repetitions. Flip to see direct details.
                  </p>
                </div>

                {dueCards.length > 0 ? (
                  <FlashcardItem
                    card={dueCards[currentStudyIndex]}
                    onRate={handleRateCard}
                    currentIndex={currentStudyIndex}
                    totalCount={dueCards.length}
                  />
                ) : (
                  <div className="py-16 px-6 text-center bg-white/40 border border-white/50 backdrop-blur-lg rounded-[2.5rem] flex flex-col items-center gap-4 shadow-sm">
                    <Trophy className="w-14 h-14 text-emerald-600 animate-bounce" />
                    <div>
                      <h3 className="text-base font-bold text-gray-800">All caught up!</h3>
                      <p className="text-xs text-gray-550 mt-1 max-w-xs mx-auto leading-relaxed font-semibold">
                        Fantastic studying. There are no pending flashcards scheduled for review in this session. Generate deeper cards in the Workspace!
                      </p>
                    </div>
                    <GlassButton 
                      onClick={() => setActiveTab("docs")} 
                      variant="primary" 
                      className="mt-2"
                    >
                      Workspace
                    </GlassButton>
                  </div>
                )}
              </div>
            )}

            {/* VIEW TAB 3: MANAGE DECKS PANEL */}
            {activeTab === "deck" && (
              <div className="animate-fade-in flex flex-col gap-5">
                
                {/* Search and manual card controls */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex-1 min-w-[240px] relative">
                    <input
                      type="text"
                      placeholder="Search flashcards contents..."
                      value={deckSearch}
                      onChange={(e) => setDeckSearch(e.target.value)}
                      className="w-full px-4 py-3 pl-10 text-xs bg-white/40 text-gray-800 rounded-2xl border border-white/50 focus:outline-none focus:border-gray-400 shadow-xs"
                    />
                    <div className="absolute left-3 top-3.5 text-gray-400">
                      <Inbox className="w-4 h-4" />
                    </div>
                  </div>

                  <GlassButton
                    onClick={() => setShowManualForm(!showManualForm)}
                    variant="primary"
                    className="!py-3"
                  >
                    <Plus className="w-4 h-4" /> Create Card Manually
                  </GlassButton>
                </div>

                {/* Manual Add Card Dialog */}
                {showManualForm && (
                  <form onSubmit={handleCreateManualCard} className="p-5 bg-white/40 border border-white/50 rounded-3xl flex flex-col gap-4 animate-fade-in shadow-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      New Flashcard Pair
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-bold text-gray-500 uppercase px-1">Front (Question / Prompt)</label>
                        <input
                          type="text"
                          required
                          value={newFront}
                          onChange={(e) => setNewFront(e.target.value)}
                          placeholder="What is the speed of light in vacuum?"
                          className="px-4 py-3 text-xs bg-white/50 text-gray-800 border border-white/50 rounded-2xl focus:outline-none focus:border-gray-400"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-bold text-gray-500 uppercase px-1">Back (Direct Exact Answer)</label>
                        <input
                          type="text"
                          required
                          value={newBack}
                          onChange={(e) => setNewBack(e.target.value)}
                          placeholder="299,792,458 meters per second."
                          className="px-4 py-3 text-xs bg-white/50 text-gray-800 border border-white/50 rounded-2xl focus:outline-none focus:border-gray-400"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold text-gray-500 uppercase px-1">Associate study document (Optional)</label>
                      <select
                        value={newDocId}
                        onChange={(e) => setNewDocId(e.target.value)}
                        className="px-4 py-3 text-xs bg-white/50 text-gray-800 border border-white/50 rounded-2xl focus:outline-none focus:border-gray-400"
                      >
                        <option value="">-- No Association --</option>
                        {documents.map(d => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex justify-end gap-2 mt-2">
                      <GlassButton onClick={() => setShowManualForm(false)} variant="secondary">
                        Cancel
                      </GlassButton>
                      <GlassButton type="submit" variant="success">
                        Save Flashcard
                      </GlassButton>
                    </div>
                  </form>
                )}

                {/* Display list of all card items */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCards.map((cardItem) => {
                    const assocDoc = documents.find(d => d.id === cardItem.documentId);
                    return (
                      <div
                        key={cardItem.id}
                        className="p-5 rounded-3xl bg-white/40 border border-white/50 flex flex-col justify-between gap-4 shadow-sm"
                      >
                        <div className="flex flex-col gap-2.5">
                          {/* Top metadata tags */}
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] font-semibold bg-gray-100 text-gray-700 border border-gray-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                              Interval: {cardItem.interval}d
                            </span>
                            {assocDoc && (
                              <span className="text-[9px] font-bold text-gray-400 flex items-center gap-1 bg-white/60 px-2 py-0.5 rounded-full truncate max-w-[150px]">
                                <FileText className="w-2.5 h-2.5" /> {assocDoc.name}
                              </span>
                            )}
                          </div>

                          {/* Front - Back */}
                          <div className="text-xs font-semibold">
                            <p className="font-bold text-gray-800">Q: {cardItem.front}</p>
                            <p className="text-gray-500 mt-1.5 font-medium">A: {cardItem.back}</p>
                          </div>
                        </div>

                        {/* Controls */}
                        <div className="flex justify-between items-center border-t border-white/50 pt-3">
                          <span className="text-[8px] uppercase tracking-wider text-gray-450 font-bold">
                            DUE: {new Date(cardItem.nextReview).toLocaleDateString()}
                          </span>
                          
                          <button
                            onClick={() => handleDeleteCard(cardItem.id)}
                            className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl hover:scale-105 transition-all outline-none cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {filteredCards.length === 0 && (
                    <div className="text-center col-span-2 py-16 text-xs text-gray-400 bg-white/40 border border-white/50 rounded-3xl font-bold">
                      No cards found in your collection. Try uploading a text/pdf guide or compose one manually inside the workspace!
                    </div>
                  )}
                </div>

              </div>
            )}

          </div>

          {/* C. FIXED BOTTOM ACCORDION INTUITIVE NAVIGATION BAR */}
          <nav className="fixed bottom-6 left-0 right-0 z-50 px-4 pointer-events-none">
            <div className="max-w-sm mx-auto p-2 bg-white/40 border border-white/50 rounded-[2rem] shadow-lg backdrop-blur-2xl flex justify-between items-center pointer-events-auto">
              
              {/* Tab 1: Workspace */}
              <button
                onClick={() => setActiveTab("docs")}
                className={`flex-1 py-3 px-2 rounded-2xl flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  activeTab === "docs"
                    ? "bg-white text-gray-950 font-bold shadow-sm scale-102"
                    : "text-gray-500 hover:text-gray-800 hover:bg-white/30"
                }`}
              >
                <Library className="w-5 h-5 shrink-0" />
                <span className="text-[9px] font-bold tracking-wider uppercase">Workspace</span>
              </button>

              {/* Tab 2: Study Deck */}
              <button
                onClick={() => setActiveTab("review")}
                className={`flex-1 py-3 px-2 rounded-2xl flex flex-col items-center gap-1 cursor-pointer transition-all relative ${
                  activeTab === "review"
                    ? "bg-white text-gray-950 font-bold shadow-sm scale-102"
                    : "text-gray-500 hover:text-gray-800 hover:bg-white/30"
                }`}
              >
                <Layers className="w-5 h-5 shrink-0" />
                <span className="text-[9px] font-bold tracking-wider uppercase">Study Deck</span>
                
                {/* Due badge notifier */}
                {stats.dueCardsCount > 0 && (
                  <span className="absolute top-2 right-4 w-4 h-4 bg-gray-900 border border-white text-white font-mono text-[8px] font-black rounded-full flex items-center justify-center animate-pulse">
                    {stats.dueCardsCount}
                  </span>
                )}
              </button>

              {/* Tab 3: Manage Decks */}
              <button
                onClick={() => setActiveTab("deck")}
                className={`flex-1 py-3 px-2 rounded-2xl flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  activeTab === "deck"
                    ? "bg-white text-gray-950 font-bold shadow-sm scale-102"
                    : "text-gray-500 hover:text-gray-800 hover:bg-white/30"
                }`}
              >
                <Layers className="w-5 h-5 rotate-90 shrink-0" />
                <span className="text-[9px] font-bold tracking-wider uppercase">Manage Decks</span>
              </button>

            </div>
          </nav>

        </main>
      )}

      {/* FOOTER */}
      <footer className="w-full text-center py-4 text-[9px] text-gray-400 font-mono select-none">
        MnemoCard &bull; Designed strictly using authentic material facts &bull; Cloud sync enabled
      </footer>

    </div>
  );
}
