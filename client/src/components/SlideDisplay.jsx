import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';

/**
 * SlideDisplay — fullscreen display of a slide card (text + optional image).
 * Host: shows "Next" button.
 * Player: read-only.
 */
export function SlideDisplay({ slideContent = {}, isHost = false, onNext }) {
  const [autoplayRemaining, setAutoplayRemaining] = useState(null);
  const { text = '', imageUrl = '', autoplayDurationSec = 0 } = slideContent;

  useEffect(() => {
    if (!isHost || autoplayDurationSec <= 0) return;
    setAutoplayRemaining(autoplayDurationSec);
    const interval = setInterval(() => {
      setAutoplayRemaining((prev) => {
        if (prev <= 1) {
          onNext?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [autoplayDurationSec, isHost, onNext]);

  return (
    <motion.div
      className="fixed inset-0 z-50 bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="max-w-3xl w-full text-center">
        {/* Image if present */}
        {imageUrl && (
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="mb-8"
          >
            <img
              src={imageUrl}
              alt="slide"
              className="w-full max-h-96 object-cover rounded-xl shadow-2xl"
            />
          </motion.div>
        )}

        {/* Text */}
        {text && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            className="text-5xl md:text-6xl font-bold text-white mb-8 leading-tight"
          >
            {text}
          </motion.div>
        )}

        {/* Host controls */}
        {isHost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="flex gap-4 justify-center mt-12"
          >
            <button
              onClick={onNext}
              className="px-8 py-3 bg-cyan-500 text-white font-bold rounded-lg hover:bg-cyan-600 transition"
            >
              Next Question
            </button>
            {autoplayRemaining !== null && (
              <div className="px-4 py-3 bg-slate-700 text-cyan-300 rounded-lg font-mono">
                Auto-advance in {autoplayRemaining}s
              </div>
            )}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
