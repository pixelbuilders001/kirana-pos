"use client";

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, RefreshCw, AlertCircle, X, SwitchCamera, CheckCircle2, Maximize2, Minimize2, Zap } from 'lucide-react';
import { sound } from '@/lib/sound';

interface CompactBarcodeScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (barcode: string) => void;
  lastScanned?: { name: string; price: number; barcode: string } | null;
}

export function CompactBarcodeScanner({
  isOpen,
  onClose,
  onScanSuccess,
  lastScanned,
}: CompactBarcodeScannerProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [recentPill, setRecentPill] = useState<{ name: string; price: number } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanCodeRef = useRef<string>('');
  const lastScanTimeRef = useRef<number>(0);
  const containerId = "compact-barcode-viewfinder";

  // Display feedback pill whenever lastScanned changes
  useEffect(() => {
    if (lastScanned) {
      setRecentPill({ name: lastScanned.name, price: lastScanned.price });
      const timer = setTimeout(() => {
        setRecentPill(null);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [lastScanned]);

  const switchCamera = useCallback(() => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setErrorMessage(null);
    setIsInitializing(true);

    const startScanner = async () => {
      try {
        // Stop any running scanner instance
        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) {
              await scannerRef.current.stop();
            }
          } catch {
            // ignore cleanup error
          }
          scannerRef.current = null;
        }

        const formatsToSupport = [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ];

        // Enable hardware-accelerated Native BarcodeDetector (instant scan in ~5ms)
        const html5QrCode = new Html5Qrcode(containerId, {
          formatsToSupport,
          verbose: false,
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
        });
        scannerRef.current = html5QrCode;

        // Scan configuration: 25 FPS for ultra-responsive frame evaluation
        // Generous qrbox so barcodes are detected instantly across wide angles
        const scanConfig = {
          fps: 25,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            // Wide generous scanning box covering 85% width and 70% height
            const width = Math.max(260, Math.min(Math.floor(viewfinderWidth * 0.88), 360));
            const height = Math.max(150, Math.min(Math.floor(viewfinderHeight * 0.70), 220));
            return { width, height };
          },
        };

        const onFrameScanned = (decodedText: string) => {
          const now = Date.now();
          const code = decodedText.trim();
          if (!code) return;

          // Ultra-fast debounce: 800ms for exact same barcode, 200ms for different barcode
          const isSameCode = code === lastScanCodeRef.current;
          const cooldown = isSameCode ? 800 : 200;

          if (now - lastScanTimeRef.current < cooldown) {
            return;
          }

          lastScanCodeRef.current = code;
          lastScanTimeRef.current = now;

          sound.playSuccessBeep();
          onScanSuccess(code);
        };

        try {
          await html5QrCode.start(
            { facingMode },
            scanConfig,
            onFrameScanned,
            () => {}
          );
        } catch (initialErr) {
          // Fallback if rear camera is unavailable on device/laptop
          console.warn("Rear camera unavailable, falling back to user camera:", initialErr);
          await html5QrCode.start(
            { facingMode: "user" },
            scanConfig,
            onFrameScanned,
            () => {}
          );
        }

        if (isMounted) {
          setIsInitializing(false);
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        setIsInitializing(false);
        const errStr = err instanceof Error ? err.message : String(err);
        if (errStr.includes("NotAllowedError") || errStr.includes("Permission denied")) {
          setErrorMessage("Camera permission denied. Allow camera in browser settings or use manual search.");
        } else if (errStr.includes("NotFoundError") || errStr.includes("No camera found")) {
          setErrorMessage("No camera detected on this hardware. Use manual search or quick test barcodes.");
        } else {
          setErrorMessage(`Camera error: ${errStr}`);
        }
      }
    };

    const timer = setTimeout(startScanner, 100);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            scannerRef.current.stop().catch(() => {});
          }
        } catch {
          // ignore cleanup error
        }
        scannerRef.current = null;
      }
    };
  }, [isOpen, facingMode, onScanSuccess]);

  if (!isOpen) return null;

  return (
    <div className="bg-slate-900 text-white rounded-2xl overflow-hidden shadow-lg border border-slate-800 transition-all duration-300">
      {/* Scanner Header Bar */}
      <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
          <Camera className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold tracking-wide">Live Barcode Scanner</span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-950/70 border border-emerald-800/60 px-2 py-0.5 rounded-full">
            <Zap className="w-3 h-3 text-emerald-400" /> Instant Scan
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Toggle Expand / Compact View */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            title={isExpanded ? "Switch to ~30% Compact View" : "Expand Scanner View"}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 active:scale-95 transition-all flex items-center gap-1 text-xs"
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span className="hidden sm:inline text-[11px]">Compact</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span className="hidden sm:inline text-[11px]">Expand</span>
              </>
            )}
          </button>

          {/* Switch Front/Rear Camera */}
          <button
            type="button"
            onClick={switchCamera}
            title="Switch Front/Rear Camera"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
          >
            <SwitchCamera className="w-4 h-4" />
          </button>

          {/* Close / Hide Camera */}
          <button
            type="button"
            onClick={onClose}
            title="Hide Camera"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Viewfinder: Standard ~30% screen height (h-60 sm:h-64) or Expanded (h-80 sm:h-96) */}
      <div
        className={`relative bg-black overflow-hidden flex items-center justify-center transition-all duration-300 ${
          isExpanded ? "h-80 sm:h-96" : "h-60 sm:h-64"
        }`}
      >
        <div
          id={containerId}
          className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
        ></div>

        {/* Scanning Initializing State */}
        {isInitializing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 p-4 text-center z-10">
            <RefreshCw className="w-7 h-7 text-emerald-500 animate-spin mb-2" />
            <p className="text-xs font-semibold">Opening instant camera scanner...</p>
            <p className="text-[11px] text-slate-400 mt-1">Ready for high-speed barcode detection</p>
          </div>
        )}

        {/* Error State */}
        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 text-slate-200 p-4 text-center z-10">
            <AlertCircle className="w-7 h-7 text-amber-500 mb-1.5" />
            <p className="text-xs font-bold text-amber-400 mb-1">Camera Stream Unavailable</p>
            <p className="text-[11px] text-slate-300 max-w-sm mb-2">{errorMessage}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-lg"
            >
              Close & Use Search
            </button>
          </div>
        )}

        {/* Real-time Last Scanned Feedback Pill */}
        {recentPill && (
          <div className="absolute top-2 inset-x-4 mx-auto max-w-sm bg-emerald-600 text-white shadow-xl shadow-emerald-950/50 border border-emerald-400 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 z-20 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-1.5 truncate">
              <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
              <span className="text-xs font-bold truncate">{recentPill.name}</span>
            </div>
            <span className="text-xs font-black text-emerald-100 shrink-0">
              ₹{recentPill.price.toFixed(2)}
            </span>
          </div>
        )}
      </div>

      {/* Guidance strip */}
      <div className="px-3 py-1.5 bg-slate-950 text-center border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
        <span className="truncate">
          Point barcode at center • Auto-scans instantly into cart below
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-emerald-400 hover:text-emerald-300 font-semibold shrink-0 ml-2"
        >
          Hide Camera
        </button>
      </div>
    </div>
  );
}
