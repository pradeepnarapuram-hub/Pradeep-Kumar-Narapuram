import React from "react";

export default function BrainLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <div className="relative flex items-center justify-center">
      {/* Structural double layer white/60 translucent glass container */}
      <div className="relative p-2.5 rounded-xl bg-white/60 border border-white/50 backdrop-blur-md shadow-sm flex items-center justify-center transition-all duration-300 hover:scale-105">
        <svg 
          className={`${className} text-gray-800`} 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="1.5"
        >
          <path 
            d="M9.5 2C11.5 2 13 3.5 13 5.5C13 4 14.5 2.5 16.5 2.5C18.5 2.5 20 4 20 6C20 9.5 16 13 13 13M9.5 2C7.5 2 6 3.5 6 5.5C6 7.5 7.5 9 9.5 9H13M13 13V22M13 13C10 13 6 16.5 6 20C6 22 7.5 23.5 9.5 23.5C11.5 23.5 13 22 13 20" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
