"use client";

import React, { useEffect, useState } from 'react';
import './globals.css';
import { LanguageProvider } from '@/lib/i18n/context';
import { NavProvider } from '@/components/layout/NavContext';
import { MobileNavDrawer } from '@/components/layout/MobileNavDrawer';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { Sidebar } from '@/components/layout/Sidebar';
import { initializeDatabase } from '@/lib/db';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    initializeDatabase()
      .then(() => {
        setDbReady(true);
      })
      .catch((err) => {
        console.error("Failed to initialize database:", err);
        setDbReady(true);
      });
  }, []);

  return (
    <html lang="en">
      <head>
        <title>KiranaPOS - Billing & Store Management</title>
        <meta name="description" content="Mobile-first kirana POS & stock management system for Indian stores" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
      </head>
      <body className="bg-slate-50 text-slate-900 min-h-screen flex flex-col antialiased selection:bg-emerald-500 selection:text-white">
        <LanguageProvider>
          <NavProvider>
            <Header />
            <MobileNavDrawer />
            <div className="flex-1 flex max-w-7xl w-full mx-auto pb-20 lg:pb-8">
              <Sidebar />
              <main className="flex-1 w-full min-w-0 p-3 sm:p-5 lg:p-6">
                {!dbReady ? (
                  <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500">
                    <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                    <p className="text-sm font-medium">Loading Kirana POS database...</p>
                  </div>
                ) : (
                  children
                )}
              </main>
            </div>
            <BottomNav />
          </NavProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
