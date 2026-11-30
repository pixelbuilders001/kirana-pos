"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';

interface NavContextType {
  isMobileDrawerOpen: boolean;
  openMobileDrawer: () => void;
  closeMobileDrawer: () => void;
  toggleMobileDrawer: () => void;
}

const NavContext = createContext<NavContextType>({
  isMobileDrawerOpen: false,
  openMobileDrawer: () => {},
  closeMobileDrawer: () => {},
  toggleMobileDrawer: () => {},
});

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const pathname = usePathname();

  // Automatically close mobile drawer whenever the route changes
  useEffect(() => {
    setIsMobileDrawerOpen(false);
  }, [pathname]);

  const openMobileDrawer = () => setIsMobileDrawerOpen(true);
  const closeMobileDrawer = () => setIsMobileDrawerOpen(false);
  const toggleMobileDrawer = () => setIsMobileDrawerOpen((prev) => !prev);

  return (
    <NavContext.Provider
      value={{
        isMobileDrawerOpen,
        openMobileDrawer,
        closeMobileDrawer,
        toggleMobileDrawer,
      }}
    >
      {children}
    </NavContext.Provider>
  );
}

export function useMobileNav() {
  return useContext(NavContext);
}
