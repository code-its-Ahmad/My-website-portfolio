import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { soundManager } from '../components/common/SoundManager';

interface SoundContextType {
  isMuted: boolean;
  toggleMute: () => void;
  playHover: () => void;
  playClick: () => void;
  playSuccess: () => void;
  playWhoosh: () => void;
  playBoot: () => void;
  playKeypress: () => void;
  playBeep: (pitch?: number) => void;
  playTerminalOpen: () => void;
  playTerminalClose: () => void;
  playTerminalCommand: () => void;
  playTerminalError: () => void;
  vibrate: (pattern?: number | number[]) => void;
}

const SoundContext = createContext<SoundContextType | undefined>(undefined);

/*
 * These delegates close over nothing at all — they are pure pass-throughs
 * to a module singleton. Declaring them at module scope makes their identities
 * permanently stable.
 */
const playHover = () => soundManager.playHover();
const playClick = () => soundManager.playClick();
const playSuccess = () => soundManager.playSuccess();
const playWhoosh = () => soundManager.playWhoosh();
const playBoot = () => soundManager.playBoot();
const playKeypress = () => soundManager.playKeypress();
const playBeep = (pitch?: number) => soundManager.playBeep(pitch);
const playTerminalOpen = () => soundManager.playTerminalOpen();
const playTerminalClose = () => soundManager.playTerminalClose();
const playTerminalCommand = () => soundManager.playTerminalCommand();
const playTerminalError = () => soundManager.playTerminalError();
const vibrate = (pattern?: number | number[]) => soundManager.vibrate(pattern);

export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMuted, setIsMuted] = useState<boolean>(() => soundManager.getMuted());

  // Functional update so the callback needs no dependency on `isMuted`.
  const toggleMute = useCallback(() => {
    setIsMuted((previous) => {
      const next = !previous;
      soundManager.setMuted(next);
      return next;
    });
  }, []);

  const value = useMemo<SoundContextType>(
    () => ({
      isMuted,
      toggleMute,
      playHover,
      playClick,
      playSuccess,
      playWhoosh,
      playBoot,
      playKeypress,
      playBeep,
      playTerminalOpen,
      playTerminalClose,
      playTerminalCommand,
      playTerminalError,
      vibrate,
    }),
    [isMuted, toggleMute]
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export const useSound = () => {
  const context = useContext(SoundContext);
  if (!context) {
    throw new Error('useSound must be used within a SoundProvider');
  }
  return context;
};

