'use client';

import React, { useState, useMemo, useRef } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ZoomIn, ZoomOut, Maximize2, X } from 'lucide-react';

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const PDFViewer = ({ url, onClose }) => {
    const [numPages, setNumPages] = useState(null);
    const [pageNumber, setPageNumber] = useState(1);
    const [scale, setScale] = useState(1.4);
    const [pageWidth, setPageWidth] = useState(null);
    const [hasAutoFitted, setHasAutoFitted] = useState(false);
    const containerRef = useRef(null);

    // High-DPI supersampling (at least 2x for razor-sharp rendering on Retina/1080p+ screens)
    const dpr = useMemo(() => {
        if (typeof window === 'undefined') return 2;
        return Math.max(window.devicePixelRatio || 1, 2);
    }, []);

    function onDocumentLoadSuccess({ numPages }) {
        setNumPages(numPages);
    }

    const fitToWidth = (nativeWidth) => {
        const w = nativeWidth || pageWidth;
        if (!w) return;
        const availableWidth = containerRef.current
            ? containerRef.current.clientWidth - 40
            : (typeof window !== 'undefined' ? window.innerWidth - 60 : 1200);

        const targetWidth = Math.max(availableWidth, 600);
        const calculatedScale = Math.max(0.6, Math.min(targetWidth / w, 3.5));
        setScale(Number(calculatedScale.toFixed(2)));
    };

    const handlePageLoadSuccess = (page) => {
        if (!hasAutoFitted) {
            const nativeW = page.originalWidth || page.width;
            setPageWidth(nativeW);
            fitToWidth(nativeW);
            setHasAutoFitted(true);
        }
    };

    const zoomIn = () => setScale(prev => Math.min(Number((prev + 0.25).toFixed(2)), 4.0));
    const zoomOut = () => setScale(prev => Math.max(Number((prev - 0.25).toFixed(2)), 0.5));

    if (!url) return null;

    return (
        <div className="fixed inset-0 bg-black/90 z-[10000] flex flex-col items-center justify-center">
            {/* Top Close button */}
            <div className="absolute top-5 right-5 z-[10001]">
                <button
                    onClick={onClose}
                    className="text-white bg-red-600/80 hover:bg-red-600 rounded-full border-none cursor-pointer p-2.5 transition-colors shadow-lg"
                    title="Close"
                >
                    <X size={24} />
                </button>
            </div>

            {/* Document Container */}
            <div
                ref={containerRef}
                className="flex-1 overflow-auto w-full flex justify-center p-5"
                onClick={(e) => e.stopPropagation()}
            >
                <Document
                    file={url}
                    onLoadSuccess={onDocumentLoadSuccess}
                    loading={<div className="text-white text-lg">Loading PDF...</div>}
                    onLoadError={(error) => console.error('PDF Load Error:', error)}
                    error={(err) => (
                        <div className="text-white text-center">
                            Failed to load PDF.
                            {err?.message && <><br /><span className="text-xs opacity-80">{err.message}</span></>}
                        </div>
                    )}
                >
                    <div className="shadow-2xl rounded overflow-hidden mb-4 bg-white">
                        <Page
                            pageNumber={pageNumber}
                            renderTextLayer={false}
                            renderAnnotationLayer={false}
                            scale={scale}
                            devicePixelRatio={dpr}
                            onLoadSuccess={handlePageLoadSuccess}
                        />
                    </div>
                </Document>
            </div>

            {/* Bottom Controls Bar: Pagination + Zoom Controls */}
            <div className="flex flex-wrap gap-4 p-3 px-6 text-white items-center bg-black/80 backdrop-blur-md rounded-full mb-5 shadow-2xl border border-white/20 z-[10001]">
                {numPages && (
                    <div className="flex items-center gap-3 border-r border-white/20 pr-4">
                        <button
                            disabled={pageNumber <= 1}
                            onClick={() => setPageNumber(p => p - 1)}
                            className={`text-white bg-transparent border border-white/40 px-3 py-1 text-sm rounded cursor-pointer transition-opacity ${pageNumber <= 1 ? 'opacity-40 cursor-not-allowed' : 'hover:bg-white/10'}`}
                        >
                            Prev
                        </button>
                        <span className="text-sm font-semibold">Page {pageNumber} of {numPages}</span>
                        <button
                            disabled={pageNumber >= numPages}
                            onClick={() => setPageNumber(p => p + 1)}
                            className={`text-white bg-transparent border border-white/40 px-3 py-1 text-sm rounded cursor-pointer transition-opacity ${pageNumber >= numPages ? 'opacity-40 cursor-not-allowed' : 'hover:bg-white/10'}`}
                        >
                            Next
                        </button>
                    </div>
                )}

                {/* Zoom Controls */}
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold bg-white/15 px-2 py-0.5 rounded text-white/90">
                        {Math.round(scale * 100)}%
                    </span>
                    <button
                        onClick={zoomIn}
                        className="text-white bg-white/10 hover:bg-white/25 rounded-full p-1.5 cursor-pointer transition-colors"
                        title="Zoom In"
                    >
                        <ZoomIn size={18} />
                    </button>
                    <button
                        onClick={zoomOut}
                        className="text-white bg-white/10 hover:bg-white/25 rounded-full p-1.5 cursor-pointer transition-colors"
                        title="Zoom Out"
                    >
                        <ZoomOut size={18} />
                    </button>
                    <button
                        onClick={() => fitToWidth()}
                        className="text-white bg-white/10 hover:bg-white/25 rounded-full p-1.5 cursor-pointer transition-colors"
                        title="Fit to Screen Width"
                    >
                        <Maximize2 size={18} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PDFViewer;
