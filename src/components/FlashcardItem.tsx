import React, { useState } from "react";
import { Flashcard, ReviewRating } from "../types";
import { HelpCircle, RefreshCw, Sparkles, AlertCircle, CheckCircle } from "lucide-react";
import GlassButton from "./GlassButton";

interface FlashcardItemProps {
  card: Flashcard;
  onRate: (rating: ReviewRating) => void;
  currentIndex: number;
  totalCount: number;
}

export default function FlashcardItem({
  card,
  onRate,
  currentIndex,
  totalCount,
}: FlashcardItemProps) {
  const [isFlipped, setIsFlipped] = useState(false);

  // Toggle Flip handler
  const handleFlip = () => {
    setIsFlipped(!isFlipped);
  };

  const handleRateClick = (rating: ReviewRating, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid double flipping
    setIsFlipped(false);
    // Tiny timeout to smooth out the flip transition back before the new card loads
    setTimeout(() => {
      onRate(rating);
    }, 200);
  };

  return (
    <div className="w-full max-w-md mx-auto flex flex-col gap-6 select-none">
      
      {/* Cards progress header */}
      <div className="flex justify-between items-center px-2 text-xs font-medium text-gray-500">
        <span className="flex items-center gap-1.5 bg-white/40 border border-white/50 px-3 py-1.5 rounded-full shadow-sm">
          Progress: <strong className="text-gray-800">{currentIndex + 1} / {totalCount}</strong>
        </span>
        <span className="bg-white/40 border border-white/50 px-3 py-1.5 rounded-full shadow-sm">
          Factor: <strong className="text-gray-800">{card.easiness.toFixed(2)}</strong>
        </span>
      </div>

      {/* 3D Glassmorphic Flip Wrapper */}
      <div 
        onClick={handleFlip}
        className="relative w-full h-80 cursor-pointer group"
        style={{ perspective: "1200px" }}
      >
        {/* Flip container */}
        <div
          className="relative w-full h-full transition-transform duration-500 ease-out"
          style={{
            transformStyle: "preserve-3d",
            transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          {/* FRONT OF THE CARD */}
          <div
            className="absolute inset-0 w-full h-full p-8 flex flex-col justify-between rounded-[40px] bg-white/40 border border-white/50 backdrop-blur-2xl shadow-xl hover:shadow-2xl transition-all duration-300"
            style={{ backfaceVisibility: "hidden" }}
          >
            {/* Header */}
            <div className="flex justify-between items-center">
              <span className="text-[10px] uppercase tracking-widest text-gray-400 font-bold">
                Question
              </span>
              <RefreshCw className="w-4 h-4 text-gray-400" />
            </div>

            {/* Prompt Text details */}
            <div className="flex-1 flex items-center justify-center py-4">
              <p className="text-xl font-medium text-gray-800 text-center leading-snug max-h-48 overflow-y-auto px-2">
                {card.front}
              </p>
            </div>

            {/* Tap cue footer */}
            <div className="text-center text-xs text-gray-400 italic">
              Tap card to reveal answer
            </div>
          </div>

          {/* BACK OF THE CARD (Flipped) */}
          <div
            className="absolute inset-0 w-full h-full p-8 flex flex-col justify-between rounded-[40px] bg-white/50 border border-white/60 backdrop-blur-2xl shadow-xl hover:shadow-2xl transition-all duration-300"
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            {/* Header */}
            <div className="flex justify-between items-center">
              <span className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">
                Detailed Answer
              </span>
              <Sparkles className="w-4 h-4 text-gray-400" />
            </div>

            {/* Detailed Answer Text */}
            <div className="flex-1 flex items-center justify-center py-4">
              <div className="text-base font-medium text-gray-800 text-center leading-relaxed max-h-48 overflow-y-auto px-2">
                {card.back}
              </div>
            </div>

            {/* Tap cue footer */}
            <div className="text-center text-xs text-gray-400 italic">
              Tap card to hide answer
            </div>
          </div>

        </div>
      </div>

      {/* Tactile 4-tiered Anki spacing ratings */}
      <div className="flex flex-col gap-3">
        {isFlipped ? (
          <div className="grid grid-cols-4 gap-2.5 animate-fade-in">
            {/* AGAIN */}
            <button
              onClick={(e) => handleRateClick("again", e)}
              className="flex flex-col items-center justify-center py-3.5 bg-white/50 hover:bg-rose-50 border border-white/60 rounded-2xl shadow-sm text-xs font-bold text-rose-500 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <AlertCircle className="w-4.5 h-4.5 mb-1 opacity-90" />
              <span>AGAIN</span>
              <span className="text-[9px] font-normal text-gray-400 mt-0.5">1d</span>
            </button>

            {/* HARD */}
            <button
              onClick={(e) => handleRateClick("hard", e)}
              className="flex flex-col items-center justify-center py-3.5 bg-white/50 hover:bg-orange-50 border border-white/60 rounded-2xl shadow-sm text-xs font-bold text-orange-500 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <RefreshCw className="w-4.5 h-4.5 mb-1 opacity-90" />
              <span>HARD</span>
              <span className="text-[9px] font-normal text-gray-400 mt-0.5">1d</span>
            </button>

            {/* GOOD */}
            <button
              onClick={(e) => handleRateClick("good", e)}
              className="flex flex-col items-center justify-center py-3.5 bg-white/50 hover:bg-green-50 border border-white/60 rounded-2xl shadow-sm text-xs font-bold text-emerald-600 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <CheckCircle className="w-4.5 h-4.5 mb-1 opacity-90" />
              <span>GOOD</span>
              <span className="text-[9px] font-normal text-gray-400 mt-0.5">
                {card.repetitions === 0 ? "1d" : card.repetitions === 1 ? "6d" : `${Math.round(card.interval * card.easiness)}d`}
              </span>
            </button>

            {/* EASY */}
            <button
              onClick={(e) => handleRateClick("easy", e)}
              className="flex flex-col items-center justify-center py-3.5 bg-white/50 hover:bg-blue-50 border border-white/60 rounded-2xl shadow-sm text-xs font-bold text-blue-500 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <Sparkles className="w-4.5 h-4.5 mb-1 opacity-90" />
              <span>EASY</span>
              <span className="text-[9px] font-normal text-gray-400 mt-0.5">
                {card.repetitions === 0 ? "2d" : `${Math.round((card.interval || 6) * card.easiness * 1.3)}d`}
              </span>
            </button>
          </div>
        ) : (
          <GlassButton 
            onClick={handleFlip} 
            className="w-full h-14 font-semibold text-gray-800 bg-gray-900 border-none text-white hover:bg-gray-800"
          >
            Show Answer
          </GlassButton>
        )}
      </div>

    </div>
  );
}
