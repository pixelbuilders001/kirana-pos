"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { X, Camera, AlertCircle, RefreshCw } from 'lucide-react';
import { sound } from '@/lib/sound';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (barcode: string) => void;
}

export function BarcodeScannerModal({
  isOpen,
  onClose,
  onScanSuccess,
}: BarcodeScannerModalProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanLockRef = useRef<boolean>(false);
  const containerId = "kirana-camera-viewfinder";

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    scanLockRef.current = false;
    setErrorMessage(null);
    setIsInitializing(true);

    const startScanner = async () => {
      try {
        const formatsToSupport = [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ];

        const html5QrCode = new Html5Qrcode(containerId, {
          formatsToSupport,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: { width: 280, height: 180 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (scanLockRef.current) return;
            scanLockRef.current = true;
            sound.playSuccessBeep();
            onScanSuccess(decodedText.trim());
          },
          () => {
            // Frame scanned without code match - continue scanning
          }
        );

        if (isMounted) {
          setIsInitializing(false);
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        setIsInitializing(false);
        const errStr = err instanceof Error ? err.message : String(err);
        if (errStr.includes("NotAllowedError") || errStr.includes("Permission denied")) {
          setErrorMessage("Camera permission was denied. Please allow camera access in browser settings or use manual search.");
        } else if (errStr.includes("NotFoundError") || errStr.includes("No camera found")) {
          setErrorMessage("No camera device was detected on this hardware. You can use manual search or the test barcodes.");
        } else {
          setErrorMessage(`Unable to access camera: ${errStr}. Please try manual search.`);
        }
      }
    };

    const timer = setTimeout(startScanner, 200);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            scannerRef.current.stop().catch(() => {});
          }
        } catch {
          // Cleanup error ignored
        }
        scannerRef.current = null;
      }
    };
  }, [isOpen, onScanSuccess]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 text-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-800 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-400" />
            <h3 className="font-semibold text-sm">Scan Product Barcode</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder area */}
        <div className="relative bg-black flex-1 flex flex-col items-center justify-center min-h-[300px]">
          <div id={containerId} className="w-full h-full min-h-[280px]"></div>

          {isInitializing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 p-6 text-center">
              <RefreshCw className="w-8 h-8 text-emerald-500 animate-spin mb-3" />
              <p className="text-sm font-medium">Starting camera...</p>
              <p className="text-xs text-slate-400 mt-1">Please grant camera permission if prompted</p>
            </div>
          )}

          {errorMessage && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 text-slate-200 p-6 text-center">
              <AlertCircle className="w-10 h-10 text-amber-500 mb-3" />
              <p className="text-sm font-medium text-amber-400 mb-2">Camera Unavailable</p>
              <p className="text-xs text-slate-300 mb-4">{errorMessage}</p>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Use Manual Search / Quick Barcodes
              </button>
            </div>
          )}
        </div>

        {/* Footer instructions */}
        <div className="p-3 bg-slate-900 text-center border-t border-slate-800">
          <p className="text-xs text-slate-400">
            Align barcode (EAN-13, UPC, Code-128) within the frame. It will beep and add to cart automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
