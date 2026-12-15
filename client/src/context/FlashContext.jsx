import { createContext, useCallback, useContext, useRef, useState } from 'react';

const FlashContext = createContext(null);

/** "Flash" banners (success / error) shown at the top of every page. */
export function FlashProvider({ children }) {
  const [messages, setMessages] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setMessages((list) => list.filter((m) => m.id !== id));
  }, []);

  const flash = useCallback(
    (text, type = 'success') => {
      if (!text) return;
      const id = nextId.current++;
      setMessages((list) =>
        list.some((m) => m.text === text && m.type === type) ? list : [...list, { id, text, type }]
      );
      setTimeout(() => dismiss(id), 6000);
    },
    [dismiss]
  );

  return (
    <FlashContext.Provider value={{ messages, flash, dismiss }}>{children}</FlashContext.Provider>
  );
}

export const useFlash = () => useContext(FlashContext);
